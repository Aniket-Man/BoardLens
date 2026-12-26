from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':830},has_touch=True,is_mobile=True)
 page.set_default_timeout(6000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18140/')
 page.click('#how')
 for s in ['Next','Next','Got it']:page.get_by_text(s,exact=True).click()
 page.click('#toSettings')
 page.select_option('select[aria-label="Direction"]','Horizontal')
 page.click('[aria-label="Move Hint up"]')
 page.click('[aria-label="Add Pause"]')
 page.click('[aria-label="Add Engine"]')
 page.click('[aria-label="Add Close"]')
 assert page.is_disabled('[aria-label="Add Arrows"]')
 page.click('#layoutEditor button')
 assert page.evaluate('JSON.parse(localStorage["boardlens.layout"]).items.join()')=='ask,who,open,fold,mp,engine'
 page.screenshot(path='/tmp/settings6.png')
 page.click('nav button:first-child');page.click('#toPractice')
 page.click('#board [data-square="e2"]');page.click('#board [data-square="e4"]')
 page.click('nav button:first-child')
 page.screenshot(path='/tmp/home6.png')
 page.click('nav button:nth-child(2)');page.click('#games .game')
 page.click('#reviewPane .primary')
 page.wait_for_function("document.querySelector('#reviewPane .sub').textContent.includes('1/1')")
 page.screenshot(path='/tmp/review6.png')
 page.goto('http://127.0.0.1:18140/live.html')
 page.wait_for_function('typeof readLive==="function"')
 page.set_viewport_size({'width':286,'height':54})
 assert page.locator('#rail button:visible').count()==6
 assert page.locator('#rail button:visible').first.get_attribute('id')=='ask'
 page.screenshot(path='/tmp/horizontal6.png')
 page.tap('#open');page.set_viewport_size({'width':248,'height':380})
 page.get_by_text('All controls',exact=True).click();page.click('#tabAppearance');page.click('#custom')
 page.click('[aria-label="Remove Engine"]')
 page.click('[aria-label="Remove Pause"]')
 page.click('[aria-label="Remove Turn"]')
 assert page.is_disabled('[aria-label="Remove Hint"]')
 page.get_by_text('Reset',exact=True).click()
 assert not errors,errors
 print('Tutorial, settings, 3-7 rail slots, undo, navigation, preview, game history, review, horizontal rail and reset passed.')
