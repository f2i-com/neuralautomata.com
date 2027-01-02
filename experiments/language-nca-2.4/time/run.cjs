'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const cases=require('./cases.cjs');
const local=f=>path.join(__dirname,f);
const read=f=>fs.readFileSync(local(f),'utf8').replace(/\r\n/g,'\n');
const sha=x=>createHash('sha256').update(x).digest('hex');
const serialize=x=>JSON.stringify(x,null,2)+'\n';
const modes=['reader','last','chronological','lastLabels','chronologicalLabels'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const years=text=>Number(text.match(/\b(?:19|20)\d\d\b/)?.[0])||null;

async function capture(docs){
  const dispatch=await require('../viewer/runtime.cjs').start();
  const runtime=Object.fromEntries(Object.keys(require.cache).filter(k=>path.dirname(k)===local('../viewer')).sort()
    .map(k=>[path.basename(k),sha(fs.readFileSync(k))]));
  assert(runtime['attribution.js'] && runtime['runtime.cjs']);
  const rows=[];
  for(const {text,turns} of docs){
    const {doc}=await dispatch({type:'read',text});
    const facts=doc.timeline.map(e=>{
      const sentence=e.source.sentence, wording=doc.sentences[sentence-1].text;
      return {kind:e.kind,status:e.status,subject:e.subject,value:e.value,sentence,
        year:years(wording),day:wording.match(/\b(today|yesterday)\b/i)?.[0]||null};
    });
    const answers=[];
    for(const {question} of turns){
      const {answer:a}=await dispatch({type:'ask',question});
      const ids=a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence);
      answers.push({action:a.action,values:a.values,sentences:[...new Set(ids)].sort((a,b)=>a-b)});
    }
    rows.push({facts,answers});
  }
  return {runtime,rows};
}

const admitted=f=>['live','move'].includes(f.kind)&&(!f.status||['historical','completed','current'].includes(f.status));
function baseline(facts,{subject,year},chrono){
  let eligible=facts.filter(f=>admitted(f)&&f.subject===subject);
  if(chrono){
    if(year)eligible=eligible.filter(f=>f.year!==null&&f.year<=year);
    // Relative days are ordered within the relative-only probes. They have no calendar year.
    const rank=f=>f.year??(f.day==='yesterday'?-1:0);
    eligible.sort((a,b)=>rank(a)-rank(b)||a.sentence-b.sentence);
  }
  const f=eligible.at(-1);
  return f?{action:'ANSWER',values:[f.value],sentences:[f.sentence]}:{action:'UNKNOWN',values:[],sentences:[]};
}
function measure(rows,m){
  const answered=rows.filter(r=>r[m].action==='ANSWER');
  const exact=rows.filter(r=>same(r.gold,r[m])).length;
  const correct=answered.filter(r=>same(r.gold,r[m])).length;
  return {turns:rows.length,exact,answered:answered.length,correctAnswers:correct,
    precision:answered.length?correct/answered.length:null,
    misses:rows.filter(r=>r.gold.action==='ANSWER'&&r[m].action!=='ANSWER').length};
}
function pairs(main,m,variant){
  const entries=main.filter(r=>r.variant==='base').map(a=>{
    const b=main.find(r=>r.group===a.group&&r.tag===a.tag&&r.variant===variant);
    assert(b && b.question===a.question);
    if(a.tag==='now')assert.equal(same(a.gold.values,b.gold.values),variant==='reverse');
    if(a.tag==='unrelated')assert.deepEqual(a.gold,b.gold);
    return {tag:a.tag,ok:same(a[m],a.gold)&&same(b[m],b.gold)};
  });
  const n=xs=>({bothExact:xs.filter(x=>x.ok).length,total:xs.length});
  return {all:n(entries),...Object.fromEntries(Object.entries(Object.groupBy(entries,e=>e.tag)).map(([key,g])=>[key,n(g)]))};
}
function analyze(docs,archive){
  assert.equal(docs.length,104);
  assert.equal(archive.rows.length,docs.length);
  const all=docs.flatMap(({group,variant,facts,turns},i)=>{
    const {facts:extracted,answers}=archive.rows[i];
    assert.equal(answers.length,4);
    for (const f of extracted) {
      assert.equal(f.year,years(facts[f.sentence-1].text));
      if(f.day)assert.equal(f.year,null);
    }
    return turns.map((t,j)=>{
      const row={group,variant,tag:t.tag,question:t.question,gold:t.gold,reader:answers[j]};
      for(const m of modes.slice(1))row[m]=baseline(m.endsWith('Labels')?facts:extracted,t,m.startsWith('chrono'));
      for(const m of modes)assert(row[m].sentences.every(s=>Number.isInteger(s)&&s>0&&s<=facts.length));
      return row;
    });
  });
  const core=all.filter(r=>r.variant!=='probe'),probes=all.filter(r=>r.variant==='probe');
  assert.equal(core.length,384);
  const metrics={};
  for(const m of modes){
    const slices=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r[key])).map(([k,g])=>[k,measure(g,m)]));
    metrics[m]={core:measure(core,m),probes:measure(probes,m),byQuestion:slices(core,'tag'),
      byVariant:slices(core,'variant'),byProbe:slices(probes,'group'),
      pairs:Object.fromEntries(['reverse','swap','plan'].map(v=>[v,pairs(core,m,v)]))};
  }
  const failures=all.filter(r=>!same(r.gold,r.reader));
  return {metrics,failures,sha256:{cases:sha(serialize(docs)),capture:sha(serialize(archive))}};
}

