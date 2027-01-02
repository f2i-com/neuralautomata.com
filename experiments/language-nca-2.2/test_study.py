"""Check the offline comparison, all 1,370 recorded turns, navigation and mobile widths."""
from viewer.test_viewer import launch,expect,sync_playwright
from pathlib import Path
from urllib.parse import unquote
import sys
ROOT=Path(__file__).resolve().parent
def exercise(pw,name,root,final):
    b=launch(pw,name)
    webkit=name=='webkit'
    page=b.new_page(viewport={'width':1140,'height':880},offline=not webkit,
        proxy={'server':'http://127.0.0.1:1'} if webkit else None,service_workers='block')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url) if r.url.startswith(('https:','http:')) else None)
    page.goto((root/'study.html').as_uri())
    page.evaluate('document.fonts.ready')
    assert not errors,errors
    if final:
        for url in page.locator('a').evaluate_all('links=>links.map(a=>a.getAttribute("href"))'):
            if not url.startswith('#'):assert (root/unquote(url)).is_file(),url
    if name=='chromium':
        (ROOT/'runs').mkdir(exist_ok=True)
        page.screenshot(path=ROOT/'runs/study.png')
    for w in [320,390,660,1150]:
        page.set_viewport_size({'width':w,'height':800})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
    expect(page.locator('#count')).to_have_text('1 / 48')
    page.select_option('#filter','')
    page.select_option('#panel','')
    expect(page.locator('#count')).to_have_text('1 / 1370')
    page.click('#prev')
    expect(page.locator('#count')).to_have_text('1370 / 1370')
    page.click('#next')
    page.select_option('#panel','stress')
    page.select_option('#filter','learned')
    expect(page.locator('#count')).to_have_text('1 / 16')
    page.select_option('#variant','9')
    expect(page.locator('#count')).to_have_text('No matches')
    page.select_option('#variant','11')
    page.select_option('#panel','blind')
    page.select_option('#filter','miss')
    expect(page.locator('#count')).to_have_text('1 / 6')
    page.click('nav a:last-child')
    expect(page.locator('#status')).to_have_text('Ready',timeout=30000)
    expect(page.locator('#runtime')).to_contain_text('Preview')
    assert not errors,errors
    b.close()
    print(name,'offline study, explorer and Preview loaded')
if __name__=='__main__':
    with sync_playwright() as pw:
        for browser in ['chromium','webkit','firefox']:
            exercise(pw,browser,Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT,len(sys.argv)>1)
