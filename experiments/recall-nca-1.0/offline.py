"""Build a click-to-open local HTML from the same UI, weights, WASM and SoftN guest."""
import base64
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"


def data(file, mime):
    return f"data:{mime};base64," + base64.b64encode((WEB/file).read_bytes()).decode("ascii")


def build():
    script = """
const esbuild = require(require.resolve("esbuild", {paths:[process.cwd(), "../../neuralautomata.com"]}));
const fs = require("node:fs");
const kernel = fs.readFileSync("zipp/kernels.wasm").toString("base64");
const ui = fs.readFileSync("ui.mjs", "utf8");
if(!ui.includes('loadLab({portable})')) throw Error("Update the local WASM entrypoint");
const contents = ui.replace('loadLab({portable})',
  'loadLab({portable,wasmBytes:Uint8Array.from(atob("'+kernel+'"), c=>c.charCodeAt(0))})');
const result = esbuild.buildSync({stdin:{contents,resolveDir:process.cwd()},format:"iife",
  bundle:true,write:false,target:"es2020", define:{NCA_PORTABLE:"false","import.meta.url":"undefined"}});
process.stdout.write(result.outputFiles[0].contents);
"""
    js = subprocess.check_output(["node","-e",script], cwd=WEB).decode("utf8")
    html = (WEB/"index.html").read_text(encoding="utf8")
    style = (WEB/"lab.css").read_text(encoding="utf8")
    html = html.replace('<link rel="stylesheet" href="lab.css">', f'<style>{style}</style>')
    for file in ("geist.woff2", "plex.woff2", "mark.svg"):
        src = "assets/"+file
        html = html.replace(src, data(src,"font/woff2" if file.endswith("woff2") else "image/svg+xml"))
    softn = "recall-nca-1.0.softn"
    html = html[:html.index('<a href="player.html"')] + (
        f'<a href="{data(softn, "application/octet-stream")}" download="{softn}">Download .softn ↓</a>\n'
    ) + html[html.index("</footer>"):]
    notices = "\n".join((WEB/name).read_text(encoding="utf8") for name in
                         ["assets/geist-LICENSE.txt","assets/plex-LICENSE.txt","zipp/NOTICE","zipp/LICENSE"])
    assert "</script" not in js.lower() and "</script" not in notices.lower()
    html = html.replace('<script type="module" src="ui.mjs"></script>',
                        f'<script type="text/plain" id="licenses">{notices}</script>\n<script>{js}</script>')
    out = ROOT/"Recall NCA 1.0.html"
    out.write_bytes(html.encode("utf8"))
    print(out, out.stat().st_size)


if __name__ == "__main__":
    build()
