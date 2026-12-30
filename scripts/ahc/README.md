# AI Human Chess • DSC-315M CPU pilot

A local Python UCI chess engine and reproducible experiment for human-move prediction. The included patch contains the actual pilot update. This is a limited research build with no Android binary or GUI.

## Quick start
Use Python 3.12, curl, and a fresh virtual environment on a laptop. Run commands inside the extracted directory. Allow about 3 GB for both weight files plus Python dependencies. PyTorch CPU builds work. On Linux, installing torch first from https://download.pytorch.org/whl/cpu can reduce the download.

    python -m pip install -r requirements.txt
    python patch.py
    python engine.py --play

Setup downloads the original 1.26 GB ChessDS v1 checkpoint, checks the SHA-256 and reconstructs the compact pilot from 4-bit updates, then verifies its SHA-256. Keep pilot.safetensors and pilot.json together. Play offline as White with e4, Nf3 or e2e4. Commands include hint, undo and quit. The engine samples moves from the model at 1750 Lichess blitz context. This setting has no measured playing Elo.

For a UCI GUI, set Python as the executable and engine.py as its argument with the extracted folder as working directory. Pass --temperature 0 for the highest probability move. The engine predicts human choices without tactical search. To generate a local game or run the checks:

    python engine.py --match
    python check.py

The match uses seed 42. Sampling and floating point differences across machines can change the game. These commands replace local game outputs. Results shipped in results/ come from the pilot. Keep an untouched copy before retraining.

## Experiment
Run the following only to repeat the training experiment. The included sample is sufficient. Training regenerates full precision updates and overwrites pilot weights and result files. Use a new copy of this directory for each run.

    python train.py --train 256 --test 128 --batch 16

The Python trainer uses SGD with global norm clipping at 10, learning rate 0.0001, legal move cross-entropy and 0.1 times mover-relative game outcome cross-entropy. It uses the original two heads and all layers. No Stockfish or brilliant-move labels were used. The outcomes are targets only. No model can recover private thoughts from games.

Sample source https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst (Lichess CC0). Optionally regenerate sample.jsonl with python data.py games.zst after downloading the archive under that name. One decision per distinct move sequence after ten plies, excluding forced moves, short games, abnormal terminations, identified bots and malformed records. Hash-based partition by whole game. Only history before the target, ratings and context are encoded. Test set is separate from pilot training, with possible player and position overlap. Historical games and time classifications may differ from modern play. The sampler takes the first qualifying games and is capped for this experiment. The test does not establish general performance or playing strength. Lower negative log likelihood is better.

## Attribution
Based on ChessDS DSC-315M v1 by Albert W. Hamood (ChessDS), https://huggingface.co/ChessDS/DSC-315M, weights licensed CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Changes include an additional supervised training pass on the pilot sample, distributed as a blockwise quantized delta under CC BY 4.0. No endorsement implied. Original code in chessds_dsc/ from https://github.com/ChessDS/chessds-dsc, see UPSTREAM.md. Code including the new wrappers and trainer is GPL-3.0-or-later, see LICENSE.

## Compact distribution
Only the difference from ChessDS v1 is compressed, in 64-value blocks with a float32 scale and signed quantization levels from -7 through 7. Inference uses the restored float32 model. Keep the bundled pilot.json, since it contains the model configuration. Run python retest.py after setup to score this reconstructed model. results/summary.json records before (upstream), after (original pilot) and compressed (distributed model). results/uncompressed.pgn records the original self-play game. results/selfplay.pgn records the compact build. One game checks execution, not a strength rating. The small changes measured here do not establish an improvement beyond the sample.

To create a new delta after retraining, copy your full pilot.safetensors into exact/ first, then use python patch.py --pack followed by python patch.py --init to regenerate the compact weights and checksum. This overwrites the existing update file. Use safetensors 0.8.0 for consistent serialization.
