"""Validate offline training plot and narrow phone layout."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
dest=Path(sys.argv[1]).resolve()
screens=Path(sys.argv[2]);screens.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,channel='chrome')
    for width in (1180,390,320):
        page=browser.new_page(viewport=dict(width=width,height=900),offline=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(dest.as_uri())
        assert page.locator('article').count()==6 and page.locator('progress').count()==3
        page.locator('summary').click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        count=page.locator('tbody tr').count()
        assert page.locator('circle').count()==count*6
        assert page.locator('polyline').count()==6
        if 'Training complete' in page.locator('header').inner_text():
            assert count==9
            assert not page.locator('meta[http-equiv]').count()
            assert all(v==1 for v in page.locator('progress').evaluate_all('xs=>xs.map(x=>x.value)'))
        assert not errors
        page.screenshot(path=screens/f'training-{width}.png',full_page=True)
        print(width,count,'checkpoints in offline browser')
        page.close()
    browser.close()
