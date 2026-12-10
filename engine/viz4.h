// Visualization engine of micro-qwen4: the C engine of micro-qwen4 (mq4.c, the board's code with W8 weights for the
// studio) plus a record of everything that happens at a step. The step logic is the one of viz.c (qwen3): the order's
// tokens -> forward pass -> logits -> (answer steps) word bias, automaton, mask, loop penalty, sampling, with the same
// decoding code (microqwen.c: encoder, mq_wb_*, mq_fsm_*, mq_loop_step, mq_sample). The function names repeat viz.h,
// so the JS wrapper is shared; what is new (GDN, MoE, loops, the order of service tokens) has its own functions.
// Built as its own WebAssembly module (web/engine/mq4viz.{js,wasm}); the trace format is in TRACE.md.
#pragma once
#include <stdint.h>

#define VIZ_MAX_WORDS 3

// The model: a studio image (micro-qwen4 scripts/pack_mq4w.py --studio: W8 weights, token texts, BPE merges). 0: ok.
int viz_load(const uint8_t *buf, int len);

void viz_settings(float temperature, int top_k, uint32_t seed, float wb_base, float wb_tau, float wb_start,
                  int fsm_on, int fsm_lock, float fsm_bonus, float loop_imm, float loop_mult, int max_new);

// An order as the model was trained on it (micro-qwen4 scripts/prepare_instruct.py): <|endoftext|> USER, then
// WORDS " w1 w2 w3" (if any), FEATURES and the feature tokens (if any; bits of features: 1 dialogue, 2 bad ending,
// 4 moral, 8 twist, in this order), SENTENCE " sentence" (if any), ASSISTANT. The ordered words also get the word bias
// and the automaton. Returns the number of order tokens.
int viz_begin_order(const char *words, int features, const char *sentence);
// Plain continuation of a text (the base model's task): <|endoftext|> then the text's tokens. words: as above.
int viz_begin(const char *prompt, const char *words);

void viz_force(const int *answer, int n);
float *viz_extra(void);
void viz_extra_on(int on);

// One step: 1 order (prompt) step, 2 answer step, 0 done (<|endoftext|> or the limit), -1 error.
int viz_step(void);

void viz_lens(const float *x);

// 0 vocab, 1 dim, 2 expert width, 3 layers, 4 attention heads, 5 kv heads, 6 head dim, 7 max_pos,
// 8 experts, 9 experts per token, 10 GDN value heads, 11 GDN key dim, 12 GDN value dim, 13 shared expert width,
// 14 loops, 15 GDN key heads, 16 + l: kind of layer l (0 GDN, 1 attention, 2 U-MoLT decoder)
int viz_info(int what);
int viz_order_len(void);             // tokens of the order (prompt) of the current run
int viz_order_tok(int i);
const uint8_t *viz_token_bytes(int id, int *len);
int viz_token_len(int id);
const uint8_t *viz_token_ptr(int id);

// loop passes: the story again, loop 1..passes then generation (see viz4.c); N steps or < 0
int viz_loop_replay(int passes, int la, int lb, int n_steps);
int *viz_lp_top_id(void);
float *viz_lp_top_p(void);
float *viz_lp_pout(void);
float *viz_lp_read(void);
// the step's trace (pointers live until the next viz_load); L layers, d dim, H heads, E experts, K per token
float *viz_tr_resid(void);           // [L+1][d]
float *viz_tr_mix_out(void);         // [L][d]: GDN or attention contribution
float *viz_tr_mlp_out(void);         // [L][d]: MoE contribution
float *viz_tr_attn_p(void);          // [L][H][max_pos]: attention layers only (GDN rows stay zero)
float *viz_tr_head_out(void);        // [L][H*hd]
float *viz_tr_attn_gate(void);      // [L][H*hd]: sigmoid of each head's output gate (attention layers)
float *viz_tr_v_out(void);           // [L][kvh*hd]: the value this token puts into the cache (attention layers)
float *viz_tr_gdn_beta(void);        // [L][nv]
float *viz_tr_gdn_decay(void);       // [L][nv]
float *viz_tr_gdn_out(void);         // [L][nv*dv]
float *viz_tr_gdn_state(void);       // [L][nv][dk][dv]: after this token
float *viz_tr_gdn_k(void);           // [L][nk*dk]: the key written at this token (l2-normed)
float *viz_tr_gdn_v(void);           // [L][nv*dv]: the value written at this token
float *viz_tr_router_p(void);        // [L][E]
int *viz_tr_pick(void);              // [L][K]
float *viz_tr_pick_w(void);          // [L][K]
float *viz_tr_shared_g(void);        // [L]
float *viz_tr_exp_out(void);         // [L][K+1][d]: each picked expert's weighted output, then the shared one's
float *viz_tr_exp_act(void);         // [L][K+1][I]: their hidden activations (I = max(expert width, shared width))
float *viz_tr_mem(void);             // [d]: this token's loop memory
float *viz_tr_final_norm(void);      // [d]
float *viz_score_dir(int tok);       // [d]: tok's row of the output layer times the final norm weights

// the out projection of layer l in float, which 0: [dim][in] (attention: in = H·hd); the buffer lives until the next call
float *viz_weights(int layer, int which);

float *viz_logits_raw(void);
float *viz_logits_final(void);       // after bias, automaton mask, loop penalty, and the ids without text masked
float *viz_lens_out(void);

int viz_step_int(int i);             // as viz.h
float viz_step_float(int i);
int *viz_bias_tok(void);   float *viz_bias_val(void);
int *viz_loop_tok(void);   float *viz_loop_val(void);
int *viz_allowed(void);
int *viz_topk_tok(void);   float *viz_topk_p(void);
int viz_word_int(int i, int what);
const char *viz_word_text(int i);
float viz_wb(int what);
void viz_sampling(float min_p, float top_p);
