"""Prepare one repeatable decision per game. No future moves in the inputs."""
import chess, chess.pgn, zstandard, hashlib, json, sys
from collections import Counter
from pathlib import Path

def samples(paths):
    for path in paths:
        with zstandard.open(path,'rt') as f:
            while (g:=chess.pgn.read_game(f)) is not None:
                h=g.headers
                tc=h['Event'].lower().split()
                kind=next((k for k in ('bullet','blitz','rapid','classical') if k in tc),None)
                if (not kind or 'rated' not in tc or g.errors or h.get('Termination')!='Normal'
                    or any(h.get(c+'Title')=='BOT' for c in ('White','Black'))
                    or h['Result'] not in ('1-0','0-1','1/2-1/2')): continue
                try: ratings=[int(h[c+'Elo']) for c in ('White','Black')]
                except (KeyError,ValueError): continue
                moves=list(g.mainline_moves())
                if len(moves)<18: continue
                key=hashlib.sha256(' '.join(m.uci() for m in moves).encode()).hexdigest()
                ply=10+int(key[8:16],16)%(len(moves)-10)
                b=g.board()
                for move in moves[:ply]: b.push(move)
                if b.legal_moves.count()<2: continue
                wdl={'1-0':2,'0-1':0,'1/2-1/2':1}[h['Result']]
                yield dict(key=key,site=h['Site'],moves=[m.uci() for m in moves[:ply]],target=moves[ply].uci(),
                    ratings=ratings,tc=kind,wdl=wdl if b.turn else 2-wdl,
                    split='test' if int(key[:8],16)%4==0 else 'train')
if __name__=='__main__':
    counts=Counter()
    seen=set()
    with open('sample.jsonl','w') as out:
        for row in samples(sys.argv[1:]):
            if row['key'] in seen: continue
            seen.add(row['key'])
            print(json.dumps(row),file=out)
            counts[row['split']]+=1
            if min(counts['train']//768,counts['test']//256): break
    print(counts)
