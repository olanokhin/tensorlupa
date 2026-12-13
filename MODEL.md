# The models

TensorLupa has two models: micro-qwen3 (the default) and micro-qwen4-UMoLT.

## micro-qwen3

The first model, in two versions of the same trained weights:

| File | Weights | Size | Used |
|---|---|---|---|
| `web/model-8bit.bin` | 8-bit, as precise as the original | 1,140,806 bytes (1.14 MB) | the studio's default |
| `web/model.bin` | 4-bit (W4R: one scale per row, found by a per-row search) | 676,934 bytes (0.68 MB) | the option "4-bit", the version that runs on an ESP32-S3 |

- Architecture: Qwen3 (RoPE, grouped-query attention with 4 query / 2 key-value heads, QK-norm, SwiGLU),
  3 layers × 112 dimensions, 4096-token vocabulary, 1,056,656 parameters.
- Tokenizer: byte-level BPE with Qwen3's splitting rule, trained on [TinyStories](https://huggingface.co/datasets/roneneldan/TinyStories) V2.
- Pretraining: from scratch on TinyStories V2, next-token prediction, 124M tokens.
- Instruction tuning: 900,000 dialogues from [TinyStoriesInstruct](https://huggingface.co/datasets/roneneldan/TinyStoriesInstruct) in the Qwen chat format, 150M tokens, with
  quantization-aware training for the 4-bit format from the first step. The 4-bit version loses about 2% of quality
  against 8 bits (0.762 against 0.747 bits per byte).
- On an ESP32-S3 the 4-bit version writes about 72 tokens per second on its web page, 75 over the console (85 in the bare benchmark).
- Contains no Qwen weights.

`web/corpus-4grams.bin` (2.3 MB) is not part of the model: it holds the four-token phrases seen at least 50 times
in TinyStories V2 with their counts. The studio's repetition penalty uses it to tell a loop from a natural repeat.

How it was made, with every branch that was tried: https://tensorlupa.com/docs/model/how-it-was-made/

Weights: https://huggingface.co/olanokhin/micro-qwen3

Training code, firmware and the C core: https://github.com/olanokhin/micro-qwen3-esp32

## micro-qwen4-UMoLT

| File | Weights | Size | Used |
|---|---|---|---|
| `web/micro-qwen4-umolt-8bit-cc3aaea0.mq4w` | 8-bit | 15,615,196 bytes (15.6 MB) | the studio, on a computer |

- The file is not in git: `models.json` pins its address, sha256 and size, and `node scripts/fetch-models.mjs`
  downloads and checks it. The first 8 hex digits of the sha256 are in the file name, so a new version gets a new
  name and no browser keeps a stale copy.
- Architecture: a hybrid of Qwen3.8-Flash-Next shrunk to 5 layers × 192 dimensions: Gated DeltaNet in layers 1, 3
  and 4, attention without position encoding in layers 2 and 5, a mixture of experts (a shared expert and 24 experts,
  2 per token), U-MoLT loops (a 3+2 split with a loop memory); 4,096 text tokens plus order markers, 15,220,082
  parameters.
- Training: 514M tokens of TinyStories V2, then 120M tokens of TinyStoriesInstruct orders (words, features such as
  dialogue or a moral), then quantization-aware training for the 4-bit format of the board.
- On an ESP32-S3 the 4-bit version writes 41.4 tokens per second on both cores (37.9 while streaming over Wi-Fi), 35.6 on one core.
- Contains no Qwen weights.
- Weights: https://huggingface.co/olanokhin/micro-qwen4-umolt. Training code, board firmware and the decision records: https://github.com/olanokhin/micro-qwen4-umolt.

Architecture card: https://tensorlupa.com/docs/model/micro-qwen4-umolt/

How it was made: https://tensorlupa.com/docs/model/how-micro-qwen4-was-made/

micro-qwen3 and micro-qwen4-UMoLT by Alex Anokhin.
