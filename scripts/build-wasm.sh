#!/usr/bin/env bash
# Build the C++23 engine core to WebAssembly with wasi-sdk (clang++, wasm32-wasip1).
# Usage: WASI_SDK_PATH=/path/to/wasi-sdk npm run build:wasm
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WASI_SDK_PATH="${WASI_SDK_PATH:-/opt/wasi-sdk}"
CXX="$WASI_SDK_PATH/bin/clang++"
SYSROOT="$WASI_SDK_PATH/share/wasi-sysroot"

if [ ! -x "$CXX" ]; then
  echo "wasi-sdk clang++ not found at $CXX" >&2
  echo "Install wasi-sdk 35 and set WASI_SDK_PATH, or rely on the committed src/wasm/php_engine.wasm." >&2
  exit 1
fi

mkdir -p "$ROOT/src/wasm"
"$CXX" \
  --target=wasm32-wasip1 \
  --sysroot="$SYSROOT" \
  -std=c++23 -O2 -fno-exceptions -fno-rtti \
  -mexec-model=reactor \
  -Wl,--export=engine_analyze -Wl,--export=malloc -Wl,--export=free \
  -Wl,--export-memory -Wl,--initial-memory=16777216 -Wl,--max-memory=134217728 \
  -Wl,--strip-all \
  -o "$ROOT/src/wasm/php_engine.wasm" \
  "$ROOT/native/php_engine.cpp"

echo "Built $ROOT/src/wasm/php_engine.wasm"
ls -la "$ROOT/src/wasm/php_engine.wasm"
