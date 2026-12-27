import {Chess} from './lib/chess.mjs';
import {Tracker} from './tracker.mjs';
const start=new Chess().fen().split(' ')[0];
const placement=g=>g.fen().split(' ')[0];

// Only reconnect to a unique forward path, never to a rewind or a guessed turn.
export function reconnect(frame,checkpoint,now=Date.now()){
 if(!checkpoint||frame.placement===start||checkpoint.source!=='Overlay')return null;
 try{
  const g=new Chess();g.loadPgn(checkpoint.pgn);
  if(g.fen()!==checkpoint.fen||g.history().join(' ')!==checkpoint.line)return null;
  if(placement(g)===frame.placement)return {game:g,reason:'Session restored'};
  const elapsed=now-checkpoint.time;
  if(!(elapsed>=0&&elapsed<=30*60*1000)||g.isGameOver()||checkpoint.result!=='*')return null;
  const tracker=new Tracker();tracker.game=g;tracker.placement=placement(g);
  const prior=g.history().length;
  if(!tracker.observe(frame.placement)||tracker.game!==g||g.history().length<=prior)return null;
  if(frame.clock&&['w','b'].includes(frame.clock)&&frame.clock!==g.turn())return null;
  return {game:g,reason:'Resumed · '+(g.history().length-prior)+' missed '+(g.history().length-prior===1?'move':'moves')}
 }catch{return null}
}
