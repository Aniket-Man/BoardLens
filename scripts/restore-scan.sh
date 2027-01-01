#!/bin/bash
set -euo pipefail
mkdir -p app/assets/{models,licenses} third_party
fetch(){
  curl -fLsS --retry 3 "$1" -o "$2"
  echo "$3  $2" | sha256sum -c -
}
base=https://huggingface.co/PBatch23888/chesscam-mobilenetv4/resolve/524098083f28970ad440e49431d18d3458603241
fetch "$base/chesscam-mobilenetv4-320-v6-cal-int8.tflite" app/assets/models/chesscam.tflite f036c0618eaba4027c08db29703aba055d3ae37d38c009fa0f927e0b77bae72e
fetch "$base/LICENSE" app/assets/licenses/ChessCam-MIT.txt 4ae366e573d811c2b704a45b2da74c51c33f9a7217f47374601a02fe68a480a1
fetch "$base/NOTICE" app/assets/licenses/ChessCam-NOTICE.txt b9540e1b53918b8f89a883846b2eb8d7e77295a830c7f96870fad2a01c625861
fetch https://registry.npmjs.org/@scoriiu/fenshot/-/fenshot-0.1.6.tgz third_party/fenshot.tgz 86f8bd900a7b2f0b5a00b9c3cda3535a6bdba9bd140a48c0fc6aedd7b515d1b1
tar -xOzf third_party/fenshot.tgz package/model/chess-tiles-v2.onnx >app/assets/models/fenshot.onnx
tar -xOzf third_party/fenshot.tgz package/LICENSE >app/assets/licenses/Fenshot-MIT.txt
echo '883f6a8e639e6d6b6399b3fda0508ad772e3c6f9cefa2e678a13f27b9fa6248d  app/assets/models/fenshot.onnx' | sha256sum -c -
repo=https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert
fetch "$repo/litert/1.4.1/litert-1.4.1.aar" third_party/litert.aar 815ef39f7d40f579adda1c7bcb7ce090685fb286777ffd8283f33202f67da1b4
fetch "$repo/litert-api/1.4.1/litert-api-1.4.1.aar" third_party/litert-api.aar ce5f6cc1924f0b9eb0fc339e0d3a3e6c9d041b9deb5e99f800fd6a42150f1875
for name in litert litert-api; do unzip -p third_party/$name.aar classes.jar >third_party/$name.jar; done
