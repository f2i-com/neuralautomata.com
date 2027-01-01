"""Make a server-free standalone HTML from the inference lab and local assets."""
import base64
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUTPUT = BASE / "Recall NCA 1.11.html"


def inline(asset, mime):
    payload = base64.b64encode((BASE/asset).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{payload}"


def render():
    html = (BASE/"index.html").read_text(encoding="utf-8")
    css = (BASE/"style.css").read_text(encoding="utf-8-sig")
    html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
    for asset in ("geist.woff2","plex.woff2","mark.svg"):
        src = "assets/" + asset
        html = html.replace(src, inline(src, "image/svg+xml" if asset.endswith(".svg") else "font/woff2"))
    for script in ("../previous/viewer/engine.js", "engine.js", "flow.js", "sharing.js", "comparison.js", "symmetric.js", "hops.js", "app.js"):
        code = (BASE/script).read_text(encoding="utf-8-sig")
        if "</script" in code.lower():
            raise ValueError(f"Unsafe script terminator in {script}")
        html = html.replace(f'<script src="{script}"></script>', f"<script>{code}</script>")
    notices = "\n".join(path.read_text(encoding="utf-8") for path in sorted((BASE/"assets").glob("*LICENSE.txt")))
    html = html.replace("</body>",f'<script type="text/plain" id="licenses">{notices}</script>\n</body>')
    return html.encode("utf-8")


def build():
    OUTPUT.write_bytes(render())
    print(f"Built {OUTPUT.name} ({OUTPUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
