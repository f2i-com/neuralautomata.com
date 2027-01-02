"""Offline end-to-end verification of Language NCA 2.12.
Confirms frozen 2.9 integrity (all 143 checksums), runs all 2.12 unit/multi-turn/
persistence/undo/interruption/constraint/isolation/safety tests, verifies
eval/lock.json and deterministic locked study results, verifies offline
study212.html (zero external network calls), and smoke-tests demo.cjs."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAB29 = ROOT.parent / 'language-nca-2.9'


def run(cwd, *cmd):
    print('Running', ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)


def check_offline_html(html_path: Path):
    text = html_path.read_text('utf8')
    forbidden = re.findall(r'(?:https?://|//fonts\.|fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon)', text, re.I)
    assert not forbidden, f'Network reference found in {html_path.name}: {forbidden[:5]}'
    print(f'Offline check passed for {html_path.name} (0 network references).')


if __name__ == '__main__':
    # 1. Confirm frozen 2.9 checksums are 100% untouched
    run(LAB29, sys.executable, '-B', '-X', 'utf8', '-c',
        "import bundle\n"
        "for row in bundle.manifest.read_text('utf8').splitlines():\n"
        "    sha, name = row.split('  ', 1)\n"
        "    assert bundle.digest(bundle.root / name) == sha, name\n"
        "print('Frozen 2.9 checksums verified (143/143 files untouched).')")
    # 2. Run 2.12 unit, multi-turn, interruption, persistence, undo, constraint, isolation & safety tests
    run(ROOT, 'node', '--test', 'tests/test212.cjs')
    # 3. Verify locked evaluation (checks eval/lock.json + exact summary212.json deterministic match)
    run(ROOT, 'node', 'eval/study212.cjs', '--verify')
    # 4. Verify deterministic offline interactive study HTML & zero network calls
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'study212.py', '--verify')
    check_offline_html(ROOT / 'study212.html')
    # 5. Smoke-test runnable CLI demonstration
    run(ROOT, 'node', 'demo.cjs')
    print('\nLanguage NCA 2.12 verified.')
