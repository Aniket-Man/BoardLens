export function cue(event){
 if(typeof event==='string')return event;
 const san=event?.san||'';
 return san.includes('#')?'mate':san.includes('+')?'check':event?.promotion?'promotion':san.startsWith('O')?'castle':event?.captured?'capture':'move'
}
const samples=new Map();
export function prepare(ctx){
 for(const name of ['move','capture','check','mate','perfect','correct','wrong','hint']){
  fetch('./fx/'+name+'.wav').then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(buffer=>samples.set(name,buffer)).catch(()=>{})
 }
}
export function playCue(ctx,prefs,event){
 const type=cue(event),speed={Wood:1,Classic:.95,Soft:.86,Modern:1.08}[prefs.sound]||1;
 const gain=ctx.createGain();gain.gain.value=prefs.volume/100*(prefs.sound==='Soft'?.55:.94);gain.connect(ctx.destination);
 const hit=(name,delay=0,rate=1)=>{
  if(!samples.has(name))return false;
  const source=ctx.createBufferSource();source.buffer=samples.get(name);source.playbackRate.value=rate;
  source.connect(gain);source.start(ctx.currentTime+delay);return true
 };
 if(typeof event==='string'&&!['move','capture','castle','check','mate','promotion'].includes(event))return hit(type);
 if(!samples.has('move'))return false;
 const capture=type==='capture'||event?.captured;
 if(type==='check'||type==='mate')return hit(type,0,speed);
 if(capture)return hit('capture',0,speed);
 hit('move',0,speed);
 if(type==='castle')hit('move',.10,speed*.94);
 if(type==='promotion'||event?.promotion)hit('correct',.10,1);
 return true
}
