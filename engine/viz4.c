#define _POSIX_C_SOURCE 200112L
// Visualization engine of micro-qwen4: see viz4.h. The answer step is viz.c's (qwen3) step: the same word bias,
// automaton, mask, loop penalty and sampling code (microqwen.c), on the logits of mq4_step.
#include "viz4.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

#include "microqwen.h"
#include "mq4.h"
#include "mq4_image.h"

// service tokens of micro-qwen4 (scripts/prepare_instruct.py SERVICE: 4097 + index)
enum { T_USER = 4097, T_ASSISTANT, T_SUMMARIZE, T_WORDS, T_FEATURES, T_PLOT, T_SENTENCE, T_DIALOGUE, T_BAD_ENDING,
       T_MORAL, T_TWIST };

static MQ4Model M;
static MQ4Extras X;
static MQModel T;              // the tokenizer side of a qwen3 model: what microqwen.c's decoding code reads
static int loaded;
static void *img;
static MQ4Trace TR;
static float *logits_raw, *logits_final, *lens_out, *wbuf, *dirbuf;

static struct {
    float temperature; int top_k; uint32_t seed; float wb_base, wb_tau, wb_start;
    int fsm_on, fsm_lock; float fsm_bonus, loop_imm, loop_mult; int max_new;
} S = {0.6f, 40, 1, 2.0f, 100.0f, 0.5f, 1, 2, 4.0f, 0.0f, 0.0f, 320};

#define MAXIDS 512
static int ids[MAXIDS], n_prompt, pos, done;
static int gen[MAXIDS], ng;
static int force_ans[MAXIDS], n_force;
static char text[8192]; static int tl;
static uint64_t rng;
static MQWordBias wb;
static MQWordFSM fsm;

enum { I_POS, I_IN, I_OUT, I_KIND, I_FORCED, I_FORM, I_NB, I_NL, I_NA, I_NK, I_GEN, I_WORDS, I_USED, I_N };
static int si[I_N];
static float sf[2];
static int bias_tok[8]; static float bias_val[8];
static int loop_tok[48]; static float loop_val[48];
static int allowed[16];
static int topk_tok[64]; static float topk_p[64];
static int word_st[VIZ_MAX_WORDS][4];

static void free_all(void) {
    void *ps[] = {TR.resid, TR.mix_out, TR.mlp_out, TR.attn_p, TR.head_out, TR.attn_gate, TR.v_out, TR.gdn_beta, TR.gdn_decay, TR.gdn_out,
                  TR.gdn_state, TR.gdn_k, TR.gdn_v, TR.router_p, TR.pick, TR.pick_w, TR.shared_g, TR.exp_out, TR.exp_act, TR.mem, TR.final_norm, logits_raw,
                  logits_final, lens_out, wbuf, dirbuf, T.tok_bytes, T.tok_len, T.merges, img};
    for (size_t i = 0; i < sizeof ps / sizeof ps[0]; i++) free(ps[i]);
    memset(&TR, 0, sizeof TR);
    // the engine's work buffers and states are not freed (mq4.c has no mq4_free); a reload leaks them, rare in the studio
    loaded = 0;
}

static void *alloc_plain(size_t n) { return calloc(1, n); }

