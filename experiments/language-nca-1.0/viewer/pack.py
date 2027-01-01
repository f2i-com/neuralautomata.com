"""Build the same portable HTML as the site's Node builder."""
import subprocess
from pathlib import Path


def pack():
    here = Path(__file__).resolve().parent
    subprocess.run(["node", str(here / "build.mjs")], check=True)
    return here / "Language NCA 1.0.html"


if __name__ == "__main__":
    pack()
