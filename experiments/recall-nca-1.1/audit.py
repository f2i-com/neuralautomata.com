"""CPU checks of all saved test counts, gradients and message flow."""
import csv
import itertools
import json
import statistics
import torch
from corner import Corner, cases, metrics
from trial import ROOT, VARIANTS, load_model, reset_fast

RUNS = ROOT/"runs"


def gradient(model, x, y):
    idx = x[:,2]!=x[:,5]
    cache = []
    hook = model.embedding.register_forward_hook(lambda module, args, out: cache.append(out))
    try:
        logits = model(x[idx])
        targets = y[idx].view(-1,2).repeat_interleave(2,0)
        left, right = logits.gather(1,targets).unbind(-1)
        return [float(g.norm(dim=1).mean()) for g in torch.autograd.grad((left-right).sum(),cache)]
    finally:
        hook.remove()


@torch.no_grad()
def audit(model, report):
    opts = report["options"]
    x, y = cases(True, opts["split"])
    kw = dict(no_state_links=opts.get("relay_only",False))
    def measure(**extra):
        out = model(x,gap=opts["gap"],**kw,**extra)
        assert torch.isfinite(out).all()
        return metrics(out,x,y)
    score = measure()
    ref = report["scores"]["test"]
    assert score["correct"]==ref["correct"] and score["pairs"]==ref["pairs"]
    # Cutting links or arriving before the six-hop query must prohibit
    # *any* bet that distinguishes questions about the same facts.
    old = model.links
    wall = old.clone()
    for row in range(4):
        wall[4*row+2,4*row+1] = 0
    # Compare the same row in two executions. Float32 SIMD kernels can
    # otherwise round identical rows slightly differently across a batch.
    out = model(x[::2],gap=opts["gap"],links=wall,**kw)
    alternate = model(x[1::2],gap=opts["gap"],links=wall,**kw)
    torch.testing.assert_close(out,alternate,atol=0,rtol=0)
    blocked = metrics(out.repeat_interleave(2,0),x,y)
    if not model.cfg.split_sources:
        assert blocked["accuracy"]==.25
    for k in ("cut","short"):
        assert report["scores"][k]["query_tv"]==0
    assert report["scores"]["cut"]["accuracy"]==.25
    # Complete board disconnection must remove every input-related change.
    zeroed = model(x[:12],gap=opts["gap"],cut=True)
    different = model(x[-12:],gap=opts["gap"],cut=True)
    torch.testing.assert_close(zeroed,different,rtol=0,atol=0)
    return blocked["accuracy"]


@torch.no_grad()
def carry(model):
    # After six words and six idle ticks the last fact can have reached the
    # far corner. Remove ALL processing and outgoing edge state before asking.
    x,y = cases(True)
    state = model.initial(len(x))
    for token in [*x[:,:6].T]+[None]*6:
        state,_ = model.step(state,token)
    h,m,s = reset_fast(state)
    def test(mem):
        st = h,mem,s
        for token in [*x[:,6:].T]+[None]*7:
            st,_ = model.step(st,token)
        return metrics(model.read(st),x,y)
    intact = test(m)
    reader = torch.zeros_like(m)
    reader[:,-1] = m[:,-1]
    perm = torch.randperm(len(y)//2,generator=torch.Generator().manual_seed(114))
    shuffled = m.view(-1,2,*m.shape[1:])[perm].flatten(0,1)
    return {k:v["accuracy"] for k,v in {
        "all":intact, "reader_only":test(reader), "except_reader":test(m-reader),
        "permuted_contexts":test(shuffled), "erased":test(torch.zeros_like(m))}.items()}


def contrasts(rows):
    scores = {name:{r["seed"]:r["accuracy"] for r in rows if r["family"]=="immediate" and r["model"]==name}
              for name in VARIANTS}
    output = {}
    for a,b in [("dual1","single"),("dual","multi"),("multi","single"),("dual","dual1")]:
        assert sorted(scores[a])==sorted(scores[b])==list(range(1,11))
        d = [scores[a][i]-scores[b][i] for i in range(1,11)]
        # Two-sided descriptive sign-flip test. Same ten minibatch streams.
        exceed = sum(abs(sum(s*x for s,x in zip(pattern,d))) >= abs(sum(d))-1e-9
                     for pattern in itertools.product((-1,1),repeat=len(d)))
        output[a+" minus "+b] = dict(delta=statistics.mean(d),wins=sum(x>0 for x in d),
            ties=d.count(0.),two_sided_sign_flip=exceed/2**len(d),differences=d)
    return output


def main():
    torch.set_num_threads(2)
    rows, probes, gradients = [],{},{}
    for path in sorted(RUNS.glob("*/*.json")):
        group = path.parent.name
        ident,seed = path.stem.split("-")
        seed = int(seed)
        model, rec = load_model(group,ident,seed)
        barrier = audit(model,rec)
        scores = rec["scores"]
        family = {"matched":"immediate","confirm":"immediate",
                  "retention_confirm":"gradual_reset"}.get(group,group)
        if family in ("immediate","directional","fixed") and seed<=3 and ident=="dual":
            torch.manual_seed(seed)
            gradients[f"{group}-{seed}"] = dict(initial=gradient(Corner(model.cfg),*cases(True)),
                                                 trained=gradient(model,*cases(True)))
        if family in ("immediate","delay","gradual","interruption","gradual_reset") and model.cfg.dual:
            probe = carry(model)
            assert abs(probe["all"]-scores["clear6"]["accuracy"])<1e-6 and probe["erased"]==.25
            probes[f"{family}-{ident}-{seed}"] = probe
        results = dict(family=family,model=ident,seed=seed,params=rec['params'],updates=rec["options"]["updates"],
                       seconds=rec["seconds"], peak_bytes=rec["peak_allocated"],
                       train=scores["train"]["accuracy"],barrier=barrier,**scores["test"])
        for key in ["cut","no_signal","only_signal","uniform","no_memory","short","gap0","gap6",
                    "gap12","gap24","clear6","clear12","clear24"]:
            if key in scores:
                results[key] = scores[key]["accuracy"]
        results["clear6_paired"] = scores["clear6"]["paired"]
        results["clear6_all_four"] = scores["clear6"]["all_four"]
        rows.append(results)
    summary = []
    for family,model in sorted(set((r["family"],r["model"]) for r in rows)):
        subset = sorted((r for r in rows if (r["family"],r["model"])==(family,model)),key=lambda r:r["seed"])
        fields = [k for k in subset[0] if k not in ("family","model","seed")]
        row = dict(family=family,model=model,seeds=len(subset),
                   **{k:statistics.mean(rec[k] for rec in subset) for k in fields
                      if all(rec.get(k) is not None for rec in subset)})
        if len(subset)>1:
            row["accuracy_sd"] = statistics.stdev(rec["accuracy"] for rec in subset)
        summary.append(row)
    for name, data in (("seeds",rows),("summary",summary)):
        with (ROOT/(name+".csv")).open("w",newline="") as f:
            writer = csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in data for k in r)))
            writer.writeheader()
            writer.writerows(data)
    (ROOT/"interventions.json").write_text(json.dumps(dict(contrasts=contrasts(rows),
         gradient=gradients,slow_state=probes),indent=2)+"\n")
    print("Verified",len(rows),"checkpoints and",len(probes),"slow-state interventions.")


if __name__ == "__main__":
    main()
