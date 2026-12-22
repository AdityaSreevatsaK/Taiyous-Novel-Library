#!/usr/bin/env bash
set -euo pipefail
# Do not run npm install against the application lockfile/tree: the browser
# harness is not a production dependency and must not re-resolve Babel.
tools_dir="$(mktemp -d "${RUNNER_TEMP:-/tmp}/taiyou-browser-tools.XXXXXX")"
printf '%s\n' '{"name":"taiyou-browser-tools","private":true}' > "$tools_dir/package.json"
npm install --prefix "$tools_dir" --no-audit --no-fund --save-exact playwright@1.66.0 wrangler@4.170.0 electron-to-chromium@1.5.485
mkdir -p node_modules/.bin
for entry in playwright wrangler; do
  test ! -e "node_modules/$entry"
  test ! -e "node_modules/.bin/$entry"
  ln -s "$tools_dir/node_modules/$entry" "node_modules/$entry"
  ln -s "$tools_dir/node_modules/.bin/$entry" "node_modules/.bin/$entry"
done
# Verify both tool entry points resolve without altering application packages.
node --input-type=module -e "import { chromium } from 'playwright'; if (!chromium) process.exit(1)"
node_modules/.bin/wrangler --version
git diff --exit-code -- package.json package-lock.json
