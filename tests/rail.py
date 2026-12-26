from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':54,'height':240},has_touch=True,is_mobile=True,device_scale_factor=2)
 page.set_default_timeout(8000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18140/live.html')
 page.wait_for_function('typeof readLive==="function"')
 page.evaluate("""()=>{window.states=[]; ChessVisionNative.overlay=x=>states.push(JSON.parse(x));window.feed=()=>readLive({placement:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',confidence:.95,black:false});feed()}""")
 def resize(w,h):page.set_viewport_size({'width':w,'height':h})
 def tap(s):page.tap('#'+s)
 def more():resize(248,364)
 def rail():resize(54,240)
 def shot(n):page.screenshot(path='/tmp/'+n+'.png')
 def choice(s):page.get_by_text(s,exact=True).tap()
 assert page.inner_text('#ask')=='Hint'
 shot('off')
 for name in ['who','ask','open','fold']:
  box=page.locator('#'+name).bounding_box()
  print(name,box,flush=True)
  assert box['width']>=44 and box['height']>=44 and box['y']+box['height']<=240
 tap('ask');more();shot('enable')
 assert not page.evaluate('states.filter(x=>x.arrows).some(x=>x.arrows.length)')
 choice('Compare both');rail()
 page.wait_for_function('states.filter(x=>x.arrows).at(-1).arrows.length>0')
 print('Engine results',page.evaluate('states.filter(x=>x.arrows).at(-1).arrows'),flush=True)
 page.wait_for_function('states.filter(x=>x.arrows).at(-1).arrows.length===0')
 tap('ask');tap('ask');assert page.inner_text('#ask')=='Hint'
 tap('fold');resize(48,48);tap('bubble');rail();assert page.is_visible('#rail')
 tap('who');more();choice('White to move');rail()
 tap('open');more();choice('All controls');shot('controls');tap('hintPrefs');shot('prefs');choice('Agreement only');tap('back')
 tap('min');rail();tap('open');more();choice('Pause recording');rail();assert page.inner_text('#ask')=='Resume'
 tap('ask');page.reload();page.wait_for_function('typeof readLive==="function"')
 assert page.inner_text('#ask')=='Hint'
 assert not errors,errors
 print('Rail touch, opt-in, real engines, timeout, dismissal, turn, source, minimize/restore, pause, session reset passed')
