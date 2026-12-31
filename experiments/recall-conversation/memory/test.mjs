import assert from 'node:assert/strict';
import {createGrid} from './grid.mjs';

const equal=assert.deepEqual;
const fresh=createGrid(),g=createGrid();
equal(g.stats(),{width:16,size:256,capacity:64,known:0,readable:0,lost:0,copies:0,
  damaged:0,traces:0,sleeps:0,revision:0});
equal(g.cells(),Array(256).fill(0));
const roundTrip=grid=>{
  const copy=createGrid();
  copy.load(JSON.parse(JSON.stringify(grid.save())));
  equal(copy.save(),grid.save());
  return copy;
};
const first=g.teach('Café Azul','  Best   served  with ','cinnamon');
equal(first,{updated:false,copies:2,revision:1});
equal(g.read('CAFÉ azul','best served with'),'cinnamon');
equal(g.read('cafe azul','best served with'),null);
equal(g.read('café azul','served with'),null);
equal(g.entries(),[{subject:'Café Azul',relation:'Best served with',value:'cinnamon'}]);
g.teach('Café Azul','Best served with','ice');
g.teach('Café Azul','Best served with','almonds');
equal(g.keys(),[{subject:'Café Azul',relation:'Best served with'}]);
const pre=g.save();
assert.ok(!JSON.stringify(pre).includes('cinnamon'));
equal(g.sleep(),{before:2,after:4,repaired:0,reinforced:2,merged:2,replayed:1,lost:0});
assert.notDeepEqual(g.save().weights,pre.weights);
equal(g.stats().traces,0);
equal(g.locate('Café Azul','Best served with').length,4);
g.teach('東城','研究しているもの','星の動き');
g.teach('__proto__','toString','a literal value');
g.teach('a | b','c','first');
g.teach('a','b | c','second');
equal(g.read('a | b','c'),'first');
equal(g.read('a','b | c'),'second');
equal(g.read('__proto__','toString'),'a literal value');
equal(g.read('東城','研究しているもの'),'星の動き');
const snapshot=g.save();
const clone=roundTrip(g);
const mutate=g.save();
mutate.records[0][3]='mutated';
mutate.weights[0][0]=Infinity;
equal(g.save(),snapshot);
equal(g.damage(50,82793),clone.damage(50,82793));
equal(g.cells(),clone.cells());
equal(g.sleep(),clone.sleep());
equal(g.save(),clone.save());
g.load(snapshot);
for(const edit of [
  x=>x.records[0][2]++,
  x=>x.records.push(x.records[0]),
  x=>x.records.push([400,0,3,'old']),
  x=>x.records.find(r=>r[1]===0)[3]='stale',
  x=>x.labels[0][2]--,
  x=>x.weights[0][0]=NaN,
  x=>x.holes.push(x.records[0][0]),
  x=>x.pending.push(86),
  x=>x.mode='random'
]){
  const invalid=g.save();
  edit(invalid);
  assert.throws(()=>g.load(invalid));
  equal(g.save(),snapshot);
}
for(const bad of [null,'','  ','a\nb','a'.repeat(257)]){
  assert.throws(()=>g.teach('p','r',bad));
}
for(const bad of [NaN,'10',-1,100.01,Infinity])assert.throws(()=>g.damage(bad));
equal(g.save(),snapshot);
g.reset();
equal(g.save(),fresh.save());

// Capacity, independent keys and retention at the boundary.
const put=(i,v)=>g.teach('Person '+(i%8),'relation '+Math.floor(i/8),v);
for(let i=0;i<64;i++)put(i,'value '+i);
g.sleep();
equal(g.stats().copies,256);
const full=g.save();
assert.throws(()=>put(64,'one too many'));
equal(g.save(),full);
for(let i=0;i<64;i++){
  equal(g.read('Person '+(i%8),'relation '+Math.floor(i/8)),'value '+i);
}
g.damage(70,897610);
const damaged=roundTrip(g);
const lost=damaged.stats().lost;
assert.ok(lost>0&&lost<64);
const prior=damaged.entries();
const restored=damaged.sleep();
equal(damaged.entries(),prior);
equal(restored.repaired,4*(64-lost)-g.stats().copies);
equal(damaged.stats().damaged,0);
equal(damaged.stats().lost,lost);
for(let i=0;i<64;i++)put(i,'replacement '+i);
const beforeSleep=g.entries();
equal(beforeSleep.length,64);
g.sleep();
equal(g.entries(),beforeSleep);
equal(g.stats().copies,256);
const saved=roundTrip(g);
for(const {subject,relation,value} of beforeSleep){
  assert.ok(value.startsWith('replacement '));
  equal(saved.read(subject,relation),value);
}

// The replay queue is bounded and value-free. Wipe everything with a
// non-empty queue and make sure no amount of replay restores a payload.
for(let i=0;i<535;i++)put(0,'version '+i);
equal(g.stats().traces,512);
equal(g.damage(100,1),{erased:256,lost:64,readable:0});
assert.ok(!JSON.stringify(g.save()).includes('version '));
equal(g.entries(),[]);
equal(g.keys().length,64);
equal(g.probe('Person 0','relation 0'),{value:null,index:null,rank:null});
for(let i=0;i<3;i++){
  g.load(JSON.parse(JSON.stringify(g.save())));
  equal(g.sleep().lost,64);
  equal(g.entries(),[]);
}
put(0,'relearned');
g.sleep();
equal(g.entries(),[{subject:'Person 0',relation:'relation 0',value:'relearned'}]);
equal(g.stats().lost,63);
console.log('Grid checks passed. Corrections, arbitrary keys, seeded repair, snapshots, 64-key capacity and total erasure.');
