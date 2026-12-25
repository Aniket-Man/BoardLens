import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {Tracker} from '../app/assets/tracker.mjs';
const see=(t,g)=>t.observe(g.fen().split(' ')[0]);
test('midgame and next unseen move',()=>{let g=new Chess(),t=new Tracker();g.move('e4');g.move('e5');assert(!see(t,g));g.move('Nf3');assert(see(t,g));assert.equal(t.game.turn(),'b')});
test('preserve manual confirmation, two skipped plies and undo',()=>{let g=new Chess(),t=new Tracker();see(t,g);g.move('e4');see(t,g);t.turn('b');assert.equal(t.game.fen({forceEnpassantSquare:true}),g.fen({forceEnpassantSquare:true}));g.move('d5');g.move('exd5');assert(see(t,g));assert.deepEqual(t.game.history(),g.history());g.undo();assert(see(t,g));assert.equal(g.fen(),t.game.fen())});
test('unique three ply recovery',()=>{let g=new Chess(),t=new Tracker();see(t,g);for(const m of ['e4','d5','exd5'])g.move(m);assert(see(t,g));assert.deepEqual(g.history(),t.game.history())});
test('check constrains turn',()=>{const t=new Tracker();assert(t.observe('4k3/8/8/8/8/8/4R3/4K3'));assert.equal(t.game.turn(),'b');assert(!t.turn('w'))});
