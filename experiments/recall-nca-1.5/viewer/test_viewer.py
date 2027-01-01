"""Offline UI and inference checks. Run from the parent directory."""
import argparse
from playwright.sync_api import sync_playwright
from pack import BASE, OUTPUT, render


def exercise(browser, source, width, preview=False):
    touch = width <= 820
    page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=touch, offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.set_default_timeout(6500)
    if browser.browser_type.name == "webkit":
        # Windows WebKit can reject file navigation in offline mode.
        page.set_content(source.read_text(encoding="utf8"))
    else:
        page.goto(source.as_uri())
    page.wait_for_selector("#lab")
    page.evaluate("document.fonts.ready")

    def click(selector):
        loc=page.locator(selector)
        loc.tap() if touch else loc.click()

    def layout():
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not page.is_visible("#alert"), page.inner_text("#alert")
        bad=page.evaluate("""Array.from(document.querySelectorAll('button,nav,.prediction,.grid,.signals,.maps,.line,.record,.prob,.inputbar,.panel,.reading,dialog'))
        .filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+2).map(x=>x.id||x.className||x.textContent)""")
        assert not bad,(width,bad)

    def result(answer):
        assert page.is_visible("#answer")
        assert page.inner_text("#answer")==answer, page.inner_text("#answer")

    def values():
        return page.locator("#comparisons b").all_text_contents()

    def set_wait(n):
        page.eval_on_selector("#wait","(x,n)=>{x.value=n;x.dispatchEvent(new Event('input'))}",n)

    def query(s):
        page.fill("#ask",s)
        click("#askForm button")

    def inspect(id, expected):
        assert page.locator("#"+id+" button").count()==16
        assert page.evaluate("""([id,data])=>Array.from(document.querySelectorAll('#'+id+' button')).every((b,i)=>b.title.endsWith(data[i].toFixed(5)))""",[id,expected])

    layout()
    result("Conflict")
    assert page.locator("#sources > div").count()==3
    opening="Noor: Zoë likes red.\nJin: Zoë lives in Perth.\nAna: Zoë works as a pilot.\nNoor: Zoë trusts Émile.\nJin: Zoë trusts Émile.\nAna: Zoë trusts Søren."
    if preview and width==1366:
        page.screenshot(path=BASE/"preview.png",full_page=True)
    expected=page.evaluate("s=>Recall15.run(s,'Who does Zoë trust?')",opening)
    inspect("cells",expected["grid"])
    click("#probabilities")
    assert page.locator("#allBars .prob").count()==len(expected["scores"])==30
    assert page.evaluate("""scores=>Array.from(document.querySelectorAll('#allBars output')).every((b,i)=>b.title===(scores[i].prob*100).toFixed(6)+'%')""",expected["scores"])
    layout()
    click("#detail .close")
    click("#parse")
    assert "withdraw" not in page.inner_text("#content")
    assert "report" in page.inner_text("#content")
    click("#detail .close")
    click("[data-view=edit]")
    layout()
    assert values()==["Conflict","Conflict","Émile"],values()
    set_wait(23)
    data=page.evaluate("s=>Recall15.run(s,'Who does Zoë trust?',{mode:'edit',source:'Ana',value:'Émile',cells:[0],strength:1,wait:23})",opening)
    inspect("trace",data["donorGrid"])
    assert values()==[data[k] for k in ("before","immediate","answer")]
    click("#next")
    assert page.input_value("#wait")=="24"
    click("#prev")
    assert page.input_value("#wait")=="23"
    click("#brush button:nth-child(4)")
    assert page.inner_text("#selected")=="2 of 16 selected"
    click("#reset")
    page.select_option("#preset","sixteen")
    assert values()==["red","red","green"],values()
    click("#inspect")
    assert page.locator("#content tbody tr").count()==16
    assert page.locator("#content .changed").count()==0
    assert page.locator("#content td.target b").inner_text()=="green"
    layout()
    click("#detail .close")
    click("#invert")
    assert values()==["red","green","red"],values()
    page.select_option("#mode","erase")
    page.select_option("#mask","all")
    assert values()==["red","Unknown","Unknown"],values()
    page.select_option("#mask","reader")
    assert values()[2]=="red"
    page.select_option("#mode","clamp")
    assert values()[2]=="Unknown"
    click("#reset")
    click("#play")
    assert page.inner_text("#play")=="Pause"
    click("#play")
    assert page.inner_text("#play")=="Play"
    set_wait(63)
    click("#play")
    page.wait_for_function("document.getElementById('play').textContent==='Replay'")
    click("[data-view=conversation]")
    page.select_option("#preset","full")
    result("Unknown")
    assert page.inner_text("#lineInfo")=="17 turns · 1 skipped"
    click("[data-view=people]")
    layout()
    assert page.locator("#facts tbody tr").count()==16
    click("#slots button[type=submit]")
    assert page.is_visible("#restore"),page.inner_text("#reuseStatus")
    assert page.locator("#facts tbody tr:first-child td").all_inner_texts()==["01","Márta"]+["Unknown"]*6
    click("#restore")
    assert "Will" in page.inner_text("#facts tbody tr:first-child td:nth-child(2)")
    click("#facts tbody tr:first-child button:first-of-type >> nth=0")
    result("red")
    page.select_option("#preset","resolve")
    result("Émile")
    page.select_option("#preset","fresh")
    result("Perth")
    page.select_option("#preset","single")
    result("Perth")
    page.fill("#message","Noor: Aïcha likes blue.")
    click("#add")
    assert page.is_visible("#invalid")
    query("Where does Zoë live?")
    result("Perth")
    page.select_option("#preset","eight")
    result("Conflict")
    assert page.locator("#sources > div").count()==8
    assert page.inner_text("#lineInfo")=="9 turns · 1 skipped"
    layout()
    page.select_option("#preset","fields")
    result("green")
    page.select_option("#preset","dispute")
    page.fill("#message","Ana: I retract my claim about who Zoë trusts.")
    click("#add")
    result("Émile")
    query("Where does Zoë live?")
    result("Perth")
    query("Where does Sappho live?")
    result("Unknown")
    query("Two phrases. Enough.")
    assert page.is_visible("#invalid")
    click("[data-view=people]")
    assert page.locator("#facts tbody tr").count()==3
    click("[data-view=conversation]")
    query("Who does Zoë trust?")
    click("#turns li:first-child button")
    click("#content button")
    page.fill("#draft","Tara: Eirlys likes red.\nToby: Eirlys likes red.\nZora: Eirlys likes gold.\nNina: Eirlys likes red.\nTara: I do not know.")
    layout()
    click("#apply")
    query("What colour does Eirlys like?")
    result("Conflict")
    assert page.inner_text("#lineInfo")=="5 turns · 1 skipped"
    click("#help")
    layout()
    click("#detail .close")
    layout()
    page.close()
    print("Passed",browser.browser_type.name,width,source.name,flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser",choices=["chrome","chromium","firefox","webkit"],default="chrome")
    parser.add_argument("--width",type=int,nargs="+",default=[1366,820,375,320])
    parser.add_argument("--executable",help="Use a specific Playwright browser executable")
    parser.add_argument("--preview",action="store_true")
    args=parser.parse_args()
    assert render()==OUTPUT.read_bytes(),"Rebuild the standalone HTML with viewer/pack.py"
    with sync_playwright() as pw:
        engine=pw.chromium if args.browser=="chrome" else getattr(pw,args.browser)
        kwargs={"channel":"chrome"} if args.browser=="chrome" else {}
        if args.executable:kwargs={"executable_path":args.executable}
        browser=engine.launch(headless=True,**kwargs)
        for width in args.width:
            source=BASE/"index.html" if width==820 and args.browser!="webkit" else OUTPUT
            exercise(browser,source,width,args.preview)
        browser.close()
