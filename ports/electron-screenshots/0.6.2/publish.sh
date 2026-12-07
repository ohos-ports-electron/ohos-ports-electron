#!/bin/sh
set -eu
PORT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
: "${ELECTRON_OH_BUNDLE:?must provide frozen verified bundle}"
exec python3 "$PORT/electron-oh/tools/release.py" publish --bundle "$ELECTRON_OH_BUNDLE"
