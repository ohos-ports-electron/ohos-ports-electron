#!/usr/bin/env bash
set -euo pipefail
port_dir="$(cd "$(dirname "$0")" && pwd)"
: "${ELECTRON_OH_BUNDLE:?Set ELECTRON_OH_BUNDLE to the frozen build artifact directory}"
if [ "${ENABLE_ELECTRON_OH_PUBLISH:-0}" != "1" ]; then
  exec python3 "$port_dir/electron-oh/tools/release.py" verify --bundle "$ELECTRON_OH_BUNDLE"
fi
exec python3 "$port_dir/electron-oh/tools/release.py" publish --bundle "$ELECTRON_OH_BUNDLE"
