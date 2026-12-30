import {reconnect} from './reconnect.mjs';
import {saveGame} from './archive.mjs';
import {settings,editLayout,names} from './layout.mjs';
import {ENGINE_NAMES,ENGINE_LINES,COMPARISONS,comparisonEngines,engineLine,mergeLines} from './human-engines.mjs';
import {hintLines} from './hints.mjs';
import {Chess} from './lib/chess.mjs';
import {Backends} from './backends.mjs';
import {Tracker} from './tracker.mjs';
const $=id=>document.getElementById(id), txt=(id,v)=>$(id).textContent=v, click=(id,fn)=>$(id).onclick=fn;
const engines=new Backends(),tracker=new Tracker(),recent=new Map(),book=new Map();
const modes={maia:'Most Likely Human',stockfish:'Stockfish',mix:'Mix Move',scratch:'Human Mistakes',hybrid:'Maia + Stockfish',rodent:'Rodent IV',chessformer:'Chessformer'};
const cfg={silent:false,seconds:3,power:'Balanced',width:248,opacity:98,stroke:16,labels:true,palette:0,auto:true,interval:320,mode:'maia',side:'both',elo:[1100,1100],arrows:true,compare:true,comparison:'classic',personality:'dynamic',orient:'auto',ms:750,depth:20,rights:'Auto',...JSON.parse(localStorage.getItem('hud')||'{}')};
// Assist state is always session-only, including after an upgrade from 0.4.
cfg.silent=true;
cfg.source=cfg.source||'both';
if(!modes[cfg.mode])cfg.mode='maia';
if(!COMPARISONS[cfg.comparison])cfg.comparison='classic';
let enabled=false,returnTo=1,dragged=false;
const sources={main:'Main engine',sf:'Stockfish',maia:'Maia',rodent:'Rodent IV',chessformer:'Chessformer',both:'Stockfish + Maia',agree:'SF + Maia agreement',human:'Rodent IV + Chessformer',humanagree:'Rodent + Chessformer agreement',all:'All five engines'};
if(!sources[cfg.source])cfg.source='main';
let active=null,key='',rev=0,planned='',arrows=[],score='—',status='',paused=false,pinned=false,manual=false,lastFrame;
const send=o=>globalThis.ChessVisionNative?.overlay?.(JSON.stringify(o)),cmd=(cmd,data={})=>send({cmd,...data});
let hint=false,timer,awaiting=false,kind=1,lastMs=0,held=false,downAt=0;
let ui=settings(),idleTimer,section='Analysis',signal='waiting';
function activity(){
 clearTimeout(idleTimer);
 if(ui.idle&&kind===1&&!hint&&!awaiting&&!paused)idleTimer=setTimeout(()=>{if(kind===1&&!hint&&!awaiting)size(2)},ui.idle*1000);
}
function setSignal(){
 const state=paused?'Paused':awaiting||(!cfg.silent&&active&&status.includes('analyzing'))?'Analysing':!active?signal==='recover'?'Recovering':'Board lost':!tracker.game?'Turn uncertain':'Verified';
 const colors={'Paused':'#cdd4df','Analysing':'#5bb9ff','Board lost':'#fc888e','Turn uncertain':'#ffd469','Recovering':'#ffa864','Verified':'#73efbc'};
 document.documentElement.style.setProperty('--signal',colors[state]);$('bubble').alt=state+' · Restore controls';$('open').title=state;
 $('ask').classList.toggle('busy',awaiting);$('ask').style.setProperty('--secs',cfg.seconds+'s');
}
function decorate(){
 ui=settings();
 const bar=$('rail');bar.classList.toggle('captions',ui.captions);
 bar.style.setProperty('--size',ui.touch+'px');
 for(const id of Object.keys(names)){const b=$(id);b.hidden=!ui.items.includes(id);b.dataset.name=names[id]}
 for(const id of ui.items)bar.append($(id));
 bar.classList.toggle('horizontal',ui.axis==='Horizontal');
 txt('mp',paused?'Play':'Pause');txt('visibility',cfg.arrows?'↗':'⊘');
 cmd('layout',ui);activity();
}
globalThis.orientRail=wide=>$('rail').classList.toggle('horizontal',wide);
function conceal(){
 clearTimeout(timer);hint=awaiting=false;
}
function reveal(){
 awaiting=false;hint=true;if(status==='No agreement')feedback(status);clearTimeout(timer);timer=setTimeout(()=>{hint=false;show();activity()},cfg.seconds*1000);show();
}
function feedback(text){cmd('toast',{text});txt('note',text)}
function requestHint(){
 if(paused){feedback('Resume tracking first');return}
 if(!cfg.silent){feedback('Continuous analysis is on');return}
 if(!active){findHelp();return}
 if(!tracker.game){turnSheet();return}
 if(!enabled){enableSheet();return}
 if(hint||awaiting){conceal();show();return}
 if(planned||status==='No agreement'){reveal();return}
 awaiting=true;key='';analyze();
}
function rail(){
 const t=active&&!paused?tracker.game?.turn():null;
 txt('who',paused?'Paused':!active?'Find':t?(t==='w'?'White':'Black'):'Turn?');$('who').dataset.side=t||'?';
 $('who').setAttribute('aria-label',(t?(t==='w'?'White':'Black')+' to move':'Turn unknown')+'. Correct turn');
 const label=paused?'Resume':!cfg.silent?'Auto':awaiting?'Wait':hint?'Clear':'Hint';
 txt('ask',label);$('ask').className=hint?'shown':!paused&&(enabled||!cfg.silent)?'ready':'';
 $('ask').setAttribute('aria-label',!enabled?'Enable hints':hint?'Hide hint':'Hint · '+sources[cfg.source]);
 $('mp').setAttribute('aria-label',paused?'Resume tracking':'Pause tracking');
 txt('hintPrefs','Hint settings · '+sources[cfg.source]);
 $('hint').hidden=!enabled||!cfg.silent;
 txt('silent','Change mode');setSignal();
}
function enableSheet(){
 sheet('Show a hint?',Object.entries(sources).sort(([a],[b])=>Number(b===cfg.source)-Number(a===cfg.source)).map(([id,title])=>[title,()=>{
    cfg.source=id;enabled=true;cfg.silent=true;update();requestHint();
  }]));
 const help=Object.fromEntries(Object.values(sources).map(x=>[x,x.includes('agreement')?'Only when moves match':x.includes('+')||x.includes('All')?'Independent move arrows':'One engine suggestion']));
 for(const b of $('choices').children){
  b.dataset.explain=help[b.textContent];
 }
 txt('msg','Choose who suggests the move. Arrows hide after '+cfg.seconds+' seconds. Tap Hint again to repeat.');
}
function turnSheet(){
 sheet('Who moves next?', [['White to move',()=>liveTurn('w')],['Black to move',()=>liveTurn('b')]]);
 txt('msg',active?'Correct the current turn. Your analysis preference stays the same.':'Find a board before choosing a turn.');
}
function hintSettings(){
 sheet('Hint settings',[[enabled?'Turn hints off':'Enable for this session',()=>{enabled=!enabled;cfg.silent=true;update();show()}],
 ...Object.entries(sources).map(([id,title])=>[(cfg.source===id?'✓  ':'')+title,()=>{cfg.source=id;update();show();hintSettings()}]),
 ['Auto-hide · '+cfg.seconds+' s',()=>menu('Seconds','seconds',[1,2,3,5,10])]]);
 $('choices').className='sources';
 for(const b of $('choices').children)if(b.textContent.startsWith('✓'))b.className='chosen';
 txt('msg','SF green · Maia blue · Rodent orange · Chessformer pink · Scratch purple · shared move gold.');
}
function san(move){if(!move)return '—';try{return new Chess(tracker.game.fen()).move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]}).san}catch{return move}}
function show(){
 const hide=cfg.silent&&!hint;
 const turn=active&&tracker.game?.turn(),side=turn==='w'?'White':turn==='b'?'Black':'';
 txt('turn',paused?'Paused':!active?'Waiting':side||'Uncertain');txt('ms',paused?'Ⅱ':active?side||'?':'…');txt('king',turn==='b'?'♚':'♔');
 for(const s of ['w','b'])$(s).className=active&&turn===s?'teal':'';
 txt('move',hint&&status==='No agreement'?'No agreement':hide?(awaiting?'Thinking…':'Tracking'):san(planned));txt('mm',hide?(awaiting?'…':'Hint'):san(planned));txt('score',hide?'':score);txt('me',hide?'':score);
 $('score').hidden=$('me').hidden=hide;
 rail();txt('hint',hint?'Hide':awaiting?'Cancel':'Hint');
 $('bubble').style.borderColor=paused?'#9194ab':!active?'#ff7883':!turn?'#fbc862':awaiting?'#bf98fa':'#73efbc';
 txt('time',hide?'':lastMs?lastMs+' ms':'');
 txt('caption',hide?(paused?'Paused':!active?'Waiting for board':!turn?'Choose White or Black':status.includes('unavailable')?'Engine unavailable':'Moves saved locally'):planned?(cfg.silent?arrows.map(l=>l[1]+' '+san(l[0])).join(' · '):arrows.map(l=>l[1]+' '+san(l[0])).join(' · ')+(status.startsWith('Unavailable')?' · '+status:'')):status);
 if(!active)return;
 txt('note',book.get(active.placement)?'PGN matched':side?(manual?'Manual turn':tracker.reason):tracker.reason?.startsWith('Highlight')?tracker.reason:'Choose the side to move');
 let lines=cfg.silent?arrows.slice():cfg.compare?arrows.slice():[];
 if(!cfg.silent&&planned&&!lines.some(l=>l[0]===planned))lines.push([planned,ENGINE_LINES[cfg.mode][0],ENGINE_LINES[cfg.mode][1]]);
 if(!hide&&lines.length&&(cfg.silent||cfg.arrows)&&tracker.game&&!JSON.parse(localStorage.track7Overlay||'{}').assist)saveGame(tracker.game,'Overlay',active.black?'b':'w',true);
 lines=mergeLines(lines);send({placement:active.placement,black:active.black,arrows:hide?[]:cfg.silent?lines:cfg.arrows?lines:[],text:hide?'Tracking':status,seconds:cfg.silent&&hint?cfg.seconds:0});
}
function analyze(){
 if(!active||paused)return;
 const p=tracker.snapshot(cfg.mode,cfg.elo.slice());if(p){p.personality=cfg.personality;p.searchMs=cfg.ms;}
 const k=JSON.stringify([p?.fen,active.placement,active.black,cfg]);if(key===k)return;
 key=k;lastMs=0;const id=++rev,t=performance.now();planned='';arrows=[];score='—';txt('time','');
 if(!p){awaiting=false;status='Turn unknown · choose White or Black';show();return;}
 const side=p.turn==='w'?'White':'Black';
 if(p.ended||!p.legal.length){if(awaiting)feedback('Game finished');awaiting=false;status='Game finished';show();return;}
 if(!cfg.silent&&cfg.side!=='both'&&cfg.side!==p.turn){status='Waiting for '+(cfg.side==='w'?'White':'Black');show();return;}
 status=side+' to move · analyzing';show();
 if(cfg.silent){
  if(!enabled||(cfg.power==='Economy'&&!awaiting))return;
  hintLines(engines,p,cfg.source).then(lines=>{
    if(id!==rev)return;
    arrows=lines;planned=lines[0]?.[0]||'';lastMs=Math.round(performance.now()-t);
    status=planned?sources[cfg.source]:'No agreement';
    if(awaiting)reveal();else show();
  }).catch(()=>{if(id===rev){if(awaiting)feedback('Hint unavailable. Tap to retry.');conceal();status='Engine unavailable';show()}});
  return;
 }
 const selected=cfg.mode;
 const ids=comparisonEngines(selected,cfg.compare?cfg.comparison:'main');
 const errors=[];
 const ref=engines.stockfish(p);
 ref.then(r=>{if(id!==rev)return;const cp=r.score*(p.turn==='w'?1:-1);score=r.score==null?'—':Math.abs(cp)>95000?(cp<0?'−':'')+'M'+(100000-Math.abs(cp)):(cp>=0?'+':'')+(cp/100).toFixed(2);show()}).catch(()=>{});
 // Main choice is independent; reference lines never override it.
 const tasks=ids.map(async engineId=>{
  try{
   const l=await engineLine(engines,p,engineId);
   if(id!==rev)return;
   arrows.push(l);
   if(engineId===selected){planned=l[0];lastMs=Math.round(performance.now()-t);status=side+' to move · '+planned;}
   show();
  }catch{
   if(id!==rev)return;errors.push(ENGINE_NAMES[engineId]);
   status='Unavailable: '+errors.join(', ');show();
  }
 });
 Promise.all(tasks).then(()=>{if(id===rev){status=errors.length?'Unavailable: '+errors.join(', '):side+' to move · '+planned;show();}});
}
function remember(){
 if(!tracker.game)return;
 const g=tracker.game,fen=g.fen(),pgn=g.pgn();
 try{
 const prior=JSON.parse(localStorage.getItem('record')||'null');
 if(prior&&prior.fen!==fen&&prior.pgn.includes('1.')&&(tracker.reason.includes('partial')||tracker.reason==='Start'||tracker.reason==='Rewound'||manual))localStorage.setItem('previous',JSON.stringify(prior));
 saveGame(g,'Overlay',lastFrame?.black?'b':'w');
 localStorage.setItem('record',JSON.stringify({pgn,fen,time:Date.now()}));
 }catch{message('Storage full')}
}
function restored(placement,clock){
 try{
  const checkpoint=JSON.parse(localStorage.track7Overlay||'null');
  if(checkpoint)return reconnect({placement,clock},checkpoint);
  const saved=JSON.parse(localStorage.getItem('record'));
  if(saved?.fen===new Chess().fen()&&saved.time&&saved.fen.split(' ')[0]!==placement)
   return reconnect({placement,clock},{...saved,source:'Overlay',line:'',result:'*'});
  if(saved?.fen.split(' ')[0]!==placement)return null;
  const game=new Chess();game.loadPgn(saved.pgn);
  return game.fen()===saved.fen?{game,reason:'Session restored'}:null
 }catch{return null}
}
function rights(){
 if(!tracker.game)return;
 const a=tracker.game.fen().split(' '),g=tracker.game;
 const valid=['K','Q','k','q'].filter((r,i)=>{
 const rank=i<2?'1':'8',color=i<2?'w':'b',king=g.get('e'+rank),rook=g.get((i%2?'a':'h')+rank);
 return king?.type==='k'&&king.color===color&&rook?.type==='r'&&rook.color===color;});
 a[2]=valid.filter(r=>cfg.rights==='Auto'||cfg.rights.includes(r)).join('')||'-';tracker.game=new Chess(a.join(' '));
}
globalThis.readLive=f=>{
 if(paused||!f||!f.placement||f.confidence<.58)return;
 lastFrame=f;let placement=f.placement,black=cfg.orient==='auto'?f.black:cfg.orient==='black';
 if(black!==f.black)placement=[...placement].reverse().join('');
 signal='verified';if(!active||active.placement!==placement||active.black!==black){
   conceal();key='';rev++;
   manual=false;
   const saved=!tracker.placement&&!book.size?restored(placement,f.clock):null;
   if(book.get(placement)||saved){tracker.game=book.get(placement)?clone(book.get(placement)):saved.game;tracker.placement=placement;tracker.anchor=null;tracker.reason=saved?.reason||'PGN matched'}
   else tracker.observe(placement);
   remember();
 }
 if(!tracker.game&&f.marks?.length===2){
   const flat=placement.replaceAll('/','').replace(/[1-8]/g,d=>'.'.repeat(+d));
   const pieces=f.marks.map(i=>flat[black?63-i:i]).filter(c=>c&&c!=='.');
   if(pieces.length===1){
     const side=pieces[0]===pieces[0].toUpperCase()?'b':'w';
     if(f.clock===side&&tracker.turn(side)){tracker.reason='Clock + highlight · partial';remember();key=''}
     else if(!f.clock)tracker.reason='Highlight suggests '+(side==='w'?'White':'Black');
   }
 }
 active={placement,black};analyze();
};
function clone({h,i}){const next=new Chess(h[0].before);for(const m of h.slice(0,i))next.move(m);return next;}
globalThis.liveTurn=s=>{if(!active){feedback('Find a board first');return}const same=tracker.game?.turn()===s;
 if(!tracker.turn(s)){feedback('That side cannot legally move');return}conceal();manual=true;if(!same&&cfg.rights!=='Auto')rights();remember();key='';analyze()};
