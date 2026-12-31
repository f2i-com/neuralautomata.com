"""Package the built Recall conversation prototype for the SoftN 2 player."""

from argparse import ArgumentParser
from io import BytesIO
from json import dumps
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'dist' / 'recall-conversation.softn'
APP_ID = 'com.neuralautomata.recall-conversation'
APP_NAME = 'Recall Conversation'


def bundle():
    files = {name: (ROOT / name).read_bytes() for name in ('index.html', 'trial.js', 'trial.css')}
    assets = ['icon.svg', 'LICENSE.txt', 'geist.woff2', 'geist-LICENSE.txt']
    manifest = {
        'engine': 2,
        'id': APP_ID,
        'name': APP_NAME,
        'version': '0.6.0',
        'description': 'Chat with a small language model trained from scratch. Teach phrases, review facts and connect clues.',
        'main': 'index.html',
        'icon': 'icon.svg',
        'themeColor': '#174ef6',
        'files': {'ui': ['index.html'], 'logic': ['trial.js'], 'assets': assets},
    }
    entries = {
        'manifest.json': dumps(manifest, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
        'permission.json': b'{"permissions":{}}',
        **files,
        **{name: (ROOT / name).read_bytes() for name in assets},
    }
    # Write ordinary ZIP 2.0 entries with fixed timestamps and no host paths.
    data = BytesIO()
    with ZipFile(data, 'w', allowZip64=False) as archive:
        for name, content in entries.items():
            if not content:
                raise ValueError(f'Empty archive member: {name}')
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 0
            archive.writestr(info, content, compress_type=ZIP_DEFLATED, compresslevel=9)
    return data.getvalue()


def verify():
    """Compare the distributed entries with a fresh build, ignoring ZIP metadata."""
    payload = OUTPUT.read_bytes()
    with ZipFile(BytesIO(payload)) as actual, ZipFile(BytesIO(bundle())) as expected:
        if sorted(actual.namelist()) != sorted(expected.namelist()):
            raise ValueError(f'Unexpected files in {OUTPUT}')
        for name in expected.namelist():
            if actual.read(name) != expected.read(name):
                raise ValueError(f'Stale {name} in {OUTPUT}. Run python tools/package.py again.')
    return payload


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify an existing package without writing')
    if not parser.parse_args().check:
        payload = bundle()
        OUTPUT.parent.mkdir(exist_ok=True)
        OUTPUT.write_bytes(payload)
    print(f'Verified {OUTPUT} ({len(verify()):,} bytes)')
