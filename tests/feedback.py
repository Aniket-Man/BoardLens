from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':830},has_touch=True,is_mobile=True)
 page.set_default_timeout(6000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("""window.heard=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){heard.push(this.buffer.duration);return start.apply(this,args)}""")
 page.goto('http://127.0.0.1:18147/')
 def click(s):page.get_by_role('button',name=s,exact=True).click()
 def tap(s):page.locator('.big:visible [data-square="'+s+'"]').tap()
 for i,(moves,move) in enumerate([(['e4','e5','Bc4','Nc6','Qh5','Nf6'],'h5f7'),(['f3','e5','g4'],'d8h4')]):
  page.evaluate("""async ([moves,move])=>{const {Chess}=await import('./lib/chess.mjs');const g=new Chess();for(const m of moves)g.move(m);localStorage.resume9=JSON.stringify({id:move,fen:g.fen(),line:[move],rating:1000,theme:'mateIn1'})}""",[moves,move])
  page.click('#toPuzzles');click('Continue puzzle')
  page.wait_for_timeout(500)
  if i:
   click('Hint');click('Hint');page.screenshot(path='/tmp/hint93.png')
   assert page.locator('.hintEnd').get_attribute('data-square')==move[2:]
   tap(move[2:])
  else:
   tap(move[:2]);tap(move[2:])
  page.wait_for_timeout(750)
  assert page.locator('.reward').count()==1
  assert ('+10 XP' in page.locator('.reward').inner_text())== (not i)
  if not i:page.screenshot(path='/tmp/result93.png')
  print(page.locator('.reward').inner_text(),page.evaluate('heard'))
  assert len(page.evaluate('heard'))>=3
  page.click('header button')
  page.click('nav button:first-child')
 assert not errors,errors
