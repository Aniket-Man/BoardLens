import {store,owner} from './archive.mjs';
const kind=k=>k.startsWith('attempt:')?'attempt':k.startsWith('eval:')?'analysis':k.startsWith('meta:')?'preferences':k==='goal9'?'goal':'game';
export async function replicate(api){
 const remote=new Map();
 for(let offset=0;;offset+=100){
  const page=await api('?select=record_id,payload&order=record_id&limit=100&offset='+offset);
  for(const row of page)remote.set(row.record_id,row.payload);
  if(page.length<100)break
 }
 const keys=new Set(remote.keys());
 for(const x of await store()){
  if(x.attempt)keys.add('attempt:'+x.attempt);
  else if(x.pgn)keys.add(x.id);
  else if(x.key)keys.add(x.stats?x.key:'meta:'+x.key)
 }
 const prefix='changed:'+owner+':';
 for(const k of Object.keys(localStorage))if(k.startsWith(prefix))keys.add(k.slice(prefix.length));
 if(localStorage.goal9)keys.add('goal9');
 for(const key of keys){
  if(owner!==localStorage.owner9)return;
  const goal=key==='goal9',item=goal?localStorage.goal9:await store(key);
  const clock=prefix+key,stamp=Number(localStorage[clock]||item?.time||0);
  const other=remote.get(key);
  if(other&&other.stamp>stamp){
   if(goal){if([3,5,10,20].includes(+other.item))localStorage.goal9=other.item}
   else await store(key,other.item,true);
   localStorage[clock]=other.stamp;
  }else if(!other||stamp>other.stamp){
   const payload={stamp:stamp||1,item:item??null};
   if(other)await api('?kind=eq.'+kind(key)+'&record_id=eq.'+encodeURIComponent(key)+'&payload->>stamp=eq.'+other.stamp,{payload},'PATCH');
   else await api('',{kind:kind(key),record_id:key,payload},'POST');
   if(!stamp)localStorage[clock]=1
  }
 }
}
