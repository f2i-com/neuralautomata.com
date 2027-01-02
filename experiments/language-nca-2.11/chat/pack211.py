"""Build the standalone offline Language NCA 2.11 Chat HTML.
All code, frozen 2.9 MiniLM weights, 2.11 contradiction-aware verifier weights,
fonts and artwork are local (zero network calls). Deterministic cross-platform
output and 100% compatible with tools/chat-host.mjs reader()."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
LAB211 = HERE.parent
LAB29 = LAB211.parent / 'language-nca-2.9'
OUT = HERE / 'Language NCA 2.11 Chat.html'

sys.path.insert(0, str(LAB29 / 'book'))
from assemble import worker_source as book_source


def worker_source():
    book = book_source().rsplit("if(typeof module==='undefined'){", 1)[0] + "\n})(globalThis);"
    base_names = [
        'vectors', 'continual', 'profiles', 'controller', 'store', 'policies', 'policy',
        'learning', 'words', 'writer', 'intent-weights', 'intent', 'conversation',
        'contrast-weights', 'contrast', 'composer-weights', 'composer', 'slots',
        'conditions', 'context-weights', 'context', 'pair-weights', 'pair', 'meaning'
    ]
    base_js = [(LAB29 / 'chat' / (x + '.js')).read_text('utf8') for x in base_names]
    v211_names = ['pair-weights211', 'pair211', 'meaning211', 'controller211', 'worker211']
    v211_js = [(HERE / (x + '.js')).read_text('utf8') for x in v211_names]
    return book + '\n;\n' + '\n;\n'.join(base_js + v211_js)


def assemble():
    html = (HERE / 'index.html').read_text(encoding='utf8')
    css = (HERE / 'style.css').read_text(encoding='utf8')
    app = (HERE / 'app.js').read_text(encoding='utf8')
    assets = LAB29 / 'viewer' / 'assets'
    for name, mime in [
        ('mark.svg', 'image/svg+xml'),
        ('plex.woff2', 'font/woff2'),
        ('geist.woff2', 'font/woff2')
    ]:
        data = 'data:' + mime + ';base64,' + base64.b64encode((assets / name).read_bytes()).decode('ascii')
        css = css.replace('../viewer/assets/' + name, data)
        html = html.replace('../viewer/assets/' + name, data)
    worker = json.dumps(worker_source(), ensure_ascii=True).replace('</', '<\\/')
    launch = (
        'window.createChatWorker=()=>{const url=URL.createObjectURL(new Blob([' + worker +
        '],{type:"text/javascript"}));try{return new Worker(url)}finally{URL.revokeObjectURL(url)}};'
    )
    html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
    html = html.replace('<script src="app.js"></script>', '<script>' + launch + '\n' + app + '</script>')
    # Deterministic cross-platform sort (case-insensitive)
    licenses = '\n'.join(
        p.read_text(encoding='utf8')
        for p in sorted(assets.glob('*.txt'), key=lambda p: p.name.lower())
    )
    for name in ('NOTICE-2.9', 'NOTICE', 'LICENSE'):
        licenses += '\n' + (LAB29 / name).read_text('utf8')
    html = html.replace('</body>', '<!--\n' + licenses + '\n-->\n</body>')

    assert 'src="app.js"' not in html and '../viewer/assets/' not in html
    assert 'LanguageNCA-Chat-211' in html
    assert 'style="' not in (HERE / 'index.html').read_text('utf8'), 'Avoid inline style= for strict CSP'
    # Verify tools/chat-host.mjs extraction regex works cleanly
    m = re.search(r'new Blob\(\[(.+?)\],\{type:"text/javascript"\}\)\);[^\n]*\n([\s\S]*?)</script>', html)
    assert m is not None, 'chat-host.mjs regex mismatch!'
    assert "new Worker('worker.js')" in m.group(2), 'chat-host.mjs worker start mismatch!'
    # Confirm zero external network APIs or external resource loads in HTML/CSS/app/worker
    assert not re.search(r'(?:src|href)\s*=\s*["\']https?://', html), 'External src/href found!'
    assert not re.search(r'url\(\s*["\']?https?://', css), 'External CSS url() found!'
    for label, src in (('app.js', app), ('worker', worker)):
        assert not re.search(r'\b(?:fetch\s*\(|new\s+XMLHttpRequest|new\s+WebSocket|new\s+EventSource|sendBeacon\s*\()', src), f'Network API in {label}!'
    return html.encode('utf8')


if __name__ == '__main__':
    data = assemble()
    digest = hashlib.sha256(data).hexdigest()
    if '--verify' in sys.argv:
        assert OUT.exists(), f'Missing {OUT}'
        existing = OUT.read_bytes()
        assert hashlib.sha256(existing).hexdigest() == digest, 'Language NCA 2.11 Chat.html mismatch on --verify!'
        print(f'{OUT.name} verified ({len(data)} bytes, SHA-256 {digest[:16]})')
    else:
        OUT.write_bytes(data)
        print(OUT.name, len(data), digest)
