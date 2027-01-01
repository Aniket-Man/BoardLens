import {scanner} from './scan.mjs';
import {reportPanel,playerRow,notation} from './review-report.mjs';
import {cachedStats,current,annotation,targets,nextTarget,clockData,reportStats,moveAccuracy} from './review.mjs';
import {hintLayer} from './feedback.mjs';
import {modelSettings,askCoach} from './localai.mjs';
import {speech,focus,explain,lineFrames} from './mentor.mjs';
import {goalStrip,poster} from './studio.mjs';
import {progress} from './progress.mjs';
import {account} from './account.mjs';
import {trainer} from './trainer.mjs';
import {board as thumbnail,appearance,sound,prefs as visuals} from './board.mjs';
import {Backends} from './backends.mjs';
import {forgetOverlay,saveGame,restore,store,start} from './archive.mjs';
import {evaluate,ReviewContext,fmt,opening,snapshot,code,play,variation} from './coach.mjs';
import {Chess} from './lib/chess.mjs';
import {editLayout} from './layout.mjs';
const $=id=>document.getElementById(id);
const make=(name,text='',cls='')=>{const el=document.createElement(name);el.textContent=text;el.className=cls;return el};
const btn=(label,run,cls='')=>{const b=make('button',label,cls);b.onclick=run;return b};
const paths=['M3 10L12 3 21 10V21H15V14H9V21H3Z','M7 20H18L16 16H9L7 20ZM9 16L15 9 10 12 5 10 11 4 10 2Q22 4 16 16','M3 12A9 9 0 1 0 6 5L3 8M3 3V8H8M12 7V12L16 15','M4 20V12M12 20V4M20 20V9','M3 6H9M13 6H21M3 12H15M19 12H21M3 18H6M10 18H21M9 4V8H13V4ZM15 10V14H19V10ZM6 16V20H10V16Z'];
export function setupHome(state,back,redraw){
 const main=document.querySelector('main'),home=$('home'),practice=$('practice'),history=$('games'),review=$('reviewPane'),prefs=$('preferences');
 let page='',selected=null,run=0;
 poster($('forest'));
 modelSettings($('aiDownload'));
 appearance($('appearance'));
 queueMicrotask(()=>account($('account'),refresh));
 const train=make('div'),insights=make('div');
 train.id='training';main.append(train,insights);
 const pages={Home:home,Games:history,Training:train,Insights:insights,Settings:prefs,Practice:practice,Analysis:review,Scan:$('scanAnalysis')};
 const stopScan=scanner(pages.Scan,back,()=>go('Scan'));
 const nav=make('nav');document.body.append(nav);
 const tabs=['Home','Games','Training'];
 const labelFor=k=>({Insights:'My coach',Training:'Puzzles',Analysis:'Game review',Practice:'Play offline'}[k]||k);
 const backButton=btn('‹ Back',()=>window.boardLensBack()); document.querySelector('header').prepend(backButton);
 tabs.forEach((key,i)=>{
  const b=btn('',()=>go(key));b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+paths[[0,2,1,3,4][i]]+'"/></svg>'+labelFor(key);if(key==='Training')b.querySelector('path').setAttribute('d','M3 4H9C7 -1 17 -1 15 4H21V10C16 8 16 16 21 14V21H14C16 16 8 16 10 21H3V14C8 16 8 8 3 10Z');nav.append(b)
 });
 let schedule={},all=[],timer,epoch=0;
 const say=t=>make('p',t,'sub'),group=(...items)=>{const box=make('div','','tools');box.append(...items);return box};
 const choice=(items,value,fn)=>{const el=make('select');items.forEach(([v,t])=>el.add(new Option(t,v)));el.value=value;el.onchange=()=>fn(el.value);return el};
 const sidePicker=(side,fn)=>choice([['w','I played White'],['b','I played Black']],side,fn);
 const side=r=>r.meta.side||r.side||'w',name=r=>r.initial===start?opening(r.line):'Partial game';
 const avg=a=>a.length?Math.round(a.reduce((v,q)=>v+moveAccuracy(q.loss),0)/a.length)+'%':'—';
 const rows=r=>r.stats.filter(Boolean),mine=r=>rows(r).filter(q=>q.side===side(r));
 const save=r=>store('meta:'+r.id,{key:r.id,meta:r.meta});
 async function refresh(){
  const id=++epoch,data=await store(),map=new Map(data.filter(x=>x.key).map(x=>[x.key,x]));
  if(id!==epoch)return;
  all=data.filter(x=>x.pgn).sort((a,b)=>b.time-a.time).map(x=>{
   const extra=map.get(x.id)||{};return {...x,meta:extra.meta||{},stats:[],label:x.source+' · '+new Date(x.time).toLocaleString()}
  });
  for(const r of all){const a=map.get('eval:'+r.id);r.stats=cachedStats(a,r)}
  schedule=progress(data.filter(e=>e.attempt).sort((a,b)=>a.time-b.time)).due;
  if(page==='Home'){cards($('recent'),2);$('daily').replaceChildren(goalStrip(progress(data.filter(e=>e.attempt).sort((a,b)=>a.time-b.time)),+localStorage.goal9||5))}
  if(page==='Home'){
   const plan=focus(all.slice(0,30),side,schedule);
   const lead=plan.ranked[0],card=speech('Your coach',lead?lead.name+' · '+lead.count+' missed '+(lead.count===1?'chance':'chances')+'. Tap to review.':plan.reviewed?'No major mistakes in the moves reviewed. Keep practising.':'Review a game to find your first training focus.');
   const button=btn('',()=>go('Insights'),'coachLink');button.append(card,make('span','›'));$('coachHome').replaceChildren(button)
  }
  if(page==='Games')games();
 }
 function open(r,index){selected=Object.assign(r,restore(r));go('Analysis',index)}
 function cards(target,limit,query=''){
  target.replaceChildren();const list=all.filter(r=>(name(r)+' '+r.label+' '+r.line+' '+(r.assist?'assisted':'independent')).toLowerCase().includes(query.toLowerCase())).slice(0,limit);
  for(const r of list){
   const b=btn('',()=>open(r),'game'),title=make('div',name(r));
   title.append(make('span',r.label),make('span',(r.meta.result||r.result)+' · '+Math.ceil(r.line.split(' ').length/2)+(r.line.split(' ').length<=2?' move · ':' moves · ')+(mine(r).length?avg(mine(r)):'Not reviewed')+(r.assist?' · Assisted':'')));
   b.append(thumbnail(r.fen||restore(r).fen,null,true),title,make('i','Review ›'));target.append(b)
  }
  if(!list.length)target.append(say(query?'No matching games.':'Record a game or play offline to see it here.'))
 }
 function games(){
  const field=make('input'),list=make('div'),area=make('textarea'),msg=say('');
  field.placeholder='Find an opening, date or move sequence';field.oninput=()=>cards(list,Infinity,field.value);
  area.placeholder='Paste one PGN';area.hidden=true;
  const importText=async raw=>{
   try{if(typeof raw!=='string'||raw.length>1000000)throw Error();const g=new Chess();g.loadPgn(raw);if(!g.history().length)throw Error();
    const exists=all.find(r=>r.pgn===g.pgn());if(exists){open(exists);return}
    localStorage.removeItem('track7Import');await saveGame(g,'Import','w');await refresh();
    const result=all.find(r=>r.pgn===g.pgn());if(result)open(result);
   }catch{msg.textContent='Choose a valid single-game PGN with legal moves. A board image does not contain the game history.'}
  };
  window.boardLensImportPgn=raw=>{if(page==='Games')importText(raw)};
  const file=make('input');file.type='file';file.accept='.pgn,.txt,application/x-chess-pgn,text/plain';file.hidden=true;file.onchange=async()=>{if(file.files[0])await importText(await file.files[0].text())};
  const pick=btn('Open PGN file',()=>globalThis.ChessVisionNative?.importPgn?globalThis.ChessVisionNative.importPgn():file.click(),'primary');
  const imp=btn('Paste PGN',()=>{if(area.hidden){area.hidden=false;area.focus();imp.textContent='Review PGN';return}importText(area.value)});
  history.replaceChildren(field,area,file,group(pick,imp,btn('My stats',()=>go('Insights'))),msg,list);cards(list,Infinity)
 }
 function analyze(index){
  const r=selected,moves=r.moves;let guided=index!==undefined,n=index??moves.length,showing=false;const headers=r.g.getHeaders(),clocks=clockData(r.g,moves);
  const board=make('div','','reviewBoard'),info=say(''),detail=make('div','','coach'),extras=make('div'),list=make('div'),graph=make('div','','graph'),score=make('strong'),pgn=make('textarea');
  pgn.value=r.pgn;pgn.hidden=true;list.id='evalList';
  const meter=make('div','','meter reviewMeter'),caption=say(''),status=say(''),topPlayer=make('div'),bottomPlayer=make('div'),reportBody=make('div'),controls=make('div','','reviewDock'),summaryTools=make('div'),guideTools=make('div'),boardRow=make('div','','reviewBoardRow');boardRow.append(meter,board);
  const level=choice([[0,'Fast · adaptive'],[1,'Balanced · adaptive'],[2,'Deep · target D22']],localStorage.depth7||'0',v=>localStorage.depth7=v);
  const progressBar=make('progress','','reviewProgress');progressBar.max=moves.length;progressBar.hidden=true;progressBar.setAttribute('aria-label','Game analysis progress');
  const complete=()=>moves.every((_,i)=>current(r.stats[i]));
  const badge=q=>{const a=annotation(q),el=make('span',a.symbol,'reviewBadge');el.style.background=a.color;el.title=a.name;el.setAttribute('aria-label',a.name);return el};
  function draw(fen,m,q,animate=false){
   const flip=side(r)==='b',grid=thumbnail(fen,m,false,flip,animate);grid.classList.add('big');
   if(m&&q){const square=grid.querySelector('[data-square="'+m.to+'"]');square?.append(badge(q));for(const sq of [m.from,m.to])grid.querySelector('[data-square="'+sq+'"]')?.style.setProperty('--quality',annotation(q).color)}
   if(m&&animate&&visuals.motion!=='Off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    if(m.captured){
     const cap=m.flags.includes('e')?m.to[0]+m.from[1]:m.to,cell=grid.querySelector('[data-square="'+cap+'"]'),before=thumbnail(m.before,null,false,flip,false);
     const ghost=before.querySelector('[data-square="'+cap+'"] .piece')?.cloneNode(true);
     if(ghost&&cell){ghost.classList.add('captureGhost');cell.append(ghost);const anim=ghost.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.65)'}],{duration:170});anim.onfinish=()=>ghost.remove()}
    }
    if(m.san.startsWith('O-O')){
     const queen=m.san.startsWith('O-O-O'),rank=m.to[1],to=(queen?'d':'f')+rank,from=(queen?'a':'h')+rank;
     const rook=grid.querySelector('[data-square="'+to+'"] .piece');rook?.animate([{transform:'translateX('+((from.charCodeAt(0)-to.charCodeAt(0))*(flip?-100:100))+'%)'},{transform:'none'}],{duration:visuals.motion==='Smooth'?200:100})
    }
   }
   board.replaceChildren(grid);return grid
  }
  function players(ply){const active=(ply?moves[ply-1].color==='w'?'b':'w':new Chess(moves[0].before).turn()),bottom=side(r),top=bottom==='w'?'b':'w';
   topPlayer.replaceChildren(playerRow(headers,top,moves,ply,clocks,active===top));
   bottomPlayer.replaceChildren(playerRow(headers,bottom,moves,ply,clocks,active===bottom))
  }
  const stop=()=>{clearInterval(timer);timer=null;auto.textContent='Replay moves'};
  function bestView(){
   const m=moves[n-1],q=r.stats[n-1];if(!m||!current(q))return;
   stop();showing=true;const grid=draw(m.before);
   hintLayer(grid,new Chess(m.before),q.best,2);
   players(n-1);status.textContent='Best move · '+q.san+' · before '+m.san;
   best.textContent='Show played move';score.textContent='Before '+m.san;
  }
  function seek(i,quiet=false,suppressAuto=false){
   i=Math.max(0,Math.min(i,moves.length));const sequential=i===n+1&&!quiet;if(!quiet&&i!==n&&moves[i-1]&&reviewSound.checked)sound(moves[i-1]);n=i;showing=false;
   const m=moves[n-1],q=r.stats[n-1];draw(m?m.after:moves[0].before,m,q,sequential);players(n);
   meter.style.setProperty('--adv',(50+48*Math.tanh((q?.after||0)/400)*(side(r)==='w'?1:-1))+'%');
   caption.textContent=q?'White perspective · '+fmt(q.after)+' · Stockfish D'+q.depth+(q.playedDepth<q.depth?' · played D'+q.playedDepth:''):'';
   score.textContent=n+' / '+moves.length+' · '+(m?.san||'Start')+(q?' · '+fmt(q.after):'');
   best.disabled=!current(q);best.textContent='Show best move';status.textContent='';
   prev.disabled=n===0;next.disabled=n===moves.length;
   detail.replaceChildren();extras.replaceChildren();
   if(q){
    const a=annotation(q),title=a.name+' · '+m.san+' · '+fmt(q.after);
    const card=speech(title,'Engine review · '+explain(m,q));card.querySelector('strong').prepend(badge(q));detail.append(card);
    const lines=make('details','','compare');
    lines.append(make('summary','Compare variations · Stockfish'));
    const controls=group(),label=say('');
    function replay(line,at=0){
     stop();showing=true;best.textContent='Show played move';
     const frames=lineFrames(m.before,line);
     if(frames.length<2)return;
     const pos=Math.max(0,Math.min(at,frames.length-1)),f=frames[pos];
     draw(f.fen,f.move);score.textContent='Line '+pos+' / '+(frames.length-1)+' · '+f.label;
     label.textContent=line;status.textContent='Variation · not the recorded game';
     const p=btn('‹',()=>replay(line,pos-1)),nx=btn('›',()=>replay(line,pos+1));
     p.disabled=!pos;nx.disabled=pos===frames.length-1;p.setAttribute('aria-label','Previous line move');nx.setAttribute('aria-label','Next line move');
     controls.replaceChildren(p,btn('Back to game',()=>seek(n,true,true)),nx)
    }
    const tabs=group(btn('Best line',()=>replay(q.pv,1)),btn('Played line',()=>replay(q.reply,1)));
    if(q.second)tabs.append(btn('Alternative',()=>replay(q.second,1)));
    if(back?.rank)tabs.append(btn('Maia',async()=>{try{const pos=snapshot(moves,moves.indexOf(m)),v=(await back.rank('maia',pos))[0].move;label.textContent='Maia · '+variation(pos.fen,[v])+(v===q.best?' · agrees with Stockfish':'')}catch{label.textContent='Maia unavailable'}}));
    if(back?.rank)for(const [id,name] of [['rodent','Rodent IV'],['chessformer','Chessformer']])tabs.append(btn(name,async()=>{try{const pos=snapshot(moves,moves.indexOf(m)),v=(await back.rank(id,pos))[0].move;label.textContent=name+' · '+variation(pos.fen,[v])+(v===q.best?' · agrees with Stockfish':'')}catch{label.textContent=name+' unavailable'}}));
    lines.append(tabs,label,controls);
    if(q.skill){const skill=make('span',q.skill,'skillChip');card.querySelector('div').append(skill)}
    card.querySelector('div').append(askCoach('Game review. '+q.phase+'. '+q.theme+'. '+q.label+'. '+explain(m,q)+' Best line: '+q.pv+'. Played line: '+q.reply+'. Explain the key idea without inventing any move.',card.querySelector('p'),guided&&complete()&&autoAI.checked));extras.append(lines);
    if(q.puzzle)extras.append(btn('Practise this mistake',()=>exercise(r,n-1)));
    if(guided&&q.sacrifice){const g=new Chess(m.after),attack=g.moves({verbose:true}).find(x=>x.san===q.sacrifice.reply);if(attack)hintLayer(board.firstChild,g,code(attack),2)}
    if(guided&&autoBest.checked&&!suppressAuto&&complete()&&q.loss>=.05&&!timer)bestView();
   }else detail.append(speech(m?'Not yet analysed':'Game review',m?'Complete the analysis to see the grade for this move.':'Analyse the game to review each move and its alternatives.'));
   for(const b of graph.children)b.classList.toggle('cursor',b.getAttribute('data-ply')===String(n));
   Array.from(list.children).forEach((b,j)=>b.classList.toggle('seen',n===j+1));
   for(const [kind,b] of [['mistake',jump],['best',jumpBest]]){
    const a=targets(r.stats,side(r),kind);b.disabled=!complete()||!!grade.dataset.busy||!a.length;b.textContent=(kind==='mistake'?'Next mistake':'Next best')+(a.length?' · '+a.length:'')
   }
  }
  function summary(){
   const a=rows(r);info.textContent=!a.length?'Choose your colour and analyse the game.':'Estimated accuracy · White '+avg(a.filter(x=>x.side==='w'))+' · Black '+avg(a.filter(x=>x.side==='b'))+' · '+a.length+'/'+moves.length;
   graph.replaceChildren();
   moves.forEach((m,i)=>{
    const q=r.stats[i],tag=list.children[i].lastChild;tag.replaceChildren();
    if(!q){tag.textContent='Pending';return}
    const b=btn('',()=>{stop();if(!guided){guided=true;display()}seek(i+1)});b.style.setProperty('--p',(50+47*Math.tanh(q.after/400))+'%');b.dataset.ply=i+1;b.title=fmt(q.after);b.setAttribute('aria-label',m.san+' '+q.label+' '+fmt(q.after));graph.append(b);
    tag.append(badge(q),make('span',fmt(q.after)));list.children[i].setAttribute('aria-label',m.san+' '+q.label+' '+fmt(q.after))
   });
   if(a.length){
    const canvas=make('canvas','','evalPlot');canvas.width=600;canvas.height=130;
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,qs=r.stats.filter(current),pts=qs.map((q,i)=>[(i+.5)*w/qs.length,h*(.5-.45*Math.tanh(q.after/400))]);
    ctx.fillStyle='#343e4c';ctx.fillRect(0,0,w,h);ctx.beginPath();ctx.moveTo(0,h*.5);ctx.lineTo(0,pts[0][1]);for(const [x,y] of pts)ctx.lineTo(x,y);ctx.lineTo(w,pts.at(-1)[1]);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fillStyle='#8dbaa4';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,pts[0][1]);for(const [x,y] of pts)ctx.lineTo(x,y);ctx.lineTo(w,pts.at(-1)[1]);ctx.strokeStyle='#f1f5ed';ctx.lineWidth=2.4;ctx.stroke();
    qs.forEach((q,i)=>{if(q.loss>=.05||annotation(q).name==='Brilliant'){ctx.fillStyle=annotation(q).color;ctx.beginPath();ctx.arc(pts[i][0],pts[i][1],4.5,0,Math.PI*2);ctx.fill()}});graph.prepend(canvas);
   }
   reportBody.replaceChildren(reportPanel(r.stats,headers,moves,badge));startReview.disabled=!complete()||!!grade.dataset.busy;seek(n,true)
  }
  moves.forEach((m,i)=>{const b=btn(m.before.split(' ')[5]+(m.color==='w'?'. ':'… ')+notation(m),()=>{stop();if(!guided){guided=true;display()}seek(i+1)});b.append(make('span','','moveGrade'));list.append(b)});
  const grade=btn('Analyse game',async()=>{
   if(grade.dataset.busy){run++;grade.dataset.busy='';grade.textContent='Resume review';level.disabled=false;progressBar.hidden=true;summary();return}
   const token=++run,engine=new Backends(null),context=+level.value<2?new ReviewContext(engine,moves,+level.value):null;grade.dataset.busy='1';level.disabled=true;startReview.disabled=true;progressBar.hidden=false;progressBar.value=rows(r).length;stop();let lastRefresh=0,begun=performance.now(),finished=0;
   try{
    for(let i=0;i<moves.length;i++){
     if(token!==run)return;if(current(r.stats[i])&&r.stats[i].level>=+level.value)continue;
     grade.textContent='Pause · '+(i+1)+'/'+moves.length;
     if(finished){const seconds=Math.ceil((performance.now()-begun)/1000/finished*(moves.length-i));info.textContent='Analysing '+(i+1)+'/'+moves.length+' plies · about '+(seconds>=60?Math.ceil(seconds/60)+' min':seconds+' sec')+' left'}
     const q=await evaluate(engine,moves,i,+level.value,context);if(token!==run)return;
     r.stats[i]=q;progressBar.value=rows(r).length;await store('eval:'+r.id,{key:'eval:'+r.id,line:r.line,stats:r.stats});finished++;if(i===moves.length-1||performance.now()-lastRefresh>=900){summary();lastRefresh=performance.now()}
    }
    grade.textContent='Review complete';grade.disabled=true;grade.dataset.busy='';progressBar.hidden=true;summary();startReview.disabled=false;seek(guided?(nextTarget(r.stats,side(r),'mistake',0)??1):moves.length)
   }catch(e){grade.textContent='Resume review';info.textContent=e.message}
   finally{engine.fish.reset();if(token===run){grade.dataset.busy='';progressBar.hidden=true;level.disabled=false;if(!grade.disabled)seek(n,true,true)}}
  },'primary');
  const jumpTo=kind=>{stop();const i=nextTarget(r.stats,side(r),kind,n);if(i!==null)seek(i)};
  const jump=btn('Next mistake',()=>jumpTo('mistake')),jumpBest=btn('Next best',()=>jumpTo('best'));
  const prev=btn('‹ Prev',()=>{stop();seek(n-1)}),next=btn('Next ›',()=>{stop();seek(n+1)});
  const best=btn('Show best move',()=>showing?seek(n,true,true):bestView(),'primary');
  const autoBest=make('input');autoBest.type='checkbox';autoBest.checked=localStorage.reviewAutoBest==='1';
  autoBest.onchange=()=>{localStorage.reviewAutoBest=autoBest.checked?'1':'0';seek(n,true)};
  const autoLabel=make('label','','reviewAuto');autoLabel.append(autoBest,make('span','Auto-show best move on mistakes'));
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
   run++;forgetOverlay(r.id);await Promise.all([r.id,'meta:'+r.id,'eval:'+r.id].map(k=>store(k,null)));go('Games')
  });
  const auto=btn('Replay moves',()=>{if(timer){stop();return}if(n===moves.length)seek(0);auto.textContent='Stop';timer=setInterval(()=>{seek(n+1);if(n===moves.length)stop()},1250)});
  const player=sidePicker(side(r),v=>{r.meta.side=v;save(r);seek(n,true)});
  const reviewSound=make('input');reviewSound.type='checkbox';reviewSound.checked=localStorage.reviewSound!=='0';reviewSound.onchange=()=>{localStorage.reviewSound=reviewSound.checked?'1':'0'};const soundLabel=make('label','','reviewAuto');soundLabel.append(reviewSound,make('span','Review sounds'));
  const autoAI=make('input');autoAI.type='checkbox';autoAI.checked=localStorage.reviewAutoAI!=='0';autoAI.onchange=()=>{localStorage.reviewAutoAI=autoAI.checked?'1':'0';seek(n,true,true)};const aiLabel=make('label','','reviewAuto');aiLabel.append(autoAI,make('span','Automatic AI coaching (when model ready)'));
  const startReview=btn('Start review',()=>{guided=true;n=0;display();seek(0,true);window.scrollTo(0,0)},'primary');
  const nextKey=btn('Next highlight',()=>{stop();const i=r.stats.findIndex((q,j)=>j>=n&&current(q)&&(q.loss>=.05||['Brilliant','Great'].includes(annotation(q).name)||q.skill));seek(i<0?moves.length:i+1);window.scrollTo(0,0)},'primary');
  const backReport=btn('Game report',()=>{stop();guided=false;n=moves.length;display();seek(n,true);window.scrollTo(0,0)});
  player.setAttribute('aria-label','Which side did you play?');
  options.append(say('Analysis speed and game result'),group(level,choice(['*','1-0','0-1','½–½'].map(x=>[x,x==='*'?'Result unknown':x]),r.meta.result||r.result,v=>{r.meta.result=v;save(r)})),group(btn('Practice here',()=>practiceAt(n?moves[n-1].after:moves[0].before)),btn('Edit PGN',()=>{pgn.hidden=!pgn.hidden;correction.hidden=pgn.hidden;pgn.select()})),pgn,correction,remove);
  if(complete()){grade.textContent='Reviewed';grade.disabled=true}
  else if(rows(r).length)grade.textContent='Resume review';
  function display(){
   review.dataset.mode=guided?'guided':'report';
   document.body.dataset.reviewMode=review.dataset.mode;
   summaryTools.replaceChildren(group(player,grade),progressBar,info);
   if(guided){controls.replaceChildren(group(prev,nextKey,next),group(best,backReport));guideTools.replaceChildren(status,score,autoLabel,aiLabel,soundLabel,group(jump,jumpBest),extras,group(auto),options)}
   else {controls.replaceChildren(startReview);guideTools.replaceChildren(options)}
   review.replaceChildren(...(guided?[]:[summaryTools]),detail,topPlayer,boardRow,bottomPlayer,graph,caption,...(guided?[guideTools,summaryTools,make('h2','Move history'),list]:[reportBody,guideTools]),controls)
  }
  display();summary();if(!complete()&&!guided)grade.click()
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
 const solver=trainer({train,make,say,btn,group,choice,personal:puzzles,active:()=>page==='Training',
  leave(){solving=false;backButton.hidden=true;document.querySelector('header .crest').hidden=false},
  enter(){solving=true;backButton.hidden=false;document.querySelector('header .crest').hidden=true},
  review(id,i){const r=all.find(r=>r.id===id);if(r)open(r,i+1);else go('Games')}});
 function training(){solving=false;backButton.hidden=true;document.querySelector('header .crest').hidden=false;solver.menu()}
 function exercise(r,i){if(page!=='Training')go('Training');const q=r.stats[i];solver.show({id:r.id+'/'+i,fen:r.moves[i].before,line:q.solution||[q.best],theme:q.theme,game:r.id,i})}
 function report(days=30){
  insights.className='insights';
  const games=all.filter(r=>r.time>Date.now()-days*86400000),a=games.flatMap(mine);
  insights.replaceChildren(choice([7,30,90].map(d=>[d,'Last '+d+' days']),days,v=>report(+v)),make('h2',avg(a)+' estimated accuracy'),say(games.length+' games · '+a.length+' reviewed moves · '+a.filter(q=>q.loss>=.2).length+' blunders'));
  const plan=focus(games,side,schedule),lead=plan.ranked[0],first=plan.drills[0];
  const hero=speech('Coach · Today’s focus',lead?lead.name+' · '+lead.count+' missed '+(lead.count===1?'chance':'chances')+' in '+lead.games.size+' '+(lead.games.size===1?'game':'games')+'. Let’s revisit the position.':plan.reviewed?'No major misses in your independent games. Try a new puzzle.':'Choose your colour and analyse a game to get coaching.');
  insights.prepend(hero);
  const actions=group();
  if(first)actions.append(btn('Train next mistake',()=>{const r=first.game;r.moves||=restore(r).moves;exercise(r,first.i)},'primary'));
  if(plan.worst)actions.append(btn('Largest swing',()=>open(plan.worst.game,plan.worst.i+1)));
  else actions.append(btn('Review games',()=>go('Games'),'primary'));
  hero.after(actions);
  if(plan.reviewed)actions.after(askCoach('Training plan. Across '+plan.reviewed+' moves, '+(lead?'the most frequent missed opportunity was '+lead.name+' ('+lead.count+' times).':'no major errors were found.')+' Give one concrete exercise.'));
  if(plan.ranked.length){
   const block=make('section','','patterns');block.append(make('h2','Patterns to review'),say('Your independent games · '+plan.reviewed+' moves analysed · '+plan.drills.length+' drills due'));
   for(const topic of plan.ranked.slice(0,5)){
    const b=btn('',()=>open(topic.entry.game,topic.entry.i+1));
    b.append(make('strong',topic.name),make('span',topic.count+' missed  ›'));
    block.append(b)
   }
   actions.after(block)
  }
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
  stopScan();
  solver.cancel();solving=false;
  backButton.hidden=tabs.includes(name);
  $('toSettings').hidden=name==='Settings';
  document.querySelector('header .crest').hidden=!backButton.hidden;
  clearInterval(timer);timer=null;run++;page=name;document.body.dataset.screen=name;if(name!=='Analysis')delete document.body.dataset.reviewMode;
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
  $('liveState').textContent=on?'SCREEN SHARING ON':'SCREEN RECORDING';
  $('liveTitle').textContent=on?'Open your chessboard':'Record a game';
  $('liveHelp').textContent=on?'Keep the whole board visible.':'Moves save automatically.';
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
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync();if(page==='Training'&&!solving)refresh().then(training);if(page==='Home'||page==='Games')refresh()}});
 $('notify').onclick=()=>window.ChessVisionNative?.notifications?.();
 go('Home');sync();if(location.hash==='#training')refresh().then(()=>go('Training'));
 return ()=>{if(guide.open)guide.close();go('Practice')};
}
