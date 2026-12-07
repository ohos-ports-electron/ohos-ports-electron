#!/usr/bin/env bash
set -euo pipefail
PORT="$(cd "$(dirname "$0")" && pwd)"
test "${ENABLE_ELECTRON_OH_PUBLISH:-0}" = 1 || { echo 'Publication disabled'; exit 1; }
: "${ELECTRON_OH_BUNDLE:?Missing frozen build bundle}"
exec python3 "$PORT/electron-oh/tools/release.py" publish --bundle "$ELECTRON_OH_BUNDLE"
