import fs from 'node:fs';
import {Chess} from '../app/assets/lib/chess.mjs';
import {play} from '../app/assets/coach.mjs';
import assert from 'node:assert/strict';
const load=id=>JSON.parse(fs.readFileSync('app/assets/packs/'+id+'.json'));
const seen=new Set();
for(const i of load('index').keys())for(const [id,fen,moves] of load(i)){
 assert(!seen.has(id));seen.add(id);
 const g=new Chess(fen),line=moves.split(' ');
 assert(line.length>=2&&line.length%2===0);
 for(const u of line)play(g,u);
}
assert.equal(seen.size,100000);console.log('Verified',seen.size)
