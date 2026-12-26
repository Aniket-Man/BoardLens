set -eu
node --test tests/*.test.mjs >nodes.log
export CV_CHROMIUM=${CV_CHROMIUM:-/tmp/browser/chrome}
python tests/run_server.py >http.log 2>&1 & pid=$!
trap 'kill $pid' EXIT
sleep 1
python tests/simple.py
python tests/home.py
python tests/training.py
python tests/jobs.py
python tests/rail.py
python tests/check.py
python tests/silent.py
