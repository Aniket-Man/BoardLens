import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {Chess} from '../app/assets/lib/chess.mjs';
import {encode} from '../app/assets/encoding.mjs';
const cases=[
 new Chess().fen(),
 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
 '7k/P7/8/8/8/8/8/7K w - - 0 1',
 '7k/8/8/8/8/8/p7/7K b - - 0 1',
 '4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 2',
 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
];
const requests=[], checks=[];
for(const [i,fen] of cases.entries()){
 const b=new Chess(fen),legal=b.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||''));
 const p={fen,legal,elo:[1200+i*150,1800],clockSeconds:i%2?[45,33]:[-1,-1],incrementSeconds:i%2?3:-1};
 const d=encode('chessformer',p);
 requests.push(['cf',d.meta,d.pieces,d.ratings,d.clocks,d.froms,d.promos,d.indices].map(String).join('\t'));checks.push(x=>legal[Number(x)]);
 requests.push(['rodent',fen,p.elo[b.turn()==='w'?0:1],['dynamic','defender','default'][i%3]].join('\t'));checks.push(x=>legal.includes(x)?x:null);
}
const p=spawnSync('java',['-cp','out/human-test:out/ort-desktop.jar','com.chessvision.mobile.HumanHarness','app/assets/models/chessformer-v0-int8.onnx','out/rodent-linux','app/assets/rodent'],{input:requests.join('\n')+'\n',encoding:'utf8',timeout:150000});
assert.equal(p.status,0,p.stderr||String(p.error));const lines=p.stdout.trim().split(/\r?\n/);
assert.equal(lines.length,checks.length,p.stdout);
for(let i=0;i<lines.length;i++){const move=checks[i](lines[i]);assert(move,'Illegal move: '+lines[i]);console.log(i%2?'Rodent IV':'Chessformer',cases[Math.floor(i/2)],move);}
