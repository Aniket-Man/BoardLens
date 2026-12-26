"""Browser-drive the exact production board UI, Web Worker and compiled Java policy."""
from playwright.sync_api import sync_playwright, expect
import os

URL='http://127.0.0.1:18139/'
FIXTURE='1. d4 d5 2. Bf4 Qd7 3. Qd3 Qg4'
with sync_playwright() as p:
    process=p.chromium.launch(executable_path=os.environ.get('CV_CHROMIUM','/usr/bin/chromium'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    browser=process.new_context(viewport={'width':400,'height':860}, has_touch=True, is_mobile=True)
    page=browser.pages[0] if browser.pages else browser.new_page()
    errs=[];page.on('pageerror',lambda x: (errs.append(str(x)),print('page error',x,flush=True)));page.on('console',lambda m: print('console',m.type,m.text,flush=True) if m.type=='error' else None)
    page.goto(URL)
    page.click('#toPractice');page.click('#practiceOptions summary')
    expect(page.locator('#board button')).to_have_count(64)
    expect(page.locator('#board .target')).to_have_count(0)
    page.locator('#fast').check()
    def load(text):
        page.locator('#practice details:not(#practiceOptions) summary').click() if not page.locator('#importBox').is_visible() else None
        page.locator('#importBox').fill(text);page.locator('#load').click()
        expect(page.locator('#importStatus')).to_contain_text('Position loaded')
        page.locator('#practice details:not(#practiceOptions) summary').click()
    for mode,expected in [('maia','e3'),('scratch','Nf3'),('stockfish',None),('hybrid',None),('mix',None)]:
        load(FIXTURE)
        page.locator('#mode').select_option(mode)
        page.locator('#side').select_option('w')
        if mode=='scratch':
            expect(page.locator('#scratch-key')).to_be_visible()
            expect(page.locator('#arrows polygon')).to_have_count(3,timeout=22000)
            page.screenshot(path='out/mobile-preview.png',full_page=True)
        page.locator('#start').click()
        print('start',mode,page.locator('#status').inner_text(),page.locator('#moves').inner_text(),flush=True)
        page.wait_for_timeout(1400); print('after',page.locator('#status').inner_text(),page.locator('#turn').inner_text(),flush=True)
        expect(page.locator('#turn')).to_contain_text('Black to move',timeout=25000)
        expect(page.locator('#moves')).not_to_have_text('1. d4 d5 2. Bf4 Qd7 3. Qd3 Qg4')
        print("actual",page.locator("#moves").inner_text(),page.locator("#white").input_value(),flush=True)
        if expected: assert page.locator('#moves').inner_text().endswith(expected)
        s=page.locator('#moves').inner_text()
        page.wait_for_timeout(900)
        assert page.locator('#moves').inner_text()==s,mode
        print(mode,s,flush=True)
    page.locator('#new').click();page.locator('#mode').select_option('maia');page.locator('#side').select_option('both')
    page.locator('#show').uncheck();page.locator('#start').click()
    expect(page.locator('#moves')).to_contain_text('2.',timeout=17000)
    page.evaluate('window.chessVisionPause()')
    expect(page.locator('#start')).to_have_text('Start')
    s=page.locator('#moves').inner_text();page.wait_for_timeout(1300);assert s==page.locator('#moves').inner_text()
    page.locator('#new').click();page.locator('[data-square="e2"]').click()
    expect(page.locator('#board .target')).to_have_count(2)
    page.locator('[data-square="e4"]').click()
    expect(page.locator('#moves')).to_have_text('1. e4')
    expect(page.locator('#turn')).to_have_text('Black to move')
    page.locator('#flip').click();assert page.locator('#board button').first.get_attribute('data-square')=='h1'
    assert not errs,errs
    print('Five modes, exact Maia and Scratch choices, three arrows, both sides, pause, and manual touch controls passed.',flush=True)
