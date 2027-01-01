import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates,position,line,start} from '../app/assets/scan-logic.mjs';
import {HINT_ENGINES} from '../app/assets/human-engines.mjs';
import {encode} from '../app/assets/encoding.mjs';

test('unknown turns, checks, illegal kings and move rights',()=>{
 assert.equal(candidates(start).length,2);
 assert.deepEqual(candidates('4k3/8/8/8/8/8/4R3/4K3').map(g=>g.turn()),['b']);
 assert.equal(candidates('8/8/8/8/8/8/4k3/4K3').length,0);
 assert.throws(()=>position('4k3/8/8/8/8/8/8/4K3 w K - 0 1'));
 assert.ok(position('4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 1').moves().includes('dxe6'));
});
test('all five lines for both turns leave the original board unchanged',async()=>{
 for(const g of candidates(start)){
  const before=g.fen();
  const engine={rank:async(id,s)=>{assert.equal(encode(id,s).count,s.legal.length);return [{move:s.legal[0]}]},
   stockfish:async s=>({move:s.legal[0],pv:[s.legal[0]],score:0})};
  for(const id of HINT_ENGINES.all){
   let count=0;
   await line(engine,id,g,()=>true,()=>count++);
   assert.equal(count,id==='stockfish'?1:4);
   assert.equal(g.fen(),before);
  }
  await line(engine,'maia',g,()=>false,()=>assert.fail());
 }
});
