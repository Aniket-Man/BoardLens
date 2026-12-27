// BoardLens original conservative material-offer classifier.
// Public semantics: https://support.chess.com/en/articles/8572705
import {Chess} from './lib/chess.mjs';
const values={p:1,n:3,b:3,r:5,q:9,k:0};
const u=m=>m.from+m.to+(m.promotion||'');
const apply=(g,s)=>g.move({from:s.slice(0,2),to:s.slice(2,4),promotion:s[4]});
export function material(g,side){return g.board().flat().reduce((v,p)=>v+(p?(p.color===side?1:-1)*values[p.type]:0),0)}
// Only voluntary, fresh, directly capturable moved pieces. Quiet offers are intentionally conservative.
export function sacrificeCandidate(m,best,played,second,loss){
 if(!second||best.depth<12||played.depth<12||second.depth<12||loss>.04||played.score< -45||second.score>=350||m.promotion||m.piece==='p'||m.piece==='k')return [];
 const g=new Chess(m.after),base=material(new Chess(m.before),m.color);
 const candidates=g.moves({verbose:true}).filter(a=>a.to===m.to&&a.captured===m.piece);
 return candidates.filter(a=>{
  const clone=new Chess(g.fen());clone.move(a);
  if(base-material(clone,m.color)<1)return false;
  // Reject direct profitable/equal recaptures, including exchanges and poisoned offers with immediate refunds.
  if(clone.moves({verbose:true}).some(r=>r.to===a.to&&r.captured&&base-material(new Chess(r.after),m.color)<1))return false;
  return true
 }).map(u)
}
export function verifyOffer(m,reply){
 const g=new Chess(m.after),base=material(new Chess(m.before),m.color);
 if(!reply?.pv?.length||reply.depth<12||reply.score>45)return null;
 try{
  let first;
  for(let i=0;i<Math.min(6,reply.pv.length);i++){
   const a=apply(g,reply.pv[i]);if(!i){first=a;if(a.to!==m.to||a.captured!==m.piece)return null}
   if(i>=1&&i%2===1&&base-material(g,m.color)<1)return null;
   if(g.isDraw())return null;
   if(g.isCheckmate())break;
  }
  if(reply.pv.length<4&&!g.isCheckmate())return null;
  const deficit=base-material(g,m.color);
  return deficit>=1?{piece:m.piece,target:m.to,reply:first.san,investment:deficit}:null
 }catch{return null}
}
export function skillFor(m,previous,q){
 if(q.loss>=.05)return '';
 if(m.san.startsWith('O-O'))return 'King safety';
 if(m.captured&&previous?.to===m.to)return 'Recaptures';
 if(m.captured)return 'Captures';
 if(['n','b'].includes(m.piece)&&m.from[1]===(m.color==='w'?'1':'8'))return 'Development';
 if(m.san.includes('+')||m.san.includes('#'))return 'Forcing moves';
 return ''
}
