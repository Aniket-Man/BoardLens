set -eu
cd "$(dirname "$0")"
unzip -o "${1:-BoardLens-0.6.0.apk}" 'assets/models/*.onnx' -d app
sha256sum -c model-checksums.txt
