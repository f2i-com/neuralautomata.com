// Node only. All labels are fictitious. Keep timing out of the replay CSV.
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {create} from './association.mjs';
import {random,shuffle,graph,bind,record,spread,rank} from './association-graph.mjs';

const ids=[0,1,2,3,4,5,6,7],runs=128,future=16;
const methods=['direct','two_hops','three_hops','popularity','shuffled_two'];
const degree=pairs=>ids.map(i=>pairs.filter(pair=>pair.includes(i)).length);
const key=([a,b])=>8*Math.min(a,b)+Math.max(a,b);

function stream(seed,grouped){
  // Separate streams keep future contacts independent of training length,
  // edge swaps and evaluated algorithms. One person stays completely isolated.
  const split=n=>random((Math.imul(seed,2654435761)^Math.imul(n,2246822519))>>>0);
  const people=shuffle(ids,split(1)),pairs=[];
  for(let i=0;i<7;i++)for(let j=0;j<i;j++){
    const weight=!grouped?1:i===6?4:Math.floor(i/3)===Math.floor(j/3)?6:1;
    pairs.push({pair:[people[i],people[j]],weight});
  }
  function draw(rng){
    let n=rng()*pairs.reduce((a,b)=>a+b.weight,0);
    for(const p of pairs)if((n-=p.weight)<0)return p.pair;
    throw Error('Bad sample');
  }
  const train=split(2),test=split(3),seen=new Map();
  while(seen.size<8){
    const pair=draw(train);
    seen.set(key(pair),pair);
  }
  return {train:[...seen.values()],held:Array.from({length:future},()=>draw(test)),
    isolated:people[7],hub:grouped?people[6]:-1,swap:split(4)};
}

// A simple undirected double-edge switch. Four different endpoints are
// required and every accepted switch must leave a simple graph.
function rewire(pairs,rng){
  const out=pairs.map(pair=>pair.slice()),links=new Set(out.map(key));
  for(let t=0;t<128;t++){
    const i=Math.floor(rng()*out.length),j=Math.floor(rng()*out.length);
    const [a,b]=out[i],[c,d]=rng()<.5?out[j]:[out[j][1],out[j][0]];
    if(new Set([a,b,c,d]).size!==4)continue;
    const first=[a,c],second=[b,d];
    if(links.has(key(first))||links.has(key(second)))continue;
    links.delete(key(out[i]));links.delete(key(out[j]));
    links.add(key(first));links.add(key(second));
    out[i]=first;out[j]=second;
  }
  assert.deepEqual(degree(out),degree(pairs));
  assert.equal(links.size,out.length);
  return out;
}
function learn(pairs){
  const g=graph();
  for(const id of ids)bind(g,id,id);
  for(const pair of pairs)record(g,pair);
  return g;
}
function simulate(){
  const results=[];
  for(const grouped of [true,false]){
    const totals=methods.map(()=>({hit:0,reciprocal:0,hub:0,hubHit:0,isolatedCue:0,isolatedTarget:0,
      unseen:0,unseenHit:0,choices:0}));
    for(let seed=1;seed<=runs;seed++){
      const s=stream(seed,grouped),g=learn(s.train),control=learn(rewire(s.train,s.swap));
      const popular=degree(s.train);
      for(const [m,sum] of totals.entries()){
        const list=ids.map(i=>rank(m===3?popular:spread(m===4?control:g,i,m===4?2:m+1,.35),i));
        sum.isolatedCue+=Number(list[s.isolated].length>0);
        for(const [a,b] of s.held)for(const [cue,target] of [[a,b],[b,a]]){
          const found=list[cue].indexOf(target)+1;
          sum.choices+=list[cue].length;
          sum.isolatedTarget+=Number(list[cue].includes(s.isolated));
          sum.hit+=Number(found>0);
          sum.reciprocal+=found?1/found:0;
          if(!g.weights[8*cue+target]){
            sum.unseen++;sum.unseenHit+=Number(found>0);
          }
          if(target===s.hub){
            sum.hub++;sum.hubHit+=Number(found>0);
          }
        }
      }
    }
    const n=2*runs*future;
    for(const [m,t] of totals.entries()){
      results.push({scenario:grouped?'groups_hub':'uniform',method:methods[m],worlds:runs,queries:n,hits:t.hit,
        top3:(t.hit/n).toFixed(6),mrr3:(t.reciprocal/n).toFixed(6),mean_suggestions:(t.choices/n).toFixed(6),
        unseen:t.unseen,unseen_hits:t.unseenHit,hub_targets:t.hub,hub_hits:t.hubHit,
        isolated_cue_false:t.isolatedCue,isolated_target_false:t.isolatedTarget,graph_bytes:graph().bytes});
    }
  }
  return results;
}

