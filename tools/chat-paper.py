"""Print the site paper from the local preview, preserving public destinations."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
pdf=root/'public/downloads/recall-chat.pdf'
pdf.parent.mkdir(exist_ok=True)
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4196'
with sync_playwright() as pw:
    with pw.chromium.launch(channel='chrome',headless=True) as browser:
        page=browser.new_page()
        page.goto(url+'/research/recall-chat/',wait_until='networkidle')
        page.emulate_media(media='print')
        page.evaluate("""async ()=>{
          for(const a of document.links){
            if(a.origin===location.origin)a.href='https://neuralautomata.com'+a.pathname.replace(/index[.]html$/,'')+a.hash
          }
          await document.fonts.ready
        }""")
        assert page.locator('.paper section').count()==5
        page.pdf(path=str(pdf),format='A4',prefer_css_page_size=True,print_background=True,
                 display_header_footer=True,header_template='<span></span>',
                 footer_template='<div style="margin:0 19mm;width:100%;font:10px Arial;color:#465670;display:flex;justify-content:space-between"><span>neuralautomata.com/research/recall-chat/</span><span class="pageNumber"></span></div>')
        (root/'site/downloads/recall-chat.pdf').write_bytes(pdf.read_bytes())
