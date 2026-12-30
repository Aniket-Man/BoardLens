import chess, chess.engine, chess.pgn, sys,json
from pathlib import Path
from chessds_dsc.encoding import move_index,index_to_move
with open('results/selfplay.pgn') as f: g=chess.pgn.read_game(f)
assert not g.errors
b=g.end().board()
assert b.is_game_over(claim_draw=True) and b.result(claim_draw=True)==g.headers['Result']
print('PGN replay',b.ply(),b.outcome(claim_draw=True))
train=set()
rows=list(map(json.loads,open('sample.jsonl')))
for r in rows:
    if r['split']=='train': train.add(r['site'])
for tag in ['before','after']:
    preds=list(map(json.loads,open('results/'+tag+'.jsonl')))
    assert not train.intersection(p['site'] for p in preds)
    print(tag,len(preds),sum(p['target']==p['top'][0] for p in preds),sum(p['target'] in p['top'] for p in preds))
    if tag=='before': ref=preds
    else: assert [(p['site'],p['target']) for p in ref]==[(p['site'],p['target']) for p in preds]
engine=chess.engine.SimpleEngine.popen_uci([sys.executable,'engine.py'],timeout=120)
try:
    for b in [chess.Board(),chess.Board('7k/P7/8/8/8/8/8/K7 w - - 0 1'),chess.Board('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'),chess.Board('7k/8/8/3pP3/8/8/8/K7 w - d6 0 2')]:
        for m in b.legal_moves: assert index_to_move(move_index(m,b.turn),b)==m
        choice=engine.play(b,chess.engine.Limit(depth=1)).move
        assert choice in b.legal_moves
        print(b.fen(),choice)
finally: engine.quit()
