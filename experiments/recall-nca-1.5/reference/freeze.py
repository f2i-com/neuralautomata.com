"""Optional provenance check against the original 1.3 tree. No training."""
import hashlib
import json
from pathlib import Path
import argparse
import numpy as np
import torch

HERE = Path(__file__).resolve().parent
REVISION = "c57b73d8667ca2716343639fe08d0f161c1a8646"


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def freeze(root, write):
    js = root/"viewer"/"engine.js"
    export = json.loads(js.read_text(encoding="utf8").split("const {names,colours,models}=")[1].split(";")[0])
    provenance = dict(repository="https://github.com/f2i-com/neuralautomata.com",
                      revision=REVISION, engine_sha256=digest(js), names=export["names"],
                      colours=export["colours"], weights={})
    entries = {}
    for family in ("primary", "retention", "isolated"):
        for seed in range(1,6):
            path = root/"runs"/family/f"seed-{seed}.pt"
            state = torch.load(path, weights_only=True, map_location="cpu")
            key = f"{family}_{seed}"
            provenance["weights"][key] = digest(path)
            for tag,name in zip(("vocab","first","second","reader"),
                                ("vocab","controller.0.weight","controller.2.weight","readout.weight")):
                entry = state[name].numpy()
                if seed==1 and family!="isolated":
                    model = export["models"]["reset" if family=="retention" else "primary"]
                    np.testing.assert_array_equal(entry, model[tag])
                entries[key+"_"+tag] = entry
    if write:
        (HERE/"provenance.json").write_text(json.dumps(provenance, indent=2)+"\n", encoding="utf8")
        np.savez_compressed(HERE/"weights.npz",**entries)
    else:
        assert json.loads((HERE/"provenance.json").read_text())==provenance
        with np.load(HERE/"weights.npz") as archive:
            for key,x in entries.items():
                np.testing.assert_array_equal(archive[key],x)
    print("Verified both browser checkpoints and 15 frozen parameter sets")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source",type=Path,nargs="?",default=HERE.parents[1]/"recall-nca-1.3")
    ap.add_argument("--write",action="store_true",help="Replace the packaged freeze")
    args=ap.parse_args()
    freeze(args.source,args.write)
