const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function thinkSeconds({remaining=600,hint='',count=2,random=Math.random}={}){
  if(remaining<=5)return Math.min(.3,Math.max(0,remaining-.35));
  if(count<=1)return Math.min(1,remaining-.4);
  const triangle=(a,b,c)=>{
    const u=random(), k=(c-a)/(b-a);
    return u<k?a+Math.sqrt(u*(b-a)*(c-a)):b-Math.sqrt((1-u)*(b-a)*(b-c));
  };
  const rare=hint==='tactical'&&remaining>=300&&random()<.06;
  const t=hint==='quick'?triangle(1,3,1.7):hint==='tactical'?(rare?triangle(40,60,44):triangle(15,40,22)):triangle(4,10,5.7);
  return clamp(t,0,Math.min(remaining-.4,remaining*(hint==='quick'?.15:hint==='tactical'?.25:.18)));
}
export class Rating {
  constructor(){this.reset();}
  reset(){this.losses=[];this.estimate=1100;this.revision=(this.revision||0)+1;}
  record(loss, revision=this.revision){
    if(revision!==this.revision||!Number.isFinite(loss)||loss<0||loss>300)return;
    this.losses=[...this.losses.slice(-7),Math.round(loss)];
    if(this.losses.length<4)return;
    const vals=[...this.losses].sort((a,b)=>a-b), mid=vals.length/2;
    const median=mid%1?vals[Math.floor(mid)]:(vals[mid-1]+vals[mid])/2;
    this.estimate=clamp(this.estimate+(median<=18?20:median>=85?-20:0),400,2800);
  }
  effective(base,selected,enabled){
    const result=[...base];
    if(enabled&&selected!=='both'&&this.losses.length>=4)result[selected==='w'?0:1]=Math.min(2800,this.estimate+250);
    return result;
  }
}
