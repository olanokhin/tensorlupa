#!/bin/sh
# Публикация на Cloudflare: чистая копия web/ без служебных файлов → dist/ → wrangler deploy (wrangler.jsonc).
#   sh scripts/deploy.sh             — собрать, проверить комплект и опубликовать
#   sh scripts/deploy.sh build       — только собрать dist/ и проверить комплект, ничего не публикуется
#   WRANGLER=/путь/к/wrangler sh scripts/deploy.sh
set -e
cd "$(dirname "$0")/.."
# выкладка берёт рабочую папку, а не git: незакоммиченные правки web/ и Docs ушли бы на сайт незаметно
DIRTY=$(git status --porcelain -- web docsite/src models.json)
if [ -n "$DIRTY" ]; then
  echo "deploy: есть незакоммиченные изменения:" >&2; echo "$DIRTY" >&2
  [ "$1" = build ] || [ -n "$ALLOW_DIRTY" ] || { echo "deploy: выкладка остановлена (ALLOW_DIRTY=1, чтобы всё равно)" >&2; exit 1; }
fi
node scripts/fetch-models.mjs   # веса не из git (models.json): скачать недостающее, проверить sha256; при ошибке выкатка останавливается
rm -rf dist && mkdir dist
rsync -a --exclude '.*' --exclude '*.md' --exclude 'engine/test_*.mjs' web/ dist/
node scripts/docs-links.mjs  # ссылки Docs в студию: у каждой режим и существующий шаг (прогон на движке)
node scripts/glossary.mjs   # таблица терминов и страница-словарик Docs из web/i18n/glossary.js; при расхождениях выкатка останавливается
# Docs: /docs/… и /ru/docs/…. Каждый шаг отдельной строкой: в цепочке через && упавшая сборка Docs не останавливала
# выкладку (set -e на такие цепочки не действует), и сайт уходил без Docs. Последняя проверка — на тот же случай.
(cd docsite && ./node_modules/.bin/astro build --silent)
node scripts/pending-links.mjs docsite/dist
node scripts/sitemap-lastmod.mjs docsite/dist/sitemap-0.xml   # даты изменения страниц Docs по git
cp -R docsite/dist/. dist/
test -f dist/docs/index.html || { echo "deploy: в сборке нет Docs, выкладка остановлена" >&2; exit 1; }
node scripts/localize.mjs dist   # страницы на каждом языке (/, /studio, /ru/, /ru/studio) с текстами в HTML
node scripts/check-dist.mjs dist # комплект: страницы, Docs, движки, все веса с sha256; без него выкладка останавливается
[ "$1" = build ] && { echo "deploy: dist/ собран и проверен, ничего не опубликовано"; exit 0; }
${WRANGLER:-wrangler} deploy
node scripts/indexnow.mjs dist || true   # Bing, Yandex: новые и изменённые страницы; сбой не отменяет уже сделанную выкладку
