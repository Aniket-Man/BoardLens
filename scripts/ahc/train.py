"""Full-network SGD pilot and paired evaluation."""
import argparse,json,time,sys,math
from pathlib import Path
import numpy as np, torch, chess
from torch.nn.functional import cross_entropy
from chessds_dsc.predictor import DSC,PositionInput
from chessds_dsc.encoding import move_index,legal_indices
from chessds_dsc.checkpoint import save_model

def encode(row):
    b=chess.Board()
    for m in row['moves']: b.push_uci(m)
    x=net._encode(PositionInput(b,*row['ratings'],row['tc'],'lichess'))
    y=move_index(b.parse_uci(row['target']),b.turn)
    return x,y,dict((i,m) for m,i in legal_indices(b))

def batches(rows):
    for start in range(0,len(rows),args.batch):
        group=rows[start:start+args.batch]
        xx,yy,legal=zip(*(encode(r) for r in group))
        inputs={k:torch.as_tensor(np.stack([e[k] for e in xx]),device=dev)
                for k in ('tokens','legal','elo_mover','elo_opp','tc','rsys','venue','hist_count')}
        for key in ('elo_mover','elo_opp'): inputs[key]=inputs[key].float()
        yield group,inputs,torch.tensor(yy,device=dev),legal

@torch.no_grad()
def evaluate(tag):
    model.eval()
    metrics=[]
    with open('results/'+tag+'.jsonl','w') as f:
        for group,x,y,legal in batches(test):
            logits,_=model(**x)
            losses=cross_entropy(logits,y,reduction='none').tolist()
            for r,l,moves,loss in zip(group,logits,legal,losses):
                best=[moves[i] for i in l.topk(min(len(moves),3)).indices.tolist()]
                metrics.append((best[0]==r['target'],r['target'] in best,loss))
                print(json.dumps(dict(site=r['site'],target=r['target'],top=best,nll=loss)),file=f)
    result=dict(zip(('top1','top3','nll'),np.mean(metrics,axis=0).tolist()))
    print(tag,result,time.time()-t,flush=True)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name,val in [('train',128),('test',64),('batch',8),('threads',6)]:
        p.add_argument('--'+name,type=int,default=val)
    p.add_argument('--lr',type=float,default=0.0001)
    p.add_argument('--weights',default='base.safetensors')
    p.add_argument('--device',default='cpu')
    args=p.parse_args()
    torch.set_num_threads(args.threads)
    torch.manual_seed(42)
    dev=args.device
    t=time.time()
    rows=list(map(json.loads,open('sample.jsonl')))
    train=[r for r in rows if r['split']=='train'][:args.train]
    test=[r for r in rows if r['split']=='test'][:args.test]
    assert len(train)==args.train and len(test)==args.test
    assert len(set(r['key'] for r in train+test))==len(train)+len(test)
    net=DSC.load(checkpoint_path=args.weights,device=dev)
    model=net.model.requires_grad_(True)
    summary=dict(settings=vars(args),before=evaluate('before'))
    model.train()
    opt=torch.optim.SGD(model.parameters(),lr=args.lr,foreach=False)
    for step,(group,x,y,_) in enumerate(batches(train),1):
        opt.zero_grad(set_to_none=True)
        logits,w=model(**x)
        loss=cross_entropy(logits,y)+.1*cross_entropy(w,torch.tensor([r['wdl'] for r in group],device=dev))
        loss.backward()
        if step==1:
            summary['parameters_with_grad']=sum(v.numel() for v in model.parameters() if v.grad is not None)
            assert summary['parameters_with_grad']==314624966
        norm=torch.nn.utils.clip_grad_norm_(model.parameters(),10,error_if_nonfinite=True)
        opt.step()
        print(step,loss.item(),norm.item(),time.time()-t,flush=True)
    opt.zero_grad(set_to_none=True)
    summary['after']=evaluate('after')
    save_model(model,'pilot',model_id='ahc-pilot',mode='history',defaults=net.config['defaults'])
    summary['seconds']=time.time()-t
    Path('results/summary.json').write_text(json.dumps(summary,indent=2))
