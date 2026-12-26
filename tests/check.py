"""Feed visible-board fixture reads to the packaged live analysis module.
Does not simulate Android permission prompts or test MediaProjection."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CV_CHROMIUM'],headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':400,'height':860},has_touch=True,is_mobile=True)
    page.goto('http://127.0.0.1:18140/live.html')
    page.wait_for_function('typeof window.readLive==="function"')
    page.click('#open');page.get_by_text('All controls',exact=True).click();page.click('#silent');page.get_by_text('Continuous analysis',exact=True).click()
    page.evaluate("""() => {
      window.states=[];
      ChessVisionNative.overlay=x=>states.push(JSON.parse(x));
      readLive({placement:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',black:false,confidence:.94});
    }""")
    page.wait_for_function("(states.at(-1)?.arrows?.some(a=>a[1]==='SF') && states.at(-1)?.arrows?.some(a=>a[1]==='MAIA')) || (states.at(-1)?.arrows?.length===2 && states.at(-1).arrows.every(a=>a[1]==='='&&a[2]===3&&a[0]===states.at(-1).arrows[0][0]))")
    page.evaluate("setLiveMode('scratch')")
    page.set_viewport_size({"width":322,"height":610});page.wait_for_timeout(600);page.screenshot(path="/tmp/hud.png")
    page.wait_for_function("states.at(-1)?.arrows?.some(a=>a[1]==='V2') || (states.at(-1)?.arrows?.length===3 && states.at(-1).arrows.filter(a=>a[1]==='='&&a[2]===3).length>=2)")
    page.evaluate("""readLive({placement:'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR',black:false,confidence:.94})""")
    page.wait_for_function("states.at(-1)?.text?.startsWith('Black to move')")
    page.evaluate("""readLive({placement:'4k3/8/8/8/8/8/P7/4K3',black:false,confidence:.94})""")
    page.wait_for_function("states.at(-1)?.text?.includes('Turn unknown') && states.at(-1)?.arrows?.length===0")
    page.evaluate("liveTurn('w')")
    page.wait_for_function("states.at(-1)?.text?.startsWith('White to move') && states.at(-1)?.arrows?.length")
    print('Live overlay module: labeled SF/Maia/Scratch, legal turn tracking, uncertain position clears arrows, manual turn restarts analysis.')
    page.set_viewport_size({"width":248,"height":340})
    page.click('#tabHistory')
    page.click('#pgn')
    page.fill('textarea','1. e4 e5 2. Nf3 Nc6')
    page.get_by_text('Match game', exact=True).click()
    page.evaluate("""readLive({placement:'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR',black:false,confidence:.94})""")
    page.wait_for_function("document.querySelector('#note').textContent==='PGN matched'")
    assert page.inner_text('#turn')=='Black'
    page.click('#tabAnalysis')
    page.click('#mode')
    page.get_by_text('Stockfish',exact=True).click()
    page.wait_for_function("document.querySelector('#move').textContent!=='—'")
    page.screenshot(path='/tmp/full.png')
    page.click('#min')
    page.set_viewport_size({"width":164,"height":36})
    page.click('#fold')
    assert page.is_visible('#bubble')
    page.click('#bubble')
    page.set_viewport_size({"width":248,"height":340})
    page.click('#open');page.get_by_text('All controls',exact=True).click()
    assert page.is_visible('#full')
    page.click('#pause')
    assert page.inner_text('#pause')=='Resume'
    print('PGN turn, mode change, mini-bar, knight bubble, restore and pause passed')
