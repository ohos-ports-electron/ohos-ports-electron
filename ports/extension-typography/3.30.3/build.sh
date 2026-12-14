#!/usr/bin/env bash
set -euo pipefail
PORT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ "$*" != *"--output"* ]]; then
  OUT="$(mktemp -d)"
  trap 'rm -rf "$OUT"' EXIT
  python3 "$PORT_DIR/electron-oh/tools/build.py" --port "$PORT_DIR" --output "$OUT" "$@"
else
  python3 "$PORT_DIR/electron-oh/tools/build.py" --port "$PORT_DIR" "$@"
fi
