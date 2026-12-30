"""Export the exact checksum-verified AHC pilot to Android ONNX Runtime (GPL-3.0-or-later)."""
import argparse
import json
from pathlib import Path
import time
import numpy as np
import chess
import torch
import onnxruntime as ort
from onnxruntime.quantization import quantize_dynamic, QuantType
from chessds_dsc.checkpoint import load_model
from chessds_dsc import encoding as enc

class AndroidPolicy(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model
    def forward(self, tokens, ratings, history_count):
        # Lichess blitz/online conditioning from the AHC pilot's interactive engine.
        code = torch.full_like(history_count, 2)
        legal = torch.ones((1, enc.N_MOVES), dtype=torch.bool, device=tokens.device)
        policy, _ = self.model(tokens, ratings[:, 0], ratings[:, 1],
                               code, code, code, history_count, legal)
        return policy

def cases():
    b = chess.Board()
    for seq in [[], ['e4'], ['c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']]:
        for san in seq:
            b.push_san(san)
        yield b.copy()
    yield chess.Board('4k3/P7/8/8/8/8/7p/4K3 w - - 0 1')
    yield chess.Board('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2')
    b=chess.Board()
    for san in ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']:
        b.push_san(san)
    yield b

def inputs(board):
    history = enc.history_boards(board)
    return {
        'tokens': enc.encode_position(history, enc.repetition_flags(board))[None].astype(np.float32),
        'ratings': np.array([[1750., 1650.]], dtype=np.float32),
        'history_count': np.array([len(history)-1], dtype=np.int64),
    }

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--out',required=True,type=Path)
    args=p.parse_args()
    args.out=args.out.resolve()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    torch.set_num_threads(2)
    model, config = load_model('pilot.safetensors',device='cpu',verify=True)
    assert config['model_id']=='ahc-pilot' and config['parameters']==314624966
    wrapper=AndroidPolicy(model).eval()
    samples=[(inputs(b),[v for _,v in enc.legal_indices(b)]) for b in cases()]
    with torch.inference_mode():
        refs=[wrapper(*(torch.from_numpy(v) for v in inp.values())).numpy()[0][idx]
              for inp,idx in samples]
    full=args.out.with_name('ahc-fp32.onnx')
    torch.onnx.export(wrapper,tuple(torch.from_numpy(v) for v in samples[0][0].values()),
        str(full),input_names=['tokens','ratings','history_count'],output_names=['policy'],
        opset_version=17,dynamo=False,do_constant_folding=True)
    del wrapper,model
    import gc
    gc.collect()
    quantize_dynamic(str(full),str(args.out),weight_type=QuantType.QInt8,
        per_channel=True,op_types_to_quantize=['MatMul'],extra_options={'MatMulConstBOnly':True})
    full.unlink()
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=2
    opts.inter_op_num_threads=1
    opts.enable_cpu_mem_arena=False
    session=ort.InferenceSession(str(args.out),sess_options=opts,providers=['CPUExecutionProvider'])
    metrics=[]
    for (inp,idx),ref in zip(samples,refs):
        start=time.perf_counter()
        scores=session.run(['policy'],inp)[0]
        dt=time.perf_counter()-start
        assert scores.shape==(1,16384)
        q=scores[0,idx]
        assert np.isfinite(q).all()
        diff=float(np.max(np.abs(ref-q)))
        match=int(np.argmax(ref)) in np.argsort(q)[-min(3,len(idx)):]
        metrics.append({'max_legal_logit_error':diff,'reference_top1_in_int8_top3':bool(match),'seconds':dt})
    assert sum(v['reference_top1_in_int8_top3'] for v in metrics)>=len(metrics)-1,metrics
    assert max(v['max_legal_logit_error'] for v in metrics)<3,metrics
    report={'model':config['model_id'],'parameters':config['parameters'],'checkpoint_sha256':config['weights_sha256'],
            'onnx_bytes':args.out.stat().st_size,'fixtures':metrics}
    args.out.with_suffix('.validation.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    main()
