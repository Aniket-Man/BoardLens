"""Train the small grayscale grid segmenter on generated scenes. No photos required."""
import cv2, numpy as np, random, torch, time
from torch import nn
torch.set_num_threads(3)
random.seed(34);np.random.seed(34);torch.manual_seed(34)
cv2.setNumThreads(1)
D=128
def scene():
 r=random.randint
 a=np.full((D,D),r(5,245),np.uint8)
 for _ in range(r(6,30)):
  x,y=r(-50,127),r(-50,127)
  cv2.rectangle(a,(x,y),(x+r(3,85),y+r(1,60)),r(0,255),-1)
 if random.random()<.45:
  for y in range(r(0,50),D,r(5,14)):
   cv2.line(a,(0,y),(127,y),r(30,200),1)
 mask=np.zeros_like(a)
 if random.random()<.93:
  dark=r(18,150);bright=dark+r(34,min(135,250-dark))
  base=np.full((144,144),r(5,215),np.uint8)
  for i in range(64):
   x,y=i%8*16+8,i//8*16+8
   base[y:y+16,x:x+16]=dark if (i+i//8)%2 else bright
  for i in random.sample(range(64),r(5,32)):
   x,y=i%8*16+16,i//8*16+16
   c=r(5,90) if random.random()<.5 else r(160,255)
   cv2.ellipse(base,(x,y-r(0,6)),(r(3,7),r(5,11)),0,0,360,c,-1)
   cv2.circle(base,(x,y-4),r(2,5),255-c,1)
  w=random.uniform(24,117);h=w*random.uniform(.55,1.06)
  x=random.uniform(w/2,D-w/2);y=random.uniform(h/2,D-h/2)
  t=random.uniform(-.34,.34);k=random.uniform(-.04,.24)
  points=np.array([[x+u*w/2*(1+v*k)-t*v*h/2,y+v*h/2+t*u*w/2] for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],np.float32)
  mat=cv2.getPerspectiveTransform(np.float32([[8,8],[136,8],[136,136],[8,136]]),points)
  cv2.warpPerspective(base,mat,(D,D),a,borderMode=cv2.BORDER_TRANSPARENT)
  cv2.fillConvexPoly(mask,points.round().astype('int32'),1)
 a=cv2.GaussianBlur(a,(3,3),random.uniform(.25,1.2))
 return (a.astype('float32')+np.random.normal(0,random.uniform(1,10),(D,D)).astype('float32'))/127.5-1,mask
def block(a,b,stride=1):
 return nn.Sequential(nn.Conv2d(a,b,3,stride,1,bias=False),nn.BatchNorm2d(b),nn.ReLU())
model=nn.Sequential(block(1,12,2),block(12,16),block(16,24,2),block(24,32),block(32,32),block(32,24),nn.Conv2d(24,1,1))
optim=torch.optim.AdamW(model.parameters(),lr=.003)
t=time.monotonic()
for step in range(1801):
 if step==1350:optim.param_groups[0]['lr']=.0007
 x,y=zip(*(scene() for _ in range(12)))
 x=torch.from_numpy(np.stack(x))[:,None];y=nn.functional.avg_pool2d(torch.from_numpy(np.stack(y))[:,None].float(),4)
 pred=model(x);prob=pred.sigmoid()
 loss=nn.functional.binary_cross_entropy_with_logits(pred,y)+1-(2*(prob*y).sum()+1)/(prob.sum()+y.sum()+1)
 optim.zero_grad();loss.backward();optim.step()
 if step%100==0:
  print(step,round(loss.item(),4),round(time.monotonic()-t,1),flush=True)
  if step:
   model.eval()
   torch.onnx.export(model,x[:1],'/tmp/grid.onnx',input_names=['gray'],output_names=['mask'],dynamic_axes={'gray':{2:'h',3:'w'},'mask':{2:'mh',3:'mw'}},opset_version=17)
   model.train()
