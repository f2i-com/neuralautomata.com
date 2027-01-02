"""Build the Paths reader alongside the frozen Language NCA 2.5 control."""
import hashlib
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / 'Language NCA 2.5.html'
TITLE = 'Language NCA 2.5 · Paths'


def assemble():
    # Load an unshared module so repeated or concurrent builds retain the original inline function.
    spec = importlib.util.spec_from_file_location('reader25_control_pack', ROOT / 'pack.py')
    control = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(control)
    frozen = control.inline

    def inline(name):
        if name == 'discourse.js':
            return (HERE / name).read_text(encoding='utf8')
        text = frozen(name)
        changes = {
            'index.html': [('Language NCA 2.5', TITLE, 2)],
            'worker.js': [('Language NCA 2.5', TITLE, 1)],
            'app.js': [('neuralautomata.reading25.approved.v1', 'neuralautomata.reading25.paths.approved.v1', 1)],
            'saved.js': [('"lnca25-reading"', '"lnca25-paths-reading"', 1),
                         ('"reading25"', '"reading25-paths"', 1)]
        }
        for before, after, count in changes.get(name, []):
            if text.count(before) != count:
                raise ValueError(f'Unexpected occurrence count in {name} for {before!r}')
            text = text.replace(before, after)
        return text

    control.inline = inline
    return control.assemble()


if __name__ == '__main__':
    data = assemble()
    OUT.write_bytes(data)
    print(OUT.name, len(data), hashlib.sha256(data).hexdigest())
