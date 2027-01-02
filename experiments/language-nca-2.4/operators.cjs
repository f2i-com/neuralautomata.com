/* Constructed diagnostic. Six cue families Ã— four formulations, with novel names and controls.
   All three policies see identical documents. The role-isolated check supplies only marked inputs. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib');
process.chdir(__dirname);
const forms=[
 ['helped','offered to help','offer'],['did help','did not help','negated'],
 ['managed to help','failed to help','negated'],['managed to help','promised to help','promise'],
 ['went on to help','planned to help','intention'],['assisted','never assisted','negated'],
 ['personally helped','was invited to help','conditional'],['succeeded in helping','tried helping','attempt'],
 ['provided help to','volunteered to help','offer'],['ended up helping','talked about helping','conditional'],
 ['helped out','hoped to help','intention'],['was able to help','could not help','negated'],
 ['lent a hand to','vowed to help','promise'],['eventually helped','decided to help','intention'],
 ['did indeed help','was ready to help','conditional'],['aided','attempted to aid','attempt'],
 ['really did help','signed up to help','intention'],['on Monday helped','offered on Monday to help','offer'],
 ['already helped','refused to help','negated'],['gave help to','declined to help','negated'],
 ['went ahead and helped','was asked to help','conditional'],['quietly helped','offered assistance to','offer'],
 ['finally helped','intended to help','intention'],['in fact helped','pledged to help','promise']
];
const names='Sylvie Ansel Devi Inez Blythe Oona Jules Adam Farah Dario Keira Emilio Hadi Leah Otis Pilar Adil Cara Gideon Tara Marc Kenji Ingrid Rhys'.split(' ');
const nonsense='vexled zorbled quolled tremmed neffed vazzed drimmed pexled durped mavved sworled visted rooked blemmed zothed gimped urved dronked vorned bexed veffed ladged nerped grenned'.split(' ');
function macro(data,pred,field='label'){
 const labels=[...new Set(data.map(r=>r[field]))];
 return labels.reduce((s,l)=>{
  const tp=data.filter(r=>r[field]===l&&pred(r)===l).length,actual=data.filter(r=>r[field]===l).length,called=data.filter(r=>pred(r)===l).length;
  return s+2*tp/(actual+called);
 },0)/labels.length;
}
(async()=>{
 const runtime=require('./viewer/runtime.cjs'),readers={};
 for(const policy of ['rules','learned','combined'])readers[policy]=await runtime.start({policy});
 const rows=[];
 for(const [i,[success,failed,label]] of forms.entries()){
  const a=names[i],b=names[(i+7)%24];
  const passive=['was helped by','was given help by','received help from','was assisted by'][i%4];
  for(const [type,text,expected,inverse] of [
   ['direct',a+' '+success+' '+b+'.','completed',false],['contrast',a+' '+failed+' '+b+'.',label,false],
   ['reverse',b+' '+passive+' '+a+'.','completed',true],['opaque',a+' '+nonsense[i]+' '+b+'.','unresolved',false]]){
   const clause={text,span:[0,[...text].length],sentence:1},tokens=Attribution24.tokenize(text);
   const input=tokens.map(t=>t.name?'@':t.w).join(' '),model=Scope24.predict(input);
   const pairs=Semantic22.pairs(clause).sort((x,y)=>y.score-x.score);
   const record={i,type,text,input,label:expected,direction:inverse?'reverse':'forward',raw:model,pairs,
    old:Semantic22.tokenize(clause).map(x=>x.k).join(' '),encoded:Buffer.from(Scope24.features(input,ScopeWeights.width)).toString('base64')};
   for(const [policy,d] of Object.entries(readers)){
    const {doc}=await d({type:'read',text});const answers=[];
    for(const [q,values] of [['Who helped '+b+'?',expected==='completed'?[a]:[]],['Who offered to help '+b+'?',expected==='offer'?[a]:[]],['Who did '+a+' help?',expected==='completed'?[b]:[]]]){
     const {answer:r}=await d({type:'ask',question:q});
     const ss=[...new Set(r.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))];
     const correct=r.action===(values.length?'ANSWER':'UNKNOWN')&&JSON.stringify(r.values)===JSON.stringify(values)&&JSON.stringify(ss)===JSON.stringify(values.length?[1]:[]);
     answers.push({q,values,predicted:r.values,action:r.action,sentences:ss,correct});
    }
    const event=doc.timeline.find(e=>e.kind==='help');
    record[policy]={status:event?.status||'unresolved',proposed:!!event,roles:event?.subject===a&&event?.value===b,answers};
   }
   rows.push(record);
  }
 }
 const known=rows.filter(r=>r.type!=='opaque'),pairs=rows.filter(r=>r.type==='direct').map(r=>[r,rows.find(x=>x.i===r.i&&x.type==='contrast')]);
 const summary={groups:24,passages:rows.length,turns:rows.length*3,oldCollision:pairs.filter(([a,b])=>a.old===b.old).length,
  surfaceCollision:pairs.filter(([a,b])=>a.encoded===b.encoded).length,
  oracleMention:{n:known.length,scopeMacroF1:macro(known,r=>r.raw.status),directionMacroF1:macro(known,r=>r.raw.direction,'direction'),
   joint:known.filter(r=>r.raw.status===r.label&&r.direction===r.raw.direction).length}};
 for(const k of Object.keys(readers)){
  const answers=rows.flatMap(r=>r[k].answers),selected=answers.filter(a=>a.action==='ANSWER');
  const tp=rows.filter(r=>r.label==='completed'&&r[k].status==='completed').length;
  const called=rows.filter(r=>r[k].status==='completed').length;
  summary[k]={exact:answers.filter(a=>a.correct).length,coverage:selected.length/answers.length,wrong:selected.filter(a=>!a.correct).length,
   scoreAtCommonCoverage:0,confirmed:tp,falseCompletion:called-tp,missed:48-tp,scopeMacroF1:macro(known,r=>r[k].status),
   exactRoles:known.filter(r=>r[k].roles).length,unproposed:known.filter(r=>!r[k].proposed).length,
   opaqueAbstentions:rows.filter(r=>r.type==='opaque'&&r[k].answers.every(a=>a.correct)).length,
   bothCorrect:pairs.filter(p=>p.every(r=>r[k].answers.every(a=>a.correct))).length};
 }
 // Equal coverage by uniform downsampling in expectation. It estimates precision at a fixed count without score ranking.
 const common=Math.min(...Object.keys(readers).map(k=>rows.flatMap(r=>r[k].answers).filter(a=>a.action==='ANSWER').length));
 summary.commonPositiveCount=common;
 for(const k of Object.keys(readers)){
  const positives=rows.flatMap(r=>r[k].answers).filter(a=>a.action==='ANSWER');
  summary[k].scoreAtCommonCoverage=common*positives.filter(a=>a.correct).length/positives.length;
 }
 console.log(JSON.stringify(summary));
 const out=Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
 if(process.argv.includes('--verify')){
  assert.deepEqual(summary,require('./results/operators.json'));assert.deepEqual(out,z.gunzipSync(fs.readFileSync('results/operators.jsonl.gz')));
 }else{fs.writeFileSync('results/operators.json',JSON.stringify(summary,null,2)+'\n');fs.writeFileSync('results/operators.jsonl.gz',z.gzipSync(out))}
})().catch(e=>{console.error(e);process.exitCode=1});
