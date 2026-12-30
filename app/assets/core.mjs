import {thinkSeconds,Rating} from './match.mjs';
import {Chess} from './lib/chess.mjs';
export const MODES=['maia','scratch','stockfish','hybrid','mix','rodent','chessformer'];
export const code=m=>m.from+m.to+(m.promotion||'');
export const fen=g=>g.fen({forceEnpassantSquare:true});
export class Practice {
  constructor({pick,emit=()=>{},delay=630,matchPlanner=null,onOpponent=null,now=()=>globalThis.performance.now(),setTimer=(f,ms)=>globalThis.setTimeout(f,ms),clearTimer=id=>globalThis.clearTimeout(id)}={}){
    this.game=new Chess();this.pick=pick;this.emit=emit;this.setTimer=setTimer;this.clearTimer=clearTimer;this.delay=delay;
    this.matchPlanner=matchPlanner;this.onOpponent=onOpponent;this.now=now;
    this.rating=new Rating();this.clockMinutes=10;this.adaptive=false;this.autoQueen=true;
    this.remaining=[600,600];this.runningAt=null;this.turnStarted=null;this.readyMove='';this.due=null;
    this.mode='maia';this.side='b';this.elo=[1100,1100];this.playing=false;this.seq=0;this.revision=0;this.timer=null;this.busy=false;this.error='';
  }
  snapshot(){const h=this.game.history({verbose:true}); return {fen:fen(this.game), history:h.length?[h[0].before,...h.map(m=>m.after).slice(0,-1),fen(this.game)]:[fen(this.game)],
    turn:this.game.turn(),inCheck:this.game.isCheck(),legal:this.game.moves({verbose:true}).map(code),mode:this.mode,elo:this.rating.effective(this.elo,this.side,this.adaptive),
    clockSeconds:[this.seconds('w'),this.seconds('b')],incrementSeconds:0,ended:this.game.isGameOver(),moves:h.map(m=>m.san),last:h.at(-1)||null,revision:this.revision};}
  canPlay(){return this.playing&&!this.game.isGameOver()&&(this.side==='both'||this.side===this.game.turn());}
  seconds(side=this.game.turn()){
    const i=side==='w'?0:1;
    return Math.max(0,this.remaining[i]-(this.runningAt!==null&&this.game.turn()===side?(this.now()-this.runningAt)/1000:0));
  }
  freeze(){
    if(this.runningAt!==null)this.remaining[this.game.turn()==='w'?0:1]=this.seconds();
    this.runningAt=null;
  }
  restartClock(){this.freeze();this.remaining=[this.clockMinutes*60,this.clockMinutes*60];this.rating.reset();}
  cancel(){this.readyMove='';this.due=null;this.seq++;if(this.timer!==null)this.clearTimer(this.timer);this.timer=null;this.busy=false;}
  refresh(){this.emit(this);this.schedule();}
  begin(){this.cancel();this.playing=true;this.error='';this.refresh();}
  pause(){this.freeze();this.cancel();this.playing=false;this.refresh();}
  update(value){this.freeze();this.cancel();Object.assign(this,value);if('clockMinutes' in value||'side' in value||'adaptive' in value)this.restartClock();this.error='';this.revision++;this.refresh();}
  schedule(){
    if(!this.canPlay()||this.busy||this.timer!==null)return;
    const run=this.seq;
    if(this.matchPlanner&&this.runningAt===null){this.runningAt=this.now();}
    const started=this.runningAt;
    this.timer=this.setTimer(async()=>{
      this.timer=null;if(run!==this.seq||!this.canPlay())return;
      const s=this.snapshot();this.busy=true;this.emit(this);
      try{
        const choice=await this.pick(s);
        if(run!==this.seq||!this.canPlay()||s.fen!==fen(this.game)||s.revision!==this.revision)return;
        if(!s.legal.includes(choice)) throw new Error('Engine did not return a legal move.');
        if(!this.matchPlanner){this.busy=false;this.move(choice,{auto:true});return;}
        let move=choice;
        const queen=move.length===5&&this.autoQueen?move.slice(0,4)+'q':move;
        if(s.legal.includes(queen))move=queen;
        this.readyMove=move;this.emit(this);
        let hint='';
        if(!this.fast&&s.legal.length>1){
          try{hint=await this.matchPlanner(s,move);}catch{}
        }
        if(run!==this.seq||!this.canPlay()||s.fen!==fen(this.game)||s.revision!==this.revision)return;
        const wait=this.fast?550:thinkSeconds({remaining:this.seconds(),hint,count:s.legal.length})*1000;
        this.due=Math.max(this.now(),started+wait);
        this.emit(this);
        this.timer=this.setTimer(()=>{
          this.timer=null;
          if(run!==this.seq||!this.canPlay()||s.fen!==fen(this.game))return;
          if(this.seconds()<=0){this.error='Match time expired.';this.pause();return;}
          this.move(move,{auto:true});
        },Math.max(0,this.due-this.now()));
      }catch(error){
        if(run!==this.seq)return;
        this.error=error?.message||'Engine could not play.';
        this.pause();
      }
    },this.matchPlanner?0:this.delay);
  }
  move(uci,{auto=false}={}){
    if(this.game.isGameOver()||(!auto&&this.canPlay()))return false;
    if(!this.game.moves({verbose:true}).some(m=>code(m)===uci))return false;
    const before=(!auto&&this.playing&&this.adaptive&&this.onOpponent)?this.snapshot():null;
    const ratingRevision=this.rating.revision;
    this.freeze();this.cancel();
    this.game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
    this.revision++;this.error='';
    if(this.game.isGameOver())this.playing=false;
    this.refresh();
    if(before)Promise.resolve().then(()=>this.onOpponent(before,uci)).then(loss=>{
      this.rating.record(loss,ratingRevision);
      if(this.rating.revision===ratingRevision)this.emit(this);
    }).catch(()=>{});
    return true;
  }
  reset(str='',asPgn=false){
    let next=new Chess();
    if(str){if(asPgn)next.loadPgn(str);else next.load(str.trim());}
    this.cancel();this.restartClock();this.game=next;this.playing=false;this.revision++;this.error='';this.refresh();
  }
  undo(){
    if(!this.game.history().length)return;
    this.cancel();this.restartClock();this.playing=false;this.game.undo();this.revision++;this.error='';this.refresh();
  }
}
