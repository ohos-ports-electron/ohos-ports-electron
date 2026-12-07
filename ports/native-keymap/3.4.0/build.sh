#!/usr/bin/env bash
# ports/native-keymap/3.4.0 - deterministic candidate + optional native rebuild.
# Usage: build.sh --native-dir <dir> [--baseline <tgz>] [--output <dir>] [--verify]
#        build.sh --native-url <url> [--baseline <tgz>] [--output <dir>] [--verify]
set -euo pipefail
PORT_DIR="$(cd "$(dirname "$0")" && pwd)"
python3 "$PORT_DIR/electron-oh/tools/build.py" --port "$PORT_DIR" "$@"