function report({metrics,failures}){
  const names=['2.4 frozen','Last mention','Chronological','Last on labels','Chronological on labels'];
  const lines=['# Dated residence changes','',
    'This synthetic diagnostic has 24 groups with four passages each. Every passage asks about the intervening year, the later move year, the current home and an unrelated person. Reversal preserves the three residences but changes citation positions. Swapping years changes which home is current. Replacing the second move with a plan leaves the first home in effect. Eight additional probes are scored separately.','',
    'A completed move establishes a home until the next supported change. A question about the move year requires clarification because the month is unknown. Conflicting homes require clarification unless corrected. Visits and plans do not change residence. Relative days can be compared to each other but have no assigned year. Missing history calls for UNKNOWN. Exactness requires the action, values and supporting sentence numbers. Clarification and unknown responses carry no citations.','',
    '| Method | Main exact /384 | Answers | Exact answer precision | Additional probes /32 | Probe precision |',
    '| --- | ---: | ---: | ---: | ---: | ---: |'];
  const precision=x=>x.correctAnswers+'/'+x.answered+' ('+(100*x.precision).toFixed(1)+'%)';
  modes.forEach((m,i)=>{
    const {core:c,probes:p}=metrics[m];
    lines.push('| '+[names[i],c.exact,c.answered,precision(c),p.exact,precision(p)].join(' | ')+' |');
  });
  lines.push('','Precision divides fully correct answers by all ANSWER responses. The first two baselines receive the same extracted timeline events and source years as the frozen reader. They use the requested person and time directly, removing question parsing. Both keep asserted moves and home statements. Last mention ignores time. Chronological takes the latest eligible date at or before the query and breaks ties by mention order. Neither implements transition clarification. The final two rows repeat those rules on generator-labelled facts to isolate extraction effects.','',
    'The 69 extra exact turns over chronological sorting all come from transition-year clarification. Both methods returned the same 299 correct answers on the main set. The current-home pairs below show that sorting was enough to recover the same dated changes in these examples.','',
    '## Matched pairs','',
    'Both sides of each pair must be exact, including the citation after any reordering. Each variant is compared with the original on 96 turns, of which 24 ask for the current home.','',
    '| Method | Reverse /96 | Swap dates /96 | Plan /96 | Reverse now /24 | Swap now /24 | Plan now /24 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  modes.forEach((m,i)=>{
    const p=Object.values(metrics[m].pairs);
    lines.push('| '+[names[i],...p.map(x=>x.all.bothExact),...p.map(x=>x.now.bothExact)].join(' | ')+' |');
  });
  lines.push('','## Reader failures','',
    'The main-set failures involve the name Will. The relative-day reversal also tests whether document order overrides the meaning of today and yesterday. The repeated variants share names and events, so their errors are correlated.','',
    '| Group | Variant | Question | Expected | Returned |','| --- | --- | --- | --- | --- |');
  const fmt=a=>a.action==='ANSWER'?a.values.join(', ')+' (sentence '+a.sentences.join(', ')+')':a.action;
  for(const r of failures)lines.push('| '+[r.group,r.variant,r.question,fmt(r.gold),fmt(r.reader)].join(' | ')+' |');
  lines.push('','## Reproduce','',
    'Run `node run.cjs` for the portable check. It regenerates the questions and annotations, verifies the stored predictions and extracted facts against their recorded hash, and recomputes the baselines, metrics and report. Run `node run.cjs --replay` to repeat inference with the frozen sibling viewer and compare its source hashes and outputs. Use `node cases.cjs` to print the full question set. Only `node run.cjs --save` replaces the archive.','');
  return lines.join('\n');
}
async function main(){
  const flag=process.argv[2];
  assert([undefined,'--replay','--save'].includes(flag));
  const docs=cases();
  const archive=flag?await capture(docs):JSON.parse(read('capture.json'));
  const result=analyze(docs,archive);
  const files={'capture.json':serialize(archive),'metrics.json':serialize(result),'README.md':report(result)};
  for(const [name,data] of Object.entries(files)){
    if(flag==='--save')fs.writeFileSync(local(name),data);
    else assert.equal(sha(read(name)),sha(data),'Mismatch in '+name);
  }
  console.log(flag==='--save'?'Recorded':'Verified',docs.length,'passages;',result.failures.length,'reader errors');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
