"""Export the pinned official Chessformer v0 checkpoint, sharing the board across legal branches."""
import json, sys
from pathlib import Path
import torch
from torch import nn
import chess
import numpy as np
import onnxruntime as ort
from onnxruntime.quantization import quantize_dynamic, QuantType
from chessformer.model import ChessformerModel, unwrap_state_dict
from chessformer.tokenizer import build_vocab, tokenize_position

torch.set_num_threads(2)
v=build_vocab()
t=v.token_to_id
assert [t[k] for k in ('w_color','b_color','pawn','file_a','rank_1','from_tok','to_tok')]==[72,73,74,80,88,96,97]
ckpt=torch.load(sys.argv[1],map_location='cpu',weights_only=True)
cfg=ckpt['cfg']['model']
m=ChessformerModel(v,**{k:cfg[k] for k in ('d_model','n_heads','n_layers','ffn_mult','dropout')}).eval()
state=unwrap_state_dict(ckpt['model'],drop_recon_head=True)
# Older v0 has no personal-player role. Insert a masked-out slot, preserving every learned weight.
if state['emb.weight'].shape[0]==v.vocab_size-1:
    w=state['emb.weight']; i=v.imitate_tok_id
    state['emb.weight']=torch.cat((w[:i],torch.zeros_like(w[:1]),w[i:]))
    state['imitate_tok_id']=m.imitate_tok_id
m.load_state_dict(state,strict=True)

