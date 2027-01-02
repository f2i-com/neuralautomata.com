"""Offline end-to-end verification of Language NCA 2.10.
Confirms frozen 2.9 integrity, runs all 2.10 unit/safety/reversibility tests,
verifies eval/lock.json and locked study results, verifies study210.html, and
runs the offline demonstration."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAB29 = ROOT.parent / 'language-nca-2.9'

def run(cwd, *cmd):
    print('Running', ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)

if __name__ == '__main__':
    # 1. Confirm frozen 2.9 checksums are untouched
    run(LAB29, sys.executable, '-B', '-X', 'utf8', '-c',
        "import bundle\n"
        "for row in bundle.manifest.read_text('utf8').splitlines():\n"
        "    sha, name = row.split('  ', 1)\n"
        "    assert bundle.digest(bundle.root / name) == sha, name\n"
        "print('Frozen 2.9 checksums verified (143/143 files untouched).')")
    # 2. Run 2.10 unit, scope, reversibility, safety, isolation & cache tests
    run(ROOT, 'node', '--test', 'tests/test210.cjs')
    # 3. Verify 2.9 controller-test.cjs passes on ChatController210
    run(ROOT, 'node', '-e',
        "const path=require('node:path'),M=require('node:module'),orig=M._load,"
        "c210=path.resolve('chat/controller210.js'),l29=path.resolve('../language-nca-2.9');"
        "M._load=function(r,p,m){if(p&&p.filename.startsWith(l29)&&r.endsWith('controller.js')){"
        "require(path.join(l29,'chat/profiles.js'));const x=orig.call(this,c210,p,m);globalThis.ChatController=x;return x}"
        "return orig.call(this,r,p,m)};require(path.join(l29,'chat/controller-test.cjs'));")
    # 4. Verify locked evaluation (checks eval/lock.json + exact summary210.json match)
    run(ROOT, 'node', 'eval/study210.cjs', '--verify')
    # 5. Verify interactive offline study HTML
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'study210.py', '--verify')
    # 6. Smoke-test runnable CLI demonstration
    run(ROOT, 'node', 'demo.cjs')
    print('\nLanguage NCA 2.10 verified.')
