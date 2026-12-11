#!/usr/bin/env bash
# Baut die Browser-Version nach ./out (für GitHub Pages: MP_BASE_PATH=/<repo-name>).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/sqljs
cp node_modules/sql.js/dist/sql-wasm-browser.wasm public/sqljs/sql-wasm.wasm
rm -rf out
MP_STATIC=1 npx next build
touch out/.nojekyll
echo "Fertig: ./out (basePath='${MP_BASE_PATH:-}')"
