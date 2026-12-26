import sys
import csv,json,collections,random
groups=collections.defaultdict(list)
for r in list(csv.reader(open(sys.argv[1])))[1:]:
 id,f,m,v,d,p,n,t=r[:8]
 if int(p)<80 or int(d)>100 or int(n)<10 or len(m.split())%2:continue
 groups[min(6,max(0,int(v)//400-1))].append([id,f,m,int(v),t])
random.seed(77)
for k,g in groups.items():random.shuffle(g);print(k,len(g))
idx=[]
for k,g in sorted(groups.items(),key=lambda x:len(x[1])):
 count=min(len(g)//500,(200-len(idx))//len(groups))
 for j in range(count):
  a=g[j*500:j*500+500];json.dump(a,open('app/assets/packs/%s.json'%len(idx),'w'),separators=(',',':'));idx.append(k)
 del groups[k]
json.dump(idx,open('app/assets/packs/index.json','w'));print(len(idx))
