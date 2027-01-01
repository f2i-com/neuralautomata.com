"""Verify the standalone evidence reports with offline Chrome."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
def test(browser,src,shots,width):
    page=browser.new_page(viewport={'width':width,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(src.resolve().as_uri())
    assert page.locator('article').count()==2
    for field in ('history','score','scope','arm','session'):
        assert page.locator('#'+field).is_visible()
    assert page.locator('#session option').count()==32
    page.locator('#steps button').nth(11).click()
    page.screenshot(path=shots/('chat-'+str(width)+'.png'),full_page=True)
    page.click('#next')
    assert page.locator('#heading').inner_text().startswith('13 ')
    page.click('#prev')
    page.locator('article summary').first.click()
    assert page.locator('article pre').first.is_visible()
    page.locator('#full summary').click()
    assert page.locator('.feed .q').count()==14
    count=page.evaluate("""()=>{
      const select=(id,n)=>{let e=document.getElementById(id);e.selectedIndex=n;e.onchange()};
      let tests=0;
      for(let a=0;a<3;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)for(let d=0;d<2;d++){
        select('arm',a);select('score',b);select('scope',c);select('history',d);
        let scores=[...document.querySelectorAll('.score-row strong')].map(e=>e.textContent);
        if(scores.length!==2||!scores.every(s=>s.endsWith(c?' / 160':' / 448')))throw Error(scores);
        if(!document.getElementById('differ').disabled){
          document.getElementById('differ').click();
          if(document.querySelectorAll('article .ok').length!==1)throw Error('Wrong difference')
        }
        if(document.documentElement.scrollWidth>innerWidth)throw Error('Overflow');
        tests++;
      }
      for(let i=0;i<32;i++){
        select('session',i);
        const steps=document.querySelectorAll('#steps button');
        if(steps.length!==14)throw Error('Step count');
        document.querySelectorAll('#steps button')[i%14].click();
        for(const el of document.querySelectorAll('article details'))el.open=true;
        if(document.documentElement.scrollWidth>innerWidth)throw Error('Overflow at '+i);
        if(!document.querySelector('#ask').textContent)throw Error('No question');
      }
      return tests;
    }""")
    assert count==24 and not errors,errors
    print(width,'24 combinations and 32 sessions, all checks passed',flush=True)
    page.close()
if __name__=='__main__':
    src,dest=map(Path,sys.argv[1:])
    dest.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as p:
        b=p.chromium.launch(channel='chrome',headless=True)
        for width in [1180,390,320]:test(b,src,dest,width)
        b.close()
