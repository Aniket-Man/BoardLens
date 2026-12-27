#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/out/llama-source"
mkdir -p "$root" out/lib/arm64-v8a
curl --retry 3 --fail --location https://codeload.github.com/ggml-org/llama.cpp/tar.gz/a7a98e0fffed794396b3fbad4dcdbbc184963645 -o out/llama.tar.gz
echo '4d78e6aa4a9124b58dff994416525294fbab2990fe905a640d4cbd26bf563a31  out/llama.tar.gz' | sha256sum -c -
tar xzf out/llama.tar.gz -C "$root" --strip-components=1
cmake -S native -B out/coach-build -G Ninja -DLLAMA_ROOT="$root" \
 -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK_HOME/build/cmake/android.toolchain.cmake" \
 -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static \
 -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON -DGGML_CPU_ARM_ARCH=armv8-a \
 -DCMAKE_BUILD_TYPE=Release -DCMAKE_SHARED_LINKER_FLAGS="-Wl,-z,max-page-size=16384"
cmake --build out/coach-build --target boardcoach -j 3
so=out/lib/arm64-v8a/libboardcoach.so
cp out/coach-build/libboardcoach.so "$so"
"$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip" "$so"
readelf -Ws "$so" | grep 'Java_com_chessvision_mobile_LocalCoach_generateNative'
