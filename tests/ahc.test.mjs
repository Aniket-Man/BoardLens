import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {encode} from '../app/assets/encoding.mjs';
import {Backends} from '../app/assets/backends.mjs';
import {Practice} from '../app/assets/core.mjs';
const u=m=>m.from+m.to+(m.promotion||'');
const state=(g,history=[g.fen()])=>({fen:g.fen(),turn:g.turn(),history,legal:g.moves({verbose:true}).map(u),elo:[1500,1700],mode:'ahc'});
test('AHC current/history square encoding, black orientation and rating order',()=>{
 const g=new Chess(),before=g.fen();g.move('e4');
 const z=encode('ahc',state(g,[before,g.fen()]));assert.equal(z.tokens.length,6656);
 assert.equal(z.historyCount,1);assert.deepEqual(z.ratings,[1700,1500]);
 const e2=12,e5=36;
 assert.equal(z.tokens[e2*104],1); // black e7 pawn oriented to e2
 assert.equal(z.tokens[e5*104+6],1); // white e4 pawn oriented to e5
 assert.equal(z.tokens[e5*104+12+6],0); // previous white pawn still on e2
 assert.equal(z.tokens[e2*104+96],1);
 assert.equal(z.indices[z.indices.indexOf((12*64+28)*4)],(12*64+28)*4); // e7e5
});
test('AHC legal promotion indices and en passant',()=>{
 const g=new Chess('4k3/P7/8/8/8/8/7p/4K3 w - - 0 1'),s=state(g),a=encode('ahc',s);
 for(const [i,p] of [...'qrbn'].entries())assert.equal(a.indices[s.legal.indexOf('a7a8'+p)],(48*64+56)*4+i);
 const ep=new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
 assert.equal(encode('ahc',state(ep)).tokens[43*104+100],1);
});
test('AHC mode dispatches to its own engine and rejects incorrect output',async()=>{
 const s=state(new Chess());const target=s.legal.at(-1);
 const b=new Backends(async(mode,data)=>{assert.equal(mode,'ahc');return data.indices.map((_,i)=>i)}, {});
 assert.equal(await b.choose(s),target);
 await assert.rejects(new Backends(async()=>[0],{}).choose(s),/Invalid model output/);
 const p=new Practice();p.update({mode:'ahc'});assert.equal(p.snapshot().mode,'ahc');
});
test('AHC repetition flags and earliest-position padding',()=>{
 const g=new Chess(),history=[g.fen()];
 for(const m of ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']){g.move(m);history.push(g.fen())}
 const e=encode('ahc',state(g,history));assert.equal(e.historyCount,7);
 assert.equal(e.tokens[101],1);assert.equal(e.tokens[102],1);
 const fresh=encode('ahc',state(new Chess()));assert.equal(fresh.historyCount,0);
 for(let h=0;h<8;h++)assert.equal(fresh.tokens[8*104+12*h],1);
});
