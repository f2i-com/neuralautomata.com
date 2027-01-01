"""Optional local single-example latency benchmark. Excludes loading and grid ticks."""
import json
import platform
import timeit
import numpy as np
from .detector import observable, predict, heuristic, OUT, VIEWS
from .pool import Network, read, MODES

def run():
    net=Network(1)
    models=json.loads((OUT/'models.json').read_text())
    before=np.zeros((8,28))
    before[:,12]=1
    after=np.zeros_like(before)
    after[:,27]=1
    x=.6*before+.4*after
    tasks={k:(lambda m=k:read(net,x,m)) for k in MODES}
    tasks['heuristic']=lambda:heuristic(observable(x,before),models['heuristic'])
    for k in VIEWS:
        args={'instant':(x,), 'past4':(x,before),'upstream':(x,before,after)}[k]
        tasks[k]=lambda v=k,a=args:predict(models[v]['state'],observable(*a))
    latency={}
    for k,fn in tasks.items():
        fn()
        latency[k]=round(float(np.median(timeit.repeat(fn,repeat=5,number=500)))*2000,2)
    result=dict(python=platform.python_version(),numpy=np.__version__,cpu=platform.processor(),
                median_microseconds=latency)
    (OUT/'cost.json').write_text(json.dumps(result,indent=2)+'\n')
    print(result)

if __name__=='__main__':run()
