from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':830},has_touch=True,is_mobile=True)
 page.set_default_timeout(6000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18140/')
 page.evaluate("""async()=>{const {Chess}=await import('./lib/chess.mjs'),{store}=await import('./archive.mjs');let g=new Chess();for(const m of ['f3','e5','g4','Qh4#'])g.move(m);await store('test',{id:'test',pgn:g.pgn(),line:g.history().join(' '),side:'w',initial:new Chess().fen()})}""")
 page.add_init_script("window.ChessVisionNative={complete:(n,retry)=>window.result={n,retry}}")
 page.goto('http://127.0.0.1:18140/jobs.html')
 page.wait_for_function('window.result',timeout=80000)
 print(page.evaluate('result'))
 assert not page.evaluate('result.retry')
 assert page.evaluate("async()=> (await (await import('./archive.mjs')).store('eval:test')).stats.length") == 4
 page.reload()
 page.wait_for_function('window.result',timeout=8000)
 assert page.evaluate('result.n')==0
 assert not errors,errors
 print('Background analysis and repeat passed')
