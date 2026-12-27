import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {evaluate,REVIEW_VERSION} from '../app/assets/coach.mjs';
import {cachedStats,annotation,nextTarget,targets} from '../app/assets/review.mjs';
const q=(side,label,loss)=>({version:REVIEW_VERSION,side,label,loss,best:'a2a3',after:10});
test('cache versioning, prefix extension, wrong game and per-side jump ordering',()=>{
 const stats=[q('w','Blunder ??',.3),q('b','Mistake ?',.15),q('w','Best',0),q('b','Best',0),q('w','Inaccuracy ?!',.08)];
 assert.deepEqual(cachedStats({line:'e4 e5',stats:[{},stats[1]]},{line:'e4 e5 Nf3'}),[null,stats[1]]);
 assert.deepEqual(cachedStats({line:'e4 e5',stats},{line:'d4 d5'}),[]);
 assert.deepEqual(targets(stats,'w','mistake'),[1,5]);
 assert.equal(nextTarget(stats,'w','mistake',1),5);
 assert.equal(nextTarget(stats,'w','mistake',5),1);
 assert.equal(nextTarget(stats,'b','best',0),4);
 assert.equal(nextTarget(stats,'b','mistake',4),2);
 assert.equal(nextTarget([], 'b','best',0),null);
 assert.equal(annotation(stats[0]).symbol,'??');
 assert.equal(annotation(stats[2]).symbol,'★');
});
test('actual mating move scores exact, no invented brilliant grade, legal history preserved',async()=>{
 const g=new Chess();g.loadPgn('1. f3 e5 2. g4 Qh4#');
 const root={move:'d8h4',score:99999,depth:14,pv:['d8h4']};
 const alt={move:'b8c6',score:20,depth:14,pv:['b8c6']};
 const engine={fish:{},stockfish:async(s,roots)=>{
  assert.deepEqual(s.gameMoves,['f2f3','e7e5','g2g4']);
  assert.equal(s.review,true);
  return roots.length?alt:root
 }};
 const v=await evaluate(engine,g.history({verbose:true}),3,0);
 assert.equal(v.after,-99999);assert.equal(v.loss,0);assert.equal(v.san,'Qh4#');assert.match(v.label,/Best|Great/);
});
