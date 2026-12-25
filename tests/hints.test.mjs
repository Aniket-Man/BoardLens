import test from 'node:test';
import assert from 'node:assert/strict';
import {hintLines} from '../app/assets/hints.mjs';
const p={legal:['e2e4','d2d4','a7a8q','a7a8n']};
function mock(a,b){return {stockfish:async()=>({move:a}),rank:async()=>[{move:b}]}}
for(const [source,expected] of [['sf',['SF']],['maia',['MAIA']],['both',['SF','MAIA']],['agree',[]]]){
 test(source+' when engines differ',async()=>assert.deepEqual((await hintLines(mock('e2e4','d2d4'),p,source)).map(x=>x[1]),expected))
}
for(const s of ['both','agree'])test(s+' agreement',async()=>assert.deepEqual(await hintLines(mock('e2e4','e2e4'),p,s),[['e2e4','BOTH',3]]));
test('different promotions are not agreement',async()=>assert.deepEqual(await hintLines(mock('a7a8q','a7a8n'),p,'agree'),[]));
test('bad policy never masquerades as agreement',async()=>assert.rejects(hintLines(mock('e2e4','e7e9'),p,'agree')));
