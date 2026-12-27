import {askCoach} from './localai.mjs';
import {speech,takeaway} from './mentor.mjs';
import {hintLayer,resultPanel} from './feedback.mjs';
import {goalStrip,poster} from './studio.mjs';
import {board as preview} from './board.mjs';
import {Chess} from './lib/chess.mjs';
import {play,code} from './coach.mjs';
import {squares,sound,gestures} from './board.mjs';
import {bands,progress} from './progress.mjs';
import {store} from './archive.mjs';
export function trainer({train,make,say,btn,group,choice,enter,active,personal,review,leave}){
 let events=[],generation=0;
 const logs=async()=>events=(await store()).filter(e=>e.attempt).sort((a,b)=>a.time-b.time);
 const due=(p,id)=>p.due[id]?.time||0;
 const mine=()=>personal().map(({r,i})=>{
  const q=r.stats[i];return {id:r.id+'/'+i,fen:r.moves[i].before,line:q.solution||[q.best],theme:q.theme,game:r.id,i}
 });
 async function menu(){
  leave();
  const token=++generation;train.replaceChildren(say('Loading puzzles…'));await logs();if(token!==generation||!active())return;
  const p=progress(events),list=mine().sort((a,b)=>due(p,a.id)-due(p,b.id)),goal=+localStorage.goal9||5;
  const level=choice([['auto','Match my rating'],...bands.map((b,i)=>[i,b+' · '+(400+400*i)+'–'+(799+400*i)])],localStorage.level9||'auto',v=>localStorage.level9=v);
  const themes=[['','All themes'],['fork','Fork'],['pin','Pin'],['skewer','Skewer'],['discoveredAttack','Discovered attack'],['defensiveMove','Defence'],['mateIn1','Mate in one'],['mateIn2','Mate in two'],['endgame','Endgame']];
  const themesList=choice(themes,localStorage.themeDrill||'',v=>localStorage.themeDrill=v);
  themesList.setAttribute('aria-label','Puzzle theme');
  const filters=make('label','Theme','difficulty');filters.append(themesList);
  const next=btn('Start puzzle',()=>general(),'primary');
  const saved=JSON.parse(localStorage.resume9||'null');
  const resume=saved&&(!saved.game||list.some(x=>x.id===saved.id));
  const hero=make('div','','billboard purple');poster(hero,true);
  hero.append(make('small','TACTICS   /   '+p.xp+' XP'),make('h2','General puzzles'),say('100,000 Lichess puzzles'));
  const options=make('label','Difficulty','difficulty');level.setAttribute('aria-label','Difficulty');options.append(level);
  train.className='library';train.replaceChildren(goalStrip(p,goal),hero,options,filters,next);
  if(resume){
   const cont=btn('',()=>show(saved),'resume'),g=new Chess(saved.fen);
   for(const u of saved.line.slice(0,saved.step||0))play(g,u);
   cont.setAttribute('aria-label','Continue puzzle');cont.append(preview(g.fen(),null,true),make('strong','Continue puzzle'),make('span','›'));train.append(cont)
  }
  const section=make('div','','personal');section.append(make('h2','From my games'));
  if(list.length){
   section.append(say(list.filter(x=>due(p,x.id)<=Date.now()).length+' ready · '+list.length+' saved'),btn('Practise mistakes',()=>show(list[0])));
   const more=make('details');more.append(make('summary','All saved mistakes'));
   for(const [i,x] of list.entries()){
    const row=btn('',()=>show(x),'resume');row.append(preview(x.fen,null,true),make('strong','Mistake '+(i+1)),say(due(p,x.id)>Date.now()?'Later':'Ready'));more.append(row)
   }
   section.append(more)
  }else section.append(say('Review a game to practise the moves you missed.'),btn('Review games',()=>review()));
  train.append(section);
  const details=make('details');details.append(make('summary','Level history and daily goal'),choice([3,5,10,20].map(x=>[x,x+' puzzles a day']),goal,v=>{localStorage.goal9=v;if(localStorage.owner9)localStorage['changed:'+localStorage.owner9+':goal9']=Date.now();menu()}));
  bands.forEach((b,i)=>details.append(say(b+' · '+p.levels[i]+' clean solves')));train.append(details,say('Puzzle collection · Lichess CC0'))
 }
 async function general(){
  const token=++generation,p=progress(events),level=localStorage.level9||'auto',k=level==='auto'?p.level:+level;
  const get=async i=>(await fetch('./packs/'+i+'.json')).json();
  try{
   const ids=(await get('index')).flatMap((v,i)=>v===k?[i]:[]),offset=Math.floor(Math.random()*ids.length);
   const theme=localStorage.themeDrill;let best;
   for(let i=0;i<ids.length;i++){
    const a=await get(ids[(i+offset)%ids.length]);if(token!==generation||!active())return;
    const candidates=theme?a.filter(x=>x[4].split(' ').includes(theme)):a;
    const options=candidates.filter(x=>!p.unique.has(x[0]));
    if(options.length){const target=level==='auto'?p.rating:400*k+600;
     const pool=options.sort((a,b)=>Math.abs(a[3]-target)-Math.abs(b[3]-target)).slice(0,24);
     best=pool[Math.floor(Math.random()*pool.length)];break}
    best??=candidates[0]
   }
   if(!best){train.replaceChildren(say('No puzzles for that combination. Try a different theme or level.'),btn('Change filters',menu));return}
   const [id,fen,moves,rating,tags]=best,g=new Chess(fen),line=moves.split(' '),last=play(g,line.shift());
   show({id,fen:g.fen(),line,rating,theme:tags,last:{from:last.from,to:last.to}})
  }catch{if(active())train.replaceChildren(say('Could not load the puzzle.'),btn('Retry',general))}
 }
 function show(x){
  enter();train.className='solving';const token=++generation;
  const board=make('div','','miniBoard big'),note=say('Find the best move.'),tools=group(),title=make('h2');
  note.setAttribute('aria-live','polite');
  let g,from='',step=0,hint=0,busy=false,done=false,last,assisted=!!x.assisted;
  const valid=()=>token===generation&&active()&&board.isConnected;
  function save(){localStorage.resume9=JSON.stringify({...x,step,assisted})}
  function draw(){
   Array.from(steps.children).forEach((e,i)=>e.classList.toggle('filled',done||i*2<step));
   const u=x.line[step],selected=hint?u?.slice(0,2):from;
   board.replaceChildren(squares(g,{clickable:true,flip:x.fen.split(' ')[1]==='b',last,selected,targets:hint?[]:from?g.moves({square:from,verbose:true}).map(m=>m.to):[]}))
   if(hint&&u)note.textContent=hintLayer(board,g,u,hint)
  }
  function reset(n=0){
   g=new Chess(x.fen);last=x.last;from='';hint=0;step=0;
   while(step<n)last=play(g,x.line[step++]);
   title.textContent=(g.turn()==='w'?'White':'Black')+' to move'+(x.rating?' · '+x.rating:' · My game');draw();save()
  }
  function record(result){
   const time=Date.now(),attempt=crypto.randomUUID(),e={time,attempt,id:x.id,result,rating:x.rating,day:new Date(time).toDateString()};
   events.push(e);store('attempt:'+attempt,e).catch(()=>note.textContent='Could not save progress. Check storage.')
  }
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function finish(reveal){
   const before=progress(events);done=true;draw();localStorage.removeItem('resume9');record(reveal?'shown':assisted?'assisted':'solved');
   title.textContent=reveal?'Solution':g.isCheckmate()?'Checkmate':'Puzzle complete';
   if(!reveal){
    note.before(resultPanel(make,before,progress(events),assisted,+localStorage.goal9||5));
    setTimeout(()=>{if(valid())sound(assisted?'correct':'perfect')},g.isCheckmate()?490:315)
   }
   note.textContent=g.history().join(' ')+' · '+x.theme.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/\b(short|long|veryLong|oneMove|crushing|advantage)\b/g,'').trim();
   tools.replaceChildren(btn('Next puzzle',async()=>{
    if(!x.game)return general();
    const p=progress(events),next=mine().find(y=>y.id!==x.id&&due(p,y.id)<=Date.now());
    if(next)show(next);else menu()
   },'primary'),btn('Retry',()=>show({...x,step:0,assisted:true})),btn('All puzzles',menu));
   if(!reveal){
    const line=make('details','','lineDetails');line.append(make('summary','Review solution'),note);tools.after(line);
    requestAnimationFrame(()=>{if(valid()&&tools.firstChild.getBoundingClientRect().bottom>innerHeight)tools.firstChild.scrollIntoView({block:'nearest'})})
   }
   const lesson=takeaway(g.history({verbose:true}));
   tools.after(speech('Coach · Takeaway',lesson),askCoach('Puzzle theme: '+x.theme+'. '+lesson+' How can I spot this pattern next time?'));
   if(x.game)tools.append(btn('Original game',()=>review(x.game,x.i)))
  }
  async function move(m){
   if(busy||done||!valid())return;
   busy=true;from='';hint=0;last=g.move(m);draw();
   if(code(m)!==x.line[step]&&!g.isCheckmate()){
    sound('wrong');note.textContent='Try again from the start.';record('wrong');assisted=true;save();await wait(580);
    if(valid()){reset();busy=false}return
   }
   sound(last);step++;
   if(step>=x.line.length||g.isCheckmate())return finish(false);
   note.textContent='Correct. Find the continuation.';await wait(410);if(!valid())return;
   last=play(g,x.line[step++]);sound(last);draw();save();busy=false
  }
  gestures(board,(sq,drag)=>{
   if(busy||done)return;
   if(drag)from=drag;
   if(g.get(sq)?.color===g.turn()){if(sq!==from){hint=0;note.textContent='Choose a destination.'}from=sq;draw();return}
   if(!from)return;
   const a=g.moves({square:from,verbose:true}).filter(m=>m.to===sq);
   if(a.length===1)move(a[0]);else if(a.length)note.replaceChildren(...a.map(m=>btn(m.san,()=>{note.textContent='';move(m)})));
   else note.textContent='Choose a legal destination.'
  });
  tools.append(btn('Hint',()=>{
   if(busy)return;if(hint===2){hint=0;from='';note.textContent='Find the best move.';draw();return}assisted=true;save();hint++;from=x.line[step].slice(0,2);
   sound('hint');draw()
  }),btn('Restart',()=>{if(!busy){reset();note.textContent='Try again.'}}),btn('Solve',async()=>{
   if(busy)return;busy=true;assisted=true;reset();note.textContent='Watch the line.';
   for(const u of x.line){await wait(580);if(!valid())return;last=play(g,u);sound(last);draw()}
   finish(true)
  }));
  const badge=make('div',x.game?'FROM MY GAMES':'GENERAL PUZZLES','eyebrow');
  const steps=make('div','','steps');steps.setAttribute('aria-hidden','true');
  for(let i=0;i<x.line.length;i+=2)steps.append(make('i'));
  badge.append(steps);train.replaceChildren(badge,title,board,note,tools);reset(x.step||0);window.scrollTo(0,0)
 }
 return {menu,show,cancel:()=>generation++}
}
