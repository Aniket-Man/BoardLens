import {cue,prepare,playCue} from './cues.mjs';
import {Chess} from './lib/chess.mjs';
const colors={Garden:['eeeed2','769656'],Lake:['dfecf4','6994af'],Walnut:['f0d9b5','b58863'],Slate:['c2cad4','596679'],Lilac:['eee3ff','9076b7'],Mint:['dbf3e9','579784'],Clay:['ffebdf','bc7664'],Honey:['fff3c9','cf994d'],Frost:['fafafa','95a1ad'],Ocean:['cef1f5','417e8a'],Olive:['f1edc9','89894f'],Rose:['ffe3ef','ba7899']};
export const prefs={board:'Garden',pieces:'Classic',sound:'Wood',volume:40,theme:'Dark',coords:true,targets:'Dots',input:'Both',motion:'Fast',haptic:false,light:'#eeeed2',dark:'#769656',accent:'#a6de72',highlight:'#dacf59',...JSON.parse(localStorage.visual1||'{}')};
const root=document.documentElement;
export function apply(){
 const colorset=colors[prefs.board]?.map(x=>'#'+x)||[prefs.light,prefs.dark];
 for(const [k,v] of Object.entries({pale:colorset[0],deep:colorset[1],acid:prefs.accent,trace:prefs.highlight,duration:{Off:0,Fast:100,Smooth:200}[prefs.motion]+'ms'}))root.style.setProperty('--'+k,v);
 Object.assign(root.dataset,{pieces:prefs.pieces,theme:prefs.theme==='System'?(matchMedia('(prefers-color-scheme: light)').matches?'Light':'Dark'):prefs.theme,coords:prefs.coords,targets:prefs.targets});
}
apply();matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',apply);
let audio;
try{audio=new AudioContext();prepare(audio)}catch{}
document.addEventListener('pointerdown',()=>{try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume()}catch{}},{passive:true});
export function sound(event){
 if(prefs.haptic)navigator.vibrate?.(event==='wrong'?55:12);
 if(!audio||prefs.sound==='Silent')return;
 const pitch={Wood:510,Classic:700,Soft:365,Modern:1000}[prefs.sound]||510;
 if(playCue(audio,prefs,event))return;
 const type=cue(event);
 const tones={wrong:[.44,.31],correct:[1,1.33],castle:[.86,1],promotion:[.77,1,1.2],mate:[1,.8,.62],check:[.95,1.45],capture:[.48,1.12],perfect:[.8,1,1.4],start:[1,.75]}[type]||[1];
 tones.forEach((ratio,i)=>{
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*(type==='capture'?.024:.083);
  o.type=prefs.sound==='Soft'?'sine':'triangle';o.frequency.setValueAtTime(pitch*ratio,t);o.frequency.exponentialRampToValueAtTime(pitch*ratio*(type==='move'?.32:.75),t+.05);
  g.gain.setValueAtTime(prefs.volume*.0025,t);g.gain.exponentialRampToValueAtTime(.0001,t+.115);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.12)
 })
}
export function squares(game,{flip=false,last,selected,targets=[],clickable=false,compact=false,animate=true}={}){
 const fragment=document.createDocumentFragment();
 for(let j=0;j<64;j++){
  const n=flip?63-j:j,k='abcdefgh'[n%8]+(8-(n>>3)),p=game.get(k);
  const b=document.createElement(clickable?'button':'div');
  b.className='square'+((n%8+(n>>3))%2?' dark':'');
  if(!compact)b.dataset.square=k;
  if(clickable){b.type='button';b.setAttribute('aria-label',k+' '+(p?(p.color==='w'?'White ':'Black ')+({p:'pawn',b:'bishop',n:'knight',r:'rook',k:'king',q:'queen'})[p.type]:'empty'))}
  if(last&&[last.from,last.to].includes(k))b.classList.add('last');
  if(k===selected)b.classList.add('selected');
  if(targets.includes(k)){b.classList.add('target');if(p)b.classList.add('capture')}
  if(p){
   const icon=document.createElement('span');icon.className='piece';
   const index='pnbrqk'.indexOf(p.type)+(p.color==='b'?6:0);
   icon.style.backgroundPosition=index*100/11+'% center';icon.dataset.symbol='♙♘♗♖♕♔♟♞♝♜♛♚'[index];icon.dataset.color=p.color;b.append(icon);
   if(animate&&last?.to===k&&prefs.motion!=='Off'){
    const delta=(flip?-1:1)*100;
    icon.animate?.([{transform:'translate('+(last.from.charCodeAt(0)-k.charCodeAt(0))*delta+'%,'+(k[1]-last.from[1])*delta+'%)'},{transform:'none'}],{duration:prefs.motion==='Smooth'?200:100})
   }
  }
  if(!compact)for(const [show,cls,t] of [[j%8===0,'rank',k[1]],[j>=56,'file',k[0]]])if(show){const x=document.createElement('span');x.className='coord '+cls;x.textContent=t;b.append(x)}
  fragment.append(b)
 }
 return fragment
}
export function board(fen,last,compact=false,flip=false,animate=true){
 const el=document.createElement('div');el.className='miniBoard';el.append(squares(new Chess(fen),{last,compact,flip,animate}));return el
}
export function gestures(el,tap){
 let from,drag,ghost;
 const clear=()=>{ghost?.remove();ghost=null;drag=false;from=null};
 el.style.touchAction='none';
 el.onpointerdown=e=>{clear();const b=e.target.closest('[data-square]');if(!b||!e.isPrimary)return;from={b,x:e.clientX,y:e.clientY};el.setPointerCapture(e.pointerId)};
 el.onpointermove=e=>{
  if(!from||prefs.input==='Tap')return;
  if(!drag&&Math.hypot(e.clientX-from.x,e.clientY-from.y)>10){
   const p=from.b.querySelector('.piece');if(!p)return;
   ghost=p.cloneNode(true);drag=true;const w=from.b.offsetWidth;Object.assign(ghost.style,{position:'fixed',inset:'auto',width:w+'px',height:w+'px',zIndex:90,transform:'translate(-50%,-65%)'});document.body.append(ghost)
  }
  if(ghost){ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px'}
 };
 el.onpointercancel=clear;
 el.onpointerup=e=>{if(!from)return;const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-square]'),start=from.b.dataset.square,moved=drag;clear();if(!dest||!el.contains(dest))return;
 if(moved&&start!==dest.dataset.square)tap(dest.dataset.square,start);
 else if(prefs.input!=='Drag'&&dest.dataset.square===start)tap(start)};
 el.onclick=e=>{if(!e.detail){const k=e.target.closest('[data-square]')?.dataset.square;if(k)tap(k)}}
}
export function appearance(host){
 const preview=board(new Chess().fen(),null,true);preview.classList.add('preview');
 const field=(k,label,options)=>{
 const row=document.createElement('label');row.className='option';row.textContent=label;
 const input=document.createElement(Array.isArray(options)?'select':'input');
 if(Array.isArray(options))options.forEach(v=>input.add(new Option(v,v)));
 else input.type=options;
 input.setAttribute('aria-label',label);input.value=prefs[k];if(options==='checkbox')input.checked=prefs[k];
 input.onchange=()=>{
 prefs[k]=options==='checkbox'?input.checked:input.value;
 if(['light','dark'].includes(k)){prefs.board='Custom';host.querySelector('select').value='Custom'}
 localStorage.visual1=JSON.stringify(prefs);apply();if(['sound','volume'].includes(k))sound('move')
 };
 row.append(input);host.append(row)
 };
 host.append(preview);
 field('board','Board',[...Object.keys(colors),'Custom']);field('pieces','Pieces',['Classic','Ink','Symbols','Shadow']);field('theme','App theme',['Dark','Light','AMOLED','Forest','Plum','Ocean','Cocoa','System']);
 const demo=document.createElement('details');demo.innerHTML='<summary>Preview sounds</summary>';
 for(const [type,label] of Object.entries({move:'Move',capture:'Capture',castle:'Castle',promotion:'Promotion',check:'Check',mate:'Checkmate',perfect:'Perfect solve',correct:'Assisted',wrong:'Mistake'})){
  const button=document.createElement('button');button.textContent=label;button.onclick=()=>sound(type);demo.append(button)
 }
 field('sound','Move sounds',['Wood','Classic','Soft','Modern','Silent']);field('volume','Volume','range');host.append(demo);field('input','Move pieces',['Both','Tap','Drag']);field('motion','Animation',['Fast','Smooth','Off']);field('coords','Coordinates','checkbox');field('targets','Legal moves',['Dots','Rings','Off']);field('haptic','Vibration','checkbox');
 for(const [k,l] of [['light','Light squares'],['dark','Dark squares'],['highlight','Last move'],['accent','Accent']])field(k,l,'color')
}