int viz_load(const uint8_t *buf, int len) {
    if (loaded) free_all();
    // the image is used in place: keep a 16-aligned copy (malloc in WebAssembly gives 8)
    if (posix_memalign(&img, 16, (size_t)len) != 0) return -100;
    memcpy(img, buf, len);
    int rc = mq4_image_load(&M, img, len, &X, alloc_plain);
    if (rc) return rc;
    if (!X.n_str || !X.n_merges) return -10;            // not a studio image (no token texts or no BPE merges)
    rc = mq4_init(&M, MQ4_STATE_F32);                   // float state: the studio shows it as it is
    if (rc) return -20 + rc;
    MQ4Config *c = &M.c;
    int d = c->dim, L = c->layers, V = c->vocab;
    T.vocab = V;
    T.tok_bytes = malloc(sizeof(uint8_t *) * V); T.tok_len = malloc(V);
    for (int i = 0; i < V; i++) { int l; T.tok_bytes[i] = mq4_token_bytes(&X, i, &l); T.tok_len[i] = (uint8_t)l; }
    T.n_merges = X.n_merges;
    T.merges = malloc((size_t)X.n_merges * 6); memcpy(T.merges, X.merges, (size_t)X.n_merges * 6);
    T.logits = M.logits;
    int vd = c->nv * c->dv;
    TR.resid = calloc((size_t)(L + 1) * d, 4);
    TR.mix_out = calloc((size_t)L * d, 4);
    TR.mlp_out = calloc((size_t)L * d, 4);
    TR.attn_p = calloc((size_t)L * c->heads * c->max_pos, 4);
    TR.head_out = calloc((size_t)L * c->heads * c->hd, 4);
    TR.attn_gate = calloc((size_t)L * c->heads * c->hd, 4);
    TR.v_out = calloc((size_t)L * c->kv_heads * c->hd, 4);
    wbuf = calloc((size_t)d * (c->heads * c->hd > vd ? c->heads * c->hd : vd), 4);
    TR.gdn_beta = calloc((size_t)L * c->nv, 4);
    TR.gdn_decay = calloc((size_t)L * c->nv, 4);
    TR.gdn_out = calloc((size_t)L * vd, 4);
    TR.gdn_state = calloc((size_t)L * c->nv * c->dk * c->dv, 4);
    TR.gdn_k = calloc((size_t)L * c->nk * c->dk, 4);
    TR.gdn_v = calloc((size_t)L * vd, 4);
    TR.router_p = calloc((size_t)L * (c->n_exp ? c->n_exp : 1), 4);
    TR.pick = calloc((size_t)L * (c->top_k ? c->top_k : 1), 4);
    TR.pick_w = calloc((size_t)L * (c->top_k ? c->top_k : 1), 4);
    TR.shared_g = calloc(L, 4);
    int K1 = (c->top_k ? c->top_k : 1) + 1, IM = c->exp_inter > c->shared_inter ? c->exp_inter : c->shared_inter;
    TR.exp_out = calloc((size_t)L * K1 * d, 4);
    TR.exp_act = calloc((size_t)L * K1 * (IM ? IM : 1), 4);
    TR.mem = calloc(d, 4);
    TR.final_norm = calloc(d, 4);
    dirbuf = calloc(d, 4);
    logits_raw = calloc(V, 4); logits_final = calloc(V, 4); lens_out = calloc(V, 4);
    mq4_trace = &TR;
    loaded = 1;
    return 0;
}

void viz_settings(float temperature, int top_k, uint32_t seed, float wb_base, float wb_tau, float wb_start,
                  int fsm_on, int fsm_lock, float fsm_bonus, float loop_imm, float loop_mult, int max_new) {
    S.temperature = temperature; S.top_k = top_k; S.seed = seed; S.wb_base = wb_base; S.wb_tau = wb_tau;
    S.wb_start = wb_start; S.fsm_on = fsm_on; S.fsm_lock = fsm_lock; S.fsm_bonus = fsm_bonus;
    S.loop_imm = loop_imm; S.loop_mult = loop_mult; S.max_new = max_new;
}

// tokens of a user text: "<|" is broken up, so a typed "<|endoftext|>" stays text (microqwen.c's encoder would turn
// it into ids 0-2, which in micro-qwen4 are ordinary text tokens)
static int encode_user(const char *s, int *out, int max_out) {
    static char buf[1024];
    int n = 0;
    for (; *s && n < (int)sizeof buf - 2; s++) {
        buf[n++] = *s;
        if (s[0] == '<' && s[1] == '|') buf[n++] = ' ';
    }
    buf[n] = 0;
    return n ? mq_encode(&T, buf, out, max_out) : 0;
}

static void begin_common(const char *words) {
    pos = 0; done = n_prompt == 0; ng = 0; tl = 0; text[0] = 0;
    rng = S.seed ? S.seed : 1;
    n_force = 0;
    mq_wb_init(&wb, &T, words ? words : "", S.wb_base, S.wb_tau, S.wb_start);
    mq_fsm_init(&fsm, &T, &wb, S.fsm_lock, S.fsm_bonus);
    memset(si, 0, sizeof si);
    mq4_reset(&M);
}

