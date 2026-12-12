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
  engine/cli "$MODEL" | tail -1
  T=$(mktemp)
  for o in "play luxury shiny:1" "swim octopus funny:2" "moon:1"; do
    w=${o%:*}; seed=${o##*:}
    engine/cli "$MODEL" --dump "$w" "$seed" "$T" > /dev/null
    printf '[%s, %s] ' "$w" "$seed"; node web/engine/test_replay.mjs "$MODEL" "$w" "$T" || FAIL=1
  done
  rm -f "$T"
  MODEL4=${MODEL4:-web/micro-qwen4-umolt-8bit-cc3aaea0.mq4w}
  if [ -f "$MODEL4" ]; then
    engine/cli4 "$MODEL4" | tail -1 | grep -q OK || FAIL=1
    T=$(mktemp)
    for o in "dog ball:1:1" "luxury shiny play:0:2" "box:8:3"; do
      w=${o%%:*}; r=${o#*:}; f=${r%%:*}; seed=${r#*:}
      engine/cli4 "$MODEL4" --dump "$w" "$f" "$seed" "$T"
      printf '[qwen4 %s, %s, %s] ' "$w" "$f" "$seed"; node web/engine/test_replay4.mjs "$MODEL4" "$w" "$f" "$T" || FAIL=1
    done
    rm -f "$T"
  else echo "нет $MODEL4: проверка micro-qwen4 пропущена"; fi
  [ -z "$FAIL" ] || { echo "проверка не прошла"; exit 1; }
fi
