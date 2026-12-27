from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CV_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18148/')
 page.wait_for_selector('#coachHome button')
 page.evaluate("""async()=>{const {Chess}=await import('./lib/chess.mjs'),{saveGame}=await import('./archive.mjs');const g=new Chess();for(const m of ['f3','e5','g4','Nc6'])g.move(m);saveGame(g,'Import','b')}""")
 page.reload()
 page.click('#recent .game')
 page.get_by_role('button',name='Start review',exact=True).wait_for()
 page.wait_for_function("!document.querySelector('.reviewDock .primary').disabled",timeout=120000)
 assert page.locator('.gameReport .reviewCounts').is_visible()
 assert page.locator('.reviewPlayer').count()==2
 page.screenshot(path='/tmp/boardlens-report.png',full_page=True)
 page.get_by_role('button',name='Start review',exact=True).click()
 page.get_by_role('button',name='Next mistake',exact=False).click()
 assert page.locator('.coach .mentor').bounding_box()['y'] < page.locator('.reviewBoard').bounding_box()['y']
 assert page.locator('.reviewBoard [data-square=c6] .reviewBadge').inner_text()=='??'
 assert 'Blunder' in page.locator('.coach .mentor').inner_text()
 page.get_by_role('button',name='Show best move',exact=True).click()
 assert page.locator('.reviewBoard .hintArrow').count()==1
 assert 'Qh4#' in page.locator('#reviewPane').inner_text()
 assert page.locator('.reviewBoard [data-square=b8] .piece').count()==1
 page.get_by_role('button',name='Show played move',exact=True).click()
 assert page.locator('.reviewBoard [data-square=c6] .piece').count()==1
 page.get_by_role('button',name='Next mistake',exact=False).click()
 page.get_by_role('checkbox',name='Auto-show best move on mistakes').check()
 assert page.locator('.reviewBoard .hintArrow').count()==1
 page.get_by_role('button',name='Show played move',exact=True).click()
 assert page.locator('.reviewBoard .hintArrow').count()==0
 page.get_by_role('checkbox',name='Auto-show best move on mistakes').uncheck()
 page.select_option('[aria-label="Which side did you play?"]','b')
 page.get_by_role('button',name='Next best',exact=False).click()
 assert 'e5' in page.locator('.coach .mentor').inner_text()
 page.select_option('[aria-label="Which side did you play?"]','w')
 page.get_by_role('button',name='Next mistake',exact=False).click()
 page.screenshot(path='/tmp/boardlens-review.png',full_page=True)
 page.set_viewport_size({'width':320,'height':700})
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.reload();page.click('#recent .game')
 assert page.get_by_role('button',name='Reviewed',exact=True).is_disabled()
 assert page.locator('.reviewBoard .reviewBadge').count()==1
 assert not errors,errors
 print('Report, guided start, real Stockfish move marker, best arrows, cached reopen and narrow view passed')
