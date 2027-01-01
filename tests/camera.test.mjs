import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates,position,line,start,draftBoard,scanEngines,forSide} from '../app/assets/scan-logic.mjs';
import {encode} from '../app/assets/encoding.mjs';

test('unknown turns, checks, illegal kings and move rights',()=>{
 assert.equal(candidates(start).length,2);
 assert.deepEqual(candidates('4k3/8/8/8/8/8/4R3/4K3').map(g=>g.turn()),['b']);
 assert.equal(candidates('8/8/8/8/8/8/4k3/4K3').length,0);
 assert.throws(()=>position('4k3/8/8/8/8/8/8/4K3 w K - 0 1'));
 assert.ok(position('4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 1').moves().includes('dxe6'));
});
test('both scan lines for both turns leave the original board unchanged',async()=>{
 for(const g of candidates(start)){
  const before=g.fen();
  const engine={rank:async(id,s)=>{assert.equal(encode(id,s).count,s.legal.length);return [{move:s.legal[0]}]},
   stockfish:async s=>({move:s.legal[0],pv:[s.legal[0]],score:0})};
  for(const id of scanEngines){
   let count=0;
   await line(engine,id,g,()=>true,()=>count++);
   assert.equal(count,id==='stockfish'?1:4);
   assert.equal(g.fen(),before);
  }
  await line(engine,'maia',g,()=>false,()=>assert.fail());
 }
});
test('edit a misread rook without changing other squares',()=>{
 const board=draftBoard('5rk1/pp3r1p/2pQ2p1/4pq1n/2P4P/8/PP2NP1P/3RK3');
 board.set('h2','R');
 assert.equal(board.placement(),'5rk1/pp3r1p/2pQ2p1/4pq1n/2P4P/8/PP2NP1R/3RK3');
 assert.equal(board.get('h2').type,'r');
 board.set('h2','.');
 assert.equal(board.get('h2'),null);
});
test('bottom side selects turn unless check forces the opposite side',()=>{
 assert.deepEqual(scanEngines,['stockfish','maia']);
 assert.equal(forSide(candidates(start),true).turn(),'b');
 assert.equal(forSide(candidates(start),false).turn(),'w');
 assert.equal(forSide(candidates('4k3/8/8/8/8/8/4R3/4K3'),false).turn(),'b');
});
