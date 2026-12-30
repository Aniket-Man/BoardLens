import {Chess} from './lib/chess.mjs';
import {encode} from './encoding.mjs';
class Stockfish {
  constructor(){this.ms=750;this.depth=20;this.worker=null;this.stage=null;this.queue=Promise.resolve();}
  ask(s,roots=[],strength=null,multi=1){
    const task=this.queue.catch(()=>{}).then(()=>this.search(s,roots,strength,multi));
    this.queue=task;
    return task;
  }
  boot(){
    if(this.worker)return this.start;
    this.worker=new Worker('./lib/stockfish-19-lite-single.js');
    const w=this.worker;
    this.start=new Promise((resolve,reject)=>{
      const fail=()=>{this.reset();reject(new Error('Stockfish Lite could not start.'));};
      const t=setTimeout(fail,14000);
      w.onerror=()=>{clearTimeout(t);fail();};
      w.onmessage=e=>{
        const line=String(e.data);
        if(line==='uciok'){w.postMessage('setoption name Hash value 16');w.postMessage('isready');}
        else if(line==='readyok'){
          clearTimeout(t);
          w.onerror=()=>{const bad=this.stage;this.reset();if(bad)bad.reject(new Error('Stockfish Lite stopped.'));};
          w.onmessage=msg=>this.receive(String(msg.data));
          resolve();
        }
      };
      w.postMessage('uci');
    });
    return this.start;
  }
  reset(){if(this.stage)clearTimeout(this.stage.timer);this.worker?.terminate();this.worker=null;this.stage=null;}
  receive(line){
    if(!this.stage)return;
    if(line.startsWith('info ')){
      const pv=line.match(/ pv ([a-h].*)$/);
      const m=line.match(/ score (cp|mate) (-?\d+)/);
      if(m&&pv&&!/bound/.test(line)){
        const depth=Number(line.match(/ depth (\d+)/)?.[1]||0),rank=Number(line.match(/ multipv (\d+)/)?.[1]||1);
        const score=m[1]==='cp'?Number(m[2]):Number(m[2])>0?100000-Number(m[2]):-100000-Number(m[2]),linePv=pv[1].split(' ');
        const entry={move:linePv[0],score,pv:linePv,depth};
        if(rank===1){this.stage.score=score;this.stage.pv=linePv;this.stage.depth=depth;}
        if(this.stage.multi>1){
          if(!this.stage.lines.has(depth))this.stage.lines.set(depth,new Map());
          const group=this.stage.lines.get(depth);group.set(rank,entry);
          if(group.size===this.stage.multi)this.stage.complete=[...group.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
        }
      }
    }
    const m=line.match(/^bestmove (\S+)/);
    if(m){
      const s=this.stage;this.stage=null;clearTimeout(s.timer);
      s.resolve(s.multi>1?s.complete||[]:{move:m[1],score:s.score,pv:s.pv||[],depth:s.depth||0});
    }
  }
  async search(s,roots,strength,multi){
    await this.boot();
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.reset();reject(new Error('Stockfish analysis expired.'));},7000);
      this.stage={resolve,reject,score:null,timer,multi,lines:new Map()};
      this.worker.postMessage('setoption name MultiPV value '+multi);
      this.worker.postMessage('setoption name UCI_LimitStrength value '+(strength===null?'false':'true'));
      if(strength!==null)this.worker.postMessage('setoption name UCI_Elo value '+strength);
      this.worker.postMessage('position fen '+(s.startFen||s.fen)+(s.gameMoves?.length?' moves '+s.gameMoves.join(' '):''));
      this.worker.postMessage('go depth '+this.depth+' movetime '+(roots.length===1?(s.review?this.ms:Math.min(500,this.ms)):this.ms)+(roots.length?' searchmoves '+roots.join(' '):''));
    });
  }
}
export function bridge(){
  let id=0;const pending=new Map();
  globalThis.__engineResult=(n,values,error)=>{
    const p=pending.get(n);if(!p)return;
    pending.delete(n);clearTimeout(p.timer);
    if(error||!Array.isArray(values)||!values.every(Number.isFinite))p.reject(new Error(error||'Invalid policy output.'));
    else p.resolve(values);
  };
  return (mode,data)=>new Promise((resolve,reject)=>{
    if(!globalThis.ChessVisionNative?.request){reject(new Error('Open the installed Android app for offline engines.'));return;}
    const n=++id;
    const timer=setTimeout(()=>{pending.delete(n);reject(new Error('Model response timed out.'));},45000);
    pending.set(n,{resolve,reject,timer});
    globalThis.ChessVisionNative.request(n,mode,JSON.stringify(data));
  });
}
export class Backends {
  constructor(native=bridge(),fish=new Stockfish()){this.native=native;this.fish=fish;this.cache=new Map();}
  cached(key,fn){
    if(!this.cache.has(key)){
      if(this.cache.size>35)this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key,Promise.resolve().then(fn).catch(e=>{this.cache.delete(key);throw e;}));
    }
    return this.cache.get(key);
  }
  key(s){return [s.fen,s.elo,(s.history||[]).slice(-8),s.personality,s.searchMs,s.clockSeconds?.map(x=>Math.floor(x/5)),s.incrementSeconds].join('|');}
  rank(kind,s){
    return this.cached(kind+'|'+this.key(s),async()=>{
      const v=await this.native(kind,encode(kind,s));
      if(v.length!==s.legal.length||!v.every(Number.isFinite))throw new Error('Invalid model output.');
      return s.legal.map((move,i)=>({move,logit:v[i]})).sort((a,b)=>b.logit-a.logit);
    });
  }
  stockfish(s,roots=[],strength=null){
    return this.cached('fish|'+this.fish.ms+'|'+this.fish.depth+'|'+s.fen+'|'+(s.gameMoves?.join(' ')||'')+'|'+roots.join(',')+'|'+strength,async()=>{
      const ref=await this.fish.ask(s,roots,strength);
      if(!s.legal.includes(ref.move)||(roots.length&&!roots.includes(ref.move)))throw new Error('Stockfish returned no legal choice.');
      return ref;
    });
  }
  stockfishMulti(s,number=2){
    const multi=Math.min(number,s.legal.length);
    if(multi<2)return this.stockfish(s).then(x=>[x]);
    return this.cached('multi|'+this.fish.ms+'|'+this.fish.depth+'|'+s.fen+'|'+(s.gameMoves?.join(' ')||'')+'|'+multi,async()=>{
      const lines=await this.fish.ask(s,[],null,multi);
      if(lines.length!==multi||new Set(lines.map(x=>x.move)).size!==multi||lines.some(x=>!s.legal.includes(x.move)||!Number.isFinite(x.score)))throw new Error('Incomplete Stockfish alternatives');
      return lines;
    });
  }
  async grade(s,move) {
    const best=await this.stockfish(s);
    if(best.move===move)return 0;
    const played=await this.stockfish(s,[move]);
    if(!Number.isFinite(best.score)||!Number.isFinite(played.score)||Math.abs(best.score)>95000||Math.abs(played.score)>95000)return NaN;
    return Math.max(0,best.score-played.score);
  }
  async timing(s,move){
    const board=new Chess(s.fen);
    const selected=board.moves({verbose:true}).find(m=>m.from+m.to+(m.promotion||'')===move);
    if(!selected)return '';
    const [best,root]=await Promise.all([this.stockfish(s),this.stockfish(s,[move])]);
    if(root.depth<10||!Number.isFinite(root.score)||!Number.isFinite(best.score))return '';
    if(best.score-root.score>=135||board.isCheck())return 'tactical';
    const points={p:1,n:3,b:3,r:5,q:9,k:0};
    const material=()=>board.board().flat().reduce((n,p)=>n+(p?(p.color===s.turn?1:-1)*points[p.type]:0),0);
    const before=material();
    board.move(selected);
    if(board.isCheck()&&board.moves().length===1)return 'quick';
    if(!selected.captured||selected.promotion||root.score< -70||root.pv.length<2||root.pv[0]!==move)return '';
    const gain=material()-before;
    try{
      for(let i=1;i<Math.min(root.pv.length,4);i++){
        const u=root.pv[i];board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
        if(i%2===1&&material()<before+gain)return '';
      }
    }catch{return '';}
    return gain>0?'quick':'';
  }
  async choose(s) {
    if(['maia','scratch','rodent','chessformer'].includes(s.mode))return (await this.rank(s.mode,s))[0].move;
    if(s.mode==='stockfish')return (await this.stockfish(s,[],Math.max(1320,s.elo[s.turn==='w'?0:1]))).move;
    const top=(await this.rank('maia',s)).slice(0,4);
    if(s.mode==='hybrid')return (await this.stockfish(s,top.map(x=>x.move))).move;
    const best=await this.stockfish(s);
    if(s.inCheck||best.depth<12||!Number.isFinite(best.score)||best.score< -35||Math.abs(best.score)>95000)return best.move;
    const strength=(s.elo[s.turn==='w'?0:1]-400)/2400, ahead=best.score>=100;
    const roll=Array.from(s.fen.split(' ').slice(0,4).join(' ')).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0)%100;
    if(!ahead&&roll>=Math.round(48-25*strength))return best.move;
    const lines=await Promise.all(top.map(p=>this.stockfish(s,[p.move])));
    if(lines.some(v=>!Number.isFinite(v.score)||v.score>best.score+30||Math.abs(v.score)>95000))return best.move;
    const floor=ahead?Math.max(75,best.score-85):-20;
    const loss=Math.round(ahead?50-27*strength:30-12*strength);
    for(const v of lines)if(v.move!==best.move&&v.score>=floor&&best.score-v.score>10&&best.score-v.score<=loss)return v.move;
    return best.move;
  }
}
