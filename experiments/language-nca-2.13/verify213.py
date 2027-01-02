"""Offline end-to-end verification of Language NCA 2.13.
Confirms frozen 2.9 and 2.10 integrity, runs all 2.13 unit/indexing/reversibility/
zero-ghost tests, verifies eval/lock.json and locked study results, verifies
deterministic offline study213.html, and smoke-tests demo.cjs."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAB29 = ROOT.parent / 'language-nca-2.9'
LAB210 = ROOT.parent / 'language-nca-2.10'


def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def run(cwd, *cmd):
    print('Running', ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=str(cwd), check=True)


if __name__ == '__main__':
    # 1. Confirm frozen 2.9 checksums (143/143 files untouched)
    run(
        LAB29,
        sys.executable,
        '-B',
        '-X',
        'utf8',
        '-c',
        "import bundle\n"
        "for row in bundle.manifest.read_text('utf8').splitlines():\n"
        "    sha, name = row.split('  ', 1)\n"
        "    assert bundle.digest(bundle.root / name) == sha, name\n"
        "print('Frozen 2.9 checksums verified (143/143 files untouched).')",
    )

    # 2. Confirm frozen 2.10 key lock digests untouched
    lock210 = json.loads((LAB210 / 'eval/lock.json').read_text('utf8'))
    for rel, expected in lock210['digests'].items():
        if rel.startswith('2.10/'):
            target = LAB210 / rel[len('2.10/'):]
            assert sha256_file(target) == expected, f'Frozen 2.10 mismatch: {rel}'
    print('Frozen 2.10 locked files verified untouched.')

    # 3. Run 2.13 unit, indexing, 12->13 cliff, contrastive negative, undo, restart & zero-ghost tests
    run(ROOT, 'node', '--test', 'tests/test213.cjs')

    # 4. Verify locked evaluation (checks eval/lock.json + exact summary213.json & traces213.json match)
    run(ROOT, 'node', 'eval/study213.cjs', '--verify')

    # 5. Verify deterministic offline interactive HTML report
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'study213.py', '--verify')

    # 6. Smoke-test runnable CLI demonstration
    run(ROOT, 'node', 'demo.cjs')

    print('\nLanguage NCA 2.13 verified.')