int viz_begin_order(const char *words, int features, const char *sentence) {
    if (!loaded) return -1;
    int n = 0;
    ids[n++] = 0; ids[n++] = T_USER;
    // the words as the order writes them: " w1 w2 w3" (commas and extra spaces dropped)
    char wbuf[256]; int wl = 0;
    if (words)
        for (const char *p = words; *p && wl < (int)sizeof wbuf - 2;) {
            while (*p == ' ' || *p == ',') p++;
            if (!*p) break;
            wbuf[wl++] = ' ';
            while (*p && *p != ' ' && *p != ',' && wl < (int)sizeof wbuf - 1) wbuf[wl++] = *p++;
        }
    wbuf[wl] = 0;
    if (wl) { ids[n++] = T_WORDS; n += encode_user(wbuf, ids + n, 120); }
    if (features & 15) {
        ids[n++] = T_FEATURES;
        static const int ft[4] = {T_DIALOGUE, T_BAD_ENDING, T_MORAL, T_TWIST};
        for (int i = 0; i < 4; i++) if (features >> i & 1) ids[n++] = ft[i];
    }
    if (sentence && *sentence) {
        char sb[600]; sb[0] = ' ';
        strncpy(sb + 1, sentence, sizeof sb - 2); sb[sizeof sb - 1] = 0;
        ids[n++] = T_SENTENCE; n += encode_user(sb, ids + n, 200);
    }
    ids[n++] = T_ASSISTANT;
    n_prompt = n;
    begin_common(words);
    return n_prompt;
}

int viz_begin(const char *prompt, const char *words) {
    if (!loaded) return -1;
    ids[0] = 0;
    n_prompt = 1 + encode_user(prompt ? prompt : "", ids + 1, 300);
    begin_common(words);
    return n_prompt;
}

// as word_in in microqwen.c: the word as the start of a word, case ignored
static int word_in(const char *t, int n, const char *w, int wl) {
    for (int i = 0; i + wl <= n; i++) {
        if (i > 0) { char c = t[i - 1]; if ((c | 32) >= 'a' && (c | 32) <= 'z') continue; if (c >= '0' && c <= '9') continue; if (c == '_') continue; }
        int k = 0;
        while (k < wl && ((t[i + k] | 32) == w[k] || t[i + k] == w[k])) k++;
        if (k == wl) return 1;
    }
    return 0;
}

static void topk_probs(const float *lg) {        // candidates and probabilities, as in mq_sample
    int k = S.top_k; if (k <= 0 || k > 64) k = 64;
    int n = 0;
    for (int i = 0; i < M.c.vocab; i++) {
        float v = lg[i];
        if (n < k) { topk_tok[n] = i; topk_p[n] = v; n++; }
        else if (v > topk_p[n - 1]) { topk_tok[n - 1] = i; topk_p[n - 1] = v; }
        else continue;
        for (int j = n - 1; j > 0 && topk_p[j] > topk_p[j - 1]; j--) {
            float tv = topk_p[j]; topk_p[j] = topk_p[j - 1]; topk_p[j - 1] = tv;
            int ti = topk_tok[j]; topk_tok[j] = topk_tok[j - 1]; topk_tok[j - 1] = ti;
        }
    }
    float Tm = S.temperature > 0 ? S.temperature : 1e-3f, sum = 0, top = topk_p[0];
    for (int j = 0; j < n; j++) { topk_p[j] = topk_p[j] <= -1e29f ? 0 : expf((topk_p[j] - top) / Tm); sum += topk_p[j]; }
    if (mq_min_p > 0 || mq_top_p < 1) {
        float acc = 0, full = sum; int cut = 0; sum = 0;
        for (int j = 0; j < n; j++) {
            if (cut || (j > 0 && topk_p[j] < mq_min_p)) { cut = 1; topk_p[j] = 0; continue; }
            acc += topk_p[j]; sum += topk_p[j];
            if (acc >= mq_top_p * full) cut = 1;
        }
    }
    float ent = 0;
    for (int j = 0; j < n; j++) { topk_p[j] /= sum; if (topk_p[j] > 0) ent -= topk_p[j] * log2f(topk_p[j]); }
    si[I_NK] = n; sf[1] = ent;
}

