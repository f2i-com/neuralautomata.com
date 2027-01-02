"""Run the three-turn novel conversation twice on the original local TXT file."""
from test_browser import HTML, HERE, launch, sync_playwright, expect
import argparse, hashlib, json, re

def run(path,alice=None):
    raw=path.read_bytes()
    text=raw.decode('utf8').encode('utf-16-le')
    with sync_playwright() as pw:
        b=launch(pw,'chromium')
        p=b.new_page(offline=True,service_workers='block')
        remote=[]; errors=[]
        p.on('request',lambda r:remote.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(60000)
        p.goto(HTML.as_uri())
        def ready():
            p.wait_for_selector('#import:enabled')
            assert not p.locator('#error').is_visible(),p.locator('#error').inner_text()
        def question(q):
            p.fill('#question',q)
            p.press('#question','Enter')
            ready()
            article=p.locator('#thread article').last
            a=article.locator('.answer').inner_text()
            action=article.locator('small').inner_text().split(' · ')[0]
            chapters=[]
            for ref in article.locator('.ref').all():
                ref.click()
                ready()
                loc=p.locator('#location').inner_text()
                lo,hi=map(int,re.findall(r'\[(\d+), (\d+)\)',loc)[0])
                assert text[lo*2:hi*2].decode('utf-16-le')==p.locator('mark').text_content()
                chapters.append(int(re.search(r'Ch\. (\d+)',loc)[1]))
            print(q,action,a[:110],chapters,flush=True)
            return dict(action=action,text=a,chapters=chapters)
        def sequence():
            q='Who does Elizabeth Bennet marry?'
            p.select_option('#limit','34')
            ready()
            early=question(q)
            assert early['action']=='unknown' and not early['chapters']
            p.select_option('#limit','61')
            ready()
            later=question(q)
            assert 'Darcy' in later['text'] and later['chapters']
            why=question('Why did she refuse him the first time?')
            assert 'Wickham' in why['text'] and 34 in why['chapters']
            return [early,later,why]
        alice_count=None
        if alice is not None and alice.is_file():
            p.click('#import')
            p.set_input_files('#file',str(alice.resolve()))
            p.click('#preview')
            p.wait_for_selector('#addBook:enabled')
            alice_count=p.locator('.chapter').count()
            assert alice_count==12,alice_count
            p.click('#addBook')
            ready()
            expect(p.locator('#limit option')).to_have_count(12)
            p.select_option('#limit','12')
            ready()
            expect(p.locator('#passage')).to_contain_text('CHAPTER XII.')
            print('Alice chapters',alice_count,flush=True)
        p.click('#import')
        p.set_input_files('#file',str(path.resolve()))
        p.fill('#bookTitle','Pride and Prejudice')
        p.click('#preview')
        p.wait_for_selector('#addBook:enabled')
        count=p.locator('.chapter').count()
        print('Detected chapters',count,flush=True)
        assert count==61,count
        p.click('#addBook')
        ready()
        first=sequence()
        p.reload()
        ready()
        expect(p.locator('#limit')).to_have_value('61')
        again=sequence()
        assert first==again and not remote and not errors
        result=dict(browser=b.version,standalone_sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(),
            source_sha256=hashlib.sha256(raw).hexdigest(),detected=count,manual_joins=0,chapter_count=61,exact_jumps=True,
            alice_chapters=alice_count,alice_sha256=hashlib.sha256(alice.read_bytes()).hexdigest() if alice_count else None,
            offline_reload_identical=True,remote_requests=len(remote),answers=first)
        b.close()
        return result

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    from pathlib import Path
    corpus=HERE.parent/'kit'/'runs'
    if not (corpus/'austen.txt').exists():
        corpus=HERE.parents[1]/'language-nca-2.5'/'kit'/'runs'
    cli.add_argument('source',type=Path,nargs='?',default=corpus/'austen.txt')
    cli.add_argument('--alice',type=Path,default=corpus/'alice.txt')
    args=cli.parse_args()
    result=run(args.source,args.alice)
    (HERE/'austen-browser.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
