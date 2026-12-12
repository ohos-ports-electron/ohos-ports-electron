#!/usr/bin/env bash
# 鸿蒙 aarch64-ohos 静态 ffmpeg 构建入口（依赖制品；不改上游源码，仅传 configure 参数）。
# 用法：DEVECO_SDK_HOME=/Applications/DevEco-Studio.app/Contents/sdk ./build-ohos-ffmpeg.sh [jobs] [out_dir] [dist_dir]
# 产物：<dist_dir>/bin/ffmpeg（aarch64-ohos 静态 ELF，已自签）
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
DEP_ROOT="$(cd "$SRC/../.." && pwd)"
JOBS="${1:-8}"
OUT="${2:-$DEP_ROOT/build-ohos}"
DIST="${3:-$DEP_ROOT/dist}"

: "${DEVECO_SDK_HOME:?需要 DEVECO_SDK_HOME 指向 DevEco SDK}"
NDK="$DEVECO_SDK_HOME/default/openharmony/native"
CC="$NDK/llvm/bin/aarch64-unknown-linux-ohos-clang"
CXX="$NDK/llvm/bin/aarch64-unknown-linux-ohos-clang++"
SYSROOT="$NDK/sysroot"

rm -rf "$OUT"
mkdir -p "$OUT" "$DIST/bin"
cd "$OUT"

"$SRC/configure" \
  --prefix="$OUT/install" \
  --target-os=linux \
  --arch=aarch64 \
  --cpu=armv8-a \
  --enable-cross-compile \
  --cc="$CC" \
  --cxx="$CXX" \
  --ar="$NDK/llvm/bin/llvm-ar" \
  --ranlib="$NDK/llvm/bin/llvm-ranlib" \
  --nm="$NDK/llvm/bin/llvm-nm" \
  --strip="$NDK/llvm/bin/llvm-strip" \
  --sysroot="$SYSROOT" \
  --disable-shared \
  --enable-static \
  --disable-autodetect \
  --disable-doc \
  --disable-debug \
  --disable-iconv \
  --extra-cflags="-O2 -fPIC" \
  --extra-ldflags="-static" \
  2>&1 | tee "$DEP_ROOT/configure.log"

make -j"$JOBS" 2>&1 | tee "$DEP_ROOT/make.log"

"$NDK/llvm/bin/llvm-strip" --strip-all ffmpeg

JAVA="${JAVA_HOME:-$DEVECO_SDK_HOME/../jbr/Contents/Home}/bin/java"
[ -x "$JAVA" ] || JAVA="/Applications/DevEco-Studio.app/Contents/jbr/Contents/Home/bin/java"
JAR="$DEVECO_SDK_HOME/default/openharmony/toolchains/lib/binary-sign-tool.jar"
"$JAVA" -jar "$JAR" sign -inFile ffmpeg -outFile "$DIST/bin/ffmpeg" -selfSign 1
chmod 755 "$DIST/bin/ffmpeg"
"$NDK/llvm/bin/llvm-readelf" -h -d -S "$DIST/bin/ffmpeg" > "$DIST/bin/ffmpeg.readelf.txt"
echo "built: $DIST/bin/ffmpeg"
