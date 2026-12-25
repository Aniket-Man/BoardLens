# BoardLens 0.7.0 • Side Rail

Games stores recognized sequences in IndexedDB. Choose your side and tap Analyse moves. Keep the review open. Reopen and tap Analyse moves to resume saved progress. Training uses stable first moves from mistakes in games starting from the standard position. Evaluation, classification, accuracy and opening matches are estimates. PGN allows editing a copy. Screen capture can miss moves. Check games before training.
Android ARM64 test update. Uses the same package as 0.6.0. For game review and permitted offline practice. Start screen sharing with Entire screen, keep private content out of view and end sharing with Controls → × → Stop overlay.

The side rail starts in tracking only on every session, even after upgrading. No recommendation or background engine request is made by the overlay until assistance is selected. Drag the rail to move it and release to snap. Choose Customize rail on Home or Appearance in Controls to arrange three to seven shortcuts. Controls remains available. Adjust orientation, size, labels and docking there. The default five controls are listed below.

1. W, B or ? corrects the current side to move.
2. Off opens confirmation for temporary hints. Select Enable, then tap Hint. Tap Hide or wait 1, 2, 3, 5 or 10 seconds. The arrow clears on a detected position change. Tap Auto to end continuous analysis.
3. Pause or resume. Pausing does not end screen sharing.
4. ••• opens Controls. The back chevron returns to the rail. Use Tracking for on-demand hints, tracking only or continuous analysis. Hint settings control Stockfish, Maia, Compare both or Agreement only, independently of the five profile options for continuous analysis. Green = Stockfish, blue = Maia. Both engines must select the same legal move including promotion for gold BOTH. If they differ, Agreement only shows a notice without drawing a move. A failed engine cannot count as agreement.
5. Minus minimizes to the knight. Tap it once to restore the rail.

Controls also provide board selection, history, practice, PGN, FEN, side filters and Elo. Scroll for More settings, clock clues, edge mode, display settings and analysis budgets. Some underlying boards may leave too little space to avoid overlap. Device screen sharing, capture alignment, permission flows, touch handling and performance still require physical Android testing.

History shows current and previous saved records, copy, export to Downloads and review. Review pauses capture analysis and computes an approximate accuracy per side from the mean of 100 × exp(−centipawn loss / 150). Mate or missing scores are excluded. Loss of 100 cp marks a mistake and 200 a blunder. This estimate is engine-budget dependent. Verified positions are stored locally in WebView storage. A restored record must match the captured position. A new partial session may replace a previous one, so export games you want to keep. No screenshot archive.

Clock clues are optional. In More settings select each clock in turn and tap its digits. Two changes of one clock plus a compatible highlighted destination can seed a partial game. Recalibrate on rotation or app changes. The app does not OCR a visible move list. Import PGN for exact history. Legal matching uses up to two plies and a bounded selective third, plus rewind, checks and resynchronization on the next legal move. Ambiguous or missed moves cannot always be recovered. One manual turn confirmation retains the current game if the side matches. Unknown history omits castling and en passant unless set or recovered. Recognition retries a slightly tighter crop on low confidence and checks two samples before switching positions. The inference loop can reuse the latest image when Android does not supply another frame. These checks cannot guarantee correct moves on every theme.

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
Restore the models from the release APK with `bash restore-models.sh BoardLens-0.7.0.apk`. The ARM64 runtime is included. Use JDK 17, Linux zip/unzip, Android SDK platform 35 and build-tools 35.0.0. Set ANDROID_SDK_ROOT and run bash build.sh. The default creates a local test key. A replacement signature needs a fresh install. No signing key is included here. Model checksums are in model-checksums.txt. Original licences are in app/assets/licenses. Stockfish.js source https://github.com/nmrugg/stockfish.js and board models https://github.com/mdicio/chessimg2pos/releases/tag/v0.2.0 .

## Verification
Run node --test tests/*.test.mjs. For integration tests get the desktop onnxruntime-1.22.0.jar from Maven Central as third_party/ort-desktop.jar, compile tests/JavaHarness.java and app/java/com/chessvision/mobile/Policy.java with that jar on the classpath into test-classes, then launch python tests/models_server.py. Run node tests/engines.mjs and CV_CHROMIUM=/path/to/chromium python tests/browser.py with Python Playwright. For the overlay fixture run tests/run_server.py on port 18140 with tests/check.py. Tests exercise software logic and simulated inputs only. Quick practice was enabled in the browser autoplay test because realistic move timing can exceed the test deadline.
