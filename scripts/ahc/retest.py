import train as t
from types import SimpleNamespace
import time,json
t.t=time.time()
t.args=SimpleNamespace(batch=16)
t.dev='cpu'
t.torch.set_num_threads(1)
t.net=t.DSC.load(checkpoint_path='pilot.safetensors',device='cpu')
t.model=t.net.model
t.test=[r for r in map(json.loads,open('sample.jsonl')) if r['split']=='test'][:128]
s=json.load(open('results/summary.json'))
s['compressed']=t.evaluate('compressed')
open('results/summary.json','w').write(json.dumps(s,indent=2))
