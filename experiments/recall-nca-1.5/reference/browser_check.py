"""Optional parity check using the unmodified original 1.3 JavaScript export."""
from frozen import fixtures,np,ROOT
import argparse
import json
import subprocess
import hashlib


def compare(engine):
    meta=json.loads((ROOT/"provenance.json").read_text())
    if hashlib.sha256(engine.read_bytes()).hexdigest()!=meta["engine_sha256"]:
        raise ValueError("The 1.3 engine differs from the recorded reference.")
    checks=json.loads((ROOT/"checks.json").read_text())
    history,truth,orders=fixtures()
    facts=history.reshape(24,16,3)[:,:,[0,2]]
    facts[:,:,1]-=16
    regression=[[i,i%4] for i in range(16)]+[[0,0]]*31+[[0,2]]
    requests=[];expected=[]
    for family,model in [("primary","primary"),("retention","reset")]:
        with np.load(ROOT/f"{family}.npz") as archive:
            expected.extend(archive["baseline"].reshape(-1,4).tolist())
        requests.extend([events,who,6,"clear",model] for events in facts.tolist() for who in range(16))
        for mode,label in (("normal","intact"),("clear","reset")):
            requests.append([regression,0,64,mode,model])
            expected.append(checks[family]["correction_"+label])
    js="""
global.window=global;
require(process.argv[1]);
const q=JSON.parse(require('fs').readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(q.map(x=>Recall13.infer(...x).frames.at(-1).prob)));
"""
    actual=np.array(json.loads(subprocess.check_output(["node","-e",js,str(engine.resolve())],
                                                      input=json.dumps(requests).encode())))
    expected=np.array(expected)
    errors=int((actual.argmax(-1)!=expected.argmax(-1)).sum())
    ties=int(((actual==actual.max(-1,keepdims=True)).sum(-1)>1).sum())
    delta=float(np.abs(actual-expected).max())
    result=dict(histories=len(requests),max_error=delta,disagreements=errors,ties=ties)
    assert not errors and delta<1e-11
    (ROOT/"browser.json").write_text(json.dumps(result,indent=2)+"\n")
    print(result)


if __name__=="__main__":
    from pathlib import Path
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source",type=Path,nargs="?",default=ROOT.parents[1]/"recall-nca-1.3")
    compare(ap.parse_args().source/"viewer"/"engine.js")
