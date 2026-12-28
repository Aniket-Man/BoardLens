import {sacrificeCandidate,verifyOffer,skillFor} from './classify.mjs';
import {Chess} from './lib/chess.mjs';
export const code=m=>m.from+m.to+(m.promotion||'');
const lines={'e4':'B00 King’s Pawn','d4':'A40 Queen’s Pawn','c4':'A10 English','Nf3':'A04 Réti','e4 e5':'C20 Open Game','e4 c5':'B20 Sicilian','e4 e6':'C00 French','e4 c6':'B10 Caro-Kann','e4 d5':'B01 Scandinavian','e4 Nf6':'B02 Alekhine','e4 e5 Nf3 Nc6 Bc4':'C50 Italian','e4 e5 Nf3 Nc6 Bb5':'C60 Ruy Lopez','e4 e5 Nf3 Nf6':'C42 Petrov','d4 Nf6':'A45 Indian','d4 d5':'D00 Closed Game','d4 d5 c4':'D06 Queen’s Gambit','d4 d5 c4 e6':'D30 Queen’s Gambit Declined','d4 d5 c4 c6':'D10 Slav','d4 d5 c4 dxc4':'D20 Queen’s Gambit Accepted'};
export function opening(line){return Object.entries(lines).filter(([k])=>(line+' ').startsWith(k+' ')).sort((a,b)=>b[0].length-a[0].length)[0]?.[1]||'Unclassified'}
export function snapshot(moves,i){
 const fen=moves[i].before,g=new Chess(fen);
 return {fen,turn:g.turn(),inCheck:g.isCheck(),elo:[1500,1500],history:moves.slice(Math.max(0,i-7),i+1).map(m=>m.before),legal:g.moves({verbose:true}).map(code)}
}
export function play(g,u){return g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})}
export function variation(fen,pv){
 const g=new Chess(fen),out=[];
 for(const u of pv.slice(0,6)){try{out.push(play(g,u).san)}catch{break}}
 return out.join(' ')
}
export const REVIEW_VERSION=3;
export const points=x=>1/(1+Math.exp(-0.00368208*x));
export const grade=x=>x>=.2?'Blunder ??':x>=.1?'Mistake ?':x>=.05?'Inaccuracy ?!':x>=.02?'Good':x>0?'Excellent':'Best';
export const fmt=x=>Math.abs(x)>95000?(x<0?'−':'')+'M'+(100000-Math.abs(x)):(x>0?'+':'')+(x/100).toFixed(2);
// Full-game cache: one bounded MultiPV search per position; the following position
// can supply the recorded move evaluation even when it is not in the top two.
export class ReviewContext {
 constructor(engine,moves,level){
  this.engine=engine;this.moves=moves;this.level=level;this.cache=new Map();this.terminal=[];
  const g=new Chess(moves[0].before);for(const m of moves){play(g,code(m));this.terminal.push(g.isCheckmate()?99999:g.isDraw()?0:null)}
 }
 position(i){
  const moves=this.moves,s=snapshot(i===moves.length?moves.concat([{before:moves.at(-1).after}]):moves,i);
  return {...s,review:true,startFen:moves[0].before,gameMoves:moves.slice(0,i).map(code)}
 }
 async roots(i,deep=false){
  const key=i+':'+deep;if(this.cache.has(key))return this.cache.get(key);
  const s=this.position(i),e=this.engine;
  if(!s.legal.length)return [];
  e.fish.depth=deep?[17,20][this.level]:[14,18][this.level];
  e.fish.ms=deep?[420,850][this.level]:[160,320][this.level];
  let lines;
  try{lines=await e.stockfishMulti(s,2)}catch{
   const best=await e.stockfish(s),other=s.legal.filter(x=>x!==best.move);
   lines=other.length?[best,await e.stockfish(s,other)]:[best]
  }
  if(!lines.length||lines.some(x=>!Number.isFinite(x.score)||!x.pv?.length))throw Error('Incomplete review position');
  this.cache.set(key,lines);
  // Retain only nearby position results; persisted full-game grades live in IndexedDB.
  for(const k of this.cache.keys())if(Number(k.split(':')[0])<i-2)this.cache.delete(k);
  return lines;
 }
 async initial(i){
  const m=this.moves[i],u=code(m),lines=await this.roots(i),best=lines[0],second=lines[1]||null;
  let played=lines.find(x=>x.move===u);
  if(this.terminal[i]!==null)played={move:u,score:this.terminal[i],pv:[u],depth:best.depth};
  else if(!played){
   const after=(await this.roots(i+1))[0];
   let score=-after.score;if(score>95000)score--;
   played={move:u,score,pv:[u,...after.pv],depth:after.depth,child:true};
  }
  return {best,second,played};
 }
 async verify(i,seed){
  const m=this.moves[i],u=code(m),lines=await this.roots(i,true),best=lines[0],second=lines[1]||null;
  let played=lines.find(x=>x.move===u);
  if(this.terminal[i]!==null)played={move:u,score:this.terminal[i],pv:[u],depth:best.depth};
  else if(!played){
   const e=this.engine;e.fish.depth=[17,20][this.level];e.fish.ms=[300,650][this.level];
   played=await e.stockfish(this.position(i),[u]);
  }
  return {best,second,played,verified:best.move===seed.best.move&&best.depth>=12&&played.depth>=10};
 }
}
export async function evaluate(engine,moves,i,level,context=null){
 const m=moves[i],s=snapshot(moves,i),u=code(m),sign=m.color==='w'?1:-1;
 s.review=true;s.startFen=moves[0].before;s.gameMoves=moves.slice(0,i).map(code);
 const game=context?null:new Chess(s.startFen);if(game){for(const move of s.gameMoves)play(game,move);play(game,u);}
 const search=async roots=>{const v=await engine.stockfish(s,roots);if(!Number.isFinite(v.score))throw Error('Missing score');return v};
 let best,played,second,verified=false;
 if(context&&level<2){
  const seed=await context.initial(i);({best,played,second}=seed);
  const loss=points(best.score)-points(played.score),gap=second?points(best.score)-points(second.score):0;
  // Cheap structural gate for possible sacrifices; only the deeper real search can award Brilliant.
  const offer=second&&sacrificeCandidate(m,{...best,depth:12},{...played,depth:12},{...second,depth:12},Math.max(0,loss)).length;
  const critical=loss>=.045||offer||(best.move===u&&gap>.12&&best.depth<12)||played.score>best.score+35||Math.abs(best.score)>95000||Math.abs(played.score)>95000;
  if(critical){({best,played,second,verified}=await context.verify(i,seed))}
  if(played.score>best.score&&!played.child){second=best;best=played;verified=false}
  // Separate deep budget for puzzle/offer verification only, not all routine moves.
  engine.fish.depth=[17,20][level];engine.fish.ms=[420,850][level];
 }else{
  engine.fish.depth=[14,18,22][level];engine.fish.ms=[450,1100,2400][level];
  const playedSearch=async best=>game.isCheckmate()?{move:u,score:99999,pv:[u],depth:best.depth}:game.isDraw()?{move:u,score:0,pv:[u],depth:best.depth}:best.move===u?best:await search([u]);
  best=await search([]);played=await playedSearch(best);
  if(played.score>best.score)best=played;
  if(points(best.score)-points(played.score)>=.05){
   engine.fish.depth+=3;engine.fish.ms+=800;
   const deep=await search([]);verified=deep.move===best.move&&deep.depth>=12;best=deep;played=await playedSearch(best);if(played.score>best.score){best=played;verified=false}
  }
  const other=s.legal.filter(x=>x!==best.move);second=other.length?await search(other):null;
  if(second&&second.score>best.score){[best,second]=[second,best];verified=false}
 }
 const loss=Math.max(0,points(best.score)-points(played.score)),gap=second?points(best.score)-points(second.score):0;
 let label=grade(loss);
 const prefix=moves.slice(0,i+1).map(m=>m.san).join(' ');
 if(!second)label='Forced';
 else if(moves[0].before===new Chess().fen()&&lines[prefix]&&loss<.05)label='Book';
 else if(u===best.move&&gap>.12&&best.score>=-60&&best.depth>=12&&second.depth>=12)label='Great !';
 else if(u===best.move)label='Best';
 else if(loss<.02)label='Excellent';
 else if(loss>=.1&&best.score>160&&played.score<=20&&loss<.2)label='Miss ×';
 let sacrifice=null;
 const offered=sacrificeCandidate(m,best,played,second,loss);
 if(offered.length&&label!=='Book'){
  const after=snapshot(moves.slice(0,i+1).concat([{before:m.after}]),i+1);
  after.review=true;after.startFen=s.startFen;after.gameMoves=[...s.gameMoves,u];
  if(context){engine.fish.depth=[19,21][level];engine.fish.ms=[650,1000][level]}
  const accepted=await engine.stockfish(after,offered);
  sacrifice=verifyOffer(m,accepted);
  if(sacrifice)label='Brilliant !!';
 }
 const san=variation(s.fen,[best.move]),theme=best.score>95000?'Forced mate':s.inCheck?'Escape check':san.includes('x')?'Capture':san.includes('+')?'Check':best.score<0?'Defence':'Improvement';
 const solution=[best.move];
 if(verified&&loss>=.1&&gap>.045&&second?.depth>=10&&best.score>-250){
  const g=new Chess(s.fen);play(g,best.move);
  for(let j=1;j<5&&best.pv?.[j+1]&&!g.isGameOver();j+=2){
   play(g,best.pv[j]);if(g.isGameOver())break;
   const position=snapshot(g.history({verbose:true}).concat([{before:g.fen()}]),j+1);
   const main=await engine.stockfish(position,[]);
   if(main.depth<10||main.move!==best.pv[j+1])break;
   const alternatives=position.legal.filter(u=>u!==main.move);
   if(alternatives.length){
    const alt=await engine.stockfish(position,alternatives);
    if(alt.depth<10||!(points(main.score)-points(alt.score)>.045))break
   }
   play(g,main.move);solution.push(best.pv[j],main.move)
  }
 }
 return {version:REVIEW_VERSION,sacrifice,skill:skillFor(m,moves[i-1],{loss}),solution,loss,label,theme,level,playedDepth:played.depth,side:m.color,before:best.score*sign,after:played.score*sign,cp:Math.max(0,best.score-played.score),depth:best.depth,best:best.move,san,pv:variation(s.fen,best.pv),reply:variation(s.fen,played.pv),second:second&&variation(s.fen,second.pv),puzzle:verified&&loss>=.1&&gap>.045&&second?.depth>=10&&best.score>-250,phase:i<16?'Opening':m.before.split(' ')[0].replace(/[^qrnbQRNB]/g,'').length<=5?'Endgame':'Middlegame'}
}
