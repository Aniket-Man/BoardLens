from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox'])
 page=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
 page.set_default_timeout(7000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18148/')
 def click(t):page.get_by_role('button',name=t,exact=True).click()
 def shot(name):
  page.wait_for_timeout(300)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path='/tmp/'+name+'.png')
 page.wait_for_selector('#coachHome button')
 page.evaluate("""async()=>{const {Chess}=await import('./lib/chess.mjs'),{saveGame}=await import('./archive.mjs');const g=new Chess();for(const m of ['f3','e5','g4','a6'])g.move(m);saveGame(g,'Import','b')}""")
 page.reload();page.click('#recent .game')
 click('Analyse game')
 page.wait_for_function("document.querySelector('#reviewPane .primary').disabled",timeout=60000)
 assert page.locator('.coach .mentor').is_visible()
 shot('review')
 page.click('.compare summary');click('Best line')
 assert 'Line 1' in page.locator('#reviewPane').inner_text()
 click('Back to game');page.click('nav button:first-child');page.click('.coachLink')
 shot('mentor')
 click('Largest swing')
 page.set_viewport_size({'width':320,'height':700});shot('narrow')
 page.click('nav button:last-child')
 page.select_option('[aria-label="Puzzle theme"]','fork')
 click('Start puzzle')
 page.wait_for_selector('.big:visible')
 assert 'fork' in page.evaluate("JSON.parse(localStorage.resume9).theme.split(' ')")
 assert not errors,errors
 print('Coach, game analysis, comparison, navigation and theme filtering passed')
