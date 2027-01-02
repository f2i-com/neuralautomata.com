"""Offline end-to-end verification of Language NCA 2.11.
Confirms frozen 2.9 (143/143 checksums) and frozen 2.10 integrity, verifies
deterministic verifier training (--verify), runs all 2.11 unit/safety/scope-bleed/
reversibility/isolation tests, verifies 2.9 controller compatibility on ChatController211,
verifies eval/lock.json and locked study results, verifies deterministic study211.html,
verifies offline Language NCA 2.11 Chat.html, and smoke-tests demo.cjs."""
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
    # 1. Confirm frozen 2.9 checksums are untouched (143/143 files)
    run(LAB29, sys.executable, '-B', '-X', 'utf8', '-c',
        "import bundle\n"
        "for row in bundle.manifest.read_text('utf8').splitlines():\n"
        "    sha, name = row.split('  ', 1)\n"
        "    assert bundle.digest(bundle.root / name) == sha, name\n"
        "print('Frozen 2.9 checksums verified (143/143 files untouched).')")

    # 2. Confirm frozen 2.10 lock integrity is untouched
    run(LAB210, 'node', '-e',
        "const fs=require('node:fs'),c=require('node:crypto'),path=require('node:path');"
        "const lock=JSON.parse(fs.readFileSync('eval/lock.json','utf8'));"
        "for(const [k,sha] of Object.entries(lock.digests)){"
        "  const [ver,...rest]=k.split('/');"
        "  const base=ver==='2.10'?'.':'../language-nca-2.9';"
        "  const got=c.createHash('sha256').update(fs.readFileSync(path.join(base,rest.join('/')))).digest('hex');"
        "  if(got!==sha)throw Error('Frozen 2.10 lock mismatch: '+k);"
        "}"
        "console.log('Frozen 2.10 lock verified ('+Object.keys(lock.digests).length+' files untouched).');")

    # 3. Verify deterministic 2.11 pair verifier training matches chat/pair-weights211.js
    run(ROOT, 'node', 'meaning/train211.cjs', '--verify')

    # 4. Verify offline standalone Chat HTML (0 network calls, chat-host.mjs compatible)
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'chat/pack211.py', '--verify')

    # 5. Run 2.11 unit, guard, verifier, scope-bleed, reversibility, restart, safety & isolation tests
    run(ROOT, 'node', '--test', 'tests/test211.cjs')

    # 6. Verify frozen 2.9 controller-test.cjs passes on ChatController211
    run(ROOT, 'node', '-e',
        "const path=require('node:path'),M=require('node:module'),orig=M._load,"
        "c211=path.resolve('chat/controller211.js'),l29=path.resolve('../language-nca-2.9');"
        "M._load=function(r,p,m){if(p&&p.filename.startsWith(l29)&&r.endsWith('controller.js')){"
        "require(path.join(l29,'chat/profiles.js'));const x=orig.call(this,c211,p,m);globalThis.ChatController=x;return x}"
        "return orig.call(this,r,p,m)};require(path.join(l29,'chat/controller-test.cjs'));")

    # 7. Verify locked blind evaluation (checks eval/lock.json + exact summary211.json match)
    run(ROOT, 'node', 'eval/study211.cjs', '--verify')

    # 8. Verify deterministic offline study211.html
    run(ROOT, sys.executable, '-B', '-X', 'utf8', 'study211.py', '--verify')

    # 9. Smoke-test runnable offline CLI demonstration
    run(ROOT, 'node', 'demo.cjs')

    print('\nLanguage NCA 2.11 verified.')
