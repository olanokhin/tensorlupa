// Check of the micro-qwen4 visualization engine on the Mac: engine/cli4 model.mq4w
//  1) the trace adds up: lens(resid[L]) == the model's logits, resid[l+1] == resid[l] + mix_out[l] + mlp_out[l],
//     attention weights of every head sum to 1, router probabilities sum to 1, picked weights sum to 1,
//     the experts' rows (picked + shared) sum to mlp_out;
//  2) prints a few stories for orders with words, features and a sentence.
//  engine/cli4 model.mq4w --order "words" FEATURES "sentence"   prints the order's token ids (for the encoder check)
//  engine/cli4 model.mq4w --dump "words" FEATURES SEED out.bin  answer tokens and the raw logits of every step
//  engine/cli4 model.mq4w --complete "prompt" SEED out.bin       the same for Completion (a story to continue)
//                                                              (web/engine/test_replay4.mjs compares WebAssembly)
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "viz4.h"

static uint8_t *read_file(const char *p, long *n) {
    FILE *f = fopen(p, "rb"); if (!f) return NULL;
    fseek(f, 0, SEEK_END); *n = ftell(f); fseek(f, 0, SEEK_SET);
    uint8_t *b = malloc(*n); if (fread(b, 1, *n, f) != (size_t)*n) { fclose(f); return NULL; } fclose(f); return b;
}

static void put_tok(int t) { int l; const uint8_t *b = viz_token_bytes(t, &l); fwrite(b, 1, l, stdout); }

