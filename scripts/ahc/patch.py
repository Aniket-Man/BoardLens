"""Apply blockwise 4-bit updates to FP32 ChessDS weights."""
from pathlib import Path
import hashlib,json,subprocess,sys
import numpy as np
import zstandard as z
from safetensors.numpy import load_file,save_file
from safetensors import safe_open
base=Path('base.safetensors')
pilot=Path('pilot.safetensors')
def verify(path):
    with path.open('rb') as file:
        if hashlib.file_digest(file,'sha256').hexdigest()!=json.loads(path.with_suffix('.json').read_text())['weights_sha256']:
            raise ValueError('Checksum mismatch for '+str(path))
def run(pack):
    if not base.exists():
        url='https://huggingface.co/ChessDS/DSC-315M/resolve/v1/dsc-315m-v1.safetensors'
        tmp=base.with_suffix('.download')
        subprocess.run(['curl','-fL','--retry','3',url,'-o',str(tmp)],check=True)
        verify(tmp)
        tmp.replace(base)
    verify(base)
    import torch
    from safetensors.torch import load_file as read,save_file as save
    b=read(str(base))
    if pack: orig=read('exact/pilot.safetensors')
    with z.open('updates.zst','wb' if pack else 'rb') as f:
        for k in sorted(b):
            a=b[k].numpy()
            n=a.size
            blocks=(n+63)//64
            if pack:
                x=np.pad((orig[k].numpy()-a).ravel(),(0,blocks*64-n)).reshape(-1,64)
                scale=np.maximum(np.abs(x).max(1,keepdims=True)/7,1e-30)
                q=(np.rint(x/scale)+7).astype('u1')
                f.write(scale.astype('<f4').tobytes())
                f.write((q[:,::2]*16+q[:,1::2]).tobytes())
            else:
                scale=np.frombuffer(f.read(4*blocks),'<f4').reshape(-1,1)
                v=np.frombuffer(f.read(32*blocks),'u1')
                q=np.stack((v>>4,v&15),axis=1).reshape(-1,64).astype('f4')-7
                b[k]=torch.from_numpy(a+(q*scale).ravel()[:n].reshape(a.shape))
    if not pack:
        save(b,str(pilot))
        if '--init' in sys.argv:
            cfg=json.loads(Path('pilot.json').read_text())
            with pilot.open('rb') as file: cfg['weights_sha256']=hashlib.file_digest(file,'sha256').hexdigest()
            Path('pilot.json').write_text(json.dumps(cfg,indent=2))
        verify(pilot)
        print('Verified',pilot)
if __name__=='__main__': run('--pack' in sys.argv)
