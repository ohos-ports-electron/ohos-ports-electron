#!/bin/bash
set -euo pipefail
src_dir="$(cd "$(dirname "$0")" && pwd)"
: "${DEVECO_SDK_HOME:?SDK required}"
ndk="$DEVECO_SDK_HOME/default/openharmony/native"
"$ndk/llvm/bin/aarch64-unknown-linux-ohos-clang" --sysroot="$ndk/sysroot" -shared -fPIC -O2 -DNAPI_VERSION=8 -DNODE_GYP_MODULE_NAME=electron_oh_child_reaper -I"$src_dir/headers" "$src_dir/child-reaper.c" -Wl,-soname,libelectron_oh_child_reaper.so -ldl -o "${1:?Output helper path required}"
