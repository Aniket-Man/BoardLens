from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CV_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:18148/')
 page.wait_for_selector('#coachHome button')
 page.get_by_role('button',name='Games',exact=True).click()
 page.locator('#games input[type=file]').set_input_files({'name':'match.pgn','mimeType':'application/x-chess-pgn','buffer':b'[White "Alpha"]\n[Black "Beta"]\n[WhiteElo "1750"]\n[BlackElo "1680"]\n[TimeControl "600+5"]\n\n1. f3 {[%clk 0:09:59]} e5 {[%clk 0:09:57]} 2. g4 Qh4# 0-1'})
 page.wait_for_selector('#reviewPane[data-mode=report]')
 page.wait_for_function("!document.querySelector('.reviewDock .primary').disabled",timeout=120000)
 assert 'Alpha' in page.locator('.gameReport').inner_text()
 assert 'Beta' in page.locator('.gameReport').inner_text()
 assert page.locator('.reviewCounts tr').count()>=11
 assert page.locator('.evalPlot').count()==1
 page.get_by_role('button',name='Start review',exact=True).click()
 assert page.locator('#reviewPane[data-mode=guided]').is_visible()
 page.get_by_role('button',name='Next ›',exact=True).click()
 assert '9:59' in page.locator('.reviewPlayer').all_inner_texts()[1]
 assert page.locator('.reviewBoard [data-square=f3] .reviewBadge').count()==1
 assert not errors,errors
 print('PGN import to auto report, player headers, clocks, review start and move marker passed')
