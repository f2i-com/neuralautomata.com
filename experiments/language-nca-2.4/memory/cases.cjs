'use strict';
// The generator and gold construction have no reader or checkpoint dependencies.
const assert = require('node:assert/strict');
const N = 48, SEED = 240302;
const people = ('Ava Ben Carl Dana Eva Finn Gina Hugo Iris Jack Kara Leon Maya Neil Opal Paul '+
  'Quinn Ross Sage Thea Uma Vince Will Xena Yara Zach Ada Beth Cody Drew Ella Felix '+
  'Grace Hana Ian Jean Kit Luca Mona Noah Owen Pete Rosa Sean Tina Vera Wendy Zane').split(' ');
const places = 'Perth Hobart Rome Denver Oslo Lima Bern Paris Tokyo London Berlin Cairo Miami Delhi Prague Seoul'.split(' ');
const terminal = ['trusts','works_in','visited','lives_in'];

function generator(seed) {
  // One independent pseudorandom stream per (hop count, replicate).
  let s = seed >>> 0;
  return n => {
    s = (Math.imul(s,1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}
function permute(a, draw) {
  a = a.slice();
  for (let i = a.length - 1; i; i--) {
    let j = draw(i+1);
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

function family(hops, rep) {
  const draw = generator(SEED + 173 * rep + 104729 * hops);
  const names = permute(people, draw), towns = permute(places, draw);
  const ids = permute(Array.from({length:32}, (_,i) => i+1), draw);
  const relations = Array(hops).fill('trusts');
  relations[hops-1] = terminal[rep % terminal.length];
  const plan = {subject:names[0], relations};
  const rows = [], used = new Set();
  function add(s,r,v) {
    assert(!used.has(s+'/'+r) && s !== v);
    used.add(s+'/'+r);
    const fact = {id:ids[rows.length],subjectName:s,relation:r,value:v,status:'asserted'};
    rows.push(fact);
    return fact;
  }
  // Parallel tracks, with known true path by construction. No graph traversal for gold.
  const paths = [0,1].map(t => relations.map((r,k) =>
    add(names[2*k+t],r,r==='trusts'?names[2*k+2+t]:towns[t])));
  const extra = [];
  while (rows.length < 32) {
    const s = names[draw(24)], r = terminal[draw(terminal.length)];
    if (used.has(s+'/'+r)) continue;
    const v = r==='trusts'?names[24+draw(24)]:towns[2+draw(towns.length-2)];
    extra.push(add(s,r,v));
  }
  const facts = permute(rows,draw), group = 'h'+hops+'r'+String(rep).padStart(2,'0');
  const examples = [];
  function push(kind, data, gold, step=null) {
    const expected = {answer:gold.length?gold.at(-1).value:null, ids:gold.map(f=>f.id)};
    examples.push({group,kind,step,plan,facts:data,expected});
  }
  push('base',facts,paths[0]);
  push('shuffle',permute(facts,draw),paths[0]);
  const distractor = extra[draw(extra.length)];
  const replacements = distractor.relation==='trusts'?names.slice(24):towns.slice(2);
  const value = replacements.find(v=>v!==distractor.value);
  push('distractor',facts.map(f=>f===distractor?{...f,value}:f),paths[0]);
  // A subject exchange preserves both key sets and leaves one valid alternate chain.
  const k = (Math.floor(rep/4)+rep%4) % hops;
  const [left,right] = paths.map(p=>p[k]);
  push('swap',facts.map(f=>f===left?{...f,subjectName:right.subjectName}:
        f===right?{...f,subjectName:left.subjectName}:f),
       [...paths[0].slice(0,k),...paths[1].slice(k)],k+1);
  for (let i=0;i<hops;i++) {
    push('mask',facts.filter(f=>f.id!==paths[0][i].id),[],i+1);
  }
  return examples;
}

function *cases() {
  for (let h=1;h<=4;h++) for (let r=0;r<N;r++) yield* family(h,r);
}
module.exports = {cases,N,SEED};
if (require.main === module) for (const x of cases()) console.log(JSON.stringify(x));
