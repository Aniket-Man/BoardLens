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
  if(mode==='ahc'){
    // DSC v1: newest board first; every historical board uses current mover orientation.
    const boards=s.history?.length?s.history:[s.fen];
    const past=boards.slice(-8).reverse().map(parse);
    const real=past.length-1;
    while(past.length<8)past.push(past.at(-1));
    const tokens=new Array(6656).fill(0);
    past.forEach((p,i)=>perspective(p,cur.white).forEach((q,j)=>{if(q)tokens[j*104+i*12+q-1]=1;}));
    const castles=cur.white?'KQkq':'kqKQ';
    const ep=cur.ep!=='-'&&s.legal.some(m=>m.slice(2,4)===cur.ep&&
      cur.a[square(m.slice(0,2))]===(cur.white?1:7)&&m[0]!==m[2]);
    const posKey=f=>f===s.fen?parts.slice(0,4).join(' '):f.split(' ').slice(0,4).join(' ');
    const parts=s.fen.split(' ');if(!ep)parts[3]='-';
    const repetitions=boards.filter(f=>posKey(f)===posKey(parts.join(' '))).length;
    for(let j=0;j<64;j++){
      for(let k=0;k<4;k++)tokens[j*104+96+k]=Number(cur.castles.includes(castles[k]));
      tokens[j*104+101]=Number(repetitions>=2);
      tokens[j*104+102]=Number(repetitions>=3);
      tokens[j*104+103]=Math.min(cur.half,100);
    }
    if(ep)tokens[(square(cur.ep)^(cur.white?0:56))*104+100]=1;
    return {count,tokens,ratings:[player,opponent],historyCount:real,
      indices:s.legal.map(m=>{const [a,b]=location(m,cur.white);return (a*64+b)*4+(m[4]?'qrbn'.indexOf(m[4]):0);})};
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
