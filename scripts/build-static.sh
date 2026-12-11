#!/usr/bin/env bash
# Baut die Browser-Version nach ./out (für GitHub Pages: MP_BASE_PATH=/<repo-name>).
# Next.js schreibt dabei auch nach .next – ein vorhandener Server-Build wird vorher gesichert und danach wiederhergestellt.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/sqljs
cp node_modules/sql.js/dist/sql-wasm-browser.wasm public/sqljs/sql-wasm.wasm
rm -rf out .next-static .next-server-backup
if [ -d .next ]; then mv .next .next-server-backup; fi
restore() {
  rm -rf .next
  if [ -d .next-server-backup ]; then mv .next-server-backup .next; fi
}
trap restore EXIT
MP_STATIC=1 npx next build
mv .next-static out
touch out/.nojekyll
echo "Fertig: ./out (basePath='${MP_BASE_PATH:-}')"
