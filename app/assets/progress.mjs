export const bands=['Beginner','Improver','Intermediate','Advanced','Expert','Master'];
export function band(score){return Math.max(0,Math.min(5,Math.floor(score/400)-1))}
export function progress(events,today=new Date().toDateString()){
 const p={rating:1000,xp:0,day:0,count:0,levels:bands.map(()=>0),due:{},unique:new Set()};
 for(const e of events){
  const clean=e.result==='solved',first=!p.unique.has(e.id);
  if(first&&e.rating)p.rating=Math.max(400,Math.min(2799,p.rating+Math.round(32*(Number(clean)-1/(1+10**((e.rating-p.rating)/400))))));
  p.unique.add(e.id);
  const prev=p.due[e.id],streak=clean?(prev?.streak||0)+1:0;
  p.due[e.id]={streak,time:e.time+[10,1440,4320,10080,43200][Math.min(4,streak)]*60000};
  if(clean&&(!prev||prev.time<=e.time)){
   p.xp+=10;p.count++;if(e.day===today)p.day++;
   if(e.rating)p.levels[band(e.rating)]++
  }
 }
 p.level=band(p.rating);return p
}
