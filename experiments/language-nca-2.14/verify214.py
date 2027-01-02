"""Offline end-to-end verification of Language NCA 2.14.
Confirms frozen 2.9 & 2.10 integrity, validates dev and reserve corpora,
runs all 2.14 unit/UTF-16/edit/withdrawal/bitemporal/quarantine tests,
verifies eval/lock.json and locked study results, verifies study214.html
(deterministic, 0 inline style=, 0 network URLs), and runs demo.cjs."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAB29 = ROOT.parent / 'language-nca-2.9'
LAB210 = ROOT.parent / 'language-nca-2.10'


def run(cwd, *cmd):
    print('Running', ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)


if __name__ == '__main__':
    # 1. Confirm frozen 2.9 checksums (143/143 files untouched)
    run(LAB29, sys.executable, '-B', '-X', 'utf8', '-c',
        "import bundle\n"
        "for row in bundle.manifest.read_text('utf8').splitlines():\n"
        "    sha, name = row.split('  ', 1)\n"
        "    assert bundle.digest(bundle.root / name) == sha, name\n"
        "print('Frozen 2.9 checksums verified (143/143 files untouched).')")

    # 2. Confirm frozen 2.10 locked digests (20/20 untouched)
    run(LAB210, sys.executable, '-B', '-X', 'utf8', '-c',
        "import hashlib, json\n"
        "from pathlib import Path\n"
        "root = Path('.').resolve()\n"
        "lock = json.loads((root / 'eval/lock.json').read_text('utf8'))\n"
        "for k, sha in lock['digests'].items():\n"
        "    lab, rel = k.split('/', 1)\n"
        "    p = (root if lab == '2.10' else root.parent / 'language-nca-2.9') / rel\n"
        "    assert hashlib.sha256(p.read_bytes()).hexdigest() == sha, k\n"
        "print('Frozen 2.10 lock digests verified (20/20 untouched).')")

    # 3. Validate dev214 and reserve214 corpus schemas & UTF-16 quotes
    run(ROOT, 'node', 'eval/validate_corpus.cjs', 'eval/dev214.json')
    run(ROOT, 'node', 'eval/validate_corpus.cjs', 'eval/reserve214.json')

    # 4. Run 2.14 unit, UTF-16, edit/undo, withdrawal/restore, bitemporal, and quarantine tests
    run(ROOT, 'node', '--test', 'tests/test214.cjs')

    # 5. Verify eval/lock.json + exact deterministic reproduction of results/summary214.json
    run(ROOT, 'node', 'eval/study214.cjs', '--verify')

    # 6. Verify deterministic offline CSP-clean study214.html
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'study214.py', '--verify')

    # 7. Smoke-test offline CLI demonstration
    run(ROOT, 'node', 'demo.cjs')

    print('\nLanguage NCA 2.14 verified.')
