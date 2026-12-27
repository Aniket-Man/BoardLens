import test from 'node:test';
import assert from 'node:assert/strict';
import {safeTip} from '../app/assets/localai.mjs';
test('reject invented coordinates, notation, control tokens and truncated output',()=>{
 for(const s of ['Try a move to f7.', 'The best choice is Qxh7.', 'Play Nf3 now.', '<think>reason', 'unfinished text here'])assert.equal(safeTip(s),'');
 assert.equal(safeTip('  Check for forcing moves first. '),'Check for forcing moves first.')
});
