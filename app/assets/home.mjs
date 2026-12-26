import {Backends} from './backends.mjs';
import {saveGame,restore,store,start} from './archive.mjs';
import {evaluate,fmt,opening,snapshot,code,play,variation} from './coach.mjs';
import {Chess} from './lib/chess.mjs';
import {editLayout} from './layout.mjs';
const $=id=>document.getElementById(id);
const make=(name,text='',cls='')=>{const el=document.createElement(name);el.textContent=text;el.className=cls;return el};
const btn=(label,run,cls='')=>{const b=make('button',label,cls);b.onclick=run;return b};
const paths=['M3 10L12 3 21 10V21H15V14H9V21H3Z','M7 20H18L16 16H9L7 20ZM9 16L15 9 10 12 5 10 11 4 10 2Q22 4 16 16','M3 12A9 9 0 1 0 6 5L3 8M3 3V8H8M12 7V12L16 15','M4 20V12M12 20V4M20 20V9','M3 6H9M13 6H21M3 12H15M19 12H21M3 18H6M10 18H21M9 4V8H13V4ZM15 10V14H19V10ZM6 16V20H10V16Z'];
function thumbnail(fen,m){
 const el=make('div','','miniBoard');const pieces='PNBRQKpnbrqk';
 const cells=fen.split(' ')[0].replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(+n));
 for(const [i,c] of [...cells].entries()){
  const sq=make('div','',(i%8+Math.floor(i/8))%2?'dark':'');
  if(m&&[m.from,m.to].includes('abcdefgh'[i%8]+(8-Math.floor(i/8))))sq.classList.add('last');
  if(c!=='.'){const icon=make('span','','piece');icon.style.backgroundPosition=pieces.indexOf(c)*100/11+'% center';sq.append(icon)}
  el.append(sq);
 }
 return el;
}
export function setupHome(state,back,redraw){
 const main=document.querySelector('main'),home=$('home'),practice=$('practice'),history=$('games'),review=$('reviewPane'),prefs=$('preferences');
 let page='',selected=null,run=0;
 const train=make('div'),insights=make('div');
 main.append(train,insights);
 const pages={Home:home,Games:history,Training:train,Insights:insights,Settings:prefs,Practice:practice,Analysis:review};
 const nav=make('nav');document.body.append(nav);
 const tabs=['Home','Games','Training'];
 const labelFor=k=>({Training:'Puzzles',Analysis:'Game review',Practice:'Play offline'}[k]||k);
 const backButton=btn('‹ Back',()=>window.boardLensBack()); document.querySelector('header').prepend(backButton);
 tabs.forEach((key,i)=>{
  const b=btn('',()=>go(key));b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+paths[[0,2,1,3,4][i]]+'"/></svg>'+labelFor(key);nav.append(b)
 });
 let all=[],timer,epoch=0;
 const engine=new Backends(null),say=t=>make('p',t,'sub'),group=(...items)=>{const box=make('div','','tools');box.append(...items);return box};
 const choice=(items,value,fn)=>{const el=make('select');items.forEach(([v,t])=>el.add(new Option(t,v)));el.value=value;el.onchange=()=>fn(el.value);return el};
 const sidePicker=(side,fn)=>choice([['w','I played White'],['b','I played Black']],side,fn);
 const side=r=>r.meta.side||r.side||'w',name=r=>r.initial===start?opening(r.line):'Partial game';
 const avg=a=>a.length?Math.round(a.reduce((v,q)=>v+100*Math.exp(-4*q.loss),0)/a.length)+'%':'—';
 const rows=r=>r.stats.filter(Boolean),mine=r=>rows(r).filter(q=>q.side===side(r));
 const save=r=>store('meta:'+r.id,{key:r.id,meta:r.meta});
 async function refresh(){
  const id=++epoch,data=await store(),map=new Map(data.filter(x=>x.key).map(x=>[x.key,x]));
  if(id!==epoch)return;
  all=data.filter(x=>x.pgn).sort((a,b)=>b.time-a.time).map(x=>{
   const extra=map.get(x.id)||{};return {...x,meta:extra.meta||{},stats:extra.stats||[],label:x.source+' · '+new Date(x.time).toLocaleString()}
  });
  for(const r of all){const a=map.get('eval:'+r.id);if(a&&r.line.startsWith(a.line))r.stats=a.stats}
  if(page==='Home')cards($('recent'),2);
  if(page==='Games')games();
 }
 function open(r,index){selected=Object.assign(r,restore(r));go('Analysis',index)}
 function cards(target,limit,query=''){
  target.replaceChildren();const list=all.filter(r=>(name(r)+' '+r.label+' '+r.line+' '+(r.assist?'assisted':'independent')).toLowerCase().includes(query.toLowerCase())).slice(0,limit);
  for(const r of list){
   const b=btn('',()=>open(r),'game'),title=make('div',name(r));
   title.append(make('span',r.label),make('span',(r.meta.result||r.result)+' · '+Math.ceil(r.line.split(' ').length/2)+(r.line.split(' ').length<=2?' move · ':' moves · ')+(mine(r).length?avg(mine(r)):'Not reviewed')+(r.assist?' · Assisted':'')));
   b.append(thumbnail(r.fen||restore(r).fen),title,make('i','Review ›'));target.append(b)
  }
  if(!list.length)target.append(say('No matching games yet. Play offline or import a PGN.'))
 }
 function games(){
  const field=make('input'),list=make('div'),area=make('textarea'),msg=say('');
  field.placeholder='Find an opening, date or move sequence';field.oninput=()=>cards(list,Infinity,field.value);
  area.placeholder='Paste one PGN';area.hidden=true;
  const imp=btn('Import PGN',async()=>{
   if(area.hidden){area.hidden=false;area.focus();imp.textContent='Save PGN';return}
   try{const g=new Chess();g.loadPgn(area.value);if(!g.history().length)throw Error();
    if(all.some(r=>r.pgn===g.pgn())){msg.textContent='Already saved';return}
    localStorage.removeItem('track7Import');saveGame(g,'Import','w');await refresh()
   }catch{msg.textContent='Check the PGN and try again.'}
  });
  history.replaceChildren(field,area,group(imp,btn('My stats',()=>go('Insights'))),msg,list);cards(list,Infinity)
 }
 function analyze(index){
  const r=selected,moves=r.moves;let n=index??moves.length;
  const board=make('div'),info=say(''),detail=make('div','','coach'),list=make('div'),graph=make('div','','graph'),score=make('strong'),pgn=make('textarea');
  pgn.value=r.pgn;pgn.hidden=true;list.id='evalList';
  const meter=make('div','','meter'),caption=say('');
  const level=choice([[0,'Quick · D13'],[1,'Standard · D17'],[2,'Deep · D22']],localStorage.depth7||0,v=>localStorage.depth7=v);
  function seek(i){
   n=Math.max(0,Math.min(i,moves.length));const m=moves[n-1],q=r.stats[n-1],grid=thumbnail(m?m.after:moves[0].before,m);
   grid.classList.add('big');board.replaceChildren(grid);
   meter.style.setProperty('--adv',(50+48*Math.tanh((q?.after||0)/400))+'%');
   caption.textContent=q?('White perspective · '+fmt(q.after)+' · '+(q.loss*100).toFixed(1)+' points lost per 100'):'';
   
   score.textContent=n+' / '+moves.length+'  '+(m?.san||'Start')+(q?'   '+fmt(q.after):'');
   detail.replaceChildren();
   if(q){
    detail.append(make('strong',q.label+' · '+fmt(q.before)+' → '+fmt(q.after)),say(q.theme+' · Stockfish D'+q.depth+' · '+q.phase),make('div','Best line   '+q.pv),say('Played line   '+q.reply+(q.second?'  •  Alternative   '+q.second:'')));
    const msg=say('');
    if(q.loss>=.05){
     const reply=q.reply.split(' ')[1]||'';
     detail.append(say(reply.endsWith('#')?'Your opponent can checkmate immediately with '+reply+'.':q.san.endsWith('#')?'You missed checkmate in one.':reply.includes('x')?'Your opponent can capture with '+reply+'. Compare the best line.':q.theme==='Escape check'?'Compare ways to get out of check.':q.theme==='Capture'?'Look for the stronger capture on '+q.best.slice(2,4)+'.':'Compare the reply after your move with the best line.'))
    }
    detail.append(group(btn('Retry',()=>exercise(r,n-1,false)),btn('Show best',()=>{const g=new Chess(m.before);const best=play(g,q.best);const el=thumbnail(g.fen(),best);el.classList.add('big');board.replaceChildren(el);msg.textContent='Best move · '+q.san}),btn('Maia',async()=>{
     try{const s=snapshot(moves,n-1),v=(await back.rank('maia',s))[0].move;msg.textContent='Maia 1500 · '+variation(s.fen,[v])+(v===q.best?' · Agrees with Stockfish':'')}catch{msg.textContent='Maia unavailable'}
    })),msg)
   }
   Array.from(list.children).forEach((b,j)=>b.classList.toggle('seen',n===j+1))
  }
  function summary(){
   const a=rows(r);info.textContent=!a.length?'Choose your colour, then tap Analyse game.':'Estimated accuracy · White '+avg(a.filter(x=>x.side==='w'))+' · Black '+avg(a.filter(x=>x.side==='b'))+' · '+a.length+'/'+moves.length;
   graph.replaceChildren();
   r.stats.forEach((q,i)=>{if(!q)return;const b=btn('',()=>seek(i+1));b.style.setProperty('--p',(50+47*Math.tanh(q.after/400))+'%');b.title=fmt(q.after);graph.append(b);
    const tag=list.children[i].lastChild;tag.textContent=q.label+'   '+fmt(q.after);tag.style.color=q.loss>=.2?'#ff8181':q.loss>=.1?'#ffb775':q.loss>=.05?'#f8da79':'#80eac2'
   });seek(n)
  }
  moves.forEach((m,i)=>{const b=btn(m.before.split(' ')[5]+(m.color==='w'?'. ':'… ')+m.san,()=>seek(i+1));b.append(make('span','›'));list.append(b)});
  const grade=btn('Analyse game',async()=>{
   if(grade.dataset.busy){run++;grade.dataset.busy='';grade.textContent='Resume';level.disabled=false;return}
   const token=++run;grade.dataset.busy='1';level.disabled=true;
   try{
    for(let i=0;i<moves.length;i++){
     if(token!==run)return;if(r.stats[i]?.level===+level.value)continue;
     grade.textContent='Pause · '+(i+1)+'/'+moves.length;
     const q=await evaluate(engine,moves,i,+level.value);if(token!==run)return;
     r.stats[i]=q;await store('eval:'+r.id,{key:'eval:'+r.id,line:r.line,stats:r.stats});summary()
    }
    grade.textContent='Review complete';grade.disabled=true; jump.hidden=!mistakes().length; if(!jump.hidden)jump.click()
   }catch(e){grade.textContent='Resume';info.textContent=e.message}
   finally{if(token===run){grade.dataset.busy='';level.disabled=false}}
  },'primary');
  const mistakes=()=>r.stats.flatMap((q,i)=>q?.side===side(r)&&q.loss>=.05?[i+1]:[]);
  const jump=btn('Next mistake',()=>{const a=mistakes();if(a.length)seek(a.find(x=>x>n)||a[0])});
  jump.hidden=!mistakes().length;
  const options=make('details');options.append(make('summary','Analysis settings and game details'));
  level.onchange=()=>{localStorage.depth7=level.value;grade.disabled=false;grade.textContent='Analyse again'};
  const correction=btn('Save edited copy',async()=>{
   try{const g=new Chess();g.loadPgn(pgn.value);if(!g.history().length)throw Error();
   if(all.some(x=>x.pgn===g.pgn())){info.textContent='Already saved';return}
   localStorage.removeItem('track7Correction');saveGame(g,'Correction',side(r),r.assist);go('Games')
   }catch{info.textContent='Check the moves in your PGN.'}
  });correction.hidden=true;
  const remove=btn('Delete game',async()=>{
   if(remove.textContent==='Delete game'){remove.textContent='Confirm delete';return}
   run++;await Promise.all([r.id,'meta:'+r.id,'eval:'+r.id].map(k=>store(k,null)));go('Games')
  });
  const auto=btn('Replay moves',()=>{if(timer){clearInterval(timer);timer=null;auto.textContent='Replay moves';return}if(n===moves.length)seek(0);auto.textContent='Stop';timer=setInterval(()=>{seek(n+1);if(n===moves.length)auto.click()},1250)});
  const player=sidePicker(side(r),v=>{r.meta.side=v;save(r);jump.hidden=!mistakes().length});
  player.setAttribute('aria-label','Which side did you play?');
  options.append(say('Analysis speed and game result'),group(level,choice(['*','1-0','0-1','½–½'].map(x=>[x,x==='*'?'Result unknown':x]),r.meta.result||r.result,v=>{r.meta.result=v;save(r)})),group(btn('Practice here',()=>practiceAt(n?moves[n-1].after:moves[0].before)),btn('Edit PGN',()=>{pgn.hidden=!pgn.hidden;correction.hidden=pgn.hidden;pgn.select()})),pgn,correction,remove);
  if(rows(r).length===moves.length){grade.textContent='Reviewed';grade.disabled=true}
  else if(rows(r).length)grade.textContent='Resume review';
  review.replaceChildren(group(player,grade),info,board,meter,group(btn('‹ Prev',()=>seek(n-1)),score,btn('Next ›',()=>seek(n+1))),group(jump,auto),detail,graph,caption,options,make('h2','Moves'),list);summary()
 }
 function practiceAt(fen){state.reset(fen);go('Practice')}
 function puzzles(){
  const found=new Map();
  for(const r of all)if(r.initial===start)r.stats.forEach((q,i)=>{
   if(q?.puzzle&&q.side===side(r)){
    const fen=(r.moves||=restore(r).moves)[i].before,key=fen.split(' ').slice(0,4).join(' ');
    if(!found.has(key))found.set(key,{r,i,due:r.meta[i]?.due||0})
   }
  });
  return [...found.values()].sort((a,b)=>a.due-b.due)
 }
 function training(){solving=false;backButton.hidden=true;document.querySelector('header .crest').hidden=false;
  const a=puzzles(),due=a.filter(p=>p.due<=Date.now());
  train.replaceChildren(make('h2',a.length?due.length+' ready to solve':'Learn from your games'),say(a.length?'Try the move you missed.':'Open a saved game, choose your colour and tap Analyse game. Clear mistakes become puzzles here.'),a.length?btn('Start puzzle',()=>exercise(a[0].r,a[0].i,true),'primary'):btn('Choose a game',()=>go('Games'),'primary'));
  for(const [j,p] of a.entries())train.append(btn('Puzzle '+(j+1)+'  ·  '+(p.due>Date.now()?new Date(p.due).toLocaleDateString():'Ready'),()=>exercise(p.r,p.i,true),'game'))
 }
 function exercise(r,i,scheduled){
  if(page!=='Training')go('Training');solving=true;backButton.hidden=false;document.querySelector('header .crest').hidden=true;
  const m=r.moves[i],q=r.stats[i],board=thumbnail(m.before),note=say('Tap a piece, then its destination.'),g=new Chess(m.before);
  let from='',done=false;board.classList.add('big');
  if(m.color==='b'){board.style.transform='rotate(180deg)';board.querySelectorAll('.piece').forEach(p=>p.style.transform='rotate(180deg)')}
  function finish(ok){
   if(done)return;done=true;
   if(scheduled){const streak=ok?(r.meta[i]?.streak||0)+1:0;r.meta[i]={streak,due:Date.now()+[10,1440,4320,10080,43200][Math.min(4,streak)]*60000};save(r)}
   note.textContent=(ok?'Correct! ':'Solution · ')+q.pv+' · '+q.theme+' · You played '+m.san+' ('+fmt(q.before)+' → '+fmt(q.after)+')';
   train.append(group(btn('Original game',()=>open(r,i+1)),btn('Play from here',()=>practiceAt(m.before)),btn('Next',()=>{const p=puzzles().find(x=>x.due<=Date.now()&&(x.r!==r||x.i!==i));if(p)exercise(p.r,p.i,true);else training()})))
  }
  Array.from(board.children).forEach((cell,j)=>cell.onclick=()=>{
   if(done)return;const sq='abcdefgh'[j%8]+(8-Math.floor(j/8));
   if(g.get(sq)?.color===m.color){from=sq;board.querySelector('.last')?.classList.remove('last');cell.classList.add('last');return}
   const legal=g.moves({verbose:true}).filter(v=>v.from===from&&v.to===sq);
   if(!legal.length){note.textContent='Select a legal move';return}
   if(legal.length>1){note.replaceChildren(...legal.map(v=>btn(v.san,()=>finish(code(v)===q.best))));return}
   finish(code(legal[0])===q.best)
  });
  train.replaceChildren(make('h2',m.color==='w'?'White to move':'Black to move'),board,note,group(btn('Reveal',()=>finish(false)),btn('All puzzles',training)));window.scrollTo(0,0)
 }
 function report(days=30){
  const games=all.filter(r=>r.time>Date.now()-days*86400000),a=games.flatMap(mine);
  insights.replaceChildren(choice([7,30,90].map(d=>[d,'Last '+d+' days']),days,v=>report(+v)),make('h2',avg(a)+' estimated accuracy'),say(games.length+' games · '+a.length+' reviewed moves · '+a.filter(q=>q.loss>=.2).length+' blunders'));
  const cp=a.filter(q=>q.cp<90000);if(cp.length)insights.append(say('Average centipawn loss · '+Math.round(cp.reduce((n,q)=>n+q.cp,0)/cp.length)));
  for(const phase of ['Opening','Middlegame','Endgame'])insights.append(say(phase+'   '+avg(a.filter(q=>q.phase===phase))));
  for(const b of [false,true])insights.append(say((b?'Assisted':'Independent')+'   '+avg(games.filter(r=>!!r.assist===b).flatMap(mine))));
  insights.append(make('h2','Missed opportunities'));
  for(const t of new Set(a.filter(q=>q.loss>=.1).map(q=>q.theme)))insights.append(say(t+' · '+a.filter(q=>q.theme===t&&q.loss>=.1).length));
  insights.append(make('h2','Opening repertoire'));
  for(const t of new Set(games.map(name))){const g=games.filter(r=>name(r)===t);const finished=g.filter(r=>['1-0','0-1','½–½','1/2-1/2'].includes(r.meta.result||r.result)),won=finished.filter(r=>(r.meta.result||r.result)===(side(r)==='w'?'1-0':'0-1'));insights.append(say(t+' · '+g.length+' games · '+avg(g.flatMap(mine))+(finished.length?' · '+Math.round(100*won.length/finished.length)+'% wins':'')))}
  insights.append(btn('Train from mistakes',()=>go('Training'),'primary'))
 }
 let solving=false;
 window.boardLensBack=()=>{
  if(guide.open){guide.close();return true}
  if(page==='Home')return false;
  if(solving){go('Training');return true}
  go(['Analysis','Insights'].includes(page)?'Games':'Home');return true
 };
 function go(name,index){
  solving=false;
  backButton.hidden=tabs.includes(name);
  $('toSettings').hidden=name==='Settings';
  document.querySelector('header .crest').hidden=!backButton.hidden;
  clearInterval(timer);timer=null;run++;page=name;document.body.dataset.screen=name;
  if(name!=='Practice')state.pause();
  Object.entries(pages).forEach(([k,v],i)=>{v.hidden=k!==name;nav.children[i]?.classList.toggle('current',k===name||k==='Games'&&['Insights','Analysis'].includes(name))});
  $('heading').textContent=name==='Home'?'BoardLens':labelFor(name);
  if(name==='Home'||name==='Games')refresh().catch(()=>{(name==='Home'?$('recent'):history).textContent='Storage unavailable'});
  if(name==='Analysis')analyze(index);
  if(name==='Training')training();
  if(name==='Insights')report();
  if(name==='Settings')editLayout($('layoutEditor'));
  if(name==='Practice')redraw();
  window.scrollTo(0,0)
 }
 const guide=$('lesson');
 function lesson(i){
  const steps=[['Record a game','Tap Record game. Allow floating controls, share your entire screen, then open the chessboard. Keep private information off screen.'],['Ask for help','Tap Hint and choose an engine. The arrow disappears by itself. Tap the turn to correct it. Hide shrinks the controls to a knight.'],['Review your moves','Tap Menu → Stop recording → Save and stop. In Games, open your game, choose your colour and tap Analyse game.']];
  guide.replaceChildren(make('small','QUICK START   '+(i+1)+' / 3'),make('h2',steps[i][0]),make('p',steps[i][1],'sub'));
  const row=make('div','','buttons');row.append(btn(i?'Back':'Skip',()=>i?lesson(i-1):guide.close()),btn(i===2?'Got it':'Next',()=>i===2?guide.close():lesson(i+1),'primary'));guide.append(row);
  if(!guide.open)guide.showModal();
 }
 guide.onclose=()=>localStorage.setItem('intro6','1');
 $('tour').onclick=()=>lesson(0);$('toPractice').onclick=()=>go('Practice');$('toSettings').onclick=()=>go('Settings');$('toHistory').onclick=()=>go('Games');
 window.addEventListener('storage',e=>{if(e.key==='updated7')refresh();if(e.key==='boardlens.layout'&&page==='Settings')editLayout($('layoutEditor'))});
 if(!localStorage.migrated7){
 for(const k of ['previous','record'])try{const r=JSON.parse(localStorage.getItem(k));if(r?.pgn){const g=new Chess();g.loadPgn(r.pgn);saveGame(g,'Overlay','w')}}catch{}
 localStorage.migrated7='1'
 }
 $('toPuzzles').onclick=()=>go('Training');
 $('how').onclick=()=>lesson(0);
 const native=globalThis.ChessVisionNative;
 let sharing=false;
 function sync(){
  const on=!!native?.isSharing?.();
  if(on===sharing)return;
  sharing=on;
  $('liveState').textContent=on?'SCREEN SHARING ON':'FROM ANOTHER APP';
  $('liveTitle').textContent=on?'Open your chessboard':'Record a chess game';
  $('liveHelp').textContent=on?'Keep the whole board visible. Recognised moves are saved in Games.':'Share your screen, then open your chessboard. BoardLens saves the moves on this phone.';
  $('live').textContent=on?'Stop recording':'Record game';
  $('live').classList.toggle('stop',on);
  if(!on)refresh()
 }
 $('live').onclick=()=>{
  sync();
  if(sharing){native.endCapture();return}
  state.pause();native?.startCapture?.()
 };
 setInterval(()=>{if(!document.hidden)sync()},800);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync();if(page==='Home'||page==='Games')refresh()}});
 go('Home');sync();
 return ()=>{if(guide.open)guide.close();go('Practice')};
}
