import {squares} from './board.mjs';
import {ENGINE_NAMES} from './human-engines.mjs';
import {position,candidates,line,snapshot,uci,draftBoard,scanEngines,forSide} from './scan-logic.mjs';

export function scanner(host,engine,show){
 let revision=0,game,flip=false,selected='',original,roots,initialBlack;
 const el=(tag,t='')=>{const e=document.createElement(tag);e.textContent=t;return e};
 const button=(t,fn)=>{const b=el('button',t);b.onclick=fn;return b};
 const launch=()=>window.ChessVisionNative?.scanBoard();
 const scan=document.getElementById('scanCamera');
 scan.onclick=launch;
 const colors=['#18bd69','#3288ff'];
 function load(placement,black=false){
  original=placement;initialBlack=black;roots=candidates(placement);
  game=forSide(roots,black);selected='';flip=black;
  show();render();
 }
 let timing;
 window.openScan=(placement,ms,black=false,startup=0)=>{
  timing=ms>0?{ms,startup,opened:performance.now(),label:el('small'),seen:false}:null;
  load(placement,black);
  if(timing&&game){
   timing.label.textContent='Startup '+startup+' ms · scan '+Math.max(0,ms-startup)+' ms';
   host.append(timing.label);
  }
 };
 function play(u){
  const move=game.moves({verbose:true}).find(m=>uci(m)===u);
  if(!move)return;
  game.move(move);selected='';render();
 }
 function correct(){
  revision++;host.replaceChildren();
  const draft=draftBoard(game?.fen().split(' ')[0]||original);
  const wrap=el('div'),board=el('div'),picker=el('select'),error=el('p');
  wrap.className='board-wrap';board.className='board';wrap.append(board);
  picker.add(new Option('Clear square','.'));
  for(const c of 'PNBRQKpnbrqk'){
   const name=({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'})[c.toLowerCase()];
   picker.add(new Option((c===c.toUpperCase()?'White ':'Black ')+name,c));
  }
  const draw=()=>board.replaceChildren(squares(draft,{flip,clickable:true}));
  board.onclick=e=>{
   const sq=e.target.closest('[data-square]')?.dataset.square;
   if(sq){draft.set(sq,picker.value);error.textContent='';draw()}
  };
  const apply=button('Analyse',()=>{
   const placement=draft.placement();
   if(!candidates(placement).length){error.textContent='Check both kings, pawns and piece counts.';return}
   load(placement,flip);
  });
  host.append(el('p','Select a piece, then tap a square. Set any special move rights after saving.'),picker,wrap,error,apply,button('Cancel',render));draw();
 }
 function render(){
  const ticket=++revision,active=()=>revision===ticket&&!host.hidden;
  host.replaceChildren();
  if(!game){
   host.append(el('p','The kings or pieces are in an impossible position. Adjust the angle and try again.'),button('Fix pieces',correct),button('Scan again',launch));return;
  }
  const atRoot=!game.history().length;
  const caption=el('div');caption.className='scanSide';
  const changeSide=black=>{
   flip=black;selected='';
   if(atRoot)game=forSide(roots,black);
   render();
  };
  for(const black of [false,true]){
   const side=button(black?'● Black':'○ White',()=>changeSide(black));
   side.setAttribute('aria-pressed',String(black===flip));caption.append(side);
  }
  caption.append(button('⇅ Flip',()=>changeSide(!flip)));
  const turn=el('strong',(game.turn()==='w'?'White':'Black')+' to move');
  turn.className='scanTurn';
  const tools=el('div');tools.className='tools';
  const undo=button('Undo',()=>{game.undo();selected='';render()});undo.disabled=atRoot;
  const wrap=el('div'),board=el('div'),arrows=el('canvas');
  wrap.className='board-wrap';board.className='board';arrows.width=arrows.height=800;
  arrows.style='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
  wrap.append(board,arrows);
  const marks=new Map();
  function paint(){
   const ctx=arrows.getContext('2d');ctx.clearRect(0,0,800,800);
   if(selected)return;
   const coord=s=>[s.charCodeAt(0)-97,8-Number(s[1])].map(v=>(flip?7-v:v)*100+50);
   for(const [id,m] of marks){
    const color=colors[id],same=marks.size===2&&marks.get(0)===marks.get(1);
    const [x,y]=coord(m),[a,b]=coord(m.slice(2)),d=Math.hypot(a-x,b-y);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(b-y,a-x));ctx.globalAlpha=.95;ctx.fillStyle=color;
    if(same){ctx.beginPath();ctx.rect(-1,id===0?-25:0,d+2,25);ctx.clip()}
    ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(d-30,-7);ctx.lineTo(d-30,-21);ctx.lineTo(d,0);
    ctx.lineTo(d-30,21);ctx.lineTo(d-30,7);ctx.lineTo(0,7);ctx.fill();ctx.restore();
   }
  }
  function draw(){
   const targets=selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[];
   board.replaceChildren(squares(game,{flip,selected,targets,clickable:true,last:game.history({verbose:true}).at(-1),animate:false}));paint();
  }
  board.onclick=e=>{
   const sq=e.target.closest('[data-square]')?.dataset.square;if(!sq)return;
   const moves=game.moves({verbose:true}).filter(m=>m.from===selected&&m.to===sq);
   if(moves.length>1){
    promote.replaceChildren(...moves.map(m=>button(m.san,()=>play(uci(m)))));return;
   }
   promote.replaceChildren();
   if(moves.length)return play(uci(moves[0]));
   selected=selected!==sq&&game.get(sq)?.color===game.turn()?sq:'';draw();
  };
  const promote=el('div');
  tools.append(undo,button('Fix pieces',correct),button('Reset',()=>load(original,initialBlack)),button('Rescan',launch));
  if(atRoot&&roots.length===2){
   const switchTurn=button('Change turn',()=>{
    game=forSide(roots,game.turn()==='w');selected='';render();
   });
   turn.append(' ',switchTurn);
  }
  host.append(caption,turn,wrap,promote);draw();
  const edit=el('details'),fen=el('textarea'),error=el('p');
  fen.value=game.fen();fen.style='width:100%;min-height:72px';
  edit.append(el('summary','Correct position or move rights'),el('p','Edit FEN. Turn is w or b. Castling and en passant default to none outside the initial setup.'),fen,button('Apply',()=>{
   try{game=position(fen.value.trim().replace(/\s+/g,' '));roots=[game];selected='';render()}catch(e){error.textContent=e.message}
  }),error);
  const g=game,panel=el('section');
  panel.className='scanLines';
  host.append(panel,tools,edit);
  if(g.isGameOver()){panel.append(el('p',g.isCheckmate()?'Checkmate':'Draw'));return}
  const s=snapshot(g,[g.fen()]);
  scanEngines.forEach((id,i)=>{
   let root='';
   const row=button('',()=>{if(root)play(root)});
   row.style.setProperty('--line',colors[i]);
   const name=el('b',ENGINE_NAMES[id]),pv=el('span','Analysing…'),value=el('strong');
   row.append(name,pv,value);panel.append(row);
   function evaluate(cp){
    if(!active()||!Number.isFinite(cp))return;
    const v=g.turn()==='w'?cp:-cp;
    value.textContent=Math.abs(v)>95000?(v>0?'+':'−')+'M'+(100000-Math.abs(v)):(v>0?'+':'')+(v/100).toFixed(2);
   }
   line(engine,id,g,active,(text,first,cp)=>{
    pv.textContent=text;if(!first)return;
    if(timing&&!timing.seen&&timing.label.isConnected){
     timing.seen=true;
     timing.label.textContent+=' · first move '+Math.round(performance.now()-timing.opened)+' ms after opening';
    }
    root=first;marks.set(i,root);paint();
    if(id==='stockfish')evaluate(cp);
    else engine.stockfish(s,[root]).then(r=>evaluate(r.score)).catch(()=>{});
   }).catch(()=>{if(active()&&!root)pv.textContent='Unavailable'});
  });
  host.append(el('p','Tap a line to play it. Scores from Stockfish favour White when positive.'));
 }
 return ()=>{revision++};
}
