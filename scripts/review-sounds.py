"""Deterministic original UI sound effects. No sampled third-party audio."""
import math, random, wave, struct
from pathlib import Path
R=44100
rng=random.Random(41203)
out=Path('app/assets/fx');out.mkdir(parents=True,exist_ok=True)
def tap(t,base,decay=0.035):
 if t<0:return 0
 env=(1-math.exp(-t/0.0017))*math.exp(-t/decay)
 return env*(.65*math.sin(2*math.pi*base*t)+.24*math.sin(2*math.pi*base*1.73*t)+.13*math.sin(2*math.pi*base*2.83*t))+.16*(rng.random()*2-1)*math.exp(-t/.006)
def bell(t,f,d=.09):
 if t<0:return 0
 return (1-math.exp(-t/.009))*math.exp(-t/d)*(.85*math.sin(2*math.pi*f*t)+.14*math.sin(4*math.pi*f*t)*math.exp(-t/.025))
def write(name,seconds,fn,peak):
 y=[fn(i/R) for i in range(int(seconds*R))]
 scale=peak/max(1e-8,max(map(abs,y)))
 y=[v*scale*min(1,(len(y)-i-1)/(.016*R)) for i,v in enumerate(y)]
 with wave.open(str(out/(name+'.wav')),'wb') as f:
  f.setparams((1,2,R,len(y),'NONE','not compressed'));f.writeframes(b''.join(struct.pack('<h',int(32767*v)) for v in y))
write('move',.13,lambda t:tap(t,550),.48)
write('capture',.20,lambda t:.8*tap(t,300,.045)+.65*tap(t-.034,590,.028),.57)
write('check',.22,lambda t:.65*tap(t,440)+.5*bell(t-.075,740,.075),.48)
write('mate',.36,lambda t:.62*tap(t,290)+.45*bell(t-.085,520)+.25*bell(t-.085,780),.51)
write('correct',.27,lambda t:bell(t,670)+.55*bell(t-.08,890),.38)
write('perfect',.51,lambda t:.8*bell(t,690,.13)+.6*bell(t-.11,920,.13)+.25*bell(t-.20,1160,.12),.46)
write('wrong',.21,lambda t:.55*tap(t,245,.045)+.20*bell(t-.075,330,.045),.34)
write('hint',.20,lambda t:bell(t,620,.06),.30)
