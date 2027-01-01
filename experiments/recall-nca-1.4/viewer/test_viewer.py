"""Check the local viewer against the real browser engine. Usage in README.md."""
import argparse
from playwright.sync_api import sync_playwright
from pack import BASE, OUTPUT

CONFLICT = [
    [0,0,1,2], [0,0,0,17], [1,1,1,5], [4,0,1,3], [0,0,2,4], [1,0,1,1],
]


def exercise(browser, source, width):
    touch = width <= 820
    page = browser.new_page(viewport={"width":width, "height":900}, has_touch=touch, offline=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.set_default_timeout(8000)
    if browser.browser_type.name=="webkit":
        # Offline WebKit on Windows can reject even file:// navigation.
        page.set_content(source.read_text(encoding="utf-8"))
    else:
        page.goto(source.as_uri())
    page.wait_for_selector("#lab")
    page.evaluate("document.fonts.ready")

    def click(selector):
        el = page.locator(selector)
        el.tap() if touch else el.click()

    def slide(tick):
        page.eval_on_selector("#tick", "(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}", tick)

    def layout():
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        bad = page.evaluate("""Array.from(document.querySelectorAll(
            'button,select,.question,.fields,.transport,.timeline,.grid,.line,td,th,dialog,.prob,.source,.tools'))
            .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
            .map(el=>el.id||el.className||el.textContent)""")
        assert not bad, (width,bad)
        assert page.evaluate("""() => {
            const top=document.querySelector('.tools').getBoundingClientRect().top;
            return document.querySelector('#turns').getBoundingClientRect().bottom < top;
        }""")

    def match(turns):
        # Re-run inference from this independently specified conversation and
        # compare both 4x4 maps and every displayed probability with the frame.
        assert page.evaluate("""turns => {
          const get=id=>document.getElementById(id), v=id=>get(id).value;
          const {frames}=Recall14.infer(turns,+v('person'),+v('relation'),v('mode'));
          const f=frames[+v('tick')-1];
          if(get('clock').textContent!=='Tick '+v('tick')+'/'+frames.length||frames.length!==turns.length+7)return false;
          const grid=['fast','slow'].every(k=>Array.from(get(k).children).every((el,i)=>el.title.endsWith(f[k][i].toFixed(5))));
          const ids=Array.from(get('bars').children,el=>+el.dataset.index);
          const bars=Array.from(get('bars').children).every((el,j)=>{
            const other=Array.from(f.prob).reduce((sum,p,i)=>sum+(ids.includes(i)?0:p),0);
            const p=ids[j]===22?other:f.prob[ids[j]];
            return el.querySelector('output').title===(100*p).toFixed(6)+'%';
          });
          const chosen=get('answer').textContent.startsWith(Recall14.values[f.prob.indexOf(Math.max(...f.prob))]);
          return grid&&bars&&chosen;
        }""", turns)

    layout()
    assert page.locator(".cell").count()==32
    assert page.locator("#person option").count()==16
    assert page.locator("#relation option").count()==4
    assert page.locator("#turns li").count()==6
    assert page.inner_text("#expected")=="Conflict"
    assert page.locator("#sources strong").all_text_contents()==["Maya","Bill"]
    assert page.locator("#sources button").all_text_contents()==["Turn 1","Turn 6"]
    assert page.locator("#answer .right").count()==1
    match(CONFLICT)
    if width==1366 and browser.browser_type.name=="chromium":
        page.screenshot(path=BASE/"preview.png", full_page=True)
    click("#showAll")
    assert page.locator("#allBars output").count()==22
    assert page.evaluate("""() => {
        const values=Array.from(document.querySelectorAll('#allBars output'),x=>parseFloat(x.title));
        return Math.abs(values.reduce((a,b)=>a+b)-100)<.001&&values.every((v,i)=>!i||v<=values[i-1]);
    }""")
    layout()
    click("#all .close")
    click("#fast button:last-child")
    assert "Reader" in page.inner_text("#inspection")
    assert page.locator(".cell[aria-pressed=true]").count()==2
    click("#slow button:last-child")
    click("#sources .source:first-child button")
    assert page.input_value("#tick")=="1"
    assert not page.locator("#answer span").count()
    match(CONFLICT)
    click("#next")
    assert page.input_value("#tick")=="2"
    click("#prev")
    click("#turns li:nth-child(4) .num")
    assert page.input_value("#tick")=="4"
    slide(7)
    assert "Question" in page.inner_text("#word")
    match(CONFLICT)
    click("#last")
    assert page.input_value("#tick")=="13"
    for test in ["cut","erase","normal"]:
        page.select_option("#mode",test)
        match(CONFLICT)
        assert page.inner_text("#expected")=="Conflict"
        assert page.locator("#answer .right").count()==int(test=="normal")
    click("#turns li:last-child .utter")
    page.select_option("#target","2")
    layout()
    click("#apply")
    resolved = CONFLICT[:-1]+[[1,0,1,2]]
    assert page.inner_text("#expected")=="Maya"
    assert page.locator("#sources strong").all_text_contents()==["Maya","Maya"]
    match(resolved)
    click("#add")
    page.select_option("#act","2")
    assert not page.locator("#target").is_visible()
    click("#apply")
    resolved += [[2,0,1,20]]
    assert page.inner_text("#expected")=="Maya"
    assert page.locator("#sources strong").all_text_contents()==["Retracted","Maya"]
    match(resolved)
    click("#add")
    page.select_option("#act","3")
    click("#apply")
    assert page.inner_text("#expected")=="Unknown"
    match(resolved+[[3,0,1,20]])
    click("#turns li:last-child .utter")
    click("#remove")
    match(resolved)
    click("#add")
    page.select_option("#subject","15")
    page.select_option("#verb","0")
    assert page.locator("#target option").count()==4
    page.select_option("#target","19")
    click("#apply")
    page.select_option("#person","15")
    page.select_option("#relation","0")
    assert page.inner_text("#expected")=="gold"
    match(resolved+[[0,15,0,19]])
    click("#noise")
    assert page.locator("#turns li").count()==16
    assert page.inner_text("#expected")=="gold"
    layout()
    for preset,expected in [("resolve","Maya"),("unknown","Unknown"),("withdraw","Ava"),("relations","Tess")]:
        page.select_option("#preset",preset)
        assert page.inner_text("#expected")==expected
        assert page.locator("#answer .right").count()==1
    click("#check")
    assert page.locator("#results tr").count()==4
    assert page.locator("#results td:last-child").all_text_contents()==["gold","Noor","Tess","Will"]
    layout()
    click("#results tr:last-child button")
    assert page.input_value("#relation")=="3"
    assert page.inner_text("#expected")=="Will"
    page.select_option("#preset","long")
    assert page.locator("#turns li").count()==96
    assert page.inner_text("#expected")=="Hugo"
    assert page.locator("#answer .right").count()==1
    assert page.is_disabled("#add") and page.is_disabled("#noise")
    assert page.inner_text("#clock")=="Tick 103/103"
    slide(96)
    layout()
    click("#turns li:last-child .utter")
    click("#remove")
    click("#noise")
    assert page.inner_text("#clock")=="Tick 103/103"
    click("#help")
    layout()
    click("#guide .close")
    page.select_option("#preset","single")
    click("#turns .utter")
    assert page.is_disabled("#remove")
    click("#cancel")
    page.select_option("#speed","250")
    click("#play")
    click("#play")
    assert page.inner_text("#play")=="Play"
    page.select_option("#speed","62")
    click("#play")
    page.wait_for_function("document.getElementById('next').disabled")
    assert page.inner_text("#play")=="Replay"
    match([[0,0,0,17]])
    layout()
    page.close()
    print("Passed",source.name,width,flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser", choices=("chrome","chromium","firefox","webkit"), default="chrome")
    choice=parser.parse_args().browser
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True) if choice=="chrome" else getattr(pw,choice).launch(headless=True)
        for width in [1366,820,375,320]:
            source=BASE/"index.html" if width==820 and choice!="webkit" else OUTPUT
            exercise(browser,source,width)
        browser.close()
