"""Usage from replay directory: python try.py Will red Bill blue Will"""
import trial as t
from trial import np,json,Path,sys
if len(sys.argv)!=6:sys.exit('python try.py Will red Bill blue Will')
a,c,b,d,q=sys.argv[1:]
if a==b or q not in (a,b):sys.exit("Choose two different names and ask for one of them.")
A,B,Q=map(t.names.index,[a,b,q]);C,D=map(t.colors.index,[c,d])
X=np.array([[A,10,C+6,B,10,D+6,Q,10]+[-1]*7+[C if Q==A else D]])
print(f'{a} likes {c}. {b} likes {d}. {q} likes ...', 'held out' if (A+B+C+D)%4==0 else 'training example')
for K,H in [(1,22),(3,12)]:
 for seed in range(1,11):
    model=json.loads(Path(f'r{K}h{H}s{seed}.json').read_text())
    W,O=[np.asarray(model[k],dtype='f') for k in ['W','O']]
    p=t.run([W,O],X,K)[0]
    print(f'{K} rule(s) seed {seed:2d}  {t.colors[p.argmax()]:6s}  '+ ' '.join(f'{k} {v:.2f}' for k,v in zip(t.colors,p)))
