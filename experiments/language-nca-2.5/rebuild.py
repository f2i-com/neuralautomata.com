"""Rebuild the offline app and study files in their canonical locations."""
import sys
from pathlib import Path
import build,pack,study
from paths import pack as paths_pack
from paths import study as paths_study
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'book'))
from book import pack as book_pack
from book import study as book_study
if __name__=='__main__':
    for path,module in [(root/'paths/Language NCA 2.5 Paths.html',paths_pack),
                        (pack.OUT,pack),(build.OUT,build),(book_pack.OUT,book_pack)]:
        path.write_bytes(module.assemble())
    study.build()
    paths_study.build()
    (root/'book/study.html').write_bytes(book_study.build())