class Branches(nn.Module):
    def __init__(self, model):
        super().__init__(); self.m=model
        # six conditioning slots, 32 piece slots, BOS, 16 from branches, 24 promotion branches.
        self.register_buffer('idx',torch.arange(79))
    def blend(self, val, bounds, ids, unknown):
        val2=val.clamp(bounds[0],bounds[-1])
        i=((val2[:,None]>=bounds).sum(1)-1).clamp(0,len(bounds)-2)
        a=((bounds[i+1]-val2)/(bounds[i+1]-bounds[i])).unsqueeze(1)
        w=self.m.emb.weight
        return torch.where((val<0).unsqueeze(1),unknown,a*w[ids[i]]+(1-a)*w[ids[i+1]])
    def forward(self,meta,pieces,ratings,clocks,froms,promos):
        m=self.m; e=m.emb; w=e.weight
        prefix=(e(meta.clamp(min=0))*(meta>=0).unsqueeze(-1)).sum(1)
        we=w[72]+self.blend(ratings[:,0],m.elo_bounds,m.elo_ids,w[t['elo_unknown']])
        be=w[73]+self.blend(ratings[:,1],m.elo_bounds,m.elo_ids,w[t['elo_unknown']])
        wc=w[72]+self.blend(clocks[:,0],m.clock_bounds,m.clock_ids,torch.zeros_like(w[0]))
        bc=w[73]+self.blend(clocks[:,1],m.clock_bounds,m.clock_ids,torch.zeros_like(w[0]))
        inc=w[63]+self.blend(clocks[:,2],m.incr_bounds,m.incr_ids,w[t['increment_unknown']])
        pp=e(pieces.clamp(min=0)).sum(2)
        bos=(m.move_bos+m.move_pos.weight[0]).reshape(1,1,-1)
        fs=froms.clamp(min=0); ts=promos[:,:,1].clamp(min=0)
        fe=w[96]+e(80+fs%8)+e(88+fs//8)+m.move_pos.weight[1]
        te=w[97]+e(80+ts%8)+e(88+ts//8)+m.move_pos.weight[2]
        x=torch.cat([torch.stack([prefix,we,be,wc,bc,inc],1),pp,bos,fe,te],1)
        # All board tokens are bidirectional and cannot see moves. Each suffix has its own causal path.
        row=self.idx[:,None]; col=self.idx[None,:]
        base=(col<38)|((row>=38)&(col==38))|((row>=39)&(row==col))
        links=(col==39+promos[0,:,0,None])
        links=torch.cat([torch.zeros((55,79),dtype=torch.bool),links],0)
        valid=torch.cat([torch.ones((1,6),dtype=torch.bool),pieces[:,:,0]>=0,torch.ones((1,1),dtype=torch.bool),froms>=0,promos[:,:,0]>=0],1)
        mask=torch.where((base|links)[None,None,:,:]&valid[:,None,None,:],0.,float('-inf'))
        for block in m.blocks: x=block(x,mask)
        x=m.norm(x)
        return m.head_square(x[:,38]),m.head_square(x[:,39:55]),m.head_promo(x[:,55:])

def fixture(fen,ratings,clocks):
    board=chess.Board(fen)
    p=tokenize_position(fen,v)
    pieces=list(zip(p.color_tokens,p.piece_type_tokens,p.file_tokens,p.rank_tokens))
    legal=list(board.legal_moves)
    fs=sorted({x.from_square for x in legal})
    ps=sorted({(fs.index(x.from_square),x.to_square) for x in legal if x.promotion})
    assert len(fs)<=16 and len(ps)<=24
    arr=[p.meta_tokens+[-1]*(6-len(p.meta_tokens)),pieces+[(-1,)*4]*(32-len(pieces)),ratings,clocks,fs+[-1]*(16-len(fs)),ps+[(-1,-1)]*(24-len(ps))]
    return [torch.tensor([a],dtype=torch.float32 if i in (2,3) else torch.long) for i,a in enumerate(arr)],legal,fs,ps
cases=[(chess.STARTING_FEN,[1200,1800],[60,45,3]),('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',[1850,1750],[-1,-1,-1]),('7k/P7/8/8/8/8/8/7K w - - 0 1',[2200,2000],[5,10,0]),('4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 2',[900,1100],[-1,-1,-1])]
model=Branches(m).eval()
names=['meta','pieces','ratings','clocks','froms','promos']
fixtures=[]
with torch.no_grad():
    for fen,ratings,clocks in cases:
        args,legal,fs,ps=fixture(fen,ratings,clocks)
        actual=model(*args)
        # Equivalence to official forward path (including promotion branches).
        for i,f in enumerate(fs):
            to=next(x.to_square for x in legal if x.from_square==f)
            mid=torch.tensor([[80+f%8,88+f//8,80+to%8,88+to//8]])
            ref=m(args[0],*[args[1][:,:,j] for j in range(4)],args[2][:,0].long(),args[2][:,1].long(),*[args[3][:,j] for j in range(3)],mid)
            torch.testing.assert_close(actual[0],ref[0],atol=2e-4,rtol=2e-4)
            torch.testing.assert_close(actual[1][:,i],ref[1],atol=2e-4,rtol=2e-4)
            if (i,to) in ps: torch.testing.assert_close(actual[2][:,ps.index((i,to))],ref[2],atol=2e-4,rtol=2e-4)
        fixtures.append((args,[a.detach().numpy() for a in actual],legal,fs,ps))
    out=Path(sys.argv[2]);out.parent.mkdir(parents=True,exist_ok=True)
    fp=out.with_suffix('.fp32.onnx')
    torch.onnx.export(model,tuple(fixtures[0][0]),str(fp),input_names=names,output_names=['from_logits','to_logits','promo_logits'],opset_version=17,dynamo=False)
    quantize_dynamic(str(fp),str(out),weight_type=QuantType.QInt8,op_types_to_quantize=['MatMul'],extra_options={'MatMulConstBOnly':True})
    session=ort.InferenceSession(str(out),providers=['CPUExecutionProvider'])
    for args,expected,legal,fs,ps in fixtures:
        actual=session.run(None,dict(zip(names,[a.numpy() for a in args])))
        # INT8 must preserve finite scores and the best choices within a small numerical error.
        assert all(np.isfinite(a).all() for a in actual)
        err=max(float(np.max(np.abs(a-b))) for a,b in zip(actual,expected))
        assert err<2.0,err
        def rank(out):
            def lp(a): return a-np.logaddexp.reduce(a,axis=-1,keepdims=True)
            f,to,p=map(lp,out)
            scores=[]
            for move in legal:
                i=fs.index(move.from_square); j=move.to_square
                score=f[0,move.from_square]+to[0,i,j]
                if move.promotion: score+=p[0,ps.index((i,j)),[2,3,4,5].index(move.promotion)]
                scores.append(float(score))
            return np.argsort(scores)[::-1]
        assert rank(expected)[0] in rank(actual)[:3]
        print('Chessformer v0 verified',legal[rank(actual)[0]].uci(),'max logit error',err,flush=True)
    fp.unlink()
print('Exported actual model:',out,out.stat().st_size)
