'use strict';
// Separate inference subprocess. JSON input contains approved lessons + one
// message only. No fixture ids, labels, history, family or probe type.
const fs=require('node:fs'),assert=require('node:assert/strict');
const old=process.argv[2]==='frozen';
const {respond}=old?require('../frozen/runtime.cjs'):require('../chat/runtime.cjs');
const {key,encode,dot}=Continual;
const projected=old?null:require('./models.json'),settings=old?null:require('./fit-report.json');
const thresholds=old?null:require('./cutoffs.json');
const cache=new Map();
function features(s){
 if(!cache.has(s)){
  const v=ChatContrast.features(s);
  cache.set(s,{encoded:encode(s),lexical:encode(s,true),words:ChatContrast.words(s),models:Object.fromEntries(Object.entries(projected).map(([id,m])=>[id,ChatContrast.project(v,m)]))});
 }
 return cache.get(s);
}
function nearest(candidates,message,score){
 const ranked=candidates.map(l=>({id:l.id,primary:l.primary,similarity:score(features(l.phrase),features(message)),phrase:l.phrase}))
        .sort((a,b)=>b.similarity-a.similarity);
 const best=ranked[0],margin=best.similarity-(ranked.find(l=>l.primary!==best.primary)?.similarity??-1);
 return {best,margin};
}
function alternatives(lessons,message){
 const exact=lessons.findLast(l=>l.phrase.toLowerCase().trim()===message.toLowerCase().trim())?.primary??null;
 const direct=nearest(lessons,message,(a,b)=>dot(a.encoded,b.encoded));
 const chars=nearest(lessons,message,(a,b)=>dot(a.lexical,b.lexical));
 const choices={exact,threshold:direct.best.similarity>=settings.cutoff.cutoff?direct.best.primary:null,
                lexical:chars.best.similarity>=thresholds.lexical?chars.best.primary:null};
 const scores={threshold:direct.best.similarity,lexical:chars.best.similarity};
 const models={};
 for(const [name,m] of Object.entries(projected)){
  const {best,margin}=nearest(lessons,message,(a,b)=>dot(a.models[name],b.models[name]));
  const accepted=best.similarity>=m.cutoff&&margin>=m.margin;
  const safe=ChatContrast.scope(best.phrase,message);
  const row=models[name]={id:best.id,similarity:best.similarity,margin,primary:accepted?best.primary:null,safe};
  if(name==='s11_w0'||name==='s11_w'+settings.weight){
   const type=name==='s11_w0'?'classification':'contrast';
   choices[type]=row.primary;scores[type]=best.similarity;
   if(type==='contrast'){
    choices.hybrid=row.safe?row.primary:null;
    // Check the exact inference implementation shipped with the offline build.
    const actual=ChatContrast.infer(lessons,message);
    assert.equal(actual.primary,choices.hybrid);
    assert.equal(actual.candidates[0].id,best.id);
   }
  }
 }
 const overlap=Math.max(...lessons.map(l=>ChatContrast.similarity(features(l.phrase).words,features(message).words)));
 return {choices,scores,models,overlap};
}
let previous='',state;
function run({approved,message,...rest}){
 assert.deepEqual(rest,{});
 for(const row of approved)assert.deepEqual(Object.keys(row).sort(),['phrase','primary']);
 const fingerprint=JSON.stringify(approved);
 if(previous!==fingerprint){
  const lessons=approved.map((l,i)=>({...l,id:'example-'+(i+1)}));
  state={lessons,history:[],profile:ChatProfiles.presets[0],patterns:[],memories:[],adaptive:Continual.empty()};
  Continual.refresh(state,{social:[],language:[]});
  previous=fingerprint;
 }
 const s={...state,history:[],memories:[],patterns:[],rules:[],behaviors:[]};
 const raw=ChatLearning.learn(s.lessons,message,s.adaptive);
 const proposal=old?raw:ChatContrast.filter(s.lessons,message,raw);
 const a=respond(s,{message,policy:'rules',writer:'template'});
 const selected=a.plan?.adapter;
 const personalAction=selected?.used?selected.primary:null;
 if(personalAction)assert.equal(a.primary,personalAction);
 return {raw:raw.raw,gated:raw.primary,proposal:proposal.primary,similarity:raw.similarity,margin:raw.margin,
         sourceId:proposal.sourceId,candidates:proposal.candidates,candidateMargin:proposal.candidateMargin,
         veto:proposal.veto||(!personalAction&&proposal.primary?'controller: '+a.plan.selectedBy:null),
         recovered:!!selected?.recovered,used:!!personalAction,personalAction,action:a.primary,
         source:a.plan.selectedBy,text:a.text,...(old?{}:alternatives(s.lessons,message))};
}
const rows=JSON.parse(fs.readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(rows.map(run),(_,v)=>typeof v==='number'?Math.round(v*1e6)/1e6:v));
