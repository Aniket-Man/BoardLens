const native=globalThis.ChessVisionNative;
const size=396705472;
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;node.className=cls;return node};
const action=(op,id='',facts='')=>native?.coachAction?.(op,id,facts);
const busy=s=>['loading','thinking','checking'].includes(s);
function status(){
 const [state,bytes,id,...rest]=(native?.coachStatus?.()||'unsupported|0||').split('|');
 return {state,bytes:Number(bytes),id,answer:rest.join('|')}
}
const errors={space:'Free up 430 MB and retry.',network:'Download interrupted. Check your connection and resume.',corrupt:'File verification failed. Download again.',unavailable:'The local engine could not start. Remove the model and try again.',deleteFailed:'Could not remove the model.',unsupported:'Install the BoardLens AI build to use the model.'};
export function safeTip(text){
 const s=text.replace(/\s+/g,' ').trim();
 if(s.length<12||s.length>430||/[<>#]|https?:|\b(?:[KQRBN]?[a-h]?x?[a-h][1-8]|O-O)\b|\b(?:system|assistant|user):/i.test(s)||!/[.!?]$/.test(s))return '';
 return s
}
export function modelSettings(host){
 const head=el('h2','AI coach'),sub=el('p','Qwen3-0.6B · Q4_K_M','sub'),info=el('p','','sub'),bar=el('progress'),buttons=el('div','','tools');
 host.append(head,sub,info,bar,buttons);
 bar.max=size;bar.setAttribute('aria-label','Model download');
 const add=(text,fn,primary=false)=>{const b=el('button',text,primary?'primary':'');b.onclick=fn;buttons.append(b)};
 let prior='';
 function update(){
  const {state:s,bytes}=status();
  bar.value=bytes;bar.hidden=!bytes||s==='ready';
  info.textContent=({missing:'Optional 397 MB download from Hugging Face. No login. After download, coaching runs on this device.',paused:'Paused. Resume from the saved file.',ready:'Ready offline. Open a game review or finish a puzzle to ask for a tip.',checking:'Checking the downloaded file…',thinking:'Generating a tip on this device…',loading:'Downloading · '+Math.floor(bytes/1e6)+' / 397 MB · Keep BoardLens open.'})[s]||errors[s]||'';
  if(prior===s)return;prior=s;buttons.replaceChildren();
  if(s==='unsupported')return;
  if(busy(s)){if(s!=='checking')add(s==='thinking'?'Cancel':'Pause',()=>action('stop'));return}
  if(s!=='ready'&&s!=='unavailable'&&s!=='deleteFailed')add(bytes?'Resume download':'Download model',()=>{action('download');update()},true);
  if(s==='ready'||bytes||s==='unavailable'||s==='deleteFailed')add('Remove model',()=>{
   buttons.replaceChildren();add('Confirm removal',()=>{action('delete');prior='';update()});add('Keep',()=>{prior='';update()})
  })
 }
 update();setInterval(()=>{if(!document.hidden&&host.getClientRects().length)update()},600)
}
const coachCache=new Map();
export function askCoach(facts,banner=null,auto=false){
 const container=el('div','','aiTip'),note=el('p','','sub'),button=el('button',banner?'AI explanation':'Ask AI coach');
 note.setAttribute('aria-live','polite');container.append(button,note);if(banner){container.classList.add('inlineAI');}
 const run=manual=>{
  const {state}=status();
  if(busy(state)){if(manual)note.textContent='Coach is busy. Try again in a moment.';return}
  if(state!=='ready'){
   if(!manual)return;
   document.getElementById('toSettings').click();
   document.getElementById('aiDownload').scrollIntoView({block:'start'});return
  }
  const id=crypto.randomUUID();
  if(!action('ask',id,facts.slice(0,750).replace(/[<>|]/g,''))){note.textContent='Coach unavailable. Try again.';return}
  note.textContent='Thinking on this device…';button.disabled=true;
  const timer=setInterval(()=>{
   const s=status();
   if(s.id===id&&s.state==='thinking'&&container.isConnected)return;
   clearInterval(timer);button.disabled=false;
   if(!container.isConnected||s.id!==id)return;
   const answer=safeTip(s.answer);
   if(answer&&banner){coachCache.set(facts,answer);if(coachCache.size>150)coachCache.delete(coachCache.keys().next().value);note.textContent='AI coach · '+answer}else note.textContent=answer?'AI tip · '+answer:'No reliable tip this time. Use the coach’s analysis above.';
   button.textContent=answer?'Ask again':'Retry AI tip'
  },300)
 };
 button.onclick=()=>run(true);
 if(auto&&banner){const cached=coachCache.get(facts);if(cached)note.textContent='AI coach · '+cached;else{let attempts=0;const poll=setInterval(()=>{if(!container.isConnected||++attempts>100){clearInterval(poll);return}if(status().state==='ready'){clearInterval(poll);run(false)}else if(!busy(status().state)){clearInterval(poll)}},500)}}
 return container
}
