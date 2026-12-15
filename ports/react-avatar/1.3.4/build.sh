#!/usr/bin/env bash
set -euo pipefail
port_dir="$(cd "$(dirname "$0")" && pwd)"
if [ "$#" -eq 0 ]; then
  set -- --output "$port_dir/build/legacy"
fi
exec python3 "$port_dir/electron-oh/tools/build.py" "$@"
