#!/usr/bin/env bash
set -euo pipefail
port_dir="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$port_dir/electron-oh/tools/build.py" "$@"
