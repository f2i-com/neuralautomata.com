"""Replay public development examples in the unchanged 1.21 browser."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
def run():
    with sync_playwright() as pw:
        br=pw.chromium.launch()
        p=br.new_page()
        p.set_default_timeout(12000)
        p.goto((ROOT.parent/'language-nca-1.21/viewer/Language NCA 1.21.html').as_uri())
        expect(p.locator('#count')).to_have_text('3')
        def send(s):
            p.fill('#report',s);p.click('#send')
            return json.loads(p.text_content('#decision'))
        def claims(d):return [c['candidate'] for c in d['claims']]
        p.click('#newChat')
        a='Orla trusts Vera.'
        b='Vera lives in Sydney.'
        together=claims(send(a+' '+b))
        p.click('#newChat')
        send(a)
        separate=claims(send(b))
        print(together,separate,flush=True)
        p.click('#commit')
        for box in p.locator('#reviewList input').all():box.check()
        p.click('#approve')
        expect(p.locator('#count')).to_have_text('5')
        queries={}
        for q in ['Where does the person Orla trusts live?','Who does Orla trust?','And where does she live?',
                  'Where does Orla live?','Which city does the person Orla trusts want to visit?']:
            p.fill('#question',q);p.click('#ask button')
            p.wait_for_timeout(250)
            queries[q]=p.inner_text('#answer')
        p.reload()
        expect(p.locator('#count')).to_have_text('3')
        decisions={}
        for t in ['I decided against approving it.','I have decided against approving it.',
                  'I have decided in favour of approving it.','She said she approved it.','I am undecided about it.']:
            p.click('[data-preset="single"]')
            p.fill('#turn2',t)
            expect(p.locator('#decision')).to_contain_text(t)
            decisions[t]=claims(json.loads(p.text_content('#decision')))
        info=dict(chromium=br.version,together=together,separate=separate,questions=queries,approval=decisions)
        br.close()
        return info
if __name__=='__main__':
    info=run()
    print(info)
    (ROOT/'results').mkdir(exist_ok=True)
    (ROOT/'results/manual121.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8')
