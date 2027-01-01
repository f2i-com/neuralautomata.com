
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {dataHash,digest,read,lines,json,jsonl,write} from '../../eval/io.mjs';

const [path,baseline]=process.argv.slice(2);
const to=(...args)=>resolve(path,...args),study=read(to('study.json')),result=read(to('complete.json'));
assert.equal(result.split,'full');
assert.equal(study.manifests.v66.sha256,digest(to('reserved.jsonl')));
const names=Object.keys(study.models);
const report={records:result.totals.records,matched:{},feedback:{},primary:{},blind:result.blindRows};
assert.equal(report.records,names.length*6952);
assert.equal(report.blind,names.length*432);
for(const file of ['blind.jsonl','private-key.jsonl']){
 const items=lines(to(file));
 assert.equal(items.length,report.blind);
 for(const [i,row] of items.entries()){
   assert.equal(i,row.id);
   if(file==='blind.jsonl'){assert(!('tag' in row));assert.equal(row.appropriate,null)}
 }
}
// Compare against the original 6.5 records when available. 6.5 scaled
// studies used Compact's history. Compare these with matched, never live.
if(baseline){
 let n=0;
 for(const [arm,dir,prior] of [['compact','guarded','v65'],['q4','scale','q4'],['ternary','qat','qat']]){
   const totals=report.matched[arm]={};
   for(const family of ['legacy','routed','fresh','reserved','live']){
     const old=lines(resolve(baseline,dir,family,(family==='legacy'?'':'v65-')+prior+'.jsonl'));
     const rows=lines(to(family==='live'?'matched':family,arm+'.jsonl'));
     const index=new Map(rows.map(r=>[r.key,r]));
     const same=r=>dataHash([r.ids,r.supplied,r.evidence,r.raw.text,r.raw.tokens,r.raw.status,r.checked,r.display,r.verified]);
     for(const row of old){
       assert(index.has(row.key),row.key);
       assert.equal(same(row),same(index.get(row.key)),arm+' '+family+' '+row.key);
     }
     n+=totals[family]=old.length;
   }
 }
 assert.equal(n,13428);
 report.historicalRecords=n;
}

const sessions=read(to('live','cases.json'));
assert.equal(sessions.length,88);
const pairs=[];
for(const name of names){
 const actual=lines(to('live',name+'.jsonl')),shared=lines(to('matched',name+'.jsonl'));
 const index=new Map(actual.map(r=>[r.key,r]));
 for(const chat of sessions){
   const history=structuredClone(chat.history);
   for(const [j,t] of chat.turns.entries()){
     const row=index.get(chat.group+'-'+j);
     assert.equal(row.question,t.question);
     assert.deepEqual(row.supplied,history);
     history.push([t.question,row.display]);
   }
 }
 const changes=report.feedback[name]={};
 for(const [k,field] of [['history','supplied'],['input','ids'],['reply','display']]){
   changes[k]=shared.filter(r=>dataHash(r[field])!==dataHash(index.get(r.key)[field])).length;
   if(name==='compact')assert.equal(changes[k],0);
 }
 const rows=lines(to('legacy',name+'.jsonl')).filter(r=>r.family==='D');
 const table=report.primary[name]={};
 for(const [kind,items] of Object.entries(Object.groupBy(rows,r=>r.kind))){
   const byKind=table[kind]={draft:0,checked:0,pairs:0};
   for(const [key,w] of Object.entries(Object.groupBy(items,r=>r.group))){
     assert.equal(w.length,2);
     const draft=w.every(r=>r.grade.raw),checked=w.every(r=>r.grade.shown);
     byKind.draft+=+draft;
     byKind.checked+=+checked;
     byKind.pairs++;
     pairs.push({name,kind,key,draft,checked});
   }
 }
 assert.deepEqual(Object.values(table).reduce((t,s)=>[t[0]+s.draft,t[1]+s.checked,t[2]+s.pairs],[0,0,0]),result.scores.legacy[name].D);
}
jsonl(to('legacy-pairs.jsonl'),pairs);
json(to('audit.json'),report);
const columns=['compact','q4','ternary','static','ptq','candidate'].filter(n=>names.includes(n));
const rows=[
  '| Suite | Task | Count | '+columns.join(' | ')+' |',
  '|---|---|---:|'+columns.map(()=> '---:|').join('')
];
for(const [folder,scores] of Object.entries(result.scores)){
 for(const [task,[,,n]] of Object.entries(scores.compact)){
   if(task==='context')continue;
   const unit=['live','matched'].includes(folder)?'turns':'pairs';
   rows.push('| '+[folder,task,n+' '+unit,...columns.map(k=>{
     const [draft,checked,total]=scores[k][task];
     assert.equal(total,n);
     return draft+' / '+(folder==='legacy'&&task==='A'?'–':checked);
   })].join(' | ')+' |');
 }
}
write(to('tables.md'),'Each cell gives draft / checked successes. Mode A has no checker.\n\n'+rows.join('\n')+'\n');
console.log(JSON.stringify(report));