int main(int argc, char **argv) {
    if (argc < 2) { fprintf(stderr, "usage: %s model.mq4w [--order words F sentence | --dump words F seed out | --complete prompt seed out]\n", argv[0]); return 2; }
    long n; uint8_t *buf = read_file(argv[1], &n);
    if (!buf) { fprintf(stderr, "cannot read %s\n", argv[1]); return 1; }
    int rc = viz_load(buf, (int)n);
    if (rc) { fprintf(stderr, "load failed: %d\n", rc); return 1; }
    int V = viz_info(0), d = viz_info(1), L = viz_info(3), H = viz_info(4), P = viz_info(7), E = viz_info(8), K = viz_info(9);

    if (argc >= 5 && !strcmp(argv[2], "--order")) {
        int np = viz_begin_order(argv[3], atoi(argv[4]), argc > 5 ? argv[5] : "");
        for (int i = 0; i < np; i++) printf("%d%c", viz_order_tok(i), i + 1 < np ? ' ' : '\n');
        return 0;
    }
    int complete = argc >= 6 && !strcmp(argv[2], "--complete");
    if (complete || (argc >= 7 && !strcmp(argv[2], "--dump"))) {
        viz_settings(0.6f, 40, (uint32_t)atoi(argv[complete ? 4 : 5]), 2.0f, 100.0f, 0.5f, 1, 2, 4.0f, 0.0f, 0.0f, 200);
        if (complete) viz_begin(argv[3], ""); else viz_begin_order(argv[3], atoi(argv[4]), "");
        int toks[512], nt = 0, ns = 0; float *lg = malloc((size_t)1024 * V * 4);
        for (int r; (r = viz_step()) != 0 && r > 0;) {
            memcpy(lg + (size_t)ns++ * V, viz_logits_raw(), V * 4);
            if (r == 2) toks[nt++] = viz_step_int(2);
        }
        FILE *f = fopen(argv[complete ? 5 : 6], "wb"); if (!f) return 1;
        fwrite(&nt, 4, 1, f); fwrite(toks, 4, nt, f); fwrite(&ns, 4, 1, f); fwrite(lg, 4, (size_t)ns * V, f); fclose(f);
        return 0;
    }

    double worst_lens = 0, worst_sum = 0, worst_attn = 0, worst_router = 0, worst_pick = 0, worst_exp = 0;
    struct { const char *w; int f; const char *s; } orders[] = {
        {"", 0, ""}, {"dog ball", 1, ""}, {"rain sad", 2, ""}, {"share", 4, ""}, {"box", 8, ""},
        {"cat tree", 1 | 4, ""}, {"", 0, "The sun was shining."}, {"luxury shiny play", 0, ""},
    };
    int no = (int)(sizeof orders / sizeof orders[0]), steps = 0;
    clock_t t0 = clock();
    for (int o = 0; o < no; o++) {
        viz_settings(0.6f, 40, (uint32_t)(o + 1), 2.0f, 100.0f, 0.5f, 1, 2, 4.0f, 0.0f, 0.0f, 320);
        int np = viz_begin_order(orders[o].w, orders[o].f, orders[o].s);
        printf("--- words \"%s\", features %d, sentence \"%s\" (%d order tokens)\n", orders[o].w, orders[o].f, orders[o].s, np);
        int r, forced = 0, masked = 0;
        while ((r = viz_step()) > 0) {
            steps++;
            const float *res = viz_tr_resid(), *mo = viz_tr_mix_out(), *mlp = viz_tr_mlp_out();
            viz_lens(res + (size_t)L * d);
            const float *raw = viz_logits_raw();
            for (int i = 0; i < V; i++) { double e = fabs(viz_lens_out()[i] - raw[i]); if (e > worst_lens) worst_lens = e; }
            for (int l = 0; l < L; l++)
                for (int i = 0; i < d; i++) {
                    double e = fabs(res[(size_t)(l + 1) * d + i] - res[(size_t)l * d + i] - mo[(size_t)l * d + i] - mlp[(size_t)l * d + i]);
                    if (e > worst_sum) worst_sum = e;
                }
            int p = viz_step_int(0);
            for (int l = 0; l < L; l++) {
                if (viz_info(16 + l)) for (int h = 0; h < H; h++) {
                    double s = 0; const float *a = viz_tr_attn_p() + ((size_t)l * H + h) * P;
                    for (int t = 0; t <= p; t++) s += a[t];
                    if (fabs(s - 1) > worst_attn) worst_attn = fabs(s - 1);
                }
                double s = 0, w = 0;
                for (int e = 0; e < E; e++) s += viz_tr_router_p()[l * E + e];
                for (int j = 0; j < K; j++) w += viz_tr_pick_w()[l * K + j];
                if (fabs(s - 1) > worst_router) worst_router = fabs(s - 1);
                if (fabs(w - 1) > worst_pick) worst_pick = fabs(w - 1);
                for (int i = 0; i < d; i++) {
                    double y = 0;
                    for (int j = 0; j <= K; j++) y += viz_tr_exp_out()[((size_t)l * (K + 1) + j) * d + i];
                    double e = fabs(y - mlp[(size_t)l * d + i]);
                    if (e > worst_exp) worst_exp = e;
                }
            }
            if (r == 2) {
                forced += viz_step_int(4) >= 0; masked += viz_step_int(5) >= 0;
                int t = viz_step_int(2);
                if (t) put_tok(t);
            }
        }
        printf("\n(automaton forced %d pieces, form mask %d times; words used %d/%d)\n", forced, masked, viz_step_int(12), viz_step_int(11));
    }
    double dt = (double)(clock() - t0) / CLOCKS_PER_SEC;
    printf("trace: max |lens(resid[L]) - logits| %.2e, max |resid sum| %.2e, attention sums to 1 within %.1e, "
           "router %.1e, picked weights %.1e, experts sum to the MoE output within %.1e; %d steps, %.0f steps/s\n",
           worst_lens, worst_sum, worst_attn, worst_router, worst_pick, worst_exp, steps, steps / dt);
    int ok = worst_lens < 1e-3 && worst_sum < 1e-4 && worst_attn < 1e-4 && worst_router < 1e-4 && worst_pick < 1e-4 && worst_exp < 1e-4;
    printf(ok ? "OK\n" : "FAILED\n");
    return !ok;
}
