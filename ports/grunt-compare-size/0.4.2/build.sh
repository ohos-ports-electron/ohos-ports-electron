#!/bin/sh
set -eu
PORT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
has_output=0
for arg in "$@"; do
  case "$arg" in
    --output|--output=*) has_output=1 ;;
  esac
done
if [ "$has_output" -eq 0 ]; then
  set -- "$@" --output "${TMPDIR:-/tmp}/grunt-compare-size-candidate-$$"
fi
exec python3 "$PORT_DIR/electron-oh/tools/build.py" --port "$PORT_DIR" "$@"
