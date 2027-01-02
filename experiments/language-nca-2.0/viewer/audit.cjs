/* Development and sealed-test diagnostics for the application rules.
   Run only after the chosen model and evaluation contract have been fixed. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const R=require('./reader.js');
const root=path.resolve(__dirname,'..');
const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const systems=['full','split','gold','manualBoundaries','plain','noHistory','lastTurn',
  'firstMention','lastMention','keyword','questionOnly','shuffled'];
const tag=(f,span=false)=>JSON.stringify([f.subjectName,f.relation,String(f.value),f.status,
  ...(span?[f.source.span,f.subjectSpan,f.objectSpan]:[])]);
const keys=(fs,mode)=>fs.map(f=>tag(f,mode)).sort().join('\n');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function keyword(text) {
  const m=text.match(/\b(work|live|visit|trust|cat|old|before|when|why|colou?r|home|job)\b/iu);
  return ({work:'works_in',job:'works_in',visit:'visited',trust:'trusts',cat:'owns',old:'age',
    before:'origin',when:'move_time',why:'move_reason',colour:'colour',color:'colour'})[m?.[0].toLowerCase()]||'lives_in';
}
function heuristic(doc,q,name) {
  // First/last mention use only the relation from the rule-based question reader.
  // The keyword baseline takes the first title word as the candidate subject if seen.
  const p=R.plan(doc,{},q),simple=name==='keyword';
  const rel=simple?keyword(q):p.relation;
  const rows=doc.facts.filter(f=>f.relation===rel&&['asserted','possible'].includes(f.status));
  const f=simple?rows.find(r=>q.includes(r.subjectName))||rows[0]:rows.at(name==='lastMention'?-1:0);
  return {action:f?'ANSWER':rel?'UNKNOWN':'UNSUPPORTED',relation:rel,
    value:f?.value||'',subject:f?.subjectName||'',evidence:f?[f.id]:[],candidates:[]};
}
function count(c,k,n=1){c[k]=(c[k]||0)+Number(n);}
function f1(c,key,gold,got) {
  const a=new Set(gold),b=new Set(got);
  count(c,key+'Gold',a.size);count(c,key+'Predicted',b.size);
  count(c,key+'Matched',[...a].filter(v=>b.has(v)).length);
}
function scoreFacts(c,p,doc) {
  count(c,'passages');
  count(c,'exactFacts',keys(p.facts,false)===keys(doc.facts,false));
  count(c,'exactFactsAndSpans',keys(p.facts,true)===keys(doc.facts,true));
  const spans=fs=>fs.flatMap(f=>[String(f.subjectSpan),String(f.objectSpan)]);
  f1(c,'mention',spans(p.facts),spans(doc.facts));
  f1(c,'relation',p.facts.map(f=>tag(f)),doc.facts.map(f=>tag(f)));
  f1(c,'evidence',p.facts.map(f=>tag(f,true)),doc.facts.map(f=>tag(f,true)));
  count(c,'truncations',doc.stats.truncated);
  count(c,'duplicates',doc.stats.duplicates);
}
function compare(doc,a,p,t) {
  const action=a.action===t.action;
  const subject=!t.subject||a.subject===t.subject;
  const value=a.value===t.value;
  const choices=t.action!=='CLARIFY'||t.candidates.every(x=>a.candidates.includes(x));
  const predicted=a.evidence.map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean);
  const gold=t.evidence.map(id=>p.facts.find(f=>f.id===id)).filter(Boolean);
  const proof=a.action!=='ANSWER'||(a.relation===t.relation&&same(predicted.map(f=>tag(f,true)),gold.map(f=>tag(f,true))));
  return {action,subject,choices,value,proof,ok:action&&value&&subject&&proof&&choices};
}
function summarize(c,doc,a,p,t) {
  const v=compare(doc,a,p,t);
  count(c,'turns');count(c,'correctAction',v.action);count(c,'correct',v.ok);
  count(c,'falseAnswers',a.action==='ANSWER'&&!v.ok);
  count(c,'unnecessaryClarification',a.action==='CLARIFY'&&t.action!=='CLARIFY');
  count(c,'missedAmbiguity',a.action!=='CLARIFY'&&t.action==='CLARIFY');
  count(c,'abstainExpected',t.action==='UNKNOWN'||t.action==='UNSUPPORTED');
  count(c,'correctAbstention',(t.action==='UNKNOWN'||t.action==='UNSUPPORTED')&&v.ok);
  if(t.context) {
    count(c,'context');count(c,'resolved',v.action&&v.subject&&v.choices);
    if(t.action==='ANSWER'&&/\b(she|it|he|they)\b/iu.test(t.question)) {
      count(c,'delay'+t.delay);count(c,'resolved'+t.delay,v.action&&v.subject&&v.choices);
    }
  }
  if(t.action==='ANSWER'){
    count(c,'answerable');count(c,'answered',a.action==='ANSWER');
    count(c,'hop'+t.hops);count(c,'correctHop'+t.hops,v.ok);
  }
  return v.ok;
}
function run(split='dev') {
  assert.ok(['dev','test'].includes(split));
  const folder=path.join(root,'results');fs.mkdirSync(folder,{recursive:true});
  const basename=path.join(folder,'rules-'+split);
  const data=fs.readFileSync(path.join(root,'runs','data',split+'.jsonl'));
  const rows=data.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
  const out={schema:'rules-audit-2.0',split,worlds:rows.length,source:sha(data),engine:sha(fs.readFileSync(path.join(__dirname,'reader.js'))),
    diagnostics:sha(fs.readFileSync(__filename)),systems:{},panels:{},controls:{}};
  const traces=[];
  const empty=R.read('');
  for(const [i,w] of rows.entries()) {
    const panel=out.panels[w.panel]??={};
    const other=rows[(i+1)%rows.length];assert.notEqual(w.family,other.family);
    let first={};
    for(const [j,p] of w.passages.entries()) {
      const graph=R.read(p.text);
      const variants={full:graph,manualBoundaries:R.read(p.text,{boundaries:p.sentences}),
        split:R.read(p.text,{split:true}),gold:R.read(p.text,{facts:p.facts,entities:p.entities,events:p.events,boundaries:p.sentences}),
        questionOnly:empty,shuffled:R.read(other.passages[j].text)};
      for(const name of systems) {
        const doc=variants[name]||graph;
        const counts=[out.systems[name]??={},panel[name]??={}];
        const heuristicMode=['firstMention','lastMention','keyword'].includes(name);
        const opts=name==='plain'?{reader:'plain'}:name==='noHistory'?{history:'none'}:
          name==='lastTurn'?{history:'last'}:{};
        for(const c of counts)scoreFacts(c,p,doc);
        let ok=true,priorClarification=false;
        const state={},saved=[];
        for(const [k,t] of p.turns.entries()) {
          const input=t.question;
          // Produce each prediction using the text and actual preceding state before reading gold labels.
          const a=heuristicMode?heuristic(doc,input,name):R.ask(doc,state,input,opts);
          const correct=summarize(counts[0],doc,a,p,t);
          summarize(counts[1],doc,a,p,t);
          if(priorClarification)for(const c of counts){count(c,'recoveryCases');count(c,'recovered',correct);}
          priorClarification=t.action==='CLARIFY';
          if(name==='full'&&a.action==='ANSWER') {
            assert.ok(R.validate(doc,a));
            const support=a.evidence.at(-1);
            const m=R.resolve(doc,a.plan,{evidence:doc.facts.filter(f=>f.id!==support).map(f=>f.id)});
            const drop=doc.facts.find(f=>!a.evidence.includes(f.id));
            count(out.controls,'removedTerminal');
            count(out.controls,'terminalAbstain',m.action!=='ANSWER');
            if(drop){
              const d=R.resolve(doc,a.plan,{evidence:doc.facts.filter(f=>f.id!==drop.id).map(f=>f.id)});
              count(out.controls,'removedOther');
              count(out.controls,'otherStable',d.action===a.action&&d.value===a.value&&same(d.evidence,a.evidence));
            }
          }
          if(!correct)ok=false;
          saved.push([a.action,a.subject,a.relation,a.value,a.evidence,correct]);
          if(j&&first[name]?.[k]&&w.passages[0].turns[k].question===input) {
            const old=w.passages[0].turns[k],v=first[name][k];
            const change=old.action!==t.action||old.value!==t.value;
            const group=change?'Change':'Stable';
            for(const c of counts){
              count(c,'paired'+group);
              count(c,'correct'+group,v[5]&&correct);
            }
          }
        }
        if(!j)first[name]=saved;
        for(const c of counts)count(c,'completeDialogue',ok);
        traces.push(JSON.stringify([w.id,j,name,saved]));
      }
    }
  }
  for(const c of [out.systems,...Object.values(out.panels)])for(const d of Object.values(c)){
    for(const key of ['mention','relation','evidence']){
      const den=d[key+'Predicted']+d[key+'Gold'];
      d[key+'F1']=den?2*d[key+'Matched']/den:null;
    }
  }
  const trace=zlib.gzipSync(traces.join('\n')+'\n',{level:6});
  out.trace={sha256:sha(trace),layout:'[world ID, passage index, system, turns]. Each turn is [action, subject, relation, value, predicted evidence IDs, exact].'};
  fs.writeFileSync(basename+'.jsonl.gz',trace);
  fs.writeFileSync(basename+'.json',JSON.stringify(out,null,2)+'\n');
  return out;
}
if(require.main===module){
  const args=process.argv.slice(2);
  assert.ok(args.length===2&&args[0]==='--split','Use node viewer/audit.cjs --split dev');
  const out=run(args[1]);
  for(const [k,c] of Object.entries(out.systems))console.log(k,c.exactFacts,c.correct,c.turns,c.completeDialogue);
  console.log(out.controls);
}
module.exports={run,compare,scoreFacts,summarize};
