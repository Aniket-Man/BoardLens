# AHC 315M preview
Opt-in human policy engine in Play offline, guided saved-game review and overlay engine/hint menu. Stockfish remains the tactical reference. AHC predicts probable legal human moves at Lichess blitz rating context; no Elo claim. History is newest-first and mover-oriented. If imported positions lack prior history, the missing positions repeat the earliest known board.

The GitHub workflow reconstructs the exact pilot weights from verified upstream checkpoint plus all 156 original delta chunks, then exports and INT8-quantizes constant matrix weights, compares legal logits against the float32 reference and only then compiles the separately installable ARM64 APK. The existing app assets and engine logic are preserved. The preview uses the existing build script's temporary test signature, not the production signing key. Model size, latency and peak memory depend on hardware; Android device verification remains necessary before merging.

License and attribution: scripts/ahc/LICENSE and app/assets/licenses/AHC-315M-Sources.txt.
