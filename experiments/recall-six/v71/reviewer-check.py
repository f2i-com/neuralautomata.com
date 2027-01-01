"""Check the offline reviewer in an isolated browser. Discard all UI test clicks."""
from pathlib import Path
import sys, json, tempfile
from playwright.sync_api import sync_playwright
source=Path(sys.argv[1]).resolve()
screens=Path(sys.argv[2]);screens.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    browser=p.chromium.launch(headless=True,channel='chrome')
    for width in [1180,320]:
        page=browser.new_page(viewport=dict(width=width,height=900),offline=True,accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(source.as_uri())
        assert 14<=page.locator('article').count()<=26
        page.screenshot(path=screens/f'review-{width}.png')
        for i,(study,count) in enumerate([('thread',64),('tip',96),('social',1696)]):
            page.select_option('#group',value=study)
            assert page.locator('#status').inner_text()==f'0 of {count} rated'
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.click('#next')
            assert not page.locator('#prev').is_disabled()
            page.click('#prev')
            page.locator('fieldset label span').first.click()
            page.fill('#notes','Interface check')
            page.click('#advance')
            assert page.locator('#pos').inner_text().startswith('2 /')
            with page.expect_download() as d:page.click('#save')
            path=Path(tmp)/(study+'-ratings.jsonl')
            d.value.save_as(path)
            rows=[json.loads(s) for s in path.read_text(encoding='utf8').splitlines()]
            assert len(rows)==count and rows[0]['notes']=='Interface check'
            page.set_input_files('#load',path)
            page.wait_for_function("document.getElementById('message').textContent==='Ratings loaded.'")
            assert page.locator('#notes').input_value()=='Interface check'
            assert page.locator('input:checked').count()==1
            page.click('#clear')
            assert page.locator('input:checked').count()==0
            assert page.locator('#notes').input_value()==''
            rows[0]['id']=42
            path.write_text('\n'.join(map(json.dumps,rows)),encoding='utf8')
            page.set_input_files('#load',path)
            page.wait_for_function("document.getElementById('message').textContent.includes('unchanged review file')")
        assert not errors,errors
        print(width,'3 blind forms, resume and rejection of altered case IDs passed')
        page.close()
    browser.close()
