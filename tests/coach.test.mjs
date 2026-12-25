import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {Chess} from '../app/assets/lib/chess.mjs'
import {Backends} from '../app/assets/backends.mjs'
import {grade,evaluate,opening,fmt} from '../app/assets/coach.mjs'
import {restore} from '../app/assets/archive.mjs'
import {fileURLToPath} from 'node:url'
globalThis.Worker=class{
 constructor(){
 this.proc=spawn(process.execPath,[fileURLToPath(new URL('../app/assets/lib/stockfish-19-lite-single.js',import.meta.url))])
 createInterface({input:this.proc.stdout}).on('line',data=>this.onmessage({data}))
 }
 postMessage(line){this.proc.stdin.write(line+'\n')}
 terminate(){this.proc.kill()}
}
test('thresholds, SAN and opening',()=>{
 assert.equal(grade(.2),'Blunder ??');assert.equal(fmt(99997),'M3')
 assert.equal(opening('e4 e5 Nf3 Nc6 Bb5 a6'),'C60 Ruy Lopez')
 assert.equal(restore({pgn:'1. e4 e5 2. Nf3'}).moves.length,3)
})
test('real Stockfish verifies missed mate and black score orientation',async()=>{
 const g=new Chess();g.loadPgn('1. f3 e5 2. g4 Nc6')
 const e=new Backends(null)
 try{const a=await evaluate(e,g.history({verbose:true}),3,0);console.log(a);assert.equal(a.best,'d8h4');assert.equal(a.before,-99999);assert.ok(a.puzzle)}finally{e.fish.reset()}
})
