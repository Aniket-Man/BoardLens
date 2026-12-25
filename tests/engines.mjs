import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {strict as assert} from 'node:assert';
import {Backends} from '../app/assets/backends.mjs';
import {Practice} from '../app/assets/core.mjs';
globalThis.Worker=class {
 constructor(path){
  this.p=spawn(process.execPath,['app/assets/'+path.replace(/^\.\//,'')],{stdio:['pipe','pipe','inherit']});
  this.p.on('error',e=>this.onerror?.(e));
  const rd=createInterface({input:this.p.stdout});
  rd.on('line',line=>this.onmessage?.({data:line}));
 }
 postMessage(s){this.p.stdin.write(s+'\n');}
 terminate(){this.p.kill();}
};
const b=new Backends(async (mode,data)=>{
 const r=await fetch('http://127.0.0.1:18139/__policy',{method:'POST',body:JSON.stringify({mode,data})});
 assert(r.ok);return await r.json();
});
const g=new Practice({pick:s=>b.choose(s)});
g.reset('1. d4 d5 2. Bf4 Qd7 3. Qd3 Qg4',true);
try {
  for(const [mode,expected] of Object.entries({maia:'e2e3',scratch:'g1f3',stockfish:null,hybrid:null,mix:null})){
    g.update({mode});
    const state=g.snapshot(),move=await b.choose(state);
    assert(state.legal.includes(move));
    if(expected)assert.equal(move,expected);
    console.log(mode,move);
  }
  const anchors=[
    '7k/P7/8/8/8/8/8/7K w - - 0 1',
    '7k/8/8/8/8/8/p7/7K b - - 0 1',
    'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
    '4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 2'
  ];
  for(const fen of anchors){
    g.reset(fen);const s=g.snapshot();for(const mode of ['maia','scratch']){
      g.update({mode});
      const choice=await b.choose(g.snapshot());assert(s.legal.includes(choice));
      console.log('legal fixture',mode,choice);
    }
  }
  console.log('Compiled Java ONNX, real weights and WASM Stockfish: integration passed.');
}finally{b.fish.reset();}
