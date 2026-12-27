import {Chess} from './lib/chess.mjs';
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export function speech(title,text){
 const card=document.createElement('section');card.className='mentor';
 const img=document.createElement('img');img.src='./mentor.png';img.alt='BoardLens coach';
 const copy=document.createElement('div'),heading=document.createElement('strong'),p=document.createElement('p');
 heading.textContent=title;p.textContent=text;copy.append(heading,p);card.append(img,copy);return card
}
export function focus(games,side,due,now=Date.now()){
 const topics=new Map(),drills=[],seen=new Set();
 let reviewed=0,worst=null;
 for(const game of games){
  if(game.assist)continue;
  game.stats.forEach((q,i)=>{
   if(!q||q.side!==side(game))return;
   reviewed++;
   if(q.loss<.1)return;
   const entry={game,i,q},topic=topics.get(q.theme)||{name:q.theme,count:0,games:new Set(),entry};
   topic.count++;topic.games.add(game.id);topics.set(q.theme,topic);
   if(!worst||q.loss>worst.q.loss)worst=entry;
   const id=game.id+'/'+i;
   if(q.puzzle&&(!due[id]||due[id].time<=now)){
    const key=game.initial+' '+game.line.split(' ').slice(0,i).join(' ');
    if(!seen.has(key)){drills.push(entry);seen.add(key)}
   }
  })
 }
 const ranked=[...topics.values()].sort((a,b)=>b.games.size-a.games.size||b.count-a.count);
 drills.sort((a,b)=>topics.get(b.q.theme).games.size-topics.get(a.q.theme).games.size||b.q.loss-a.q.loss);
 return {reviewed,worst,ranked,drills}
}
export function explain(m,q){
 const player=m.color==='w'?'White':'Black',next=q.reply?.split(' ')[1];
 if(q.sacrifice)return player+' offers the '+names[q.sacrifice.piece]+'. Even after '+q.sacrifice.reply+', the engine finds compensation. Compare the continuation to see why.';
 if(m.san===q.san)return m.san.endsWith('#')?player+' delivered checkmate.':m.san+' matches the engine’s top move. '+(q.pv?.split(' ')[1]?'Look at the reply '+q.pv.split(' ')[1]+'.':'');
 if(q.loss<.02&&!q.san.endsWith('#'))return m.san+' keeps roughly the same engine evaluation as '+q.san+'.'+(next?' Watch for '+next+'.':'');
 if(q.san.endsWith('#'))return player+' could end the game with '+q.san+'. Look at which squares the king cannot escape to.';
 if(next?.endsWith('#'))return m.san+' allows mate with '+next+'. Compare it with '+q.san+'.';
 const alt=new Chess(m.before).move(q.san);
 const why=alt.san.startsWith('O-O')?'castles the king':alt.promotion?'promotes to a '+names[alt.promotion]:alt.captured?'takes the '+names[alt.captured]+' on '+alt.to:alt.san.endsWith('+')?'checks the king':'moves the '+names[alt.piece]+' to '+alt.to;
 return player+' played '+m.san+'. '+q.san+' '+why+'.'+(next?' After '+m.san+', watch for '+next+'.':'')
}
export function lineFrames(fen,line){
 const g=new Chess(fen),frames=[{fen,label:'Start'}];
 for(const san of line.split(/\s+/).filter(Boolean)){
  try{const move=g.move(san);frames.push({fen:g.fen(),move,label:move.san})}catch{break}
 }
 return frames
}
export function takeaway(history){
 const first=history[0],last=history.at(-1);
 if(!first)return 'Review the solution one move at a time.';
 if(last.san.endsWith('#'))return first===last?first.san+' leaves the king in check with no legal escape.':'The sequence starts with '+first.san+' and ends in checkmate with '+last.san+'.';
 if(first.promotion)return first.san+' promotes the pawn to a '+names[first.promotion]+'.';
 if(first.captured)return first.san+' takes the '+names[first.captured]+' on '+first.to+'.';
 if(first.san.endsWith('+'))return first.san+' forces a response to check.';
 return 'Replay '+first.san+' and look for the squares the '+names[first.piece]+' controls from '+first.to+'.'
}
