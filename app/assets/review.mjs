import {REVIEW_VERSION} from './coach.mjs';
export const current=q=>q?.version===REVIEW_VERSION&&typeof q.best==='string'&&Number.isFinite(q.after);
export function cachedStats(entry,game){
 if(!entry||!(entry.line===game.line||game.line.startsWith(entry.line+' ')))return [];
 return (entry.stats||[]).slice(0,game.line.split(' ').length).map(q=>current(q)?q:null)
}
const symbols={Brilliant:['!!','#198d96'],Great:['!','#3768b6'],Best:['★','#38834d'],Excellent:['✓','#458852'],Good:['✓','#718c43'],Book:['▤','#9b784c'],Forced:['↪','#617182'],Inaccuracy:['?!','#b88a22'],Mistake:['?','#cf7828'],Blunder:['??','#bd3941'],Miss:['×','#b84b6e']};
export function annotation(q){
 const name=q?.label?.split(' ')[0]||'';
 const [symbol,color]=symbols[name]||['','#617182'];
 return {name,symbol,color}
}
export function targets(stats,side,kind){
 return stats.flatMap((q,i)=>current(q)&&q.side===side&&(kind==='mistake'?q.loss>=.05:['Best','Great','Brilliant'].includes(annotation(q).name))?[i+1]:[])
}
export function nextTarget(stats,side,kind,n){
 const a=targets(stats,side,kind);return a.find(x=>x>n)??a[0]??null
}
export const grades=['Brilliant','Great','Book','Best','Excellent','Good','Inaccuracy','Mistake','Miss','Blunder','Forced'];
export function moveAccuracy(loss){if(loss<=0)return 100;return Math.min(100,Math.max(0,103.1668*Math.exp(-.04354*100*Math.max(0,loss))-3.1669))}
export function reportStats(stats,side){
 const a=stats.filter(q=>current(q)&&q.side===side),counts=Object.fromEntries(grades.map(x=>[x,0])),skills={};
 for(const q of a){const name=annotation(q).name;if(name in counts)counts[name]++;if(q.skill)skills[q.skill]=(skills[q.skill]||0)+1}
 return {counts,skills,total:a.length,accuracy:a.length?a.reduce((n,q)=>n+moveAccuracy(q.loss),0)/a.length:null}
}
export function reportPlayer(headers,side){
 const name=side==='w'?'White':'Black',v=headers[name],elo=Number(headers[name+'Elo']);
 return {name:v&&v!=='?'?v:name,elo:Number.isFinite(elo)&&elo>0?elo:null}
}
export function clockData(game,moves){
 const comments=new Map(game.getComments().map(x=>[x.fen,x.comment])),out=[],last={w:null,b:null};
 const base=game.getHeaders().TimeControl?.match(/^(\d+)(?:\+\d+)?$/);
 if(base)last.w=last.b=Number(base[1]);
 out.push({...last});
 for(const m of moves){const pattern=comments.get(m.after)?.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/);
  last[m.color]=pattern?Number(pattern[1])*3600+Number(pattern[2])*60+Number(pattern[3]):null;out.push({...last})}
 return out
}
export function clockText(seconds){if(seconds==null)return '—';const n=Math.floor(seconds);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
export function captured(moves,n,side){return moves.slice(0,n).filter(m=>m.color===side&&m.captured).map(m=>m.captured)}
