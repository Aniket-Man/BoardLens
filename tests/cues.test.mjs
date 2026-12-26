import test from 'node:test';
import assert from 'node:assert/strict';
import {cue} from '../app/assets/cues.mjs';
test('move sounds include special moves and prioritise check and mate',()=>{
 for(const [san,expected] of Object.entries({'e4':'move','Qxh7#':'mate','O-O+':'check','O-O-O':'castle','b8=Q':'promotion','Bxc4':'capture'}))
  assert.equal(cue({san,promotion:san.includes('='),captured:san.includes('x')}),expected)
});
