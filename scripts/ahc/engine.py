"""UCI default, interactive terminal via --play, automatic game via --match."""
import sys,random,time
from pathlib import Path
import torch,chess,chess.pgn
from chessds_dsc import DSC
from chessds_dsc import uci
torch.set_num_threads(1)
def game(auto):
    net=DSC.load(checkpoint_path='pilot.safetensors',device='cpu')
    board=chess.Board()
    rng=random.Random(42)
    start=time.monotonic()
    while not board.is_game_over(claim_draw=True):
        if auto or not board.turn:
            pred=net.predict(board,white_elo=1750,black_elo=1750,rating_system='lichess',time_control='blitz')
            assert set(pred.moves)=={m.uci() for m in board.legal_moves}
            move=board.parse_uci(rng.choices(list(pred.moves),weights=list(pred.moves.values()))[0])
            print(board.fullmove_number,board.san(move),flush=True)
        else:
            print(board)
            s=input('White (SAN or UCI, hint, undo, quit)> ').strip()
            if s=='quit': return
            if s=='undo':
                if len(board.move_stack)>=2: board.pop(); board.pop()
                continue
            if s=='hint':
                print(list(net.predict(board,white_elo=1750,black_elo=1750,rating_system='lichess',time_control='blitz').moves.items())[:3])
                continue
            try: move=board.parse_san(s)
            except ValueError: continue
            if move not in board.legal_moves: continue
        board.push(move)
    g=chess.pgn.Game.from_board(board)
    g.headers.update(Event='AHC pilot local game',White='AHC' if auto else 'Player',Black='AHC',Result=board.result(claim_draw=True))
    print(board,board.outcome(claim_draw=True),board.ply(),time.monotonic()-start)
    Path('results/selfplay.pgn' if auto else 'results/player.pgn').write_text(str(g)+'\n')
if __name__=='__main__':
    if '--match' in sys.argv or '--play' in sys.argv: game('--match' in sys.argv)
    else: uci.main(['--checkpoint','pilot.safetensors','--elo','1750','--rating-system','lichess','--time-control','blitz',*sys.argv[1:]])
