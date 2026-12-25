import {saveGame} from './archive.mjs';
import {setupHome} from './home.mjs';
import {Practice,code} from './core.mjs';
import {Backends} from './backends.mjs';
const $=id=>document.getElementById(id);
const parts='PNBRQKpnbrqk';
const names=['pawn','knight','bishop','rook','queen','king'];
const labels={maia:'Maia 23M',scratch:'Scratch v2',stockfish:'Stockfish 19 Lite',hybrid:'Maia + Stockfish',mix:'Mix Move'};
const back=new Backends();
const state=new Practice({pick:s=>back.choose(s),emit:render,matchPlanner:(s,m)=>back.timing(s,m),onOpponent:(s,m)=>back.grade(s,m)});
let flipped=false,selected='',renderRevision=-1,renderedBoard='',refs={},refKey='',timer=null,selection='';
const svg=(tag,attrs)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
function storage(){
 try{saveGame(state.game,'Practice',state.side==='w'?'b':'w')}catch{}
  try { localStorage.setItem('chessvision.practice',JSON.stringify({pgn:state.game.pgn(),fen:state.game.fen(),mode:state.mode,side:state.side,elo:state.elo,flipped,arrows:$('show').checked,fast:!!state.fast,clockMinutes:state.clockMinutes,adaptive:state.adaptive,autoQueen:state.autoQueen})); } catch {}
}
function loadState(){
  try{
    const data=JSON.parse(localStorage.getItem('chessvision.practice')||'{}');
    if(data.pgn)state.game.loadPgn(data.pgn);
    if(data.fen&&state.game.fen()!==data.fen)state.game.load(data.fen);
    if(labels[data.mode])state.mode=data.mode;
    if(['w','b','both'].includes(data.side))state.side=data.side;
    if(Array.isArray(data.elo)&&data.elo.length===2&&data.elo.every(n=>Number.isInteger(n)&&n>=400&&n<=2800))state.elo=data.elo;
    flipped=Boolean(data.flipped);
    if(Number.isInteger(data.clockMinutes)&&data.clockMinutes>=1&&data.clockMinutes<=180)state.clockMinutes=data.clockMinutes;
    state.fast=data.fast===true;$('fast').checked=state.fast;state.adaptive=data.adaptive===true;state.autoQueen=data.autoQueen!==false;
    state.restartClock();
    if(typeof data.arrows==='boolean')$('show').checked=data.arrows;
  }catch{}
}
function position(q){
  const file=q.charCodeAt(0)-97,rank=Number(q[1])-1;
  return flipped?[750-file*100,50+rank*100]:[50+file*100,750-rank*100];
}
function renderArrows(s){
  const el=$('arrows');el.replaceChildren();
  $('legend').hidden=!$('show').checked;
  $('scratch-key').hidden=s.mode!=='scratch';
  if(!$('show').checked||s.ended)return;
  const lines=[['stockfish','#84d94d','STOCKFISH'],['maia','#45aeea','MAIA']];
  if(s.mode==='scratch')lines.push(['scratch','#bb88f3','SCRATCH V2']);
  const selectedEngineMove=state.readyMove||selection;
  if(selectedEngineMove&&!lines.some(([key])=>refs[key]===selectedEngineMove))lines.push(['selected','#a6aeb4','']);
  const groups=new Map();
  for(const [key,color,title] of lines){
    const m=key==='selected'?selectedEngineMove:refs[key];if(!m||!s.legal.includes(m))continue;
    if(!groups.has(m.slice(0,4)))groups.set(m.slice(0,4),[]);
    groups.get(m.slice(0,4)).push([m,color,title]);
  }
  for(const stack of groups.values())stack.forEach(([m,color,title],i)=>{
    const [ax,ay]=position(m.slice(0,2)),[bx,by]=position(m.slice(2,4));
    const length=Math.hypot(bx-ax,by-ay);
    if(!length)return;
    const ux=(bx-ax)/length,uy=(by-ay)/length;
    const offset=(i-(stack.length-1)/2)*23;
    const p=(along,cross)=>[ax+along*ux-(cross+offset)*uy,ay+along*uy+(cross+offset)*ux];
    const start=10,end=length-20,head=end-29,w=stack.length===1?11:7;
    const points=[[start,-w],[head,-w],[head,-w*1.8],[end,0],[head,w*1.8],[head,w],[start,w]].map(x=>p(...x).join(',')).join(' ');
    el.append(svg('polygon',{points,fill:color,opacity:'.87',stroke:'#142118','stroke-width':'1.7'}));
    if(title&&length>=100){
      const [x,y]=p((head+start)/2,0);
      let angle=Math.atan2(uy,ux)*180/Math.PI;if(angle>90)angle-=180;if(angle<-90)angle+=180;
      const text=svg('text',{x,y,fill:'#122012','text-anchor':'middle','dominant-baseline':'central','font-size':length<175?11:13,'font-weight':'800',transform:'rotate('+angle+' '+x+' '+y+')'});
      text.textContent=length<130?({'STOCKFISH':'SF','SCRATCH V2':'V2'}[title]||title):title;el.append(text);
    }
  });
}
function reference(s){
  if(document.body.dataset.screen!=='Practice'){clearTimeout(timer);refKey='';return;}
  const key=s.revision+'|'+$('show').checked;
  if(refKey===key)return;
  refKey=key;refs={};selection='';clearTimeout(timer);renderArrows(s);
  if(!$('show').checked||s.ended||!s.legal.length)return;
  timer=setTimeout(()=>{
    const use=(name,p)=>p.then(move=>{
      if(refKey!==key||s.revision!==state.revision)return;
      if(name==='selected')selection=move;else refs[name]=move;
      renderArrows(s);
    }).catch(()=>{});
    use('maia',back.rank('maia',s).then(v=>v[0].move));
    use('stockfish',back.stockfish(s).then(v=>v.move));
    if(s.mode==='scratch')use('scratch',back.rank('scratch',s).then(v=>v[0].move));
    if(s.mode==='mix'||s.mode==='hybrid'||s.mode==='stockfish')use('selected',back.choose(s));
  },150);
}
function updateClock(){
  const fmt=n=>{n=Math.ceil(n);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
  $('match-clock').textContent='White '+fmt(state.seconds('w'))+'  ·  Black '+fmt(state.seconds('b'));
  if(state.playing&&state.due!==null)$('status').textContent='Plays '+state.readyMove+' in '+Math.max(0,Math.ceil((state.due-state.now())/1000))+'s';
  if(state.playing&&state.canPlay()&&state.seconds()<=0){state.error='Match time expired.';state.pause();}
}
function render(){
  const s=state.snapshot();
  if(renderRevision!==s.revision){renderRevision=s.revision;selected='';storage();}
  const active=new Set(selected?s.legal.filter(m=>m.startsWith(selected)).map(m=>m.slice(2,4)):[]);
  const renderKey=[s.fen,flipped,selected,state.canPlay()].join('|');
  if(renderKey!==renderedBoard){
    renderedBoard=renderKey;const fragment=document.createDocumentFragment();
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const row=flipped?7-i:i,col=flipped?7-j:j, square='abcdefgh'[col]+(8-row);
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.square=square;btn.className='square'+((row+col)%2?' dark':'');
      const piece=state.game.get(square);
      btn.setAttribute('aria-label',square+(piece?' '+(piece.color==='w'?'White ':'Black ')+names[parts.indexOf(piece.type.toUpperCase())]:' empty'));
      if(s.last&&(s.last.from===square||s.last.to===square))btn.classList.add('last');
      if(selected===square)btn.classList.add('selected');
      if(active.has(square))btn.classList.add('target',...(piece?['capture']:[]));
      if(piece){
        const span=document.createElement('span');span.className='piece';
        const letter=piece.color==='w'?piece.type.toUpperCase():piece.type;
        span.style.backgroundPosition=(parts.indexOf(letter)*100/11)+'% center';
        btn.append(span);
      }
      if(j===0||i===7){
        if(j===0){const x=document.createElement('span');x.className='coord rank';x.textContent=square[1];btn.append(x);}
        if(i===7){const x=document.createElement('span');x.className='coord file';x.textContent=square[0];btn.append(x);}
      }
      fragment.append(btn);
    }
    $('board').replaceChildren(fragment);
  }
  const name=s.turn==='w'?'White':'Black';
  $('turn').textContent=s.ended?(state.game.isCheckmate()?name+' checkmated':'Draw'):(name+' to move'+(s.inCheck?' · check':''));
  $('status').textContent=state.error|| (s.ended?'Game over':!state.playing?'Paused. Make a move or start Auto Play.':state.busy?labels[s.mode]+' is choosing a move…':state.canPlay()?'Auto Play is ready for '+name+'.':'Your turn as '+name+'.');
  updateClock();
  $('start').disabled=s.ended;
  $('start').textContent=state.playing?'Pause':'Start';
  $('undo').disabled=!s.moves.length;
  const ready=state.rating.losses.length>=4;
  $('live-elo').textContent=state.adaptive&&state.side!=='both'?(ready?
    'Opponent estimate: '+state.rating.estimate+' Elo · Active: '+s.elo[state.side==='w'?0:1]+' Elo':
    'Using your manual Elo until four opponent moves can be graded.'):'';  
  $('modeHint').textContent=s.mode==='scratch'?'Scratch v2 is unfiltered: it can choose a losing move. The other arrows are references.':s.mode==='maia'?'Maia picks the Auto Play move. Stockfish cannot override it.':s.mode==='stockfish'?'Stockfish uses the selected Elo (minimum 1320). The green arrow shows its full-strength reference.':'These modes combine Maia’s shortlist and Stockfish locally.';
  $('moves').textContent=s.moves.length?s.moves.map((x,i)=>(i%2?'':(1+Math.floor(i/2))+'. ')+x).join(' '):'No moves yet';
  renderArrows(s);reference(s);
}
$('board').addEventListener('click',ev=>{
  const q=ev.target.closest('button[data-square]')?.dataset.square;
  if(!q||state.canPlay()||state.game.isGameOver())return;
  const piece=state.game.get(q);
  if(piece?.color===state.game.turn()){selected=selected===q?'':q;render();return;}
  if(!selected)return;
  const candidates=state.game.moves({verbose:true}).filter(m=>m.from===selected&&m.to===q).map(code);
  if(candidates.length>1&&candidates.every(m=>m.length===5)&&$('promote').showModal){
    $('promoOptions').replaceChildren(...candidates.map(m=>{
      const b=document.createElement('button');b.textContent={q:'Queen',r:'Rook',b:'Bishop',n:'Knight'}[m[4]];
      b.onclick=()=>{$('promote').close();state.move(m);};return b;
    }));$('promote').showModal();
  }else if(candidates.length)state.move(candidates.find(x=>x[4]==='q')||candidates[0]);
  else{selected='';render();}
});
$('cancelPromo').onclick=()=>$('promote').close();
$('start').onclick=()=>{state.playing?state.pause():state.begin();};
$('flip').onclick=()=>{flipped=!flipped;storage();render();};
$('new').onclick=()=>state.reset();
$('undo').onclick=()=>state.undo();
$('mode').onchange=e=>state.update({mode:e.target.value});
$('side').onchange=e=>state.update({side:e.target.value});
for(const [i,n] of ['white','black'].entries())$(n).onchange=e=>{
  const val=Math.round(Number(e.target.value));
  const elo=[...state.elo];elo[i]=e.target.value&&Number.isFinite(val)?Math.max(400,Math.min(2800,val)):1100;
  e.target.value=elo[i];state.update({elo});
};
$('show').onchange=()=>{storage();render();};
$('load').onclick=()=>{
  const raw=$('importBox').value.trim();if(!raw)return;
  try{const fen=/^[prnbqkPRNBQK1-8\/]+ [wb] /.test(raw);state.reset(raw,!fen);$('importStatus').textContent='Position loaded. Auto Play is paused.';}
  catch{$('importStatus').textContent='This PGN or FEN could not be read.';}
};
$('export').onclick=()=>{$('importBox').value=state.game.pgn();$('importBox').focus();$('importBox').select();$('importStatus').textContent='PGN ready to copy.';};
globalThis.chessVisionPause=()=>state.pause();
document.addEventListener('visibilitychange',()=>{if(document.hidden)state.pause();});
loadState();
$('adaptive').checked=state.adaptive;$('queen').checked=state.autoQueen;$('clock').value=state.clockMinutes;
$('adaptive').onchange=e=>state.update({adaptive:e.target.checked});
$('queen').onchange=e=>state.update({autoQueen:e.target.checked});
$('clock').onchange=e=>{const n=Math.max(1,Math.min(180,Math.round(Number(e.target.value)||10)));e.target.value=n;state.update({clockMinutes:n});};
setInterval(updateClock,250);
$('mode').value=state.mode;$('side').value=state.side;$('white').value=state.elo[0];$('black').value=state.elo[1];
render();

$("live").onclick=()=>{state.pause();globalThis.ChessVisionNative?.startCapture();};

const enterPractice=setupHome(state,back,render);
window.practice=raw=>{
 enterPractice();
 const v=JSON.parse(raw);
 for(const [id,value] of Object.entries({mode:v.mode,side:v.side,white:v.elo[0],black:v.elo[1]})){
  $(id).value=value;$(id).dispatchEvent(new Event('change'));
 }
 $(v.setup?'start':'board').scrollIntoView({block:'center'});
};
window.ChessVisionNative?.overlay?.('{}');

$('fast').onchange=e=>{state.update({fast:e.target.checked});storage()};
