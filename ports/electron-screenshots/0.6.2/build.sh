#!/bin/sh
set -eu
PORT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec python3 "$PORT/electron-oh/tools/build.py" "$@"
