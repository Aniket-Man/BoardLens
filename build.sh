#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -s third_party/litert.jar || ! -s app/assets/models/chesscam.tflite || ! -s app/assets/models/fenshot.onnx ]]; then bash scripts/restore-scan.sh; fi
cat third_party/ort.aar.part-* > third_party/ort.aar
echo "04a4617a9c797cf49225595e45b5546081cb34c86ac817581141577d3b7dbfe2  third_party/ort.aar" | sha256sum -c -
test -s app/assets/packs/index.json || { echo 'Run python3 scripts/restore-packs.py BoardLens-0.9.0.apk'; exit 1; }
if [[ "${RODENT_PREBUILT:-0}" != 1 ]]; then bash native/build-rodent.sh; fi
test -s out/lib/arm64-v8a/librodent.so
if [[ -f native/build-android.sh ]]; then bash native/build-android.sh; fi
SDK="${ANDROID_SDK_ROOT:-$(realpath ../android-sdk)}"
BT="$SDK/build-tools/35.0.0"; API="$SDK/platforms/android-35/android.jar"
out="$(pwd)/out"; tp="$(pwd)/third_party"; mkdir -p "$out/classes" "$out/dex"
"$BT/aapt2" compile --dir app/res -o "$out/resources.zip"
"$BT/aapt2" link -o "$out/raw.apk" -I "$API" --manifest app/AndroidManifest.xml -A app/assets "$out/resources.zip"
"${JAVAC:-javac}" --release 17 -proc:none -classpath "$API:$tp/ort-classes.jar:$tp/litert.jar:$tp/litert-api.jar" -d "$out/classes" $(find app/java -name '*.java')
(cd "$out/classes"; zip -qr "$out/app-classes.jar" .)
"$BT/d8" --release --min-api 29 --lib "$API" --output "$out/dex" "$out/app-classes.jar" "$tp/ort-classes.jar" "$tp/litert.jar" "$tp/litert-api.jar"
(cd "$out/dex"; zip -q -0 "$out/raw.apk" classes*.dex)
mkdir -p "$out/lib/arm64-v8a" "$out/lib/x86_64"
for abi in arm64-v8a; do
 unzip -p "$tp/litert.aar" "jni/$abi/libtensorflowlite_jni.so" > "$out/lib/$abi/libtensorflowlite_jni.so"
 for l in libonnxruntime.so libonnxruntime4j_jni.so; do
  unzip -p "$tp/ort.aar" "jni/$abi/$l" > "$out/lib/$abi/$l"
 done
done
(cd "$out"; zip -qr -0 raw.apk lib)
"$BT/zipalign" -f -P 16 4 "$out/raw.apk" "$out/aligned.apk"
signer="${CV_SIGNER:-$(pwd)/private-test-signing.jks}"
if [[ ! -s $signer ]]; then
 keytool -genkeypair -keystore "$signer" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=ChessVision Android Test,O=ChessVision,C=IN" >/dev/null
 chmod 600 "$signer"
fi
"$BT/apksigner" sign --ks "$signer" --ks-pass pass:android --out "$out/BoardLens-0.9.3.apk" "$out/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$out/BoardLens-0.9.3.apk" > "$out/signature.txt"
"$BT/zipalign" -c -P 16 4 "$out/BoardLens-0.9.3.apk"
"$BT/aapt" dump badging "$out/BoardLens-0.9.3.apk" > "$out/manifest.txt"
ls -lh "$out/BoardLens-0.9.3.apk"
