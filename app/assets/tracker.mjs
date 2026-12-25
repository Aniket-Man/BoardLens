import {Chess} from './lib/chess.mjs';
import {code} from './core.mjs';
const board=g=>g.fen().split(' ')[0],start=board(new Chess());
const square=i=>'abcdefgh'[i%16]+(8-(i>>4));
const flat=s=>s.replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(+n));
// Work on an isolated copy. Use chess.js legal 0x88 moves without SAN generation in the search.
function path(origin,target,max){
 const g=new Chess(origin.fen({forceEnpassantSquare:true})),dest=flat(target);
 let nodes=0;
 for(let depth=1;depth<=max;depth++){
  const matches=[];
  function search(left,line){
   const now=flat(board(g));let delta=0;
   for(let i=0;i<64;i++)if(now[i]!==dest[i])delta++;
   if(!left){if(!delta)matches.push(line);return}
   if(delta>4*left)return;
   for(const m of g._moves()){
    const i=(m.from>>4)*8+m.from%16,j=(m.to>>4)*8+m.to%16;
    if((left===1||depth===3&&left===3)&&now[i]===dest[i]&&now[j]===dest[j])continue;
    if(++nodes>6500||matches.length>1)return;
    g._makeMove(m);search(left-1,[...line,{from:square(m.from),to:square(m.to),promotion:m.promotion}]);g._undoMove();
   }
  }
  search(depth,[]);
  if(nodes>6500||matches.length>1)return null;
  if(matches.length)return matches[0];
 }
 return null;
}
function seeds(p){
 const games=[];
 for(const s of ['w','b'])try{
  const g=new Chess(p+' '+s+' - - 0 1');
  if(!g._isKingAttacked(s==='w'?'b':'w'))games.push(g);
 }catch{}
 return games;
}
export class Tracker {
 constructor(){this.reset()}
 reset(){this.game=null;this.placement='';this.anchor=null;this.reason='Waiting'}
 observe(p){
  const before=this.placement;this.placement=p;
  if(this.game&&board(this.game)===p)return true;
  if(this.game)this.anchor=this.game;
  this.game=null;
  const choices=seeds(p);
  if(!choices.length)return false;
  if(this.anchor){
   const a=this.anchor;
   if(board(a)===p){this.game=a;this.reason='Recovered';return true}
   const history=a.history({verbose:true});
   const back=history.findLastIndex?history.findLastIndex(m=>m.before.split(' ')[0]===p):history.map(m=>m.before.split(' ')[0]).lastIndexOf(p);
   const moves=path(a,p,back>=0?1:3);
   if(moves){for(const m of moves)a.move(m);this.game=a;this.reason=moves.length===1?'Tracked':'Recovered '+moves.length+' moves';return true}
   if(back>=0){for(let i=history.length;i>back;i--)a.undo();this.game=a;this.reason='Rewound';return true}
  }
  if(p===start){this.game=new Chess();this.reason='Start';return true}
  if(before&&before!==p){
   const hits=[];
   for(const g of seeds(before)){const m=path(g,p,1);if(m){g.move(m[0]);hits.push(g)}}
   if(hits.length===1){this.game=hits[0];this.reason='Resynced · partial';return true}
  }
  if(choices.length===1){this.game=choices[0];this.reason='Check · partial';return true}
  this.reason='Turn unknown';return false;
 }
 turn(side){
  if(!this.placement)return false;
  if(this.game?.turn()===side)return true;
  const g=seeds(this.placement).find(g=>g.turn()===side);if(!g)return false;
  this.game=g;this.anchor=null;this.reason='Manual';return true;
 }
 snapshot(mode,elo=[1100,1100]){
  if(!this.game)return null;
  const g=this.game,h=g.history({verbose:true}),fen=g.fen({forceEnpassantSquare:true});
  return {fen,mode,elo,history:[...h.slice(-7).map(m=>m.before),fen],turn:g.turn(),inCheck:g.isCheck(),legal:g.moves({verbose:true}).map(code),ended:g.isGameOver()};
 }
}
