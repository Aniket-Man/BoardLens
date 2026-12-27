import test from 'node:test';import assert from 'node:assert/strict';
import {Chess} from '../app/assets/lib/chess.mjs';
import {sacrificeCandidate,verifyOffer} from '../app/assets/classify.mjs';
import {reportStats,clockData,clockText,reportPlayer,moveAccuracy} from '../app/assets/review.mjs';
import {REVIEW_VERSION} from '../app/assets/coach.mjs';
test('reports count accurate categories with blank clocks and real PGN headers',()=>{
 const g=new Chess();g.loadPgn('[White "A"]\n[Black "B"]\n[WhiteElo "1700"]\n[TimeControl "600+5"]\n\n1. e4 {[%clk 0:09:58]} e5 2. Nf3 *');
 const clocks=clockData(g,g.history({verbose:true}));assert.equal(clockText(clocks[1].w),'9:58');assert.equal(clockText(clocks[2].b),'—');
 assert.deepEqual(reportPlayer(g.getHeaders(),'w'),{name:'A',elo:1700});
 const q={version:REVIEW_VERSION,best:'e2e4',after:10,side:'w',label:'Best',loss:0,skill:'Development'};
 const stats=reportStats([q,{...q,label:'Blunder ??',loss:.3}], 'w');assert.equal(stats.counts.Best,1);assert.equal(stats.counts.Blunder,1);assert.equal(stats.accuracy,(100+moveAccuracy(.3))/2)
});
test('reject bad material offer and ordinary equal exchanges; verify genuine investment on legal line',()=>{
 const g=new Chess();g.loadPgn('1. d4 d5 2. c4 dxc4 3. e3 e6 4. Bxc4 Nc6 5. Nf3 Nf6 6. Nc3 Bb4 7. O-O O-O 8. Bd2 Bd6 9. Rc1 e5 10. d5 Nb4 11. a3 Na6 12. e4 Nc5 13. Bg5 a5 14. Re1 h6 15. Bh4 g5 16. Nxg5');
 const m=g.history({verbose:true}).at(-1),v={score:70,depth:16};
 assert.ok(sacrificeCandidate(m,v,v,{score:20,depth:16},0).includes('h6g5'));
 assert.deepEqual(sacrificeCandidate(m,v,{score:-500,depth:16},{score:20,depth:16},.3),[]);
 assert.deepEqual(sacrificeCandidate(m,v,v,{score:400,depth:16},0),[]);
 assert.equal(verifyOffer(m,{pv:['h6g5','h4g5','g8h8','d1f3'],depth:16,score:-50})?.piece,'n');
 assert.equal(verifyOffer(m,{pv:['h6g5','h4g5','g8h8','d1f3'],depth:16,score:700}),null);
})
