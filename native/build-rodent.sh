#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/out/rodent-source"
mkdir -p "$root" out/lib/arm64-v8a app/assets/rodent/personalities app/assets/licenses
curl -fL --retry 3 https://codeload.github.com/nescitus/rodent-iv/tar.gz/5760f4752a84172ffc20fa28f542bdf86f77dcec -o out/rodent.tar.gz
tar xzf out/rodent.tar.gz -C "$root" --strip-components=1
patch -d "$root" -p1 < native/rodent-literal-path.patch
# GPL corresponding source, with the Android-safe literal path patch applied.
tar czf out/rodent-patched-source.tar.gz -C "$root" .
cp "$root"/personalities/{basic.ini,default.txt,dynamic.txt,defender.txt} app/assets/rodent/personalities/
cp "$root/LICENSE" app/assets/licenses/Rodent-IV-GPL-3.0.txt
# Keep Linux-style private-home handling; Android NDK defines __ANDROID__, not ANDROID.
flags=(-std=c++14 -w -DNDEBUG -O3 -fno-rtti -pthread -UANDROID)
g++ "${flags[@]}" "$root"/sources/src/*.cpp -o out/rodent-linux
"${ANDROID_NDK_HOME}/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android29-clang++" "${flags[@]}" -fPIE -pie -static-libstdc++ -Wl,-z,max-page-size=16384 "$root"/sources/src/*.cpp -o out/lib/arm64-v8a/librodent.so
readelf -h out/lib/arm64-v8a/librodent.so | grep AArch64
