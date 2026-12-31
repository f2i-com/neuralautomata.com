"""Run python tools/catalogue-check.py [preview-or-live-base-URL] in a built site."""
from sys import argv
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'
studies = [
    ('memory', 'cellular-memory', 'Cellular memory'),
    ('language', 'causal-language', 'Byte-level language'),
    ('texture', 'texture-editing', 'Local texture editing'),
]
selected = [title for _, _, title in studies]
six_one = (Path(__file__).resolve().parents[1] / 'experiments/recall-six/v61/recall.bin').is_file()
six_two = (Path(__file__).resolve().parents[1] / 'experiments/recall-six/v62/recall.bin').is_file()
six_three = (Path(__file__).resolve().parents[1] / 'experiments/recall-six/v63/recall.bin').is_file()
writer_titles = ['Recall Chat'] + (['Recall 6.3'] if six_three else []) + (['Recall 6.2'] if six_two else []) + (['Recall 6.1'] if six_one else []) + ['Recall 6']
labs = ['Recall Conversation'] + ['Recall · ' + name for name in ('Sleep', 'Contradiction', 'Forgetting', 'Association', 'Dreaming')]


def check(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 800},
                            has_touch=width < 500, reduced_motion='reduce')
    errors = []
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)

    def click(locator):
        if width < 500:
            locator.tap()
        else:
            locator.click()

    def layout():
        problems = page.evaluate("""() => {
            const out = [];
            if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page overflow');
            for (const el of document.querySelectorAll('[data-catalogue] :is(input,select,button,.pattern-card)')) {
                const r = el.getBoundingClientRect();
                if (r.width && (r.left < -1 || r.right > innerWidth + 1)) out.push(el.outerHTML.slice(0,120));
            }
            return out;
        }""")
        assert not errors and not problems, (width, page.url, problems, errors[:5])

    def app_link(locator, slug):
        expect(locator).to_be_visible()
        target = urlsplit(locator.evaluate('a=>a.href'))
        assert target.netloc == urlsplit(page.url).netloc and target.fragment == slug, target
        assert target.path.removesuffix('index.html').endswith('/softn/'), target

    def running(slug):
        expect(page.locator('#guest')).to_have_attribute('data-running', slug, timeout=20000)
        assert urlsplit(page.url).fragment == slug, page.url
        layout()

    def catalogue(path, count):
        page.goto(base + path)
        root = page.locator('[data-catalogue]')
        expect(root).to_have_count(1)
        search, category = root.locator('input[type=search]'), root.locator('select')
        cards = root.locator('.cards a.pattern-card:visible')
        prev, next_page = root.locator('button[data-prev]'), root.locator('button[data-next]')
        clear = root.locator('button[data-clear]')
        expect(search).to_be_visible()
        expect(category).to_be_visible()
        default = category.input_value()
        labels = category.locator('option').all_text_contents()
        assert len(labels) > 1 and all(s.strip() for s in labels), labels
        links = root.locator('.cards a.pattern-card').evaluate_all(
            'as=>as.map(a=>[a.dataset.id,a.href])')
        assert len(links) == len(set(key for key, _ in links)) == count
        for key, url in links:
            target = urlsplit(url)
            assert target.netloc == urlsplit(page.url).netloc
            if path == 'softn/':
                assert target.fragment == key and target.path.endswith('/softn/'), target
            elif key in ('pulse', 'bloom', 'afterimage'):
                assert target.fragment == key and target.path.endswith('/experiments/'), target
            else:
                assert target.path.endswith('/experiments/' + key + '/'), target

        def titles():
            return [t.strip() for t in cards.locator('h3').all_text_contents()]

        def find(query, expected):
            search.fill(query)
            expect(cards).to_have_count(len(expected))
            assert titles() == expected, (query, titles())
            layout()

        # Exercise each page, including the final partial page. Reload on
        # page two and navigate backward before continuing forwards.
        seen, targets = [], set()
        for offset in range(0, count, 6):
            if offset:
                click(next_page)
            expect(cards).to_have_count(min(6, count - offset))
            current = titles()
            if offset == 6:
                page.reload()
                expect(cards.locator('h3')).to_have_text(current)
                click(prev)
                expect(cards.locator('h3')).to_have_text(seen[:6])
                click(next_page)
                expect(cards.locator('h3')).to_have_text(current)
            seen.extend(current)
            targets.update(cards.evaluate_all('as=>as.map(a=>a.href)'))
            layout()
        assert len(set(seen)) == len(targets) == count, (path, seen)
        assert not next_page.is_visible() or next_page.is_disabled(), path

        # A sentence from the description must work even on the last page.
        find('cloud of PIXELS', ['Stamp echo'])
        find('Stamp-echo', ['Stamp echo'])
        find('change the wording', ['Recall 4'])
        conversations = ['Recall 6.3'] if six_three and path == 'softn/' else []
        find('Recall-conversation', conversations + ['Recall Conversation'])
        find('sleep repair transformer', ['Recall Conversation'])
        writers = (['Recall Chat'] if path == 'softn/' else []) + ['Recall Conversation']
        find('train language model', writers)
        find('concepts write GRU', ['Recall Conversation'])
        find('recurrent story memory', ['Recall Conversation'])
        find('chat from scratch', writers)
        if path == 'softn/':
            find('50M offline', ['Recall Chat'])
            find('Recall six graph', ['Recall 6'])
            if six_one:
                find('Recall 6.1', ['Recall 6.1'])
                find('casual greetings', ['Recall 6.1'])
            if six_two:
                find('Recall 6.2', ['Recall 6.2'])
                find('personal details', ['Recall 6.2'])
            if six_three:
                find('Recall 6.3', ['Recall 6.3'])
                find('longer chat', ['Recall 6.3'])
        find('continual reasoning', ['Recall Conversation'])
        click(clear)
        category.select_option(label='Recall labs')
        first_labs = (writer_titles + labs)[:6] if path == 'softn/' else labs
        expect(cards.locator('h3')).to_have_text(first_labs)
        images = cards.locator('img').evaluate_all('images => images.map(img => new URL(img.src).pathname)')
        assert len(images) == len(labs)
        for image, lab in zip(images, first_labs):
            suffix = {'Recall 6':'six','Recall 6.1':'six-one','Recall 6.2':'six-two','Recall 6.3':'six-three'}.get(lab, lab.split()[-1].lower())
            assert image.endswith('/figures/recall-' + suffix + '.svg'), image
        find('reCall', first_labs)
        if path == 'softn/':
            click(next_page)
            expect(cards.locator('h3')).to_have_text(labs[-len(writer_titles):])
        find('Recall-Dreaming', [labs[-1]])
        click(clear)
        expect(cards.locator('h3')).to_have_text(seen[:6])
        if path == 'softn/':
            assert seen[:3] == selected and 'Recall 4' in seen[:6], seen[:6]
            category.select_option(label='Selected research')
            expect(cards.locator('h3')).to_have_text(selected)
            find('texture', [selected[2]])
            find('BYTE level', [selected[1]])
            # This normally matches, but falls outside the selected category.
            excluded = 'Stamp echo'
        else:
            category.select_option(index=1)
            expect(cards.first).to_be_visible()
            shortlist = titles()
            assert shortlist and len(shortlist) <= 6, shortlist
            find(shortlist[0].upper(), [shortlist[0]])
            excluded = 'no such experiment qzx'
        state = (category.input_value(), search.input_value(), titles())
        page.reload()
        expect(category).to_have_value(state[0])
        expect(search).to_have_value(state[1])
        expect(cards.locator('h3')).to_have_text(state[2])
        find(excluded, [])
        click(clear)
        expect(search).to_have_value('')
        expect(category).to_have_value(default)
        expect(cards.locator('h3')).to_have_text(seen[:6])
        if path == 'softn/':
            find('BYTE level', [selected[1]])
            app_link(cards.first, studies[1][1])
            click(cards.first)
            running(studies[1][1])
            click(page.locator('.back-apps'))
            expect(search).to_have_value('BYTE level')
            expect(cards.locator('h3')).to_have_text([selected[1]])
        else:
            find('Stamp echo', ['Stamp echo'])
            click(cards.first)
            page.wait_for_selector('#trial[data-ready=yes]')
            assert '/experiments/copy/' in page.url, page.url
        print('Catalogue passed', width, path or '/', count, flush=True)
        return seen

    try:
        home = catalogue('', 40)
        assert catalogue('research/', 40) == home
        catalogue('softn/', 43 + len(writer_titles))
        for panel, slug, _ in studies:
            page.goto(base + 'playground/#' + panel)
            demo = page.locator('[data-demo="' + panel + '"]')
            expect(demo).to_be_visible()
            expect(demo.locator('#' + panel + '-save')).to_be_enabled(timeout=20000)
            app_link(demo.locator('a[href*="softn/"][href$="#' + slug + '"]'), slug)
            expect(demo.locator('a[download][href*="' + slug + '.softn"]')).to_be_visible()
            layout()
            click(demo.locator('a[href*="research/' + slug + '/"]'))
            link = page.locator('aside a[href*="softn/"][href$="#' + slug + '"]')
            app_link(link, slug)
            click(link)
            running(slug)
        print('Playground and study links passed', width, flush=True)
    except Exception:
        print('Failed', width, page.url, errors[:5], flush=True)
        raise
    finally:
        page.close()


with sync_playwright() as api:
    chrome = api.chromium.launch(channel='chrome', headless=True)
    try:
        for width in (320, 1366):
            check(chrome, width)
    finally:
        chrome.close()