static void word_states(int form) {
    int used = 0;
    for (int i = 0; i < wb.n && i < VIZ_MAX_WORDS; i++) {
        int u = word_in(text, tl, wb.word[i], wb.wlen[i]), k = 0, sl = wb.slen[i];
        for (int kk = (sl - 1 < ng ? sl - 1 : ng); kk > 0; kk--)
            if (!memcmp(gen + ng - kk, wb.seq[i], kk * sizeof(int))) { k = kk; break; }
        int st = 0;
        if (form >= 0 && fsm.fword[form] == i) st = 3;
        else if (S.fsm_on && k >= S.fsm_lock) st = 2;
        else if (k == 1) st = 1;
        else if (u) st = 4;
        word_st[i][0] = st; word_st[i][1] = k; word_st[i][2] = sl; word_st[i][3] = u;
        used += u;
    }
    si[I_WORDS] = wb.n; si[I_USED] = used;
}

static float extra[8192];
static int extra_on;
float *viz_extra(void) { return extra; }
void viz_extra_on(int on) { extra_on = on; }

void viz_force(const int *answer, int n) {
    n_force = n < 0 ? 0 : n > MAXIDS ? MAXIDS : n;
    if (n_force) memcpy(force_ans, answer, n_force * sizeof(int));
}

int viz_step(void) {
    if (!loaded) return -1;
    int V = M.c.vocab;
    if (done || pos >= M.c.max_pos - 1 || (pos >= n_prompt - 1 && ng >= S.max_new)) { done = 1; return 0; }
    if (n_force && pos >= n_prompt - 1 && ng >= n_force) { done = 1; return 0; }
    int in = pos < n_prompt ? ids[pos] : gen[ng - 1];
    float *lg = mq4_step(&M, in, pos);
    memcpy(logits_raw, lg, V * 4);
    si[I_POS] = pos; si[I_IN] = in; si[I_FORCED] = -1; si[I_FORM] = -1; si[I_NB] = si[I_NL] = si[I_NA] = 0;
    si[I_GEN] = ng; sf[0] = 0;

    if (pos < n_prompt - 1) {                      // order step: the next token is known
        memcpy(logits_final, lg, V * 4);
        topk_probs(lg);
        si[I_KIND] = 1; si[I_OUT] = ids[pos + 1];
        word_states(-1);
        pos++;
        return 1;
    }
    // the answer is text: ids without text (service tokens, the unused reserved block) are masked, <|endoftext|> stays
    for (int t = 1; t < V; t++) if (!T.tok_len[t]) lg[t] = -1e30f;
    int nb = 0, form = -1, forced = -1;
    if (wb.n) {
        if (S.fsm_on) forced = mq_fsm_step(&fsm, &wb, &T, text, tl, gen, ng, bias_tok, bias_val, &nb, 8, &form);
        else nb = mq_wb_step(&wb, text, tl, gen, ng, bias_tok, bias_val);
    }
    if (forced < 0) {
        for (int q = 0; q < nb; q++) lg[bias_tok[q]] += bias_val[q];
        if (form >= 0) {
            int nn = mq_fsm_next(&fsm, form, allowed, 16);
            si[I_NA] = nn;
            for (int t = 0; t < V; t++) {
                if (!mq_tok_letter(&T, t)) continue;
                int ok = 0;
                for (int i = 0; i < nn; i++) ok |= allowed[i] == t;
                if (!ok) lg[t] = -1e30f;
            }
        }
        if (wb.n && (S.loop_imm != 0 || S.loop_mult != 0)) {
            int nl = mq_loop_step(&T, gen, ng, S.loop_imm, S.loop_mult, 1.75f, 32, loop_tok, loop_val, 48), m = 0;
            for (int q = 0; q < nl; q++) {
                int pushed = 0;
                for (int r = 0; r < nb; r++) pushed |= bias_tok[r] == loop_tok[q];
                if (!pushed) { lg[loop_tok[q]] += loop_val[q]; loop_tok[m] = loop_tok[q]; loop_val[m] = loop_val[q]; m++; }
            }
            si[I_NL] = m;
        }
        if (extra_on) for (int t = 0; t < V && t < 8192; t++) lg[t] += extra[t];
    }
    memcpy(logits_final, lg, V * 4);
    topk_probs(lg);
    int tok;
    if (n_force) tok = force_ans[ng];
    else if (forced >= 0) tok = forced;
    else {
        uint64_t before = rng;
        tok = mq_sample(&T, S.temperature, S.top_k, &rng);
        uint64_t s = before; s ^= s >> 12; s ^= s << 25; s ^= s >> 27;
        sf[0] = (float)((uint32_t)((s * 0x2545F4914F6CDD1DULL) >> 32) / 4294967296.0);
    }
    si[I_KIND] = 2; si[I_OUT] = tok; si[I_FORCED] = forced; si[I_FORM] = form; si[I_NB] = forced >= 0 ? 0 : nb;
    if (forced >= 0) { bias_tok[0] = forced; bias_val[0] = 1e9f; si[I_NB] = 1; }
    if (tok == 0) { done = 1; word_states(form); return 2; }    // <|endoftext|>: the only stop token of micro-qwen4
    int bl; const uint8_t *b = mq_token_bytes(&T, tok, &bl);
    if (ng < MAXIDS) gen[ng++] = tok;
    if (tl + bl < (int)sizeof text - 1) { memcpy(text + tl, b, bl); tl += bl; text[tl] = 0; }
    word_states(form);
    pos++;
    return 2;
}

