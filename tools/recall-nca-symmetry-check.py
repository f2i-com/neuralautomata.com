"""Check the hosted Recall NCA 1.11 lab, both datasets and the offline download."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE = Path(__file__).resolve().parents[1] / 'experiments/recall-nca-1.11'
SLUG = 'recall-nca-one-eleven'
ENTRIES = {1366: '/', 820: '/research/', 375: '/experiments/', 320: '/'}


def check(browser, base, width):
    entry = ENTRIES.get(width, '/')
    touch = width <= 820
    errors = []

    def open_page(offline=False):
        p = browser.new_page(viewport={'width': width, 'height': 900}, has_touch=touch,
                             offline=offline, reduced_motion='reduce' if width == 320 else 'no-preference')
        p.set_default_timeout(20000)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text[:180]) if m.type == 'error' else None)
        p.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
        if offline:
            p.on('request', lambda r: errors.append(r.url) if r.url.startswith('http') else None)
        return p

    def press(selector):
        loc = page.locator(selector)
        loc.tap() if touch else loc.click()

    def layout():
        page.evaluate('document.fonts.ready')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, page.url)
        assert not page.is_visible('#alert'), page.inner_text('#alert')
        overflow = page.evaluate("""Array.from(document.querySelectorAll(
            '#symmetric,#sides,.side,#supply,#linkNote,.resources,#pathPanel,.pathList,.hop,.readAnswer,#trial'))
            .filter(x => x.clientWidth && x.scrollWidth > x.clientWidth + 2).map(x => x.id || x.className)""")
        assert not overflow, (width, overflow)
        assert not errors, errors

    def outputs(expected, panel='answers'):
        actual = page.locator('#' + panel + ' .result').all_text_contents()
        assert actual == expected, (panel, actual, expected)
        layout()

    def exercise():
        page.wait_for_selector('#lab')
        outputs(['Unknown', 'Anouk'])
        assert page.locator('#sides .person').all_text_contents() == ['Rafi', 'Edda']
        assert page.locator('#sides .sourceBy').all_text_contents() == ['From Uma', 'From Nell']
        assert 'Edda follows Anouk' in page.inner_text('#linkNote')
        press('#mapTab')
        assert page.locator('#graph path').count() == 1
        press('#graph [data-index="0"]')
        outputs(['Unknown', 'Anouk'])
        press('#expansionTab')

        # Supply the missing fact on either side after the comparison was heard.
        for person, direction in [('Rafi', 'right'), ('Edda', 'left')]:
            press('[data-order=link]')
            outputs(['Unknown', 'Unknown'])
            assert page.inner_text('#pending') == '1 open link'
            assert page.inner_text('#linkState') == 'Waiting'
            press(f'[data-supply={person}]')
            outputs(['Unknown', 'Anouk'])
            assert not page.is_visible('#pending')
            assert page.get_attribute('#sides .connector', 'data-direction') == direction
            assert page.locator('#history button').all_text_contents() == ['1 · Waiting', '2 · Resolved']
            assert 'Nell' in page.inner_text('#sources')
        page.select_option('#preset', 'clash')
        assert page.inner_text('#linkState') == 'Conflict'
        outputs(['Unknown', 'Unknown'])
        page.fill('#message', 'Kai: Actually, Rafi follows Anouk.')
        press('#add')
        assert page.inner_text('#linkState') == 'Resolved'
        outputs(['Unknown', 'Anouk'])

        press('#jump')
        assert page.input_value('#ask') == 'Who does the person Lance trusts trust?'
        outputs(['Alice', 'Vera'])
        assert page.inner_text('#answers .focus .mono') == '2 of 2 reads'
        assert '%' not in page.inner_text('#answers')
        press('#inspectPath')
        assert page.locator('#content .focus .readQ span').all_text_contents() == [
            'Who does Lance trust?', 'Who does Alice trust?']
        assert page.locator('#content .focus .readAnswer strong').all_text_contents() == ['Alice', 'Vera']
        layout()
        press('#detail .close')
        press('[data-view=grid]')
        outputs(['Vera', 'Vera'], 'trial')
        assert page.locator('#cells button').count() == 16
        press('#cells button:nth-child(9)')
        outputs(['Vera', 'Unknown'], 'trial')
        assert 'Raw Alice' in page.inner_text('#evidence')
        assert 'changed the action' in page.inner_text('#evidence .overridden')
        press('#reset')
        outputs(['Vera', 'Vera'], 'trial')
        press('#back')
        press('#editAll')
        page.fill('#draft', page.input_value('#draft').replace('Vera', 'Otis'))
        press('#apply')
        outputs(['Alice', 'Otis'])
        assert page.locator('#hopList .readAnswer strong').all_text_contents() == ['Alice', 'Otis']
        page.fill('#ask', 'Who does Orla trust?')
        press('#askForm button')
        outputs(['Otis', 'Otis'])
        page.select_option('#preset', 'chain')
        outputs(['Skipped', 'Anouk'])
        assert page.locator('#hopList .readAnswer strong').all_text_contents() == [
            'Alice', 'Vera', 'Orla', 'Edda', 'Rafi', 'Anouk']
        page.select_option('#preset', 'hopConflict')
        outputs(['Conflict', 'Conflict'])
        assert page.locator('#hopList .hop').count() == 1
        page.select_option('#preset', 'through')
        outputs(['Skipped', 'Perth'])
        assert page.locator('#hopList .readAnswer strong').all_text_contents() == ['Edda', 'Anouk', 'Perth']

    page = open_page()
    try:
        page.goto(base + entry)
        link = 'a[href*="experiments/' + SLUG + '/"]'
        page.wait_for_selector(link)
        labs = page.locator('a[href*="experiments/recall-nca-one-"]').evaluate_all(
            'links=>links.map(a=>a.getAttribute("href").split("/").at(-2))')
        assert labs[:2] == [SLUG, 'recall-nca-one-ten'], labs
        layout()
        press(link)
        exercise()
        assert page.locator('.brand').get_attribute('href') == '../../index.html'
        for path in ['recall-nca-1.11', 'recall-nca-1.11/README.md', 'recall-nca-1.11/MULTIHOP.md',
                     'recall-nca-one-ten/index.html']:
            assert page.locator(f'.resources a[href$="{path}"]').count() == 1, path
        for suffix, name in [('.csv', 'results/answers.csv'), ('-hops.csv', 'results/replication.csv'),
                             ('.html', 'viewer/Recall NCA 1.11.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$="{SLUG}{suffix}"]')
            assert download.value.path().read_bytes() == (SOURCE / name).read_bytes(), name
        with TemporaryDirectory() as folder:
            offline = Path(folder) / 'Recall NCA 1.11.html'
            download.value.save_as(offline)
            page.close()
            page = open_page(offline=True)
            if browser.browser_type.name == 'webkit':
                # Windows WebKit can block file navigation when offline.
                page.set_content(offline.read_text(encoding='utf8'))
            else:
                page.goto(offline.as_uri())
            exercise()
        print('Passed', browser.browser_type.name, width, entry, 'hosted, downloads and offline', flush=True)
    finally:
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:4190')
    parser.add_argument('--base')
    parser.add_argument('--browser', choices=['chrome', 'chromium', 'firefox', 'webkit'], default='chrome')
    parser.add_argument('--width', type=int, nargs='+', default=list(ENTRIES))
    parser.add_argument('--executable')
    args = parser.parse_args()
    with sync_playwright() as api:
        engine = api.chromium if args.browser == 'chrome' else getattr(api, args.browser)
        kwargs = {'channel': 'chrome'} if args.browser == 'chrome' else {}
        if args.executable:
            kwargs['executable_path'] = args.executable
        browser = engine.launch(headless=True, **kwargs)
        try:
            for width in args.width:
                check(browser, (args.base or args.url).rstrip('/'), width)
        finally:
            browser.close()
