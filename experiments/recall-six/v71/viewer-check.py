"""Offline UI test over all selectors, varying episode lengths and wrapped turns."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
def run(browser,src,dest,width):
    page=browser.new_page(viewport=dict(width=width,height=900),offline=True)
    errors=[]
    page.on('pageerror',lambda x:errors.append(str(x)))
    page.goto(src.resolve().as_uri())
    assert page.locator('#session option').count()==32
    assert page.locator('article').count()==2
    page.locator('#steps button').nth(6).click()
    page.screenshot(path=dest/f'chat-{width}.png',full_page=True)
    counts=page.evaluate("""()=>{
      let problems=[],n=0,m=0;
      const verify=()=>{
        if(document.documentElement.scrollWidth>innerWidth+1) throw Error('Overflow '+innerWidth);
        if(document.querySelectorAll('article').length!==2) throw Error('Missing reply');
        if(document.querySelectorAll('[aria-current="true"]').length!==1) throw Error('Turn selection');
      };
      for(const s of $('session').options){
          $('session').value=s.value;$('session').onchange();
          if(pick!==0)throw Error('Conversation did not reset');
          m+=$('steps').children.length;
          const last=$('steps').lastElementChild;last.click();
          verify();$('next').click();if(pick!==0)throw Error('Wrong next turn');
          $('prev').click();if(pick!==current().turns.length-1)throw Error('Wrong previous turn');
          $('full').open=true;verify();$('full').open=false;
      }
      for(const h of $('history').options)for(const a of $('arm').options)
      for(const s of $('scope').options)for(const f of $('score').options){
         $('history').value=h.value;$('arm').value=a.value;$('scope').value=s.value;$('score').value=f.value;paint();
         const size={core:192,limit:128,all:696}[s.value];
         const chosen=flat.map(t=>t.x).filter(included);
         if(chosen.length!==size)throw Error('Count '+s.value+' '+chosen.length);
         const scores=Array.from(document.querySelectorAll('#scores strong'),b=>b.textContent);
         for(const [i,k] of ['prior',a.value].entries()){
           if(scores[i]!==chosen.filter(t=>t[h.value][k][f.value]).length+' / '+size)throw Error('Wrong score')
         }
         if(!$('differ').disabled){
           $('differ').click();const x=current().turns[pick];
           if(!included(x)||passed(x,a.value)===passed(x,'prior'))throw Error('Wrong difference');
         }
         verify();n++;
      }
      return [m,n]
    }""")
    assert counts==[696,84],counts
    assert not errors,errors
    page.close()
    print(width,'32 chats, 696 messages, 84 score configurations passed')
if __name__=='__main__':
    src,dest=map(Path,sys.argv[1:]);dest.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as p:
        b=p.chromium.launch(channel='chrome',headless=True)
        for width in (1180,390,320):run(b,src,dest,width)
        b.close()
