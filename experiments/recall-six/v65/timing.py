"""One browser job per edition in sequence. Run against a local preview."""
import importlib.util,argparse,runpy,json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[3]
def main(a):
    a.out.mkdir(parents=True,exist_ok=False)
    spec=importlib.util.spec_from_file_location('sessions',root/'tools/six-five-check.py')
    suite=importlib.util.module_from_spec(spec);spec.loader.exec_module(suite)
    observations={}
    for arm in ['compact','large','ternary']:
        suite.H=runpy.run_path(str(root/'tools/six-check.py'),init_globals={'check_six_five_edition':arm})
        suite.MODEL=suite.LAB if arm=='compact' else suite.LAB/arm
        dest=a.out/arm
        dest.mkdir()
        with sync_playwright() as api:
            browser=api.chromium.launch(channel='chrome',headless=True)
            try:report=suite.browser_test(browser,'http://127.0.0.1:'+str(a.port),'desktop',dest,guided=True)
            finally:browser.close()
        suite.parity(report['rows'])
        observations[arm]=report
        print(arm,report['cold_ms'],report['quantiles'],flush=True)
        (a.out/'sequential.json').write_text(json.dumps(observations,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--port',type=int,default=4205)
    p.add_argument('--out',type=Path,required=True)
    main(p.parse_args())
