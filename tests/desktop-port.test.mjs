import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {Tracker} from '../app/assets/tracker.mjs';
import {Practice} from '../app/assets/core.mjs';
import {Rating,thinkSeconds} from '../app/assets/match.mjs';

test('capture seeds a fresh game and tracks legal replies & PGN',()=>{
  const t=new Tracker(), actual=new Chess(), see=()=>t.observe(actual.fen().split(' ')[0]);
  assert(see()); actual.move('e4');assert(see());actual.move('c5');assert(see());
  assert.match(t.game.pgn(),/1\. e4 c5/);assert.equal(t.snapshot('scratch').turn,'w');
  actual.move('Nf3');actual.move('Nc6');assert(see());
  assert.equal(t.snapshot('scratch').turn,'w');
  assert(t.turn('w'));assert.equal(t.snapshot('scratch').turn,'w');
});
test('overlay never guesses the turn of a midgame crop',()=>{
  const t=new Tracker();
  assert(!t.observe('4k3/8/8/8/8/8/P7/4K3'));
  assert.equal(t.snapshot('maia'),null);
  assert(t.turn('b'));assert.equal(t.snapshot('maia').turn,'b');
  assert.equal(t.snapshot('maia').fen.split(' ')[2],'-');
});
test('match delay is based on move difficulty and respects low clocks',()=>{
  const random=()=>.5;
  for(const [hint,min,max] of [['quick',1,3],['',4,10],['tactical',15,40]]){
    const wait=thinkSeconds({remaining:600,hint,random});assert(wait>=min&&wait<=max);
  }
  assert(thinkSeconds({remaining:4,hint:'tactical',random})<=.3);
  assert(thinkSeconds({remaining:30,count:1,hint:'tactical',random})<=1);
});
test('adaptive rating needs four grades and changes only the selected color',()=>{
  const rating=new Rating();
  for(let i=0;i<3;i++)rating.record(10);
  assert.deepEqual(rating.effective([1000,1600],'b',true),[1000,1600]);rating.record(10);
  assert.deepEqual(rating.effective([1000,1600],'b',true),[1000,1370]);
  assert.deepEqual(rating.effective([1000,1600],'w',true),[1370,1600]);
  assert.deepEqual(rating.effective([1000,1600],'w',false),[1000,1600]);
  const old=rating.revision;rating.reset();rating.record(10,old);assert.equal(rating.losses.length,0);
});
test('the move is shown before the click timer; auto-queen; pausing invalidates pending move',async()=>{
  let time=0, callback=null;
  const p=new Practice({pick:async()=> 'a7a8n',matchPlanner:async()=> 'quick',now:()=>time,
    setTimer:(fun,ms)=>{callback={fun,ms};return 1;},clearTimer:()=>{callback=null;}});
  p.reset('7k/P7/8/8/8/8/8/7K w - - 0 1');p.update({side:'w'});p.begin();
  const fire=async()=>{const {fun,ms}=callback;callback=null;time+=ms;await fun();};
  await fire();
  assert.equal(p.readyMove,'a7a8q');assert(p.due>0);
  assert.equal(p.game.get('a7').type,'p');const stale=callback.fun;p.pause();await stale();
  assert.equal(p.game.get('a7').type,'p');
  p.begin();await fire();await fire();
  assert.equal(p.game.get('a8').type,'q');assert.equal(p.game.history().length,1);
});
