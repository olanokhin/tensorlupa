#!/bin/sh
# Сборка движка визуализации: WebAssembly для браузера + нативная программа проверки, затем проверки.
#   sh build.sh            — собрать
#   sh build.sh check      — собрать и проверить (нужен node)
set -e
cd "$(dirname "$0")"
MODEL=web/model.bin
SRC="engine/viz.c engine/microqwen.c"
FUNCS=$(grep -oE "^[a-z].* \*?(viz_[a-z_]+)\(" engine/viz.h | grep -oE "viz_[a-z_]+" | sed "s/.*/'_&'/" | paste -sd, -)

emcc -O2 -std=c11 -DMQ_TRACE $SRC -o web/engine/mqviz.js \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s EXPORT_NAME=createMQViz -s ALLOW_MEMORY_GROWTH=1 -s ENVIRONMENT=web,node \
  -s "EXPORTED_FUNCTIONS=[$FUNCS,'_malloc','_free']" \
  -s "EXPORTED_RUNTIME_METHODS=['cwrap','HEAPU8','HEAP32','HEAPF32','UTF8ToString']"
cc -O2 -ffp-contract=off -Wall -Wextra -std=c11 -DMQ_TRACE -o engine/cli engine/cli.c $SRC -lm
echo "собрано: web/engine/mqviz.{js,wasm}, engine/cli"

# micro-qwen4: свой модуль (engine/viz4.c + C-движок micro-qwen4 mq4.c; декодирование — microqwen.c)
SRC4="engine/viz4.c engine/mq4.c engine/mq4_image.c engine/microqwen.c"
FUNCS4=$(grep -oE "^[a-z].* \*?(viz_[a-z_0-9]+)\(" engine/viz4.h | grep -oE "viz_[a-z_0-9]+" | sed "s/.*/'_&'/" | paste -sd, -)
emcc -O2 -std=c11 -DMQ_TRACE $SRC4 -o web/engine/mq4viz.js \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s EXPORT_NAME=createMQ4Viz -s ALLOW_MEMORY_GROWTH=1 -s ENVIRONMENT=web,node \
  -s "EXPORTED_FUNCTIONS=[$FUNCS4,'_malloc','_free']" \
  -s "EXPORTED_RUNTIME_METHODS=['cwrap','HEAPU8','HEAP32','HEAPF32','UTF8ToString']"
cc -O2 -ffp-contract=off -Wall -Wextra -std=c11 -DMQ_TRACE -o engine/cli4 engine/cli4.c $SRC4 -lm
echo "собрано: web/engine/mq4viz.{js,wasm}, engine/cli4"

if [ "$1" = check ]; then
  # micro-qwen3: both published versions, 4-bit (old links) and 8-bit (the studio default)
  for M in "$MODEL" web/model-8bit.bin; do
    echo "== $M"
    engine/cli "$M" | tail -1
    T=$(mktemp)
    for o in "play luxury shiny:1" "swim octopus funny:2" "moon:1"; do
      w=${o%:*}; seed=${o##*:}
      engine/cli "$M" --dump "$w" "$seed" "$T" > /dev/null
      printf '[%s, %s] ' "$w" "$seed"; node web/engine/test_replay.mjs "$M" "$w" "$T" || FAIL=1
    done
    rm -f "$T"
  done
  MODEL4=${MODEL4:-web/$(node -e "console.log(require('./models.json').models[0].file)")}
  echo "== $MODEL4"
  if [ -f "$MODEL4" ]; then
    engine/cli4 "$MODEL4" | tail -1 | grep -q OK || FAIL=1
    T=$(mktemp)
    for o in "dog ball:1:1" "luxury shiny play:0:2" "box:8:3"; do
      w=${o%%:*}; r=${o#*:}; f=${r%%:*}; seed=${r#*:}
      engine/cli4 "$MODEL4" --dump "$w" "$f" "$seed" "$T"
      printf '[qwen4 %s, %s, %s] ' "$w" "$f" "$seed"; node web/engine/test_replay4.mjs "$MODEL4" "$w" "$f" "$T" || FAIL=1
    done
    for o in "Once upon a time, a little fox:4" "Tom and Sue went to the park.:7"; do
      p=${o%:*}; seed=${o##*:}
      engine/cli4 "$MODEL4" --complete "$p" "$seed" "$T"
      printf '[qwen4 completion %s, %s] ' "$p" "$seed"; node web/engine/test_replay4.mjs "$MODEL4" "$p" C "$T" || FAIL=1
    done
    rm -f "$T"
    # the numbers of the Memory, Experts and Loop tabs against the engine (web/engine/test_views4.mjs)
    V=$(node web/engine/test_views4.mjs "$MODEL4" web/model4-experts.json) || { echo "$V"; FAIL=1; }
    echo "[qwen4 views] $(echo "$V" | tail -1)"
  else echo "нет $MODEL4 (node scripts/fetch-models.mjs): micro-qwen4 не проверена" >&2; FAIL=1; fi
  [ -z "$FAIL" ] || { echo "проверка не прошла"; exit 1; }
fi
