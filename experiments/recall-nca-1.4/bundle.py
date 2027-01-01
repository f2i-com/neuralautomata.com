"""Verify the local study inputs and assemble the offline source and model download."""
from pathlib import Path
import csv
import json
import re
from urllib.parse import unquote
from zipfile import ZipFile, ZIP_DEFLATED
from viewer.pack import OUTPUT, render

ROOT=Path(__file__).resolve().parent
ARCHIVE=ROOT/'Recall-NCA-1.4.zip'


def check(paths):
    for page in (ROOT/'README.md',ROOT/'REPRODUCE.md',ROOT/'viewer/README.md'):
        for href in re.findall(r'\]\(([^)]+)\)',page.read_text(encoding='utf8')):
            if href.startswith('https://'):continue
            target=(page.parent/unquote(href)).resolve()
            assert target.is_relative_to(ROOT) and (target in paths or target.is_dir()),href
    assert OUTPUT.read_bytes()==render(), 'Rebuild the lab with python -B viewer/pack.py'
    with (ROOT/'budgets.csv').open() as f:
        checkpoints={ROOT/row['checkpoint'] for row in csv.DictReader(f)}
    assert len(checkpoints)==56 and checkpoints=={f for f in paths if f.suffix=='.pt'}
    for path in checkpoints:
        assert path.with_suffix('.json') in paths
        json.loads(path.with_suffix('.json').read_text(encoding='utf8'))
    with (ROOT/'leakage.csv').open() as f:
        events=list(csv.DictReader(f))
    with (ROOT/'challenge.csv').open() as f:
        comparisons=list(csv.DictReader(f))
    def keys(rows):
        return [(r['seed'],r['test'],r['correct'],r['total']) for r in rows]
    assert keys(r for r in comparisons if r['model']=='soft')==keys(
        r for r in events if r['intervention']=='unchanged')


def build():
    paths=set()
    for mask in ('*.py','*.md','*.js','*.json','*.csv','viewer/*','viewer/assets/*',
                 'pilot/*/seed-*','screen/*/seed-*','guided/*/seed-*','runs/*/seed-*'):
        paths.update(f for f in ROOT.glob(mask) if f.is_file() and not f.name.startswith('.'))
    check(paths)
    dst=ARCHIVE.with_suffix('.tmp.zip')
    with ZipFile(dst,'w',compression=ZIP_DEFLATED,compresslevel=9) as z:
        for path in sorted(paths):
            z.write(path,Path('recall-nca-1.4')/path.relative_to(ROOT))
    with ZipFile(dst) as z:
        assert len(z.namelist())==len(paths) and z.testzip() is None
        for path in paths:
            assert z.read('recall-nca-1.4/'+path.relative_to(ROOT).as_posix())==path.read_bytes()
    dst.replace(ARCHIVE)
    print(ARCHIVE.name,len(paths),'files',ARCHIVE.stat().st_size,'bytes')


if __name__=='__main__':build()
