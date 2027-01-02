"""Assemble the offline model without a server, external scripts or remote assets."""
import base64
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "Language NCA 1.17.html"


def image(file, mime):
    data = base64.b64encode((HERE / "assets" / file).read_bytes()).decode("ascii")
    return "data:" + mime + ";base64," + data


def render():
    html = (HERE / "index.html").read_text(encoding="utf8")
    css = (HERE / "style.css").read_text(encoding="utf8")
    for name in ["geist.woff2", "plex.woff2"]:
        css = css.replace("assets/" + name, image(name, "font/woff2"))
    html = html.replace("assets/mark.svg", image("mark.svg", "image/svg+xml"))
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>"+css+"</style>")
    for file in ["weights.js", "expanded.js", "cells.js", "browser.js", "syntax.js", "reason.js",
                 "learned.js", "policy.js", "heads15.js", "reader15.js", "heads16.js", "reader16.js",
                 "heads17.js", "reader17.js", "heads18.js", "writer18.js", "heads19.js", "writer19.js",
                 "review/heads.js", "review/detail.js", "heads110.js", "writer110.js",
                 "heads111.js", "writer111.js", "automatic/heads112.js", "writer112.js",
                 "heads113.js", "writer113.js", "heads114.js", "writer114.js",
                 "xdb18.js", "safety/review113.js", "checks/review114.js", "context/heads115.js", "context/writer115.js", "approval/rules.js", "approval/review.js",
                 "heads116.js", "writer116.js", "decision/weights.js", "decision/refine.js", "commitment/review.js",
                 "stance/weights.js", "stance/decision.js", "app.js"]:
        js = (HERE / file).read_text(encoding="utf8")
        if "</script" in js.lower():
            raise ValueError("Unexpected script terminator in " + file)
        src = '<script src="' + file + '"></script>'
        if html.count(src) != 1:
            raise ValueError("Missing or duplicate script import for " + file)
        html = html.replace(src, "<script>" + js + "</script>")
    licences = "\n".join(f.read_text(encoding="utf8") for f in sorted((HERE / "assets").glob("*LICENSE.txt")))
    html = html.replace("</body>",'<script id="licences" type="text/plain">'+licences+"</script>\n</body>")
    return html.encode("utf8")


def pack():
    OUT.write_bytes(render())
    print(OUT.name, OUT.stat().st_size,"bytes")
    return OUT


if __name__ == "__main__":
    pack()
