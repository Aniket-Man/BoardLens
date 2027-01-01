import {Chess} from './lib/chess.mjs';
export const uci=m=>m.from+m.to+(m.promotion||'');
export const start=new Chess().fen().split(' ')[0];
export function position(fen){
 const g=new Chess(fen),side=g.turn();
 for(const color of ['w','b']){
  const pieces=g.board().flat().filter(p=>p?.color===color);
  const count=t=>pieces.filter(p=>p.type===t).length;
  const promoted=['q','r','b','n'].reduce((a,t)=>a+Math.max(0,count(t)-(t==='q'?1:2)),0);
  if(pieces.length>16||count('p')+promoted>8)throw Error('Check the number of pieces.');
  if(color!==side&&g.isAttacked(pieces.find(p=>p.type==='k').square,side))throw Error('The king in check must move.');
 }
 const [,turn,rights,ep]=fen.split(' ');
 for(const [flag,k,r] of [['K','e1','h1'],['Q','e1','a1'],['k','e8','h8'],['q','e8','a8']]){
  const color=k==='e1'?'w':'b';
  if(rights.includes(flag)&&!(g.get(k)?.type==='k'&&g.get(k).color===color&&g.get(r)?.type==='r'&&g.get(r).color===color))throw Error('Check castling rights.');
 }
 if(ep!=='-'){
  const pawn=g.get(ep[0]+(turn==='w'?5:4));
  if(g.get(ep)||g.get(ep[0]+(turn==='w'?7:2))||pawn?.type!=='p'||pawn.color===turn)throw Error('Check the en passant square.');
 }
 return g;
}
export function candidates(placement){
 return ['w','b'].flatMap(side=>{
  try{return [position(placement+' '+side+' '+(placement===start?'KQkq':'-')+' - 0 1')]}catch{return []}
 });
}
export function snapshot(g,history){
 return {fen:g.fen(),turn:g.turn(),history,legal:g.moves({verbose:true}).map(uci),
  elo:[1600,1600],inCheck:g.isCheck(),searchMs:450};
}
export async function line(engine,id,game,active,update){
 const g=new Chess(game.fen()),history=game.history({verbose:true}).map(m=>m.before);
 const moves=[];
 for(let i=0;i<4&&!g.isGameOver()&&active();i++){
  history.push(g.fen());
  const s=snapshot(g,history.slice(-8));
  const fish=id==='stockfish'?await engine.stockfish(s):null;
  const move=fish?fish.move:(await engine.rank(id,s))[0]?.move;
  if(!active())return;
  if(!s.legal.includes(move))throw Error('No legal suggestion');
  const root=move;
  for(const u of fish&&fish.pv?.[0]===move?fish.pv.slice(0,6):[move]){
   const found=g.moves({verbose:true}).find(m=>uci(m)===u);
   if(!found)break;
   moves.push(g.move(found).san);
  }
  update(moves.join(' '),i===0?root:null,fish?.score);
  if(fish)break;
 }
}

export function draftBoard(placement){
 const cells=placement.replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(+n)).split('');
 const index=sq=>(8-Number(sq[1]))*8+sq.charCodeAt(0)-97;
 return {
  get(sq){
   const c=cells[index(sq)];
   return c==='.'?null:{color:c===c.toUpperCase()?'w':'b',type:c.toLowerCase()};
  },
  set(sq,c){cells[index(sq)]=c},
  placement(){return cells.join('').match(/.{8}/g).join('/').replace(/\.+/g,d=>String(d.length))}
 };
}

export const scanEngines=['stockfish','maia'];
export function forSide(roots,black){
 return roots.find(g=>g.turn()===(black?'b':'w'))||roots[0];
}
