// Independent veto audit on frozen, full transcripts. No draft generation,
// grading keys or edits to the original benchmark. A flagged turn invalidates
// any later own-history projection in that same conversation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdirSync,existsSync} from 'node:fs';
import {lab,route} from '../../v64/eval/engine.mjs';
import {read,lines,dataHash,digest,json,jsonl} from '../../eval/io.mjs';
import {warning} from '../review.mjs';

const [root,out,...opts]=process.argv.slice(2),dry=opts.includes('--dry');
const aux=opts.includes('--aux')?opts[opts.indexOf('--aux')+1]:null;
assert(root&&out&&opts.length===Number(dry)+(aux?2:0),'Supply the release folder, a fresh output folder and optionally --dry and --aux <work folder>.');
assert(!existsSync(out),'Use a fresh review folder.');
const at=(...p)=>resolve(root,...p),to=p=>resolve(out,p);
const study=read(at('study.json')),complete=read(at('complete.json'));
assert.equal(complete.split,'full');
assert.equal(complete.totals.records,36648);
assert.equal(complete.totals.stale,0);
assert.equal(!!study.source['v71/chat.mjs'],!dry);
assert.equal(study.models.prior.sha256===study.models.candidate.sha256,dry);
if(!dry)for(const [f,h] of Object.entries(study.source))assert.equal(digest(resolve(lab,f)),h,f);
const sizes={routed:1000,fresh:1000,reserved:256,held:256,contrast:256,diversity:256,social69:256,
  matched:220,live:220,sustained:448,thread:448,fixed71:696,live71:696};
const scripts={fresh:'challenge',reserved:'v65/reserved',held:'v66/reserved',contrast:'v67/reserved',
  diversity:'v68/reserved',social69:'v69/reserved',sustained:'v70/reserved',thread:'v70/reserved',
  fixed71:'reserved',live71:'reserved'};
const arms=folder=>['fixed71','live71'].includes(folder)?['app','reader','heuristic','always','never']:['app','reader'];
const files=['study.json','complete.json','legacy/cases.jsonl','live/cases.json','matched/prior.jsonl',
  ...new Set(Object.values(scripts).map(x=>x+'.jsonl')),
  ...Object.keys(sizes).flatMap(f=>arms(f).map(a=>f+'/'+a+'.jsonl'))];
const writers=dry?['v69','v70']:['v70','v71'];
const controls=['topics','copy','spans','tips'];
const artifacts=!aux?[]:controls.flatMap(f=>[
  f+'/inputs.jsonl',f+(f==='tips'?'/cases.jsonl':'/challenge.jsonl'),
  f+(f==='tips'?'/release/study.json':'/run.json'),
  ...(f==='tips'?['reader','app','strip'].map(a=>'tips/release/'+a+'.jsonl'):
     writers.flatMap(w=>f==='topics'?[f+'/'+w+'-on.jsonl']:[f+'/'+w+'.jsonl',f+'/trace-'+w+'.jsonl']))]);
const bind=()=>Object.fromEntries(['v71/review.mjs','v71/eval/review.mjs'].map(f=>[f,digest(resolve(lab,f))])
  .concat(files.map(f=>[f,digest(at(f))]),artifacts.map(f=>['aux/'+f,digest(resolve(aux,f))])));
const signatures=bind();
const legacy=new Map(lines(at('legacy/cases.jsonl')).map(t=>['main/'+t.id+'/D/0',
  {question:t.question,history:t.history.map(x=>[x.user,x.assistant])}]));
const compact=new Map(lines(at('matched/prior.jsonl')).map(r=>[r.key,r.supplied]));
const sessions=read(at('live/cases.json'));
const chats=new Map(sessions.flatMap(s=>s.turns.map((t,i)=>[s.group+'-'+i,
  {question:t.question,history:s.history,session:s.group,turn:i,length:s.turns.length}])));
assert.equal(chats.size,220);
const counters=()=>({rows:0,verified:0,withheld:0,remainingVerified:0,dependent:0,byStatus:{}});
const report={dry,auxiliary:!!aux,description:dry?'7.0 rehearsal only':'Frozen input projection of the final app veto',
  total:counters(),byArm:{},bySuite:{},affectsLater:[],requiresRollout:false};
