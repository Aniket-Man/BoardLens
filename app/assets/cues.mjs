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
 const type=cue(event),speed={Wood:.76,Classic:.95,Soft:.66,Modern:1.14}[prefs.sound]||1;
 const gain=ctx.createGain();gain.gain.value=prefs.volume/100*(prefs.sound==='Soft'?.55:.94);gain.connect(ctx.destination);
 const hit=(name,delay=0,rate=1)=>{
  if(!samples.has(name))return false;
  const source=ctx.createBufferSource();source.buffer=samples.get(name);source.playbackRate.value=rate;
  source.connect(gain);source.start(ctx.currentTime+delay);return true
 };
 if(typeof event==='string'&&!['move','capture','castle','check','mate','promotion'].includes(event))return hit(type);
 if(!samples.has('move'))return false;
 const capture=type==='capture'||event?.captured;
 if(capture)hit('capture',0,speed);
 hit('move',capture?.054:0,speed*(capture?.82:1));
 if(type==='castle')hit('move',.128,speed*1.12);
 if(type==='promotion'||event?.promotion)hit('correct',.11,1.13);
 if(type==='check')hit('check',.1,1.04);
 if(type==='mate')hit('mate',.095,.88);
 return true
}
