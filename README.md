# BoardLens 0.8.0

Android 10+ • ARM64 • Offline practice and game review

## Record a game
Tap **Record game** and allow floating controls. Share your entire screen, then open a chessboard. Avoid showing private information while sharing. Only recognized moves are saved. Verify the moves in Games, especially after a board change.

- Tap the turn to correct it. **Find** helps locate a missing board.
- **Hint** asks which engine to use the first time. Selecting one shows a temporary hint immediately. Hints start off each session.
- **Menu** lets you pause, locate the board, change settings or stop recording. Pause keeps screen sharing active.
- **Hide** folds the controls into a knight. Tap it to restore.
- Choose **Menu → Stop recording → Save and stop** to finish. You can also stop from Home.

Custom layouts are preserved. Choose **Settings → Reset** to restore the four defaults.

## Review a game
Choose **Games**, open a game, select your colour and tap **Analyse game**. Stay on the review page while it runs. Resume an interrupted review by reopening it. **Next mistake** moves between your inaccuracies and mistakes. Accuracy and move labels are estimates. **Puzzles** uses verified opportunities from games recorded from the standard starting position.

## Practice
Choose **Play offline** to play on the built-in board. **Opponent, clock and hints** contains engine options. Auto Play only works inside this practice board.

## Development
## How it works
LiveOverlayService captures screen frames with MediaProjection, maps model coordinates to the full screen, and draws labeled arrows on a separate touch-through window. LiveBoard uses chessimg2pos locator and piece models. live.html and live.mjs implement the floating panel with the desktop palette and responsive layout. tracker.mjs and chess.js reconstruct legal history. OfflineRuntime provides local WebView resources and the Java ONNX policy bridge. BoardLens 0.2's Lc0 models were replaced by the existing ChessVision policy exports.

- Most Likely Human uses the top legal Maia-3 23M move. No Stockfish veto.
- Stockfish uses single-threaded Stockfish 19 Lite WASM. The continuous overlay searches unrestricted by Elo with a 750 ms / depth 20 default. Offline practice can limit strength.
- Maia + Stockfish searches the top four Maia moves.
- Mix Move checks up to four candidates with rating-sensitive score limits, falling back in critical positions. Mobile uses separate root searches and a different deterministic roll, so selections can differ from desktop.
- Human Mistakes uses Scratch v2 without a strength veto. Ratings are inputs rather than guaranteed playing strength.
- Overlay scores show Stockfish's reference in pawns from White's perspective. Green indicates SF, blue Maia, purple Scratch, gold agreement or a separate selected move.

Practice Auto Play opens the built-in board with the chosen mode, side and Elo. It never injects taps into other apps. The offline board supports clocks, adaptive ratings, auto-queen, quick practice, PGN/FEN, undo and board flip. The quick setting bypasses the simulated thinking delay. Default simulated delays can exceed 40 seconds. Use the practice panel to start. Windows hotkeys, external engine executables, desktop focus and click verification, and Windows logging are not ported.

## Build
Restore the models from the release APK with `bash restore-models.sh BoardLens-0.8.0.apk`. The ARM64 runtime is included. Use JDK 17, Linux zip/unzip, Android SDK platform 35 and build-tools 35.0.0. Set ANDROID_SDK_ROOT and run bash build.sh. The default creates a local test key. A replacement signature needs a fresh install. No signing key is included here. Model checksums are in model-checksums.txt. Original licences are in app/assets/licenses. Stockfish.js source https://github.com/nmrugg/stockfish.js and board models https://github.com/mdicio/chessimg2pos/releases/tag/v0.2.0 .

## Verification
Run node --test tests/*.test.mjs. For integration tests get the desktop onnxruntime-1.22.0.jar from Maven Central as third_party/ort-desktop.jar, compile tests/JavaHarness.java and app/java/com/chessvision/mobile/Policy.java with that jar on the classpath into test-classes, then launch python tests/models_server.py. Run node tests/engines.mjs and CV_CHROMIUM=/path/to/chromium python tests/browser.py with Python Playwright. For the overlay fixture run tests/run_server.py on port 18140 with tests/check.py. Tests exercise software logic and simulated inputs only. Quick practice was enabled in the browser autoplay test because realistic move timing can exceed the test deadline.
