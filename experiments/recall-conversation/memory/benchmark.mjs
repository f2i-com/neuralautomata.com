// Rebuild a paired assessment of routing, placement and survival in Node.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createGrid} from './grid.mjs';

const RUNS=64, modes=['learned','copies-only','frozen','random'];
const subjects=['Kaori','Ben','Nora','James','Alix','Ravi','Peter','Juno','Miri','Anya','Nila','Iris',
  'Elliot','Sam','Jess','Kiri','Tessa','Amari','Nana','Arlo','Omar','Zahra','Jan','Anaïs'];
const relations=['owns','works alongside','grew up in','met at','supports','belongs to','travels by',
  'studies','goes running with','was born in','records music with','is fond of','collects',
  'visited','speaks','has a pet named','lives at','specialises in','manages','volunteers for',
  'paints with','plays','sails on','commutes to'];
const fraction=(x,n)=>+(x/n).toFixed(5);
function world(i){
  // Park-Miller generator. Data order is independent of the grid RNG.
  let rng=509891+7919*i;
  function shuffle(a){
    const arr=a.slice();
    for(let t=arr.length-1;t>0;t--){
      rng=rng*16807%2147483647;
      const j=Math.floor((t+1)*rng/2147483647);
      [arr[t],arr[j]]=[arr[j],arr[t]];
    }
    return arr;
  }
  const names=shuffle(subjects).slice(0,8),keys=shuffle(relations).slice(0,6);
  const rows=shuffle(names.flatMap(s=>keys.map(r=>[s,r])));
  const edited=shuffle(rows.map((_,j)=>j)).slice(0,12);
  return {rows,edited,seed:438709+i*300007,damageSeed:9915401+i*235007};
}
function rank(grid,rows,expected){
  let probes=0,first=0;
  for(const [j,[s,r]] of rows.entries()){
    const p=grid.probe(s,r);
    assert.equal(p.value,expected[j]);
    assert.ok(p.rank>=1&&p.rank<=grid.stats().copies);
    first+=Number(p.rank===1);probes+=p.rank;
  }
  return {first,probes};
}
function adjacent(grid,rows){
  // One point per tile. Count each pair of distinct neighbouring tiles once.
  const points=rows.map(([s,r])=>{
    const i=grid.locate(s,r)[0];
    return [Math.floor(i/32),Math.floor(i%16/2)];
  });
  const delta=(a,b)=>Math.min(Math.abs(a-b),8-Math.abs(a-b));
  let related=0,edges=0;
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
    const a=points[i],b=points[j];
    if(Math.max(delta(a[0],b[0]),delta(a[1],b[1]))===1){
      edges++;
      related+=Number(rows[i][0]===rows[j][0]||rows[i][1]===rows[j][1]);
    }
  }
  return {related,edges};
}
function inspect(grid,rows,expected){
  const visible=grid.entries(),truth=new Map(rows.map(([s,r],j)=>[s+'|'+r,expected[j]]));
  for(const {subject,relation,value} of visible)assert.equal(value,truth.get(subject+'|'+relation));
  assert.equal(visible.length,grid.stats().readable);
  return visible.length;
}
function trial(i){
  const {rows,edited,seed,damageSeed}=world(i);
  const output={};
  let preSleep,consolidated;
  for(const mode of modes){
    const g=createGrid({mode,seed});
    const expected=rows.map((_,j)=>'start-'+j);
    for(const [j,[s,r]] of rows.entries())g.teach(s,r,expected[j]);
    const awake=rank(g,rows,expected),placement=adjacent(g,rows);
    for(const rev of ['middle','latest'])for(const j of edited){
      expected[j]=rev+'-'+j;
      g.teach(...rows[j],expected[j]);
    }
    const editedRank=rank(g,rows,expected);
    const before=g.save();
    const sleep=g.sleep();
    assert.equal(sleep.merged,24);
    assert.equal(sleep.before,96);assert.equal(sleep.after,192);
    assert.equal(g.stats().traces,0);
    const after=g.save();
    output[mode]={awake,edited:editedRank,slept:rank(g,rows,expected),placement};
    if(mode==='copies-only'){
      assert.deepEqual(before.records,preSleep.records);
      assert.deepEqual(before.weights,preSleep.weights);
      assert.deepEqual(after.records,consolidated.records);
      assert.deepEqual(after.weights,before.weights);
    }
    if(mode!=='learned')continue;
    preSleep=before;consolidated=after;
    assert.notDeepEqual(after.weights,before.weights);
    function reload(snapshot){
      const next=createGrid({seed});
      next.load(JSON.parse(JSON.stringify(snapshot)));
      return next;
    }
    output.retained=[];
    for(const percent of [10,30,50,70,90,100]){
      const results=[before,after].map(snapshot=>{
        const state=reload(snapshot);
        const {readable}=state.damage(percent,damageSeed);
        assert.equal(inspect(state,rows,expected),readable);
        const repair=state.sleep();
        // Consolidation cannot recover a lost last copy, even with pending edits.
        assert.equal(inspect(state,rows,expected),readable);
        assert.equal(repair.after,4*readable);
        return readable;
      });
      output.retained.push(results);
    }
    const first=reload(after);
    first.damage(50,damageSeed);
    const hits=first.stats().readable;
    const repaired=reload(first.save()),unrepaired=reload(first.save());
    const summary=repaired.sleep();
    assert.equal(repaired.stats().readable,hits);
    assert.equal(summary.repaired,4*hits-first.stats().copies);
    for(const g2 of [repaired,unrepaired])g2.damage(50,damageSeed+7597);
    const slept=inspect(repaired,rows,expected),idle=inspect(unrepaired,rows,expected);
    assert.ok(slept>=idle);
    output.double={hits,healed:summary.repaired,slept,idle};
  }
  return output;
}
const runs=Array.from({length:RUNS},(_,i)=>trial(i));
const sum=fn=>runs.reduce((a,r)=>a+fn(r),0);
const total=RUNS*48;
const routing={};
for(const mode of modes){
  const related=sum(r=>r[mode].placement.related);
  const edges=sum(r=>r[mode].placement.edges);
  routing[mode]={placement:{related,edges,rate:fraction(related,edges)}};
  for(const phase of ['awake','edited','slept']){
    const first=sum(r=>r[mode][phase].first),probes=sum(r=>r[mode][phase].probes);
    routing[mode][phase]={verified:total,first,rate:fraction(first,total),meanRank:fraction(probes,total)};
  }
}
const survival=[10,30,50,70,90,100].map((percent,i)=>({
  percent,two:sum(r=>r.retained[i][0]),four:sum(r=>r.retained[i][1])
}));
const twice={first:sum(r=>r.double.hits),repairedCells:sum(r=>r.double.healed),
  withSleep:sum(r=>r.double.slept),withoutSleep:sum(r=>r.double.idle)};
const result={worlds:RUNS,keys:total,routing,survival,twice,runs};
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync(file,'utf8')));
console.log(JSON.stringify({worlds:RUNS,keys:total,routing,survival,twice},null,2));
