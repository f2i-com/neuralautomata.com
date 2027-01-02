'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {cases} = require('./cases.cjs');

const ticks = [0,1,2,4,8];
const args = process.argv.slice(2);
const save = args.includes('--save');
const root = path.resolve(args.find(a=>a!=='--save') || path.join(__dirname,'../../language-nca-2.2/viewer'));
const files = ['net.js','logic.js','model.bin','kernels.wasm'];
const asset = filename => path.join(root,filename);
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const buffer = filename => Uint8Array.from(fs.readFileSync(asset(filename))).buffer;
const key = (subject,relation) => subject + '/' + relation;

// A completed proof is the full ordered sequence of returned fact IDs. On a miss
// discard the incomplete prefix. The next query uses the previous selection only.
function follow(plan, fetch, limit = Infinity) {
  let subject = plan.subject;
  const proof = [];
  for (const relation of plan.relations) {
    if (proof.length === limit) return [];
    const row = fetch(subject,relation);
    if (!row) return [];
    assert.equal(row.subjectName,subject);
    assert.equal(row.relation,relation);
    subject = row.value;
    proof.push(row.id);
  }
  return proof;
}

function exact(facts,plan) {
  const table = new Map(facts.map(f=>[key(f.subjectName,f.relation),f]));
  assert.equal(table.size,facts.length);
  const fetch = (s,r) => table.get(key(s,r));
  return {graph:follow(plan,fetch),plain:follow(plan,fetch,1)};
}

function cellular(facts,plan,net,t,width) {
  // A new document identity per intervention and reader prevents cache leaks.
  // Within a single chain the frozen encoded snapshot can be reused.
  const doc = {facts};
  return follow(plan,(subject,relation)=>{
    const g = Logic20.grid(net,doc,{subject,relation},t);
    assert.equal(g.overflow,0);
    assert(g.scores.every(Number.isFinite));
    const order = g.scores.map((_,i)=>i);
    order.sort((i,j)=>g.scores[j]-g.scores[i] || i-j);
    for (const pos of order.slice(0,width)) {
      const row = facts[pos];
      assert.equal(row.id,g.ids[pos]);
      if (row.subjectName===subject && row.relation===relation) return row;
    }
    return null;
  });
}

async function main() {
  const hashes = Object.fromEntries(files.map(f=>[f,sha(asset(f))]));
  if (!save) assert.deepEqual(hashes,require('./checkpoint.json'),'Viewer bytes differ from the archived experiment');
  require(asset('net.js'));
  require(asset('logic.js'));
  const net = await ReadingNet.load(buffer('model.bin'),buffer('kernels.wasm'));
  // Same writes, reads, weights and residual updates, but ablate neighbour messages.
  const self = {cfg:net.cfg,cell(x,mode,width) {
    if (mode === 'update') {
      assert.equal(width,128);
      x = x.slice();
      x.fill(0,64);
    }
    return net.cell(x,mode,width);
  }};
  const logs = [];
  for (const {group,kind,step,facts,plan} of cases()) {
    assert(facts.every(f=>net.cfg.rel.includes(f.relation)));
    const reads = {};
    for (const t of ticks) {
      for (const [prefix,n] of [['',net],['self_',self]]) {
        if (t===0 && prefix) continue;
        reads[prefix+'grid'+t] = cellular(facts,plan,n,t,1);
        reads[prefix+'hybrid'+t] = cellular(facts,plan,n,t,4);
      }
    }
    Object.assign(reads,exact(facts,plan));
    logs.push(JSON.stringify({group,kind,step,reads}));
  }
  const logFile = path.join(__dirname,'trials.jsonl');
  if (save) {
    fs.writeFileSync(logFile,logs.join('\n')+'\n');
    fs.writeFileSync(path.join(__dirname,'checkpoint.json'),JSON.stringify(hashes,null,2)+'\n');
    console.log(logs.length+' comparisons saved');
  } else {
    const saved = fs.readFileSync(logFile,'utf8').trimEnd().split(/\r?\n/);
    assert.equal(logs.length,saved.length);
    logs.forEach((line,i)=>assert.equal(line,saved[i], 'different result at record '+(i+1)));
    console.log(logs.length+' comparisons reproduced');
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
