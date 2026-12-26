import {bands} from './progress.mjs';
export function goalStrip(p,goal){
 const wrap=document.createElement('div');wrap.className='goalStrip';
 const canvas=document.createElement('canvas');canvas.width=canvas.height=144;
 const ctx=canvas.getContext('2d'),color=getComputedStyle(document.documentElement).getPropertyValue('--acid');
 ctx.lineWidth=13;ctx.lineCap='round';
 for(const [fraction,stroke] of [[1,'#82878255'],[Math.min(1,p.day/goal),color]]){
  ctx.strokeStyle=stroke;ctx.beginPath();ctx.arc(72,72,59,-Math.PI/2,Math.PI*2*fraction-Math.PI/2);ctx.stroke()
 }
 ctx.fillStyle=getComputedStyle(document.body).color;ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.fillText(p.day,72,88);
 wrap.append(canvas);
 for(const [label,value] of [['Daily goal',p.day+' / '+goal],['Puzzle rating',p.rating],['Level',bands[p.level]]]){
  const cell=document.createElement('div'),strong=document.createElement('strong');cell.textContent=label;strong.textContent=value;cell.append(strong);wrap.append(cell)
 }
 return wrap
}
export function poster(el,lower=false){
 const canvas=document.createElement('canvas');canvas.className='scenery';canvas.width=960;canvas.height=320;canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
 const img=new Image();img.onload=()=>{canvas.getContext('2d').drawImage(img,0,lower?img.height/2:0,img.width,img.height/2,0,0,960,320)};img.src='./summit.webp'
}
