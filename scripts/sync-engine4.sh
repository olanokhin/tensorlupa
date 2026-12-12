#!/bin/sh
# Refresh the micro-qwen4 engine copy from a micro-qwen4 checkout: sh scripts/sync-engine4.sh ../micro-qwen4-umolt
set -e
SRC=${1:-../micro-qwen4-umolt}
cd "$(dirname "$0")/.."
REV=$(git -C "$SRC" rev-parse --short HEAD)
DIRTY=$(git -C "$SRC" status --porcelain -- esp | head -1)
[ -z "$DIRTY" ] || REV="$REV+"
for f in mq4.c mq4.h mq4_image.c mq4_image.h; do
  { printf '// Copy of esp/%s from micro-qwen4 (commit %s), the same C engine as the ESP32-S3 firmware.\n// Update with scripts/sync-engine4.sh; do not edit here.\n' "$f" "$REV"; cat "$SRC/esp/$f"; } > "engine/$f"
done
echo "engine synced from micro-qwen4 $REV"
