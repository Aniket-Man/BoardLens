import {squares} from './board.mjs';
import {ENGINE_NAMES,HINT_ENGINES} from './human-engines.mjs';
import {position,candidates,line,snapshot,uci,draftBoard} from './scan-logic.mjs';

export function scanner(host,engine,show){
 let revision=0,game,flip=false,selected='',original,known,roots;
 const el=(tag,t='')=>{const e=document.createElement(tag);e.textContent=t;return e};
 const button=(t,fn)=>{const b=el('button',t);b.onclick=fn;return b};
 const launch=()=>window.ChessVisionNative?.scanBoard();
 const scan=document.getElementById('scanCamera');
 scan.onclick=launch;
 const colors=['#3896ff','#ff914d','#ba7afa','#14b8a6','#ed5281'];
 function load(placement){
  original=placement;roots=candidates(placement);known=roots.length===1;
  game=roots[0];selected='';flip=false;
  if(game){
   let balance=0;
   for(const p of game.board().flat())if(p)balance+=(p.color==='w'?1:-1)*(4.5-Number(p.square[1]));
   flip=balance<0;
  }
  show();render();
 }
 window.openScan=(placement,ms)=>{
  load(placement);
  if(ms>0&&game)host.prepend(el('small','Camera recognition · '+(ms/1000).toFixed(2)+' s from first frame'));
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
   load(placement);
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
  const caption=el('p',!known&&atRoot?'Turn unknown. Choose a side or compare both below.':(game.turn()==='w'?'White':'Black')+' to move');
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
   for(const [m,color] of marks){
    const [x,y]=coord(m),[a,b]=coord(m.slice(2)),d=Math.hypot(a-x,b-y);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(b-y,a-x));ctx.globalAlpha=.82;ctx.fillStyle=color;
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
  tools.append(undo,button('Fix pieces',correct),button('Flip',()=>{flip=!flip;draw()}),button('Reset',()=>load(original)),button('Rescan',launch));
  host.append(caption,wrap,promote,tools);draw();
  const edit=el('details'),fen=el('textarea'),error=el('p');
  fen.value=game.fen();fen.style='width:100%;min-height:72px';
  edit.append(el('summary','Correct position or move rights'),el('p','Edit FEN. Turn is w or b. Castling and en passant default to none outside the initial setup.'),fen,button('Apply',()=>{
   try{game=position(fen.value.trim().replace(/\s+/g,' '));known=true;selected='';render()}catch(e){error.textContent=e.message}
  }),error);
  host.append(edit,el('p','Tap a line to play its first move. Scores by Stockfish, positive for White. Matching arrows share a colour.'));
  const options=atRoot&&!known?roots:[game];
  for(const g of options){
   const panel=el('section'),side=g.turn()==='w'?'White':'Black';
   panel.append(el('h3',side+' to move'));
   if(options.length>1)panel.append(button('Choose '+side,()=>{game=g;known=true;selected='';render()}));
   host.append(panel);
   if(g.isGameOver()){panel.append(el('p',g.isCheckmate()?'Checkmate':'Draw'));continue}
   const best=el('p','Analysing…'),votes=new Map();
   panel.append(best);
   const s=snapshot(g,[g.fen()]);
   HINT_ENGINES.all.forEach((id,i)=>{
    const row=button(ENGINE_NAMES[id]+' …',()=>{if(root){game=g;play(root)}});
    row.style='width:100%;margin-bottom:6px;text-align:left;white-space:normal;border-left:4px solid '+colors[i];
    let root='',score='',san='';
    const refresh=()=>{row.textContent=ENGINE_NAMES[id]+'  '+san+'  '+score};
    function evaluate(cp){
     if(!active()||!Number.isFinite(cp))return;
     const v=g.turn()==='w'?cp:-cp;
     score=Math.abs(v)>95000?(v>0?'+':'−')+'M'+(100000-Math.abs(v)):(v>0?'+':'')+(v/100).toFixed(2);refresh();
    }
    panel.append(row);
    line(engine,id,g,active,(text,first,cp)=>{
     san=text;refresh();if(!first)return;
     root=first;
     if(g===game){
      if(!marks.has(root))marks.set(root,colors[i]);
      row.style.borderLeftColor=marks.get(root);paint();
     }
     votes.set(id,root);
     const top=votes.get('stockfish');
     if(!top&&best.textContent==='Stockfish unavailable')return;
     best.textContent=top?'Stockfish best · '+g.moves({verbose:true}).find(m=>uci(m)===top)?.san+' · '+[...votes.values()].filter(m=>m===top).length+'/'+votes.size+' agree':'Waiting for Stockfish…';
     if(id==='stockfish')evaluate(cp);
     else engine.stockfish(s,[root]).then(r=>evaluate(r.score)).catch(()=>{});
    }).catch(()=>{if(!active())return;if(!root)row.textContent=ENGINE_NAMES[id]+' unavailable';if(id==='stockfish')best.textContent='Stockfish unavailable'});
   });
  }
 }
 return ()=>{revision++};
}
