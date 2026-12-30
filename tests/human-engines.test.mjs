import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {encode} from '../app/assets/encoding.mjs';
import {Backends} from '../app/assets/backends.mjs';
import {hintLines} from '../app/assets/hints.mjs';
import {comparisonEngines,mergeLines} from '../app/assets/human-engines.mjs';
const s=fen=>{const b=fen?new Chess(fen):new Chess();return {fen:b.fen(),turn:b.turn(),history:[b.fen()],legal:b.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')),elo:[1234,1820]}};
test('Chessformer absolute board encoding and conditioning',()=>{
 const p=s();const d=encode('chessformer',p);assert.deepEqual(d.meta,[0,2,3,4,5,-1]);assert.deepEqual(d.pieces.slice(0,4),[72,77,80,88]);assert.deepEqual(d.ratings,[1234,1820]);assert.deepEqual(d.clocks,[-1,-1,-1]);assert.equal(d.froms.length,16);assert.equal(d.promos.length,48);assert.equal(d.indices.length,p.legal.length*4);
});
test('Chessformer underpromotions and black squares retain absolute indexing',()=>{
 const p=s('7k/8/8/8/8/8/p7/7K b - - 0 1');const d=encode('chessformer',p);
 assert.equal(d.meta[0],1);const i=p.legal.indexOf('a2a1n');assert(i>=0);const [from,to,promo,kind]=d.indices.slice(i*4,i*4+4);assert.equal(d.froms[from],8);assert.equal(to,0);assert.equal(kind,0);assert.deepEqual(d.promos.slice(promo*2,promo*2+2),[from,to]);
});
test('both engines are actually selected, no fallback to Maia',async()=>{
 for(const mode of ['rodent','chessformer']){const p={...s(),mode};let count=0;const back=new Backends(async(kind,d)=>{assert.equal(kind,mode);count++;return p.legal.map((_,i)=>i);});assert.equal(await back.choose(p),p.legal.at(-1));assert.equal(count,1);}
});
test('compare Rodent and Chessformer independently and show agreeing labels',async()=>{
 const p=s();const a=p.legal[0],b=p.legal[1];
 const back={rank:async id=>[{move:id==='rodent'?a:b}]};
 assert.deepEqual(await hintLines(back,p,'human'),[[a,'RODENT',4],[b,'CF',5]]);
 assert.deepEqual(await hintLines(back,p,'humanagree'),[]);
 assert.deepEqual(await hintLines({rank:async()=>[{move:a}]},p,'humanagree'),[[a,'RODENT+CF',3]]);
 assert.deepEqual(comparisonEngines('rodent','human'),['rodent','chessformer']);
 assert.equal(comparisonEngines('chessformer','all').length,5);
 assert.deepEqual(mergeLines([[a,'SF',0],[a,'MAIA',1],[a,'CF',5]]),[[a,'SF+MAIA+CF',3]]);
});
test('failed or illegal engine cannot masquerade as another engine',async()=>{await assert.rejects(hintLines({rank:async id=>[{move:id==='rodent'?'a1a8':'e2e4'}]},s(),'human'));});