async function neuralChecks(){
  const lab=await create();
  let answers=0,elapsed=0;
  try{
    for(const preset of ['chain','cycle','hub'])for(const seed of [1,33,91,157]){
      await lab.reset({seed,preset});
      const baseline=[];
      for(const cue of ids){
        await lab.act('set',{cue,hops:1});
        const direct=(await lab.view()).direct;
        assert.equal(direct.id,cue);
        assert.notEqual(direct.word,'Unavailable');
        baseline.push(direct.word);
      }
      assert.equal(new Set(baseline).size,8);
      for(const cue of ids){
        await lab.act('set',{cue,hops:2});
        const start=performance.now();
        const before=await lab.view();
        elapsed+=performance.now()-start;
        for(const item of before.suggestions)assert.equal(item.word,baseline[item.id]);
        await lab.act('inspect',{inspect:before.suggestions[0]?.id??(cue+1)%8});
        const after=await lab.view();
        assert.equal(after.direct.word,baseline[cue]);
        assert.equal(after.inspected.word,baseline[after.inspected.id]);
        assert.deepEqual(before.direct,after.direct);
        assert.deepEqual(before.edges,after.edges);
        answers++;
      }
    }
  }finally{lab.dispose()}
  console.log(answers+' direct answers unchanged after inspection. Mean portable view time '+(elapsed/answers).toFixed(2)+' ms.');
}

// Keep the number of suggestions identical for each question. Give the
// one-hop baseline the most popular remaining people until it catches up.
function equalBudget(){
  const results=[];
  for(const grouped of [true,false]){
    const gains=[],rng=random(713309);
    let twoHits=0,filledHits=0;
    for(let seed=1;seed<=runs;seed++){
      const s=stream(seed,grouped),g=learn(s.train),popular=degree(s.train);
      const byDegree=ids.slice().sort((i,j)=>popular[j]-popular[i]||i-j);
      const choices=ids.map(cue=>{
        const two=rank(spread(g,cue,2),cue),one=rank(spread(g,cue,1),cue);
        const filled=[...new Set([...one,...byDegree.filter(i=>i!==cue)])].slice(0,two.length);
        assert.equal(two.length,filled.length);
        return {two,filled};
      });
      let difference=0;
      for(const [a,b] of s.held)for(const [cue,target] of [[a,b],[b,a]]){
        const {two,filled}=choices[cue];
        const hit=+two.includes(target),match=+filled.includes(target);
        twoHits+=hit;filledHits+=match;difference+=hit-match;
      }
      gains.push(difference);
    }
    // The same network generates both directions of every future pair.
    // Keep those questions together by resampling complete worlds.
    const n=2*runs*future;
    const samples=Array.from({length:5000},()=>{
      let sum=0;
      for(let i=0;i<runs;i++)sum+=gains[Math.floor(rng()*runs)];
      return sum/n;
    }).sort((a,b)=>a-b);
    results.push({scenario:grouped?'groups_hub':'uniform',worlds:runs,queries:n,two_hits:twoHits,
      filled_hits:filledHits,gain:((twoHits-filledHits)/n).toFixed(6),
      lower95:samples[125].toFixed(6),upper95:samples[4874].toFixed(6)});
  }
  return results;
}

function check(rows,path){
  const headers=Object.keys(rows[0]);
  const csv=[headers,...rows.map(o=>Object.values(o))].map(row=>row.join(',')).join('\n')+'\n';
  const file=new URL(path,import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(file,csv);
  else assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),csv);
}
check(simulate(),'association.csv');
check(equalBudget(),'association-budget.csv');
console.log('Association reproduced 10 ranking conditions and both matched-budget comparisons.');
await neuralChecks();
