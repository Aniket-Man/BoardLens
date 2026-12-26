from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':830},has_touch=True,is_mobile=True)
 page.set_default_timeout(6000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18140/')
 def click(s):page.get_by_role('button',name=s,exact=True).click()
 def tap(s):page.locator('.big:visible [data-square="'+s+'"]').tap()
 page.click('#toPuzzles')
 click('Start puzzle')
 page.wait_for_selector('.big:visible')
 page.screenshot(path='/tmp/train.png')
 d=page.evaluate('JSON.parse(localStorage.resume9)')
 wrong=page.evaluate("""async d=>{let {Chess}=await import('./lib/chess.mjs');let g=new Chess(d.fen);return g.moves({verbose:true}).find(m=>!m.san.includes('#')&&m.from+m.to!==d.line[0].slice(0,4)&&!m.promotion)}""",d)
 if wrong:
  tap(wrong['from']);tap(wrong['to']);page.wait_for_timeout(750)
  assert page.get_by_text('Try again from the start.').is_visible()
 click('Hint');assert page.locator('.hintSource').count()==1;click('Hint');assert page.locator('.hintArrow').count()==1;click('Restart');assert not page.locator('.hintArrow').count()
 page.reload();page.click('#toPuzzles');click('Continue puzzle')
 for u in d['line'][::2]:
  tap(u[:2]);tap(u[2:4])
  if len(u)==5:page.locator('p button').filter(has_text='='+u[4].upper()).click()
  page.wait_for_timeout(530)
 assert page.locator('.reward.assisted').count()==1;click('Next puzzle');click('Solve')
 page.get_by_text('Solution',exact=True).wait_for(timeout=20000)
 click('All puzzles');click('Start puzzle')
 assert not errors,errors
 print('Training passed')
