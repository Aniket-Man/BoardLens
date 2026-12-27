import {Chess} from './lib/chess.mjs';
let db;
export const owner=globalThis.localStorage?.owner9||'';
export function store(key,value,fromCloud=false,replay=false){
 return (db??=new Promise((ok,no)=>{
 const r=indexedDB.open('boardlens7'+owner,1);
 r.onupgradeneeded=()=>r.result.createObjectStore('library');
 r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)
 })).then(d=>new Promise((ok,no)=>{
 const tx=d.transaction('library',value===undefined?'readonly':'readwrite'),s=tx.objectStore('library');
 if(replay){
  const current=s.get(key);
  current.onsuccess=()=>{
   if(!current.result||current.result.time<value.time)s.put(value,key);
  };
  tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);return
 }
 const r=value===undefined?key?s.get(key):s.getAll():value===null?s.delete(key):s.put(value,key);
 tx.oncomplete=()=>{if(owner&&value!==undefined&&!fromCloud)localStorage["changed:"+owner+":"+key]=Date.now();ok(r.result)};tx.onabort=()=>no(tx.error)
 }))
}
const prefix='pendingOverlay:'+owner+':';
function commit(r,raw,replay=false){
 const pending=prefix+r.id;
 return store(r.id,r,false,replay).then(()=>{
  if(localStorage.getItem(pending)===raw)localStorage.removeItem(pending);
  if(replay&&owner)localStorage['changed:'+owner+':'+r.id]=Date.now();
  localStorage.setItem('updated7',String(Date.now()));
  globalThis.ChessVisionNative?.analyseLater?.()
 }).catch(()=>{
  const el=globalThis.document?.querySelector('#note,#heading');
  if(el)el.textContent='Archive unavailable · will retry on restart'
 })
}
export function recoverWrites(){
 const jobs=[];
 for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
  try{
   const raw=localStorage.getItem(key),r=JSON.parse(raw);
   if(r?.source==='Overlay'&&key===prefix+r.id&&r.pgn){
    const last=JSON.parse(localStorage.track7Overlay||'null');
    if(last?.id===r.id&&last.time<r.time)localStorage.setItem('track7Overlay',raw);
    jobs.push(commit(r,raw,true))
   }
  }catch{}
 }
 return Promise.all(jobs)
}
if(globalThis.indexedDB&&globalThis.localStorage)recoverWrites();
export function forgetOverlay(id){
 const r=JSON.parse(localStorage.track7Overlay||'null');
 if(r?.id===id){localStorage.removeItem('track7Overlay');localStorage.removeItem('record')}
 localStorage.removeItem(prefix+id)
}
export const start=new Chess().fen();
export function saveGame(g,source,side,assist=false){
 const key='track7'+source,old=JSON.parse(localStorage.getItem(key)||'null'),h=g.history(),line=h.join(' '),pgn=g.pgn(),now=Date.now();
 if(!h.length){localStorage.removeItem(key);return}
 const initial=g.history({verbose:true})[0].before;
 const same=old&&old.initial===initial&&(line===old.line||line.startsWith(old.line+' '));
 if(same&&line===old.line&&(!assist||old.assist))return;
 const r={fen:g.fen(),source,initial,side:same?old.side:side,line,pgn,id:same?old.id:source+now+Math.random(),created:same?old.created:now,time:now,assist:!!(assist||same&&old.assist),result:g.isCheckmate()?g.turn()==='w'?'0-1':'1-0':g.isDraw()?'½–½':g.getHeaders().Result||'*'};
 const raw=JSON.stringify(r);
 if(source==='Overlay'){
  localStorage.setItem(prefix+r.id,raw);
  localStorage.setItem(key,raw);
  return commit(r,raw)
 }
 localStorage.setItem(key,raw);
 return store(r.id,r).then(()=>{localStorage.setItem('updated7',String(now));globalThis.ChessVisionNative?.analyseLater?.()}).catch(()=>{localStorage.removeItem(key);document.querySelector('#note,#heading').textContent='Archive unavailable · check storage'})
}
export function restore(r){
 const g=new Chess();g.loadPgn(r.pgn);return {...r,g,moves:g.history({verbose:true}),fen:g.fen(),label:r.source+' · '+new Date(r.time).toLocaleDateString()}
}
