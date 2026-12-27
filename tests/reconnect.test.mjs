import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {reconnect} from '../app/assets/reconnect.mjs';
function fixture(line){
 const g=new Chess();
 for(const m of line.split(' ').filter(Boolean))g.move(m);
 return {source:'Overlay',time:100,fen:g.fen(),line,pgn:g.pgn(),placement:g.fen().split(' ')[0],clock:g.turn(),result:'*'}
}
const game=fixture('e4 e5 Nf3 Nc6 Bc4');
test('rejects ambiguous move order, new board, corrupt or unrelated scores',()=>{
 for(const frame of [fixture(game.line+' Bc5 O-O Nf6'),fixture(''),fixture('d4 d5')])assert.equal(reconnect(frame,game,120),null);
 assert.equal(reconnect(game,{...game,pgn:'invalid'},120),null)
});
test('honours clock and time limits on inferred continuations',()=>{
 const f=fixture(game.line+' Bc5');
 assert.equal(reconnect({...f,clock:'b'},game,120),null);
 assert.equal(reconnect(f,game,1800101),null);
 assert.equal(reconnect(f,{...game,result:'1-0'},120),null)
});
test('restores rights and full history through a missed castle',()=>{
 const f=fixture(game.line+' Bc5 O-O Bb6');
 const r=reconnect(f,game,120);
 assert.equal(r.game.fen(),f.fen);assert.equal(r.game.history().join(' '),f.line)
});
test('preserves en passant and accepts a missed mate',()=>{
 for(const [line,m] of [['e4 a6 e5 d5','exd6'],['f3 e5 g4','Qh4#']]){
  const f=fixture(line+' '+m);
  assert.equal(reconnect(f,fixture(line),120).game.fen(),f.fen)
 }
});
