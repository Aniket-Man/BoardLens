# BoardLens Coach preview
The original coach portrait was supplied by the app owner. This implementation uses local Stockfish variations and rule-based language. No language-model download is required.

## Design references
- [Chesskit move classification](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/helpers/moveClassification.ts) inspired the review presentation around engine evaluations. BoardLens keeps its own classification thresholds.
- [Chess Mistake Coach](https://github.com/vincvloo/Chess-Mistake-Coach/blob/master/chess_mistake_coach/coaching.py) inspired short category explanations. BoardLens derives move details by replaying the actual position.
- [Blunder Tutor](https://github.com/MrLokans/chess-blunder-trainer/blob/main/blunder_tutor/trainer.py) inspired filtering recently solved positions. BoardLens uses the existing per-attempt schedule.

The coaching implementation is original JavaScript. No source files or artwork were copied from the referenced projects.

## Testing
Run node --test tests/*.test.mjs. With offline assets restored, serve app/assets on port 18148. Set CV_CHROMIUM to the browser executable and run python tests/mentor.py using Playwright. The test uses a local four-ply game and a real Stockfish worker.
