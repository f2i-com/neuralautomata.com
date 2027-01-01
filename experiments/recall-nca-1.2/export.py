"""Bundle the 15 seed-1 baseline, shared and unique state dicts, without labels."""
from pathlib import Path
import json
from binding import FOLDS, load_model

ROOT = Path(__file__).resolve().parent


def weights(kind,fold):
    group = 'geometry' if kind=='unique' else 'main'
    model = load_model(ROOT/'runs'/group/f'{kind}-f{fold}-s1.pt')
    out = {k:w.flatten().tolist() for k,w in model.core.state_dict().items()}
    if model.shared:
        out['alphabet'] = model.alphabet.tolist()
    return out


if __name__ == '__main__':
    data = dict(folds=FOLDS, models={kind:[weights(kind,f) for f in range(5)]
                                     for kind in ('baseline','shared','unique')})
    bundle = json.dumps(data,separators=(',',':'),allow_nan=False)
    code = (ROOT/'engine.template.js').read_text(encoding='utf8')
    assert code.count('__CHECKPOINTS__') == 1
    (ROOT/'viewer/engine.js').write_bytes(code.replace('__CHECKPOINTS__',bundle).encode('utf8'))
    print('Bundled 15 checkpoints for offline inference.')
