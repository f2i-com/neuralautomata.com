from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path(sys.argv[1]).resolve()
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    for w in [1180,320]:
        page=browser.new_page(viewport={'width':w,'height':860})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto((root/'Recall-7.1-pairs.html').as_uri())
        page.screenshot(path=Path(sys.argv[2])/f'compare-{w}.png',full_page=True)
        for j,n in enumerate([128,128,160,128,80,80]):
            page.select_option('#category',index=j)
            for f in ([1] if j==5 else [0,1]):
                page.select_option('#score',index=f)
                check=page.evaluate("""()=>{const test=[],skills=document.querySelector('#skill'),filter=document.querySelector('#filter');
                for(let i=0;i<skills.length;i++){
                  skills.selectedIndex=i;skills.onchange();const counts=[];
                  for(let k=0;k<filter.length;k++){
                    if(filter.options[k].disabled)continue;
                    filter.selectedIndex=k;filter.onchange();
                    const n=Number(document.querySelector('#pos').innerText.split(' ').pop());
                    counts.push(n);
                    if(document.querySelectorAll('article').length!==2 || document.querySelectorAll('blockquote').length!==6) throw Error('Missing replies');
                    if((n===1)!==document.querySelector('#next').disabled) throw Error('Next state');
                    if(n>1){document.querySelector('#next').click();document.querySelector('#prev').click()}
                    if(!document.querySelector('#prev').disabled)throw Error('Previous state');
                    document.querySelector('summary').click();
                    if(document.documentElement.scrollWidth>innerWidth) throw Error('Too wide '+innerWidth);
                  }
                  test.push(counts);
                }return test}""")
                assert check[0][0]==n and sum(k[0] for k in check[1:])==n
                assert all(sum(k[1:])==k[0] for k in check),check
            page.select_option('#skill',index=0)
            page.click('#next')
            assert page.locator('#pos').inner_text().startswith('2 of ')
            page.click('#prev')
        assert not errors,errors
        print(w,'all studies, raw and checked views and all outcome filters passed',flush=True)
        page.close()
    browser.close()