void viz_sampling(float min_p, float top_p) { mq_min_p = min_p; mq_top_p = top_p; }

void viz_lens(const float *x) { mq4_project(&M, x, lens_out); }

int viz_info(int what) {
    MQ4Config *c = &M.c;
    int v[] = {c->vocab, c->dim, c->exp_inter, c->layers, c->heads, c->kv_heads, c->hd, c->max_pos, c->n_exp,
               c->top_k, c->nv, c->dk, c->dv, c->shared_inter, c->loops, c->nk};
    int n = (int)(sizeof v / sizeof v[0]);
    if (what >= 0 && what < n) return v[what];
    if (what >= 16 && what < 16 + c->layers) return c->full[what - 16];
    return 0;
}
int viz_order_len(void) { return n_prompt; }
int viz_order_tok(int i) { return i >= 0 && i < n_prompt ? ids[i] : -1; }
const uint8_t *viz_token_bytes(int id, int *len) { return mq_token_bytes(&T, id, len); }
int viz_token_len(int id) { int l; mq_token_bytes(&T, id, &l); return l; }
const uint8_t *viz_token_ptr(int id) { int l; return mq_token_bytes(&T, id, &l); }

float *viz_tr_resid(void) { return TR.resid; }
float *viz_tr_mix_out(void) { return TR.mix_out; }
float *viz_tr_mlp_out(void) { return TR.mlp_out; }
float *viz_tr_attn_p(void) { return TR.attn_p; }
float *viz_tr_head_out(void) { return TR.head_out; }
float *viz_tr_attn_gate(void) { return TR.attn_gate; }
float *viz_tr_v_out(void) { return TR.v_out; }
float *viz_tr_gdn_beta(void) { return TR.gdn_beta; }
float *viz_tr_gdn_decay(void) { return TR.gdn_decay; }
float *viz_tr_gdn_out(void) { return TR.gdn_out; }
float *viz_tr_gdn_state(void) { return TR.gdn_state; }
float *viz_tr_gdn_k(void) { return TR.gdn_k; }
float *viz_tr_gdn_v(void) { return TR.gdn_v; }
float *viz_tr_router_p(void) { return TR.router_p; }
int *viz_tr_pick(void) { return TR.pick; }
float *viz_tr_pick_w(void) { return TR.pick_w; }
float *viz_tr_shared_g(void) { return TR.shared_g; }
float *viz_tr_exp_out(void) { return TR.exp_out; }
float *viz_tr_exp_act(void) { return TR.exp_act; }
float *viz_tr_mem(void) { return TR.mem; }
float *viz_tr_final_norm(void) { return TR.final_norm; }
// the out projection of layer l in float, [d][in] (attention: in = H·hd; GDN: in = nv·dv), from the W8 rows
float *viz_weights(int layer, int which) {
    if (!loaded || layer < 0 || layer >= M.c.layers || which != 0) return NULL;
    const MQ4Mat *W = &M.L[layer].mix_out;
    for (int o = 0; o < W->out; o++)
        for (int i = 0; i < W->in; i++)
            wbuf[(size_t)o * W->in + i] = W->bits == 8 ? W->q8[(size_t)o * W->in + i] * W->s[o] : W->bits == 32 ? W->f[(size_t)o * W->in + i] : 0;
    return wbuf;
}
// the direction of token tok's score in the residual stream: its row of the (tied) output layer times the final norm
// weights. The score a part v of the stream adds is dot(dir, v) / rms(stream after the last layer), as contrib.js
float *viz_score_dir(int tok) {
    if (!loaded || tok < 0 || tok >= M.c.vocab) return NULL;
    const MQ4Mat *E = &M.emb; int d = M.c.dim;
    for (int i = 0; i < d; i++) {
        float w = E->bits == 8 ? E->q8[(size_t)tok * d + i] * E->s[tok] : E->bits == 32 ? E->f[(size_t)tok * d + i] : 0;
        dirbuf[i] = w * M.final_norm[i];
    }
    return dirbuf;
}
// Loop passes (the studio's Loop tab). The model was trained with 2 loops: in loop 1 the reader layer (attention in the
// encoder) sees no memory, in loop 2 it reads the memory the earlier tokens left in loop 1. Generation runs one pass
// per token, and the memory of the earlier tokens already went through the loop: the same as many loops. The replay
// runs the story again, loop by loop (mq4.h loop_pass), and keeps for every pass and step the model's own
// probabilities (temperature 1, no bias; answer steps without the service tokens, as in generation) and how much the
// layers la and lb read every earlier position (mean over heads). Pass index q: 0..passes-1 are loops 1..passes,
// q = passes is generation. The generation pass runs last, so the engine ends in the state the story left it in.
#define LP_K 6
static float *lp_mem[2], *lp_top_p, *lp_pout, *lp_rd; static int *lp_top_id, lp_n, lp_q;
int viz_loop_replay(int passes, int la, int lb, int n_steps) {
    MQ4Config *c = &M.c;
    if (!loaded || c->loops < 2 || c->loop_mode != 0 || passes < 1 || passes > 8) return -1;
    // n_steps: the steps of the run; the last one may stand at pos itself (it wrote <|endoftext|>, pos stayed)
    int N = n_steps < pos + 1 ? n_steps : pos + 1, V = c->vocab, d = c->dim, H = c->heads, Q = passes + 1;
    if (N < 1) return 0;
    free(lp_mem[0]); free(lp_mem[1]); free(lp_top_p); free(lp_pout); free(lp_rd); free(lp_top_id);
    lp_mem[0] = malloc((size_t)N * d * 4); lp_mem[1] = malloc((size_t)N * d * 4);
    lp_top_p = malloc((size_t)Q * N * LP_K * 4); lp_top_id = malloc((size_t)Q * N * LP_K * 4);
    lp_pout = malloc((size_t)Q * N * 4); lp_rd = calloc((size_t)Q * 2 * N * N, 4);
    if (!lp_mem[0] || !lp_mem[1] || !lp_top_p || !lp_top_id || !lp_pout || !lp_rd) return -2;
    lp_n = N; lp_q = Q;
    for (int q = 0; q < Q; q++) {
        int loop = q < passes ? q + 1 : 0;
        mq4_reset(&M);
        M.loop_pass = loop; M.loop_prev = loop >= 2 ? lp_mem[(q & 1) ^ 1] : NULL;
        float *cur = lp_mem[q & 1];
        for (int p = 0; p < N; p++) {
            int in = p < n_prompt ? ids[p] : gen[p - n_prompt];
            int out = p + 1 < n_prompt ? ids[p + 1] : p + 1 - n_prompt < ng ? gen[p + 1 - n_prompt] : p == pos ? 0 : -1;
            float *lg = mq4_step(&M, in, p);
            memcpy(cur + (size_t)p * d, M.zmem, d * 4);
            float mx = -1e30f;
            for (int t = 0; t < V; t++) {
                if (p >= n_prompt - 1 && t && !T.tok_len[t]) lg[t] = -1e30f;
                if (lg[t] > mx) mx = lg[t];
            }
            double z = 0; for (int t = 0; t < V; t++) z += exp(lg[t] - mx);
            size_t o = (size_t)q * N + p;
            lp_pout[o] = out >= 0 ? (float)(exp(lg[out] - mx) / z) : 0;
            int *ti = lp_top_id + o * LP_K; float *tp = lp_top_p + o * LP_K;
            for (int k = 0; k < LP_K; k++) { ti[k] = -1; tp[k] = 0; }
            for (int t = 0; t < V; t++) {
                float v = lg[t]; if (v <= -1e29f) continue;
                int k = LP_K;
                while (k > 0 && (ti[k - 1] < 0 || v > lg[ti[k - 1]])) k--;
                if (k >= LP_K) continue;
                for (int j = LP_K - 1; j > k; j--) ti[j] = ti[j - 1];
                ti[k] = t;
            }
            for (int k = 0; k < LP_K; k++) if (ti[k] >= 0) tp[k] = (float)(exp(lg[ti[k]] - mx) / z);
            for (int w = 0; w < 2; w++) {
                int l = w ? lb : la; if (l < 0 || l >= c->layers || !c->full[l]) continue;
                float *rd = lp_rd + ((size_t)(q * 2 + w) * N + p) * N;
                for (int h = 0; h < H; h++) {
                    const float *ap = TR.attn_p + ((size_t)l * H + h) * c->max_pos;
                    for (int j = 0; j <= p; j++) rd[j] += ap[j] / H;
                }
            }
        }
    }
    M.loop_pass = 0; M.loop_prev = NULL;
    return N;
}
int *viz_lp_top_id(void) { return lp_top_id; }      // [Q][N][6]
float *viz_lp_top_p(void) { return lp_top_p; }      // [Q][N][6]
float *viz_lp_pout(void) { return lp_pout; }        // [Q][N]: the probability of the token the story has next
float *viz_lp_read(void) { return lp_rd; }          // [Q][2][N][N]: layers la, lb, mean read weight of position j
float *viz_logits_raw(void) { return logits_raw; }
float *viz_logits_final(void) { return logits_final; }
float *viz_lens_out(void) { return lens_out; }
int viz_step_int(int i) { return i >= 0 && i < I_N ? si[i] : 0; }
float viz_step_float(int i) { return i >= 0 && i < 2 ? sf[i] : 0; }
int *viz_bias_tok(void) { return bias_tok; }
float *viz_bias_val(void) { return bias_val; }
int *viz_loop_tok(void) { return loop_tok; }
float *viz_loop_val(void) { return loop_val; }
int *viz_allowed(void) { return allowed; }
int *viz_topk_tok(void) { return topk_tok; }
float *viz_topk_p(void) { return topk_p; }
int viz_word_int(int i, int what) { return i >= 0 && i < VIZ_MAX_WORDS && what >= 0 && what < 4 ? word_st[i][what] : 0; }
const char *viz_word_text(int i) { return i >= 0 && i < wb.n ? wb.word[i] : ""; }
float viz_wb(int what) {
    switch (what) {
    case 0: return wb.base;
    case 1: return wb.u0;
    case 2: return (float)si[I_USED];
    case 3: return (float)(ng - wb.since);
    case 4: return wb.tau;
    }
    return 0;
}
