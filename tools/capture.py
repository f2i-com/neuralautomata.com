"""Capture the rendered home and link previews. Requires Python Playwright and Chrome."""
from pathlib import Path
import base64
import re
import sys
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent.parent
checks=root/'checks'
checks.mkdir(exist_ok=True)
url=(root/'site'/'index.html').as_uri()
with sync_playwright() as playwright:
    b=playwright.chromium.launch(headless=True,channel='chrome')
    def home(width,height,scale=1):
        p=b.new_page(viewport={'width':width,'height':height},device_scale_factor=scale,reduced_motion='reduce')
        p.goto(url)
        p.evaluate("document.fonts.ready")
        # Initial pattern at generation zero. Keep the normal playback controls.
        p.evaluate("""() => {
          const player=document.querySelector('#playback');
          if(player.title==='Play simulation')player.click();
        }""")
        return p
    p=home(1200,630)
    p.add_style_tag(content="""
      .wrap{width:89%} .hero{height:630px;padding:0} .stage{padding:0} .hero h1{font-size:106px}
      header,footer,.actions,figcaption,.strip,.selected{display:none}
      .stage canvas{height:515px}.herocopy{padding:0}.herocopy p{font-size:22px}
      .stage b:nth-of-type(n+3){bottom:6%}
    """)
    p.screenshot(path=str(root/'public'/'share.jpg'),quality=95)
    p.close()
    for width in [1600,800]:
        p=home(1600,1000)
        output=checks/('neural-automata'+('-800' if width==800 else '')+'.webp')
        cdp=p.context.new_cdp_session(p)
        output.write_bytes(base64.b64decode(cdp.send('Page.captureScreenshot',{'format':'webp','quality':89,'clip':{'x':0,'y':0,'width':1600,'height':1000,'scale':width/1600}})['data']))
        if width==1600:p.screenshot(path=str(checks/'homepage.png'))
        p.close()
    if len(sys.argv)>1:
        src=Path(sys.argv[1]).resolve()/'src'
        mark=re.search(r'const mark = .(<svg class="mark".*?</svg>)', (src/'pages.mjs').read_text(encoding='utf8')).group(1)
        font=(src/'fonts'/'mona-sans.woff2').as_uri()
        template="""<!doctype html><meta charset='utf-8'><style>
        @font-face{font-family:Mona;src:url('FONT');font-weight:200 900;font-stretch:75% 125%}
        *{box-sizing:border-box}body{margin:0;background:#fff;font-family:Mona,sans-serif;color:#0b1533}
        .mark{position:absolute;left:63px;top:52px;width:90px;height:69px}.m1{fill:currentColor}.m2{fill:#1560ec}.m3{fill:#0a8fe0}.m4{fill:#6a1fd0}
        h1{position:absolute;left:62px;top:169px;font-size:74px;line-height:1.09;font-weight:680;font-stretch:112%;letter-spacing:-.035em;margin:0}
        p{position:absolute;left:63px;top:345px;color:#4b587a;font-size:30px;margin:0}
        footer{position:absolute;bottom:0;left:0;right:0;height:150px;background:linear-gradient(90deg,#0874c4 25%,#1560ec 25% 50%,#2a35dc 50% 75%,#6a1fd0 75%);font-size:25px;font-weight:680;color:white;padding:70px 63px}
        img{position:absolute;left:513px;top:85px;width:728px;border-radius:15px;border:1px solid #cfd7e2;box-shadow:0 12px 30px #0e19451a}
        </style>MARK<h1>Neural<br>Automata</h1><p>Research</p><footer>f2i.com</footer><img src="neural-automata.webp" alt="">"""
        cf=checks/'f2i-preview.html'
        cf.write_text(template.replace('FONT',font).replace('MARK',mark),encoding='utf8')
        p=b.new_page(viewport={'width':1200,'height':630})
        p.goto(cf.as_uri())
        p.evaluate("document.fonts.ready")
        p.screenshot(path=str(checks/'neural-automata.jpg'),quality=95)
    b.close()
