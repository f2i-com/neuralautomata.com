"""Create a portable training and demo archive using only project files."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from package import ROOT, OUTPUT, verify


def kit():
    verify()
    target = OUTPUT.with_name("recall-conversation-kit.zip")
    members = [ROOT / filename for filename in (
        "app.mjs", "reasoner.mjs", "open.mjs", "open-ui.mjs", "talk-ui.mjs", "story-ui.mjs", "discover-ui.mjs", "write-ui.mjs", "portable.mjs", "geist-LICENSE.txt", "geist.woff2", "icon.svg",
        "index.html", "study.html", "LICENSE.txt", "package.json", "package-lock.json",
        "README.md", "trial.css", "trial.js", "recall/LICENSE", ".gitignore",
    )]
    for folder in ("model", "recall", "tools", "evaluation", "benchmark", "memory", "association", "writer", "discovery", "text", "story", "prose", "recurrent", "chains", "reading", "adapting", "social", "free"):
        members.extend(p for p in (ROOT / folder).rglob("*")
                       if p.suffix in {".mjs", ".py", ".md", ".json", ".csv", ".patch", ".html", ".txt"}
                       and p.name != "cells-local.json" and p.is_file() and not p.is_symlink())
    members.append(OUTPUT)
    data = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in members}
    with ZipFile(target, "w", allowZip64=False) as archive:
        for key, value in sorted(data.items()):
            entry = ZipInfo(key, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, value, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as archive:
        if archive.testzip() or {name:archive.read(name) for name in archive.namelist()} != data:
            raise ValueError("Kit contents mismatch")
    print(f"Verified {target} ({target.stat().st_size:,} bytes, {len(data)} files)")


if __name__ == "__main__":
    kit()
