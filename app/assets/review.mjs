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
