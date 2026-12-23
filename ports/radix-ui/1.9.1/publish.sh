#!/usr/bin/env bash
set -euo pipefail
port_dir="$(cd "$(dirname "$0")" && pwd)"
: "${ENABLE_ELECTRON_OH_PUBLISH:?Publication disabled; trusted release CI must explicitly enable it}"
: "${ELECTRON_OH_BUNDLE:?Frozen build artifact is required}"
exec python3 "$port_dir/electron-oh/tools/release.py" publish --bundle "$ELECTRON_OH_BUNDLE"
