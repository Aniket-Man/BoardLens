import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {evaluate,ReviewContext,code} from '../app/assets/coach.mjs';
const line=(move,score,depth=14)=>({move,score,depth,pv:[move]});
test('routine review evaluates each position once and reuses successor score',async()=>{
 const g=new Chess();g.loadPgn('1. e4 e5 2. Nf3');const moves=g.history({verbose:true});
 const map=[['d2d4','g1f3'],['e7e5','c7c5'],['g1f3','f1c4']];
 const calls=[];const engine={fish:{},stockfishMulti:async s=>{const i=s.gameMoves.length;calls.push(i);return map[i].map((u,j)=>line(u,j?5:10))},stockfish:async()=>{throw Error('unexpected extra search')}};
 const ctx=new ReviewContext(engine,moves,0),a=await evaluate(engine,moves,0,0,ctx),b=await evaluate(engine,moves,1,0,ctx),c=await evaluate(engine,moves,2,0,ctx);
 assert.deepEqual(calls,[0,1,2]);assert.equal(a.after,-10);assert.equal(a.reply.split(' ')[0],'e4');assert.equal(b.best,'e7e5');assert.equal(c.best,'g1f3');
});
test('a forced checkmate is scored exactly and critical position gets deeper search',async()=>{
 const g=new Chess();g.loadPgn('1. f3 e5 2. g4 Qh4#');const moves=g.history({verbose:true}),calls=[];
 const engine={fish:{},stockfishMulti:async s=>{calls.push({i:s.gameMoves.length,ms:engine.fish.ms});return [line('d8h4',99999),line('b8c6',20)]}};
 const ctx=new ReviewContext(engine,moves,0),a=await evaluate(engine,moves,3,0,ctx);
 assert.equal(a.after,-99999);assert.equal(a.loss,0);assert.equal(calls.length,2);assert.ok(calls[1].ms>calls[0].ms);
});
