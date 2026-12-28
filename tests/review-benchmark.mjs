import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {Chess} from '../app/assets/lib/chess.mjs';
import {Backends} from '../app/assets/backends.mjs';
import {evaluate,ReviewContext} from '../app/assets/coach.mjs';
globalThis.Worker=class{
 constructor(){this.proc=spawn(process.execPath,[fileURLToPath(new URL('../app/assets/lib/stockfish-19-lite-single.js',import.meta.url))]);createInterface({input:this.proc.stdout}).on('line',data=>this.onmessage({data}))}
 postMessage(line){this.proc.stdin.write(line+'\n')}
 terminate(){this.proc.kill()}
};
const g=new Chess();g.loadPgn('1. d4 d5 2. c4 dxc4 3. e3 e6 4. Bxc4 Nc6 5. Nf3 Nf6 6. Nc3 Bb4');
const moves=g.history({verbose:true});
for(const [name,level,adaptive] of [['previous standard',1,false],['fast',0,true],['balanced',1,true]]){
 const engine=new Backends(null),ctx=adaptive?new ReviewContext(engine,moves,level):null,start=performance.now(),out=[];
 try{for(let i=0;i<moves.length;i++)out.push(await evaluate(engine,moves,i,level,ctx))}
 finally{engine.fish.reset()}
 console.log(JSON.stringify({name,seconds:+((performance.now()-start)/1000).toFixed(2),plies:moves.length,depth:out.map(x=>x.depth),grades:out.map(x=>x.label),loss:out.reduce((a,x)=>a+x.loss,0)}))
}
