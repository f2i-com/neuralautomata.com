"""Build the main Language NCA 2.5 reader using the frozen Paths parser and conversation overlay."""
import hashlib
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'Language NCA 2.5.html'


def one(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f'Unexpected occurrence count for {before!r}')
    return text.replace(before, after)


def assemble():
    # Reuse the original packaging and weight encoding without altering either frozen build.
    spec = importlib.util.spec_from_file_location('reader25_control_pack', ROOT / 'pack.py')
    control = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(control)
    frozen = control.inline

    def inline(name):
        if name == 'events.js':
            return (ROOT / 'kit' / name).read_text(encoding='utf8')
        if name == 'discourse.js':
            paths = (ROOT / 'paths' / name).read_text(encoding='utf8')
            # Protect the reported sentence, then skip turns with no identifiable participant.
            # An empty entity name would otherwise match every question.
            guard = "if(op==='blocked'||op==='other')continue;"
            paths = one(paths, guard, guard + '\n   if(!speakers.length&&!listeners.length)continue;')
            paths = one(paths, 'predict,readFrame,tokens,lexical};', 'predict,readFrame,tokens,lexical,reply};')
            overlay = (ROOT / 'reader' / 'conversation.js').read_text(encoding='utf8')
            return paths + '\n;\n' + overlay
        text = frozen(name)
        if name == 'app.js':
            return one(text, 'neuralautomata.reading25.approved.v1', 'neuralautomata.reading25.main25.approved.v1')
        if name == 'saved.js':
            text = one(text, '"lnca25-reading"', '"lnca25-main25-reading"')
            text = one(text, '"reading25"', '"reading25-main25"')
        return text

    control.inline = inline
    return control.assemble()


if __name__ == '__main__':
    data = assemble()
    OUT.write_bytes(data)
    print(OUT.name, len(data), hashlib.sha256(data).hexdigest())