const changes=[],ledger=[],dependencies=[];
const fingerprint=r=>dataHash([r.question,r.supplied,r.evidence,r.status,r.verified,r.display]);
function check(r,folder,arm,prior,session,later){
   const id={folder,arm,key:r.key};
   const counts=report.bySuite[folder][arm]??=counters();
   const countersForArm=report.byArm[arm]??=counters();
   if(prior)dependencies.push({...id,session,after:prior});
   const hash=fingerprint(r);
   // Use the complete supplied transcript, including turns no longer in
   // the 160-token writer window. Never consult an answer key.
   const alert=warning(r.supplied,{mode:r.mode,evidence:r.evidence,status:r.status});
   assert.equal(fingerprint(r),hash);
   if(alert!==null){
     assert.equal(r.status,'verified');
     assert(Number.isInteger(alert.sourceTurn)&&alert.sourceTurn>=0&&alert.sourceTurn<r.supplied.length);
     assert.equal(typeof alert.relation,'string');
     assert(r.evidence.some(e=>e.relation===alert.relation&&e.source==='visible'&&e.sourceTurn<alert.sourceTurn));
   }
   const verified=!!r.verified,withheld=verified&&alert!==null;
   if(verified)assert.equal(r.status,'verified');
   const after=verified&&!withheld;
   for(const s of [counts,countersForArm,report.total]){
     s.rows++;
     s.verified+=Number(verified);
     s.withheld+=Number(withheld);
     s.remainingVerified+=Number(after);
     s.dependent+=Number(!!prior);
     s.byStatus[r.status]=(s.byStatus[r.status]||0)+1;
   }
   ledger.push({...id,mode:r.mode,status:r.status,verified,after,withheld,
     warning:alert,frozen:hash,dependent:!!prior});
   if(!withheld)return false;
   assert(later>=0);
   changes.push({...id,mode:r.mode,status:r.status,question:r.question,evidence:r.evidence,
     reply:r.display,warning:alert,correction:r.supplied[alert.sourceTurn][0],
     rolling:!!session,later,dependent:!!prior});
   if(later&&!prior)report.affectsLater.push({...id,session,later});
   return true;
}
for(const [folder,size] of Object.entries(sizes)){
 const own=['thread','live71','live'].includes(folder),chat=['matched','live'].includes(folder);
 const cases=chat?chats:folder==='routed'?legacy:new Map(lines(at(scripts[folder]+'.jsonl'))
  .map(({group,side,question,history,world,turn})=>[group+'-'+side,{question,history,session:world+'-'+side,turn}]));
 const lengths={};
 if(own&&!chat)for(const t of cases.values())lengths[t.session]=(lengths[t.session]||0)+1;
 report.bySuite[folder]={};
 for(const arm of arms(folder)){
   assert(arm in complete.scores[folder]);
   const seq=new Map(),firstVeto=new Map();
   const rows=lines(at(folder,arm+'.jsonl'));
   assert.equal(rows.length,size);
   assert.equal(new Set(rows.map(r=>r.key)).size,size);
   for(const r of rows){
     const t=cases.get(r.key);
     assert(t,r.key);
     assert.equal(r.tag,arm);
     assert(['C','D'].includes(r.mode));
     assert.equal(t.question,r.question);
     if(own){
       if(!seq.has(t.session))seq.set(t.session,chat?structuredClone(t.history):[]);
       const h=seq.get(t.session);
       assert.equal(h.length,t.turn+(chat?t.history.length:0));
       if(!chat)assert.deepEqual(h.map(pair=>pair[0]),t.history.map(pair=>pair[0]));
       assert.deepEqual(h,r.supplied);
       h.push([r.question,r.display]);
     }else assert.deepEqual(r.supplied,folder==='matched'?compact.get(r.key):t.history);
     const prior=own?firstVeto.get(t.session):null;
     const later=own?(t.length??lengths[t.session])-t.turn-1:0;
     const revised=check(r,folder,arm,prior,own?t.session:null,later);
     if(revised&&own&&!prior)firstVeto.set(t.session,r.key);
   }
 }
}
assert.equal(report.byArm.app.rows,6008);
assert.equal(report.byArm.reader.rows,6008);
for(const name of ['heuristic','always','never'])assert.equal(report.byArm[name].rows,1392);
assert.equal(report.total.rows,16192);
report.main=structuredClone(report.total);
report.mainByArm=structuredClone(report.byArm);
if(aux){
 const api=dry?await import('../../v70/chat.mjs'):await import('../chat.mjs');
 const topics=lines(at('v67/reserved.jsonl')).filter(r=>r.family==='callback');
 const expected={topics:384,copy:256,spans:320,tips:96};
 const key=r=>r.group+'-'+r.side;
 for(const folder of controls){
   report.bySuite[folder]={};
   const src=f=>resolve(aux,folder,f+'.jsonl');
   const rows=lines(src('inputs')),tips=folder==='tips',topic=folder==='topics';
   const manifest=read(resolve(aux,folder,tips?'release/study.json':'run.json'));
   if(!dry)assert.deepEqual(manifest.writers,{v70:study.models.prior.sha256,v71:study.models.candidate.sha256});
   assert.equal(digest(src('inputs')),tips?manifest.freeze.prompts:manifest.inputs);
   const tests=lines(src(tips?'cases':'challenge'));
   if(topic)tests.unshift(...topics);
   assert.equal(tests.length,expected[folder]);
   const relevant=rows.filter(r=>topic?r.setting==='on':tips?r.label==='on':r.version==='new');
   assert.equal(relevant.length,tests.length);
   const prepared=[];
   for(const [i,t] of tests.entries()){
     const r=relevant[i];
     assert.equal(key(t),key(r));
     if(tips)assert.equal(t.gap,r.gap);
     const job=await route(api,t.question,t.history);
     assert.deepEqual(job.turn.ids,r.ids);
     if(!topic&&!tips){
       assert.deepEqual(t.history,r.supplied);
       assert.equal(t.question,r.question);
       assert.equal(job.turn.status,r.status);
     }
     prepared.push(job);
   }
   for(const [ix,arm] of (tips?['reader','app','strip']:['reader','app']).entries()){
     const w=writers[ix];
     const completed=lines(src(tips?'release/'+arm:topic?w+'-on':w))
       .filter(r=>tips||topic||r.version==='new');
     const traces=topic||tips?null:lines(src('trace-'+w)).filter(r=>r.version==='new');
     assert.equal(completed.length,tests.length);
     if(traces)assert.equal(traces.length,tests.length);
     for(const [i,r] of completed.entries()){
       const test=tests[i],p=prepared[i].turn,input=relevant[i];
       assert.equal(key(test),key(r));
       let display,verified;
       if(tips){
         assert.equal(r.gap,test.gap);
         assert.equal(p.status,input.readerStatus);
         assert.notEqual(p.status,'verified');
         assert.equal(p.evidence.length,0);
         // The stripped condition uses the ordinary checker's state.
         const checkResult=await prepared[i].finish({text:r.raw,tokens:r.tokens,status:r.status});
         assert(!checkResult.stale&&!checkResult.verified);
         assert.equal(checkResult.display,r.shown);
         display=r.shown;
         verified=false;
       }else if(topic){
         assert.equal(r.status,p.status);
         assert.deepEqual(r.ids,p.ids);
         assert.deepEqual(r.proof,JSON.parse(JSON.stringify(p.evidence)));
         display=r.display;
         verified=r.verified;
       }else{
         const trace=traces[i];
         assert.equal(p.status,r.status);
         assert.equal(r.key,input.key);
         assert.equal(trace.key,r.key);
         assert.equal(r.input,dataHash(p.ids));
         assert.deepEqual(trace.evidence,JSON.parse(JSON.stringify(p.evidence)));
         assert.equal(trace.verified,r.verified);
         assert.equal(trace.shown,r.shown);
         display=r.shown;
         verified=r.verified;
       }
       check({mode:'D',key:key(r)+(tips?'-'+r.gap:''),question:test.question,supplied:test.history,
         status:p.status,evidence:p.evidence,verified,display},folder,arm,null,null,0);
     }
   }
 }
 assert.equal(report.total.rows,18400);
}
assert.equal(report.total.verified-report.total.remainingVerified,changes.length);
assert.equal(report.total.withheld,changes.length);
assert.equal(report.total.dependent,dependencies.length);
assert.equal(report.affectsLater.reduce((n,c)=>n+c.later,0),dependencies.length);
report.requiresRollout=dependencies.length>0;
assert.deepEqual(signatures,bind());
mkdirSync(out,{recursive:true});
json(to('study.json'),{dry,signatures,models:study.models});
jsonl(to('ledger.jsonl'),ledger);
jsonl(to('changes.jsonl'),changes);
jsonl(to('dependent.jsonl'),dependencies);
json(to('complete.json'),report);
console.log(report.description,report.total,'Needs a new rollout:',report.requiresRollout);
