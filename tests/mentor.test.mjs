import test from 'node:test';
import assert from 'node:assert/strict';
import {focus,lineFrames,explain,takeaway} from '../app/assets/mentor.mjs';
import {Chess} from '../app/assets/lib/chess.mjs';
const q={side:'w',theme:'Capture',loss:.24,puzzle:true};
test('review recommendations honour player, assistance, repeated themes and due dates',()=>{
 const games=['a','b','c'].map((id,i)=>({id,initial:id,line:'e4',assist:i===2,stats:[q,{...q,side:'b',loss:.8}]}));
 const p=focus(games,()=> 'w',{'a/0':{time:201}},200);
 assert.equal(p.reviewed,2);assert.equal(p.ranked[0].games.size,2);assert.equal(p.drills.length,1);assert.equal(p.drills[0].game.id,'b');
});
test('best line is legal, isolated and stops at invalid notation',()=>{
 const g=new Chess(),a=lineFrames(g.fen(),'e4 e5 Nf3 nonsense');
 assert.equal(a.length,4);assert.equal(a.at(-1).label,'Nf3');assert.equal(g.history().length,0)
});
test('coach identifies actual checkmate and correct side',()=>{
 const g=new Chess();for(const m of ['f3','e5','g4'])g.move(m);
 const m=g.move('Nc6');assert.match(explain(m,{san:'Qh4#'}),/Black.*Qh4#/);
 g.undo();g.move('Qh4#');assert.match(takeaway(g.history({verbose:true})),/checkmate/)
})
