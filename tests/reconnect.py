"""Serve app/assets on port 18148 and run with CV_CHROMIUM set."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox'])
 page=b.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18148/live.html')
 page.set_default_timeout(4000)
 def frame(moves):
  page.evaluate("""async moves=>{
   const {Chess}=await import('./lib/chess.mjs');const g=new Chess()
   for(const m of moves)g.move(m)
   readLive({placement:g.fen().split(' ')[0],confidence:.99,black:false,clock:g.turn()})
  }""",moves.split())
 def games():
  return page.evaluate("async()=> (await (await import('./archive.mjs')).store()).filter(r=>r.pgn)")
 frame('');page.reload();frame('e4');frame('e4 e5')
 game=games()[0]
 for line in ['e4 e5','e4 e5 Nf3','e4 e5 Nf3 Nc6 Bc4','e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Bb6']:
  page.reload();frame(line)
  rows=games();print([r['line'] for r in rows])
  assert len(rows)==1 and rows[0]['id']==game['id'] and rows[0]['line']==line
 page.evaluate("""async()=>{
  const {store}=await import('./archive.mjs'),r=JSON.parse(localStorage.track7Overlay);
  localStorage['pendingOverlay::'+r.id]=JSON.stringify(r);await store(r.id,null)
 }""")
 page.reload()
 assert games()[0]['line']==line
 page.reload();frame('');frame('e4')
 assert len(games())==2
 assert not errors,errors
 print('Relaunch, missing moves, castling, interrupted database write and new game passed')
