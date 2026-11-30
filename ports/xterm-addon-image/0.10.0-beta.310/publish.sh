#!/usr/bin/env bash
set -euo pipefail
PORT_DIR="$(cd "$(dirname "$0")" && pwd)"
: "${ELECTRON_OH_BUNDLE:?Set the previously built artifact directory}"
python3 "$PORT_DIR/electron-oh/tools/release.py" publish --bundle "$ELECTRON_OH_BUNDLE"