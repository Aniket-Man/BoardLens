const CODE=' PNBRQKpnbrqk';
const square=s=>(s.charCodeAt(0)-97)+8*(Number(s[1])-1);
function parse(str){
  const [pos,side,castles,ep,half,full]=str.split(' ');
  const a=new Array(64).fill(0);
  let rank=7,file=0;
  for(const c of pos){
    if(c==='/'){rank--;file=0;}
    else if(c>='1'&&c<='8')file+=Number(c);
    else a[8*rank+file++]=CODE.indexOf(c);
  }
  return {a,white:side==='w',castles,ep,half:Number(half),full:Number(full)};
}
const invert=q=>q===0?0:q<=6?q+6:q-6;
function perspective(position,white){return white?[...position.a]:position.a.map((_,i)=>invert(position.a[i^56]));}
function history(list,n){
  const tail=list.slice(-n);
  return [...Array(Math.max(0,n-tail.length)).fill(tail[0]),...tail].map(parse);
}
function location(m,white){const f=white?0:56; return [square(m.slice(0,2))^f,square(m.slice(2,4))^f];}
export function encode(mode,s){
  const cur=parse(s.fen);
  const count=s.legal.length;
  if(count<1||count>256)throw new Error('No supported legal moves.');
  const [player,opponent]=cur.white?s.elo:[s.elo[1],s.elo[0]];
  if(mode==='rodent')return {count,fen:s.fen,moves:s.legal,elo:player,ms:s.searchMs||750,personality:s.personality||'dynamic'};
  if(mode==='chessformer'){
    const meta=[cur.white?0:1,...Array.from('KQkq',(c,i)=>cur.castles.includes(c)?i+2:-1).filter(i=>i>=0)];
    if(cur.ep!=='-')meta.push(6+cur.ep.charCodeAt(0)-97);
    const pieces=cur.a.flatMap((q,i)=>q?[q<=6?72:73,74+(q-1)%6,80+i%8,88+Math.floor(i/8)]:[]);
    const froms=[...new Set(s.legal.map(m=>square(m.slice(0,2))))].sort((a,b)=>a-b);
    const promos=[...new Set(s.legal.filter(m=>m.length===5).map(m=>m.slice(0,4)))];
    if(froms.length>16||promos.length>24||pieces.length>128)throw Error('Unsupported Chessformer position');
    const indices=s.legal.flatMap(m=>[froms.indexOf(square(m.slice(0,2))),square(m.slice(2,4)),m.length===5?promos.indexOf(m.slice(0,4)):-1,m.length===5?'nbrq'.indexOf(m[4]):-1]);
    return {count,meta:[...meta,...Array(6-meta.length).fill(-1)],pieces:[...pieces,...Array(128-pieces.length).fill(-1)],ratings:s.elo,clocks:[...(s.clockSeconds||[-1,-1]),s.incrementSeconds??-1],froms:[...froms,...Array(16-froms.length).fill(-1)],promos:[...promos.flatMap(m=>[froms.indexOf(square(m.slice(0,2))),square(m.slice(2,4))]),...Array(48-promos.length*2).fill(-1)],indices};
  }
  if(mode==='maia'){
    const t=new Array(6144).fill(0);
    history(s.history,8).forEach((p,i)=>perspective(p,p.white).forEach((q,j)=>{if(q)t[j*96+i*12+q-1]=1;}));
    return {count,tokens:t,player,opponent,indices:s.legal.map(m=>{const [a,b]=location(m,cur.white); return m.length===5?4096+(((a%8)*8+b%8)*4)+'qrbn'.indexOf(m[4]):64*a+b;})};
  }
  const board=history(s.history,3).flatMap(p=>perspective(p,cur.white));
  const k=cur.white?'KQkq':'kqKQ';
  // Chess.js state exposes whether side to move is in check via the snapshot.
  const ply=(cur.full-1)*2+(cur.white?0:1);
  const meta=[(player-1600)/1000,(opponent-1600)/1000,Math.min(ply,180)/90,Math.min(cur.half,100)/100,
    ...Array.from(k,c=>Number(cur.castles.includes(c))),Number(Boolean(s.inCheck)),
    ...Array.from({length:9},(_,i)=>Number(i===(cur.ep==='-'?8:cur.ep.charCodeAt(0)-97)))];
  const legal=s.legal.map(m=>{const [a,b]=location(m,cur.white);return a*320+b*5+(m.length===5?' nbrq'.indexOf(m[4]):0);});
  return {count,board,meta,legal:[...legal,...Array(256-count).fill(-1)]};
}