globalThis.setLiveMode=m=>{if(modes[m]){cfg.mode=m;cfg.source='main';update()}};
globalThis.clearLive=hard=>{conceal();lastMs=0;active=null;lastFrame=null;key='';arrows=[];rev++;planned='';score='—';status=paused?'Paused':'Waiting for board';txt('time','');if(hard){tracker.reset();recent.clear()}show()};
globalThis.message=s=>{signal=s.includes('Verifying')?'recover':'waiting';txt('note',s);setSignal()};
function update(){
 conceal();key='';
 rail();$('silent').className=cfg.silent?'teal':'';
 decorate();cmd('options',{width:cfg.width,opacity:cfg.opacity,stroke:cfg.stroke,labels:cfg.labels,palette:cfg.palette,auto:cfg.auto&&!pinned,interval:ui.eco?Math.max(700,cfg.interval):cfg.interval});
 const saved=localStorage.getItem('hud');const value=JSON.stringify(cfg);
 if(saved&&saved!==value)localStorage.setItem('hud.undo',saved);
 localStorage.setItem('hud',value);engines.fish.ms=ui.eco||cfg.silent&&cfg.power==="Balanced"?Math.min(cfg.ms,350):cfg.ms;engines.fish.depth=cfg.depth;
 txt('name',modes[cfg.mode]);txt('tag',cfg.mode==='rodent'?'Rodent IV · '+cfg.personality:cfg.mode==='chessformer'?'Chessformer v0 · INT8':cfg.mode==='scratch'?'Scratch v2':cfg.mode==='stockfish'?'Stockfish 19 Lite':'Maia-3 23M');
 $('white').value=cfg.elo[0];$('black').value=cfg.elo[1];
 for(const b of document.querySelectorAll('[data-s]'))b.className=cfg.side===b.dataset.s?'on':'';
 txt('arrows',cfg.arrows?'Arrows On':'Arrows Off');for(const id of ['arrows','compare'])$(id).className=cfg[id]?'teal':'';txt('compare',cfg.compare?COMPARISONS[cfg.comparison]:'Main engine only');
 analyze();
}
function size(n){
 kind=n;$('full').hidden=$('head').hidden=n!==0;$('rail').hidden=n!==1;$('bubble').hidden=n!==2;$('edge').hidden=n!==3;
 document.body.className=['','rail','tiny','edge'][n];cmd('size',{n});if(n===0)$('full').scrollTop=0;activity();
}
function pause(){paused=!paused;cmd('pause',{on:paused});clearLive(false);txt('pause',paused?'Resume':'Pause');txt('mp',paused?'Play':'Pause');message(paused?'Paused':'Looking for board…')}
for(const id of ['head','rail','bubble','edge']){
 const v=$(id);let x,y,moved=false;
 v.onpointerdown=e=>{if(id==='head'&&e.target.closest('button'))return;x=e.screenX;y=e.screenY;moved=false;cmd('down')};
 v.onpointermove=e=>{if(x==null||pinned)return;const a=Math.round(e.screenX-x),b=Math.round(e.screenY-y);
 if(Math.hypot(a,b)>7&&!moved){moved=true;v.setPointerCapture(e.pointerId)}
 if(moved)cmd('move',{x:a,y:b})};
 v.onpointerup=()=>{activity();if(moved)cmd('snap');x=null};
 v.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();e.preventDefault();moved=false}},true);
 v.onpointercancel=()=>{x=null};v.oncontextmenu=e=>e.preventDefault();
}
click('min',()=>size(1));click('open',quickMenu);click('fold',()=>size(2));
for(const id of ['bubble','edge'])click(id,()=>size(1));
function findHelp(){
 sheet('Find your board', [['Scan again',()=>$('find').click()],['Mark board by hand',()=>$('select').click()]]);
 txt('msg','Open a full chessboard and keep all four corners visible.');
}
function quickMenu(){
 const summary=paused?'Recording paused':!active?'Looking for a board':!tracker.game?'Choose whose turn it is':(tracker.game.turn()==='w'?'White':'Black')+' to move';
 sheet(summary,[[paused?'Resume recording':'Pause recording',pause],['Find board',findHelp],['Change turn',()=>active?turnSheet():findHelp()],['Hint settings',hintSettings],['All controls',()=>{page('Analysis');size(0)}],['Stop recording',()=>$('exit').click()]]);
 txt('msg',paused?'Screen sharing is still on.':cfg.silent?'Moves save automatically. Tap Hint for help.':'Automatic arrows are on.');
 $('choices').className='quick';$('choices').lastChild.className='stopAction';
}
click('ask',()=>{if(paused)pause();else if(!cfg.silent)$('silent').click();else requestHint()});
click('who',()=>paused?pause():active?turnSheet():findHelp());click('hintPrefs',hintSettings);
click('pin',()=>{pinned=!pinned;txt('pin',pinned?'◆':'◇');update()});
click('exit',()=>sheet('Stop screen sharing?', [['Stop recording',()=>cmd('stop')],['Cancel',()=>{}]]));
for(const id of ['pause','mp'])click(id,pause);
for(const id of ['find','select'])click(id,()=>{if(paused)pause();clearLive(true);message('Looking for board…');size(1);cmd(id)});
for(const s of ['w','b'])click(s,()=>liveTurn(s));
for(const b of document.querySelectorAll('[data-s]'))b.onclick=()=>{cfg.side=b.dataset.s;update()};
click('arrows',()=>{cfg.arrows=!cfg.arrows;update()});
function compareMenu(){sheet('Compare engine lines',Object.entries(COMPARISONS).map(([k,v])=>[(cfg.comparison===k?'✓  ':'')+v,()=>{cfg.comparison=k;cfg.compare=k!=='main';if(cfg.silent)cfg.source=({main:'main',classic:'both',human:'human',all:'all'})[k];update()}]))}
click('compare',compareMenu);
for(const id of ['offline','setup'])click(id,()=>{if(!paused)pause();size(2);cmd('practice',{...cfg,setup:id==='setup'})});
click('copy',()=>{if(tracker.game&&active){cmd('copy',{fen:tracker.game.fen()});message('FEN copied')}else message('Choose the turn first')});
function closeSheet(){$('sheet').hidden=true;cmd('focus',{on:false});if(returnTo!==kind)size(returnTo)}
function sheet(title,choices){
 if($('sheet').hidden)returnTo=kind;if(kind!==0)size(0);
 $('sheet').hidden=false;txt('title',title);txt('msg','');$('choices').className='';$('choices').replaceChildren();
 for(const [name,fn] of choices){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{closeSheet();fn()};$('choices').append(b)}
 $('sheet').scrollTop=0;
}
click('back',closeSheet);
click('mode',()=>sheet('Main engine',Object.entries(modes).map(([k,v])=>[(cfg.mode===k?'✓  ':'')+v,()=>setLiveMode(k)])));
for(const [i,n] of ['white','black'].entries())$(n).onchange=()=>{cfg.elo[i]=Math.max(400,Math.min(2800,Math.round(+$(n).value)));update()};
document.addEventListener('pointerdown',e=>{if(e.target.matches('input,textarea'))cmd('focus',{on:true})});
document.onfocusin=e=>{if(e.target.matches('input,textarea'))cmd('focus',{on:true})};
document.onfocusout=e=>{if(e.target.matches('input,textarea'))cmd('focus',{on:false})};
function menu(title,field,values,after=()=>{}){sheet(title,values.map(v=>[(v===cfg[field]?'✓  ':'')+v,()=>{cfg[field]=v;after();update()}]))}
click('silent',()=>sheet('Display mode',[
 ['Tracking only',()=>{enabled=false;cfg.silent=true;update();show()}],
 ['On-demand hints',()=>{enabled=true;cfg.silent=true;update();show()}],
 ['Continuous analysis',()=>{cfg.silent=false;enabled=false;update();show()}]
]));
click('hint',requestHint);
const preferences=[
 ['Main engine · '+modes[cfg.mode],()=>$('mode').click()],
 ['Compare engine lines',compareMenu],
 ['Rodent personality · '+cfg.personality,()=>menu('Rodent personality','personality',['dynamic','default','defender'])],
 ['Game history & review',()=>historySheet()],
 ['Clock clues',()=>{sheet('Clock clues',[['Set White clock',()=>{size(1);cmd('clock',{i:0})}],['Set Black clock',()=>{size(1);cmd('clock',{i:1})}],['Remove clocks',()=>cmd('clock',{i:-1})]]);txt('msg','Tap each clock in turn. Clock changes must agree with last-move highlights. Recalibrate after rotation.')}],
 ['Hint duration · '+cfg.seconds+' s',()=>menu('Seconds','seconds',[1,2,3,5,10])],
 ['Silent analysis · '+cfg.power,()=>menu('Background','power',['Economy','Balanced','Instant'])],
 ['Panel width · '+cfg.width,()=>menu('Width','width',[220,248,270,300])],
 ['Opacity · '+cfg.opacity+'%',()=>menu('Opacity','opacity',[65,80,90,98,100])],
 ['Auto placement · '+(cfg.auto?'On':'Off'),()=>{cfg.auto=!cfg.auto;update()}],
 ['Edge mode',()=>size(3)],
 ['Arrow thickness · '+cfg.stroke,()=>menu('Thickness','stroke',[10,16,21,26])],
 ['Arrow colours · '+(cfg.palette?'Warm':'Classic'),()=>{cfg.palette=1-cfg.palette;update()}],
 ['Arrow labels · '+(cfg.labels?'On':'Off'),()=>{cfg.labels=!cfg.labels;update()}],
 ['Scan interval · '+cfg.interval+' ms',()=>menu('Polling ms','interval',[180,320,500,850])],
 ['Diagnostics',()=>{sheet('Diagnostics',[]);txt('msg',[tracker.reason,'Confidence '+Math.round((lastFrame?.confidence||0)*100)+'%','Analysis '+lastMs+' ms',tracker.game?.fen()||'No verified FEN'].join(' · '))}],
 ['Board orientation · '+cfg.orient,()=>menu('Bottom colour','orient',['auto','white','black'],()=>{const f=lastFrame;clearLive(true);if(f)readLive(f)})],
 ['Castling · '+cfg.rights,()=>menu('Castling rights','rights',['Auto','-','KQkq','KQ','kq','K','Q','k','q','Kk','Qq','Kq','Qk','KQk','KQq','Kkq','Qkq'],()=>{rights();remember()})],
 ['Search time · '+cfg.ms+' ms',()=>menu('Time in ms','ms',[240,500,750,1200,2000])],
 ['Depth cap · '+cfg.depth,()=>menu('Depth limit','depth',[8,12,16,20,24,30])],
 ...['White','Black'].map((s,i)=>[s+' Elo presets',()=>sheet(s+' Elo',[400,600,800,900,1000,1100,1200,1300,1400,1500,1600,1700,1800,1888,1900,2000,2200,2400,2600,2800].map(v=>[String(v),()=>{cfg.elo[i]=v;update()}]))]),
 ['Minimize to knight',()=>size(2)],['Clear PGN',()=>{book.clear();clearLive(true);message('PGN cleared')}]
]; 
function prefs(label,keys){sheet(label,preferences.filter(([k])=>keys.some(prefix=>k.startsWith(prefix))))}
click('more',()=>prefs('Analysis',['Main engine','Compare','Rodent personality','Search','Depth','White Elo','Black Elo','Silent','Diagnostics']));
function newButton(id,label,fn){
 const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=fn;return b;
}
const groups=document.createElement('div');groups.id='groups';$('full').prepend(groups);
const pages=['Analysis','Board','Appearance','History'];
function page(name){
 section=name;
 for(const x of $('full').querySelectorAll('[data-page]'))x.hidden=x.dataset.page!==name;
 for(const b of groups.children)b.classList.toggle('selected',b.textContent===name);
 $('full').scrollTop=0;
}
for(const n of pages)groups.append(newButton('tab'+n,n,()=>page(n)));
function panel(name,...elements){for(const el of elements){el.dataset.page=name;$('full').append(el)}}
function action(id,title,fn){const row=document.createElement('div');row.className='row';row.append(newButton(id,title,fn));return row}
function wrap(id){const b=$(id),r=document.createElement('div');r.className='row';r.append(b);return r}
panel('Analysis',$('silent').parentNode,wrap('hintPrefs'),$('move').closest('.rec'),$('settings'),$('sides'),$('mode'),$('white').closest('.row'),$('foot'),wrap('more'),$('setup').closest('.practice'));
panel('Board',$('side'),$('find').parentNode,$('note').parentNode,action('clues','Orientation & clock clues',()=>prefs('Board',['Clock','Board orientation','Castling','Scan','Diagnostics'])),wrap('copy'));
panel('Appearance',action('custom','Customize rail',()=>{sheet('Side rail',[]);editLayout($('choices'),update)}),action('style','Panel & arrows',()=>prefs('Appearance',['Panel','Opacity','Arrow','Auto placement','Edge','Minimize'])),action('undoHud','Undo settings change',undoHud));
panel('History',wrap('history'),wrap('pgn'),action('clearPgn','Clear imported PGN',()=>{book.clear();clearLive(true);feedback('PGN cleared')}));
for(const div of Array.from($('full').children))if(div!==groups&&!div.dataset.page)div.remove();
page('Analysis');
click('engine',()=>$('mode').click());click('locate',()=>$('find').click());click('quit',()=>$('exit').click());
click('visibility',()=>{$('arrows').click();feedback(cfg.arrows?'Continuous arrows on':'Continuous arrows off')});
document.addEventListener('pointerdown',()=>clearTimeout(idleTimer));
document.addEventListener('click',e=>{if(ui.haptic&&e.target.closest('button')&&e.isTrusted)cmd('buzz');activity()});
window.addEventListener('storage',e=>{if(e.key==='boardlens.layout')update()});
function undoHud(){
 const saved=localStorage.getItem('hud.undo');if(!saved){feedback('No settings change to undo');return}
 const current=cfg.silent;Object.assign(cfg,JSON.parse(saved));cfg.silent=current;update();localStorage.removeItem('hud.undo');feedback('Settings restored')
}
click('pgn',()=>{
 sheet('Open PGN',[]);txt('msg','Paste one game to match positions while reviewing.');
 const area=document.createElement('textarea');area.rows=10;area.placeholder='1. e4 e5 2. Nf3 …';$('choices').append(area);
 const file=document.createElement('button');file.textContent='Choose PGN file';file.onclick=()=>cmd('file');$('choices').append(file);
 globalThis.picked=s=>{if(!s){txt('msg','Select a readable PGN under 1 MB');return}area.value=s.trim().split(/\n(?=\[Event )/)[0];load.click()};
 const load=document.createElement('button');load.textContent='Match game';$('choices').append(load);
 load.onclick=()=>{try{
 const g=new Chess();g.loadPgn(area.value);const h=g.history({verbose:true});if(!h.length||h.length>900)throw Error();
 const temp=new Map();for(let i=0;i<=h.length;i++){
 const first=Math.max(0,i-7),c=new Chess(h[first].before);for(const m of h.slice(first,i))c.move(m);
 const k=c.fen().split(' ')[0];temp.set(k,temp.has(k)?null:{h,i})}
 book.clear();for(const [k,v] of temp)book.set(k,v);const f=lastFrame;clearLive(true);closeSheet();message('PGN loaded');if(f)readLive(f);
 }catch{txt('msg','Could not read this game. Check the moves.')}};
});
update();size(1);show();

let reviewing=0;
click('back',()=>{reviewing++;closeSheet()});
click('history',()=>historySheet());
function historySheet(which='record'){
 const r=JSON.parse(localStorage.getItem(which)||'null');
 const items=[['Current session',()=>historySheet()],['Previous session',()=>historySheet('previous')]];
 if(r)items.push(['Export PGN',()=>cmd('save',{pgn:r.pgn})],['Copy PGN',()=>{cmd('copy',{fen:r.pgn});message('PGN copied')}],['Review moves',()=>review(r.pgn)]);
 items.push(['Clear saved games',()=>sheet('Delete history?', [['Delete both sessions',()=>{localStorage.removeItem('record');localStorage.removeItem('previous');localStorage.removeItem('track7Overlay');clearLive(true)}]])]);
 sheet('Game history',items);
 txt('msg',r?r.pgn+'\n'+r.fen:'No record yet');
}
async function review(pgn){
 if(!paused)pause();
 const id=++reviewing,g=new Chess();g.loadPgn(pgn);const moves=g.history({verbose:true});
 sheet('Move review',[]);const totals={w:[],b:[]};
 const report=document.createElement('div');$('choices').append(report);
 for(const [i,m] of moves.entries()){
  if(id!==reviewing)return;
  try{
   const p={fen:m.before,legal:new Chess(m.before).moves({verbose:true}).map(v=>v.from+v.to+(v.promotion||''))};
   const loss=await engines.grade(p,m.from+m.to+(m.promotion||''));
   if(id!==reviewing)return;
   const row=document.createElement('p');
   row.textContent=(i+1)+' · '+m.san+' · '+(!Number.isFinite(loss)?'Mate / unscored':Math.round(loss)+' cp · '+(loss>=200?'Blunder':loss>=100?'Mistake':loss>=50?'Inaccuracy':'Good'));
   report.append(row);if(Number.isFinite(loss))totals[m.color].push(100*Math.exp(-loss/150));
   const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length)+'%':'—';
   txt('msg','Estimated accuracy · White '+avg(totals.w)+' / Black '+avg(totals.b)+' · '+(i+1)+' of '+moves.length);
  }catch{txt('msg','Review interrupted');break}
 }
}
function fitRail(){
 const rail=$('rail'),wide=rail.classList.contains('horizontal');
 rail.style.touchAction=wide?(rail.scrollWidth>rail.clientWidth?'pan-x':'none'):(rail.scrollHeight>rail.clientHeight?'pan-y':'none');
}
new ResizeObserver(fitRail).observe($('rail'));
new MutationObserver(fitRail).observe($('rail'),{attributes:true,attributeFilter:['class'],childList:true});
