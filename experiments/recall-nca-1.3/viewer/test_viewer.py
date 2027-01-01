"""Run telemetry and interaction checks against the actual offline checkpoint."""
from playwright.sync_api import sync_playwright
from pack import BASE, OUTPUT


def exercise(browser, file, width):
    touch = width <= 820
    page = browser.new_page(viewport={"width":width,"height":900}, offline=True, has_touch=touch)
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:errors.append(r.url) if r.url.startswith("http") else None)
    page.goto(file.as_uri())
    page.wait_for_selector("#lab")
    page.evaluate("document.fonts.ready")

    def click(selector):
        el = page.locator(selector)
        el.tap() if touch else el.click()

    def slide(selector,value):
        page.eval_on_selector(selector,"(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",value)

    def layout():
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        bad = page.evaluate("""Array.from(document.querySelectorAll('button,select,.question,.fields,.settings,.transport,.timeline,.grid,.line,td,th,dialog,.prob'))
            .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1)
            .map(el=>el.id||el.className||el.textContent)""")
        assert not bad, (width,bad)

    def match():
        assert page.evaluate("""() => {
          const v=id=>document.getElementById(id).value;
          const facts=Array.from(document.querySelectorAll('#facts li'),el=>Array.from(el.querySelectorAll('select'),x=>+x.value));
          const query=+v('query');
          const gap=+v('gap');
          const mode=v('mode');
          const {frames}=Recall13.infer(facts,query,gap,mode,v('model'));
          const f=frames[+v('tick')-1];
          const clock=document.getElementById('clock').textContent;
          if(clock!=='Tick '+v('tick')+'/'+frames.length || frames.length!==facts.length*3+gap+9)return false;
          const grids=['fast','slow'].every(k=>Array.from(document.querySelectorAll('#'+k+' button'))
            .every((el,i)=>el.title.endsWith(f[k][i].toFixed(5))));
          const bars=Array.from(document.querySelectorAll('#bars output')).every((el,i)=>el.title===(f.prob[i]*100).toFixed(6)+'%');
          const target=facts.filter(row=>row[0]===query).at(-1)[1];
          const latest=document.getElementById('expected').textContent===Recall13.colours[target];
          const chosen=document.getElementById('answer').textContent.startsWith(Recall13.colours[f.prob.indexOf(Math.max(...f.prob))]);
          return grids&&bars&&latest&&chosen;
        }""")

    layout()
    match()
    assert page.locator(".cell").count()==32
    assert page.locator("#answer").inner_text().startswith("green")
    assert [v.strip()[0] for v in page.locator(".pair strong").all_text_contents()]==["r","g"]
    if width==1366:
        page.screenshot(path=BASE/"preview.png",full_page=True)
    click("#facts li:nth-child(2) .num")
    assert page.inner_text("#clock")=="Tick 6/21"
    click("#prev")
    assert page.inner_text("#clock")=="Tick 5/21"
    click("#next")
    match()
    slide("#tick",18)
    p=page.locator("#bars output").all_text_contents()
    page.select_option("#query","1")
    assert page.locator("#bars output").all_text_contents()==p
    match()
    click("#last")
    assert page.locator("#answer").inner_text().startswith("blue")
    click("#slow button:last-child")
    assert "Reader" in page.inner_text("#inspection")
    page.select_option("#mode","cut")
    match()
    assert page.locator("#bars output").all_text_contents()==['25.0%']*4
    click("#everyone")
    assert page.locator("#tieNotice").is_visible()
    assert page.locator("#results tr").count()==3
    layout()
    click("#results tr:first-child button")
    assert page.input_value("#query")=="0"
    page.select_option("#mode","clear")
    assert page.input_value("#gap")=="6"
    match()
    prior=page.locator("#bars output").all_text_contents()
    page.select_option("#model","reset")
    assert page.locator("#bars output").all_text_contents()!=prior
    assert page.inner_text("#clock")=="Tick 27/27"
    match()
    click("#everyone")
    assert page.locator("#results tr").count()==3
    click("#review button.close")
    slide("#tick",19)
    assert "Question" in page.inner_text("#word")
    match()
    page.select_option("#mode","erase")
    slide("#gap",64)
    assert page.inner_text("#clock")=="Tick 85/85"
    match()
    page.select_option("#mode","normal")
    page.select_option("#model","primary")
    page.select_option("#preset","long")
    assert page.locator("#facts li").count()==48
    assert page.locator("#query option").count()==16
    assert page.is_disabled("#add")
    slide("#gap",64)
    assert page.inner_text("#clock")=="Tick 217/217"
    match()
    layout()
    click("#everyone")
    assert page.locator("#results tr").count()==16
    layout()
    click("#results tr:last-child button")
    match()
    page.select_option("#preset","repeat")
    click("#add")
    assert page.locator("#facts li").count()==9
    page.select_option("#facts li:last-child select:first-of-type >> nth=0","15")
    page.select_option("#facts li:last-child .colour select","1")
    page.select_option("#query","15")
    assert page.locator("#expected").inner_text()=="blue"
    click("#facts li:last-child .remove")
    assert page.input_value("#query")=="0"
    match()
    click("#edit")
    page.fill("#text","Noor likes indigo.")
    click("#compose button[type=submit]")
    assert "Check fact" in page.inner_text("#error")
    page.fill("#text","Will likes red. "*49)
    click("#compose button[type=submit]")
    assert "48" in page.inner_text("#error")
    layout()
    page.fill("#text","Jude likes blue.\nWILL likes RED\nJude likes gold.")
    click("#compose button[type=submit]")
    assert page.locator("#facts li").count()==3
    page.select_option("#query","15")
    assert page.inner_text("#expected")=="gold"
    match()
    click("#edit")
    page.fill("#text","Iris likes gold")
    click("#compose button[type=submit]")
    assert page.locator("#facts .remove").is_disabled()
    match()
    click("#help")
    assert page.locator("#guide").is_visible()
    layout()
    click("#guide button")
    page.select_option("#speed","125")
    click("#play")
    click("#play")
    assert page.inner_text("#play")=="Play"
    click("#play")
    page.wait_for_function("document.getElementById('next').disabled")
    assert page.inner_text("#play")=="Replay"
    layout()
    match()
    page.close()
    print("Passed",file.name,width,flush=True)


if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(channel="chrome",headless=True)
        for width in [1366,820,375,320]:
            exercise(browser,BASE/"index.html" if width==820 else OUTPUT,width)
        browser.close()
