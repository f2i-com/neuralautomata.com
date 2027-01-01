"""Check both experiment menus on desktop, touch, and landscape screens."""
import sys,asyncio
from pathlib import Path
six_one=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v61/recall.bin').is_file()
six_two=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v62/recall.bin').is_file()
six_three=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v63/recall.bin').is_file()
seven_one=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v71/recall.bin').is_file()
seven=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v70/recall.bin').is_file()
six_nine=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v69/recall.bin').is_file()
six_eight=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v68/recall.bin').is_file()
six_seven=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v67/recall.bin').is_file()
six_six=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v66/recall.bin').is_file()
six_four=(Path(__file__).resolve().parents[1]/'experiments/recall-six/v64/recall.bin').is_file()
five_titles=[title for folder,title in [('v65','Recall 6.5'),('v65/large','Recall 6.5 Q4'),('v65/ternary','Recall 6.5 Ternary')]
    if (Path(__file__).resolve().parents[1]/'experiments/recall-six'/folder/'recall.bin').is_file()]
writer_titles=['Recall Chat']+(['Recall 6.3'] if six_three else [])+ (['Recall 7.1'] if seven_one else [])+ (['Recall 7.0'] if seven else []) + (['Recall 6.9'] if six_nine else []) + (['Recall 6.8'] if six_eight else []) + (['Recall 6.7'] if six_seven else []) + (['Recall 6.6'] if six_six else []) + five_titles + (['Recall 6.4'] if six_four else [])+(['Recall 6.2'] if six_two else [])+(['Recall 6.1'] if six_one else [])+['Recall 6']
from playwright.async_api import async_playwright
base=(sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")+"/"
async def trial(b,app,w):
  p=await b.new_page(viewport={'width':w,'height':760},has_touch=True,reduced_motion='reduce')
  p.set_default_timeout(15000 if app and five_titles else 5500)
  errors=[]
  p.on('pageerror',lambda err:errors.append(str(err)))
  p.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
  p.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
  start=base+('softn/#selective' if app else 'experiments/selective/')
  await p.goto(start)
  nav=p.locator('.lab-nav')
  entries=await nav.locator('a[data-key]').evaluate_all('(items)=>items.map(a=>[a.dataset.key,a.href,a.textContent])')
  total=len(entries)
  assert total==len(set(a[0] for a in entries)) and total==(44+len(writer_titles) if app else 40),entries
  assert entries[0][0]=='selective'
  labels=await nav.locator('.shelves button').all_text_contents()
  assert labels==['Studies · 16','Original lab · 18']+(['Research · 3',f'Recall · {7+len(writer_titles)}'] if app else ['Recall · 6']),labels
  labs=await nav.locator('[data-shelf="3"] a').all_text_contents()
  assert labs==(['Recall NCA 1.0']+writer_titles if app else [])+['Recall Conversation']+['Recall · '+name for name in ('Sleep','Contradiction','Forgetting','Association','Dreaming')],labs
  async def reveal(key):
   link=nav.locator('a[data-key="'+key+'"]')
   if not await link.is_visible():
    shelf=await link.evaluate('a=>a.parentElement.dataset.shelf')
    await nav.locator('[data-show="'+shelf+'"]').tap()
   return link
  async def verify(idx):
   key,url,name=entries[idx%total]
   sel='#guest[data-running="'+key+'"]' if app else ('.bench.'+key+':not(.loading)' if key in ['bloom','afterimage','pulse'] else '#trial[data-ready=yes]')
   if not app and key=='recall-conversation':
    sel='#conversation-host[data-ready=yes]'
   await p.wait_for_url(url)
   await p.wait_for_selector(sel)
   cur=await nav.locator('a[aria-current]').evaluate_all('as=>as.map(a=>a.dataset.key)')
   assert cur==[key],(p.url,cur,key)
   assert await nav.locator('.current-name').text_content()==name
   assert await nav.locator('.previous').get_attribute('href')==entries[(idx-1)%total][1]
   assert await nav.locator('.next-lab').get_attribute('href')==entries[(idx+1)%total][1]
   assert not await nav.locator('details').evaluate('e=>e.open')
   assert await p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url
  try:
   await verify(0)
   for screen in [320,390,572,690,741,821,1024,1366]:
    await p.set_viewport_size({'width':screen,'height':320})
    await p.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    await nav.locator('summary').click()
    await p.wait_for_function("""()=>{const e=document.querySelector('.lab-list'),r=e.getBoundingClientRect();return r.height>0 && r.bottom<=innerHeight && r.top>=0 && e.scrollWidth<=e.clientWidth+1}""")
    await p.keyboard.press('Escape')
   for width,height in [(320,568),(375,667),(390,835),(540,320),(690,320)]:
    await p.set_viewport_size({'width':width,'height':height})
    await p.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    await nav.locator('summary').tap()
    for shelf in (('0','1','2','3') if app else ('0','1','3')):
     await nav.locator('[data-show="'+shelf+'"]').tap()
     await p.wait_for_function("""()=>{
      const l=document.querySelector('.lab-list'), r=l.getBoundingClientRect();
      return l.clientHeight>0 && l.scrollHeight<=l.clientHeight && l.scrollWidth<=l.clientWidth+1 && r.top>=0 && r.bottom<=innerHeight &&
        [...l.querySelectorAll('a')].every(a=>{const b=a.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth})
    }""")
    await p.keyboard.press('Escape')
   await p.set_viewport_size({'width':w,'height':760})
   await nav.locator('summary').focus()
   await p.keyboard.press('Enter')
   await p.keyboard.press('Tab')
   assert await p.evaluate("document.activeElement.matches('.quick-search')")
   await p.keyboard.type('recaLL')
   assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 4',*labs]
   if app and seven_one:
    await nav.locator('.quick-search').fill('Recall 7.1')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 7.1']
   if app and seven:
    await nav.locator('.quick-search').fill('Recall 7.0')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 7.0']
   if app and six_nine:
    await nav.locator('.quick-search').fill('Recall 6.9')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 6.9']
   if app and six_eight:
    await nav.locator('.quick-search').fill('Recall 6.8')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 6.8']
   if app and six_seven:
    await nav.locator('.quick-search').fill('Recall 6.7')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 6.7']
   if app and six_six:
    await nav.locator('.quick-search').fill('Recall 6.6')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 6.6']
   if app and five_titles:
    await nav.locator('.quick-search').fill('Recall 6.5')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==five_titles
   if app and six_four:
    await nav.locator('.quick-search').fill('Recall 6.4')
    assert await nav.locator('.lab-list a:visible').all_text_contents()==['Recall 6.4']
   await nav.locator('.quick-search').fill('nonexistent')
   assert await nav.locator('.no-quick').is_visible()
   await nav.locator('.quick-search').fill('')
   for _ in range(len(labels)+1):await p.keyboard.press('Tab')
   focus=await p.evaluate("document.activeElement.outerHTML.slice(0,165)")
   assert await p.evaluate("document.activeElement.dataset.key")=='selective',focus
   await p.keyboard.press('Escape')
   assert await p.evaluate("document.activeElement.matches('.lab-nav summary')")
   for i in range(1,total+1):
    if w>500:
     await nav.locator('.next-lab').focus()
     await p.keyboard.press('Enter')
    else:
     await nav.locator('summary').tap()
     assert await nav.locator('.lab-list').evaluate('a=>a.scrollWidth<=a.clientWidth+1')
     await (await reveal(entries[i%total][0])).tap()
    await verify(i)
   print('Passed',app,w,'forward' if w>500 else 'touch menu',flush=True)
   for i in range(total-1,-1,-1):
    if w>500:
     await nav.locator('summary').click()
     await (await reveal(entries[i][0])).click()
    else:
     await nav.locator('.previous').tap()
    await verify(i)
   print('Passed',app,w,'menu' if w>500 else 'backwards',errors,flush=True)
   assert not errors,errors
  except Exception as e:
   print('ERROR',app,w,p.url,repr(e),errors,flush=True)
   raise
  finally:await p.close()
async def main():
 async with async_playwright() as api:
  b=await api.chromium.launch(channel='chrome',headless=True)
  await asyncio.gather(*(trial(b,app,w) for app in (True,False) for w in (320,1366)))
  await b.close()
asyncio.run(main())
