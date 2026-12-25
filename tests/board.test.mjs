import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Practice} from '../app/assets/core.mjs';
import {Backends} from '../app/assets/backends.mjs';
const queue=()=>{
  let id=0; const q=new Map();
  return {add(fn){const i=++id;q.set(i,fn);return i;},clear(i){q.delete(i);},run(){const f=q.entries().next().value;if(!f)throw new Error('No job');q.delete(f[0]);return f[1]();},count:()=>q.size};
};
function make(pick=async s=>s.legal[0]){
  const jobs=queue();
  return [new Practice({pick,setTimer:jobs.add,clearTimer:jobs.clear}),jobs];
}
test('black auto waits on white then plays exactly one move',async()=>{
 const [s,j]=make();s.begin();assert.equal(j.count(),0);assert(s.move('e2e4'));assert.equal(j.count(),1);await j.run();assert.equal(s.game.history().length,2);assert.equal(j.count(),0);
});
test('both sides continue; pause cancels scheduled move',async()=>{
 const [s,j]=make();s.update({side:'both'});s.begin();await j.run();await j.run();assert.equal(s.game.history().length,2);s.pause();assert.equal(j.count(),0);
});
test('late inference is discarded after mode change',async()=>{
 let done;const [s,j]=make(()=>new Promise(r=>{done=r;}));
 s.update({side:'both'});s.begin();const p=j.run();s.update({mode:'scratch'});
 done('e2e4');await p;assert.equal(s.game.history().length,0);assert.equal(j.count(),1);
});
test('late inference cannot move after pause or new game',async()=>{
 let done;const [s,j]=make(()=>new Promise(r=>{done=r;}));s.update({side:'w'});s.begin();
 const p=j.run();s.pause();s.reset();done('e2e4');await p;assert.equal(s.game.history().length,0);assert.equal(j.count(),0);
});
test('illegal engine result stops without moving',async()=>{
 const [s,j]=make(async()=> 'e2e5');s.update({side:'w'});s.begin();await j.run();
 assert(!s.playing);assert.match(s.error,/legal/);assert.equal(s.game.history().length,0);
});
test('auto stops on checkmate, including scripted mate',async()=>{
 const [s,j]=make(async()=> 'd8h4');s.reset('1. f3 e5 2. g4',true);s.begin();await j.run();assert(s.game.isCheckmate());assert(!s.playing);assert.equal(j.count(),0);
});
test('manual promotion and castling paths remain legal',()=>{
 const [s]=make();s.reset('7k/P7/8/8/8/8/8/7K w - - 0 1');assert(s.move('a7a8n'));assert.equal(s.game.get('a8').type,'n');
 s.reset('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');assert(s.move('e1g1'));assert.equal(s.game.get('f1').type,'r');
});
test('scratch and maia are independent of stockfish',async()=>{
 const f={ask:()=>{throw new Error('must not query Stockfish');}};const b=new Backends(async(_,d)=>Array.from({length:d.count},(_,i)=>i),f);
 const [s]=make();for(const m of ['maia','scratch']){s.update({mode:m});let q=s.snapshot();assert.equal(await b.choose(q),q.legal.at(-1));}
});
