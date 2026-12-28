import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {Chess} from '../app/assets/lib/chess.mjs'
import {Backends} from '../app/assets/backends.mjs'
import {grade,evaluate,opening,fmt} from '../app/assets/coach.mjs'
import {restore} from '../app/assets/archive.mjs'
import {fileURLToPath} from 'node:url'
globalThis.Worker=class{
 constructor(){
 this.proc=spawn(process.execPath,[fileURLToPath(new URL('../app/assets/lib/stockfish-19-lite-single.js',import.meta.url))])
 createInterface({input:this.proc.stdout}).on('line',data=>this.onmessage({data}))
 }
 postMessage(line){this.proc.stdin.write(line+'\n')}
 terminate(){this.proc.kill()}
}
test('thresholds, SAN and opening',()=>{
 assert.equal(grade(.2),'Blunder ??');assert.equal(fmt(99997),'M3')
 assert.equal(opening('e4 e5 Nf3 Nc6 Bb5 a6'),'C60 Ruy Lopez')
 assert.equal(restore({pgn:'1. e4 e5 2. Nf3'}).moves.length,3)
})
test('real Stockfish verifies missed mate and black score orientation',async()=>{
 const g=new Chess();g.loadPgn('1. f3 e5 2. g4 Nc6')
 const e=new Backends(null)
 try{const a=await evaluate(e,g.history({verbose:true}),3,0);console.log(a);assert.equal(a.best,'d8h4');assert.equal(a.before,-99999);assert.ok(a.puzzle)}finally{e.fish.reset()}
})
test('real engine: accepted knight offer is evaluated from the correct side',async()=>{
 const g=new Chess();g.loadPgn('1. d4 d5 2. c4 dxc4 3. e3 e6 4. Bxc4 Nc6 5. Nf3 Nf6 6. Nc3 Bb4 7. O-O O-O 8. Bd2 Bd6 9. Rc1 e5 10. d5 Nb4 11. a3 Na6 12. e4 Nc5 13. Bg5 a5 14. Re1 h6 15. Bh4 g5 16. Nxg5');
 const e=new Backends(null);
 try{const a=await evaluate(e,g.history({verbose:true}),30,1);console.log('knight offer',a);assert.ok(a.depth>=10);if(a.label.startsWith('Brilliant'))assert.equal(a.sacrifice.piece,'n');assert.ok(Number.isFinite(a.after))}finally{e.fish.reset()}
})
test('adaptive review: real missed mate still detected and verified',async()=>{
 const {ReviewContext}=await import('../app/assets/coach.mjs');
 const g=new Chess();g.loadPgn('1. f3 e5 2. g4 Nc6');const moves=g.history({verbose:true}),e=new Backends(null);
 try{const q=await evaluate(e,moves,3,0,new ReviewContext(e,moves,0));console.log('adaptive mate',q);assert.equal(q.best,'d8h4');assert.equal(q.before,-99999);assert.ok(q.loss>=.1);assert.ok(q.puzzle)}
 finally{e.fish.reset()}
})
test('adaptive review: real engine legal candidate for knight offer',async()=>{
 const {ReviewContext}=await import('../app/assets/coach.mjs');
 const g=new Chess();g.loadPgn('1. d4 d5 2. c4 dxc4 3. e3 e6 4. Bxc4 Nc6 5. Nf3 Nf6 6. Nc3 Bb4 7. O-O O-O 8. Bd2 Bd6 9. Rc1 e5 10. d5 Nb4 11. a3 Na6 12. e4 Nc5 13. Bg5 a5 14. Re1 h6 15. Bh4 g5 16. Nxg5');
 const moves=g.history({verbose:true}),e=new Backends(null);
 try{const q=await evaluate(e,moves,30,0,new ReviewContext(e,moves,0));console.log('fast adaptive offer',q);assert.ok(Number.isFinite(q.after));if(q.label.startsWith('Brilliant'))assert.equal(q.sacrifice.piece,'n')}
 finally{e.fish.reset()}
})
