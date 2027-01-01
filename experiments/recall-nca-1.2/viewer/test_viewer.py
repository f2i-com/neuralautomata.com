"""Exercise the real checkpoints offline on desktop, tablet and touch phones."""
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

    def layout():
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        bad = page.evaluate("""Array.from(document.querySelectorAll('button,select,.body,.config,.timeline,.models,.grid,td,th,.line'))
            .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1)
            .map(el=>el.id||el.textContent)""")
        assert not bad, (width, bad)

    def check_readout():
        assert page.evaluate("""() => {
          const v = id=>Number(document.getElementById(id).value);
          const a=v("person0"), b=v("person1");
          const q=document.querySelector("#ask0").getAttribute("aria-pressed")==="true"?a:b;
          const x=[a,10,v("colour0")+6,b,10,v("colour1")+6,q,10];
          const i=Array.from(document.querySelectorAll("#ticks button")).findIndex(el=>el.getAttribute("aria-pressed")==="true");
          const code=document.getElementById("code").value;
          const book=Binding.codes(code);
          const shown=Array.from(document.querySelectorAll("#bits span"),el=>Number(el.textContent));
          if (shown.join()!==[...book[a],...book[b]].join()) return false;
          const counts=[0,0,0,0];
          book[a].forEach((v,j)=>counts[2*v+book[b][j]]++);
          if (counts.some((num,i)=>!document.getElementById("counts").textContent.includes(i.toString(2).padStart(2,"0")+" × "+num))) return false;
          return ["baseline","shared"].every(m=>{
            const {frames,fold}=Binding.infer(m==="baseline"?m:code,x,document.querySelector("#cut").checked);
            const frame=frames[i];
            const gridOK=["fast","slow"].every(key=>Array.from(document.querySelectorAll("#"+m+"-"+key+" button"))
                .every((el,j)=>el.title.endsWith(frame[key][j].toFixed(5))));
            const numbersOK=Array.from(document.querySelectorAll("#"+m+" output"))
                .every((el,j)=>el.title===(frame.prob[j]*100).toFixed(6)+"%");
            return gridOK && numbersOK && document.getElementById("meta").textContent.includes("Fold "+fold);
          });
        }""")

    layout()
    assert page.locator("#code").input_value()=="shared"
    check_readout()
    assert page.locator(".grid button").count()==64
    assert page.locator("#shared .answer").inner_text().startswith("red")
    if width==1366:
        page.screenshot(path=BASE/"preview.png", full_page=True)
    click("#ticks button:nth-child(7)")
    click("#next")
    assert page.inner_text("#clock").endswith("8/15")
    click("#prev")
    assert page.inner_text("#clock").endswith("7/15")
    check_readout()
    click("#ticks button:nth-child(12)")
    prob = page.locator("output").all_inner_texts()
    click("#ask1")
    assert prob==page.locator("output").all_inner_texts()
    click("#ticks button:last-child")
    assert page.locator("#shared .answer").inner_text().startswith("blue")
    click("#swap")
    assert page.locator("#shared .answer").inner_text().startswith("red")
    click("#reverse")
    assert "Bill" in page.inner_text("#question")
    assert page.locator("#person0").input_value()=="1"
    assert page.locator("#ask0").get_attribute("aria-pressed")=="true"
    click("#baseline-slow button:last-child")
    assert "Reader" in page.inner_text("#inspection")
    click(".switch")
    check_readout()
    prob = page.locator("output").all_inner_texts()
    page.select_option("#person1","4")
    assert "Fold 1" in page.inner_text("#meta")
    page.select_option("#colour1","2")
    prob = page.locator("output").all_inner_texts()
    click("#ask1")
    assert prob==page.locator("output").all_inner_texts()
    click(".switch")
    check_readout()
    layout()
    click("#challenge")
    assert page.locator("#results tr").count()==8
    assert "Shared bits" in page.inner_text("#score")
    page.select_option("#code","unique")
    check_readout()
    assert "Unequal codes" in page.inner_text("#score")
    assert page.locator("#results tr td:last-child .flag.wrong").count()==0
    click("#help")
    assert "Unequal codes" in page.inner_text("#codeTitle")
    assert "00 × 2  ·  01 × 2  ·  10 × 2  ·  11 × 2" != page.locator("#counts").text_content()
    click("#guide button")
    click(".switch")
    check_readout()
    assert "messages cut" in page.inner_text("#score")
    click(".switch")
    layout()
    page.select_option("#colour0","2")
    assert page.locator("#results tr").count()==4
    assert page.locator("#swap").is_disabled()
    page.select_option("#colour0","3")
    assert page.locator("#results tr").count()==8
    click("#challenge")
    page.select_option("#code","shared")
    check_readout()
    click("#help")
    assert page.locator("#bits .different").count()==8
    assert page.locator("#guide").is_visible()
    layout()
    click("#guide button")
    page.select_option("#speed","188")
    click("#play")
    click("#play")
    assert page.inner_text("#play")=="Play"
    click("#play")
    page.wait_for_function("document.querySelector('#next').disabled")
    assert page.inner_text("#play")=="Replay"
    layout()
    check_readout()
    page.close()
    print("Passed",file.name,width,flush=True)


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome",headless=True)
        for width in [1366,820,375,320]:
            exercise(browser,BASE/"index.html" if width==820 else OUTPUT,width)
        browser.close()
