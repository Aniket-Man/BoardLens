python tests/models_server.py >auto-server.log 2>&1 & pid=$!
trap 'kill $pid' EXIT
sleep 1
CV_CHROMIUM=/tmp/browser/chrome python tests/browser.py
