import {Backends} from './backends.mjs';
import {store,restore,start} from './archive.mjs';
import {cachedStats,current} from './review.mjs';
import {evaluate,ReviewContext} from './coach.mjs';
const bridge=window.ChessVisionNative;
async function run(){
 const engine=new Backends(null);
 let count=0;
 for(const r of (await store()).filter(x=>x.pgn).sort((a,b)=>b.time-a.time)){
  const key='eval:'+r.id,moves=restore(r).moves;if(!moves.length)continue;const context=new ReviewContext(engine,moves,0);
  for(let i=0;i<moves.length;i++){
   if(bridge.busy?.())return bridge.complete(count,true);
   const old=await store(key);
   if(current(cachedStats(old,r)[i]))continue;
   const q=await evaluate(engine,moves,i,0,context);
   const now=await store(r.id);if(!now||now.line!==r.line)break;
   const latest=await store(key),stats=cachedStats(latest,r);
   if(current(stats[i]))continue;
   stats[i]=q;
   await store(key,{key,line:r.line,stats});
   if(q.puzzle&&r.initial===start&&q.side===((await store('meta:'+r.id))?.meta?.side||r.side||'w'))count++
  }
 }
 bridge.complete(count,false)
}
run().catch(e=>{console.error(e);bridge.complete(0,true)})

