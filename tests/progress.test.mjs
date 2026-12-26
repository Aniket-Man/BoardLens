import test from 'node:test';
import assert from 'node:assert/strict';
import {progress,band} from '../app/assets/progress.mjs';
test('boundaries, spaced practice, no XP for reveal or repeated taps, reload',()=>{
 assert.deepEqual([400,799,800,1200,1600,2000,2400,3100].map(band),[0,0,1,2,3,4,5,5]);
 const e={id:'a',day:'today',rating:1000,time:1,result:'solved'},a=[e,e,{...e,id:'b',result:'shown'},{...e,id:'c',result:'assisted'}];
 const p=progress(a,'today');assert.equal(p.xp,10);assert.equal(p.day,1);assert.equal(p.levels[1],1);
 assert.deepEqual(p,progress(JSON.parse(JSON.stringify(a)),'today'));
 assert.equal(progress(a,'tomorrow').day,0)
});
