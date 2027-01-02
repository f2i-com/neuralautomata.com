/* Post-lock audit. Only rescore the actual immutable predictions. No inference, no re-selection. */
'use strict';
const fs=require('node:fs'),z=require('node:zlib'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=p=>JSON.parse(fs.readFileSync(p));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v)+'\n');
const lines=b=>b.toString().trim().split('\n').map(s=>JSON.parse(s));
const mean=values=>values.reduce((x,y)=>x+Number(y),0)/values.length;
const tally=(o,k,v=1)=>{o[k]=(o[k]||0)+Number(v)};
const result={version:1,corrections:'Wrong relation on UNKNOWN. Raw residence claim with location-only evidence. Proof length counts actual gold facts.',independent:{},dev:{},test:{}};
const systems=['graph','plain','grid','hybrid','passage'];
function rerate(folder,split,worlds){
 const path=folder+'/'+split,base=read(path+'.json');
 const packed=fs.readFileSync(path+'.jsonl.gz'),traces=z.gunzipSync(packed).toString().trim().split('\n');
 const check={unknown:0,location:0,trace:crypto.createHash('sha256').update(packed).digest('hex'),byReader:{}};
 let j=0;const deltas=[];
 for(const reader of systems){
  const c=base.readers[reader];
  for(const k of ['correct','completeDialogue','correctAbstention','stable','stableCorrect','change','changeCorrect','hop1','hop2','hop3','correctHop1','correctHop2','correctHop3'])c[k]=0;
  if(reader==='graph'){c.rawCorrect=0;c.locationClaims=0;c.wrongAbstentionRelation=0;}
 }
 base.firstErrors={};
 for(const [index,w] of worlds.entries()){
  const row=base.worlds[index];assert.equal(w.id,row.id);
  for(const reader of systems){
   const c=base.readers[reader],right=[],raw=[],dialogues=[],paired={},pairs=[];
   for(const [i,p] of w.passages.entries()){
    const [id,pi,method,turns]=JSON.parse(traces[j++]);assert.equal(id,w.id);assert.equal(pi,i);assert.equal(method,reader);
    assert.equal(turns.length,p.turns.length);let all=true;
    for(const [ti,t] of p.turns.entries()){
     const y=turns[ti],was=y[5],mismatch=was&&t.action==='UNKNOWN'&&y[2]!==t.relation;
     const okay=was&&!mismatch;
     right.push(okay);
     if(!okay)all=false;
     tally(c,'correct',okay);
     if(['UNKNOWN','UNSUPPORTED'].includes(t.action))tally(c,'correctAbstention',okay);
     if(t.action==='ANSWER'){
      const n=t.evidence.length;assert(n>=1&&n<=3);
      tally(c,'hop'+n);tally(c,'correctHop'+n,okay);
     }
     if(i===0)paired[t.pair]={okay,t};
     else if(t.semantic){
       const prev=paired[t.pair],ok=prev.okay&&okay;
       pairs.push(ok);
       const group=prev.t.action!==t.action||prev.t.value!==t.value?'change':'stable';
       tally(c,group);tally(c,group+'Correct',ok);
     }
     if(reader!=='graph')continue;
     const last=t.action==='ANSWER'&&p.facts.find(f=>f.id===t.evidence.at(-1));
     const residence=okay&&last?.relation==='location'&&y[2]==='lives_in'&&y[7].includes(' lives in ');
     const accept=okay&&!y[11]&&!residence;
     raw.push(accept);tally(c,'rawCorrect',accept);
     let stage=mismatch?'relation':residence?'phrasing':y[16]||'passed';
     tally(base.firstErrors,stage);
     if(mismatch||residence){
       tally(check,mismatch?'unknown':'location');tally(c,mismatch?'wrongAbstentionRelation':'locationClaims');
       deltas.push([t.id,stage]);
     }
    }
    dialogues.push(all);tally(c,'completeDialogue',all);
   }
   row[reader]=mean(right);
   if(reader==='graph'){
    Object.assign(row,{semantic:mean(pairs),reasoning:mean(right),response:mean(raw),dialogue:mean(dialogues)});
    row.mean=mean([row.extraction,row.context,row.semantic,row.reasoning,row.response]);
   }
  }
 }
 assert.equal(j,traces.length);
 const c=base.readers.graph;
 assert.equal(c.correct,c.correctHop1+c.correctHop2+c.correctHop3+c.correctAbstention+worlds.reduce((n,w)=>n+w.passages.reduce((m,p)=>m+p.turns.filter(t=>t.action==='CLARIFY').length,0),0)-c.missedAmbiguity);
 for(const k of systems)check.byReader[k]=mean(base.worlds.map(r=>r[k]));
 for(const k of ['extraction','context','semantic','reasoning','response','mean','dialogue'])check[k]=mean(base.worlds.map(r=>r[k]));
 check.correct=c.correct;check.rawCorrect=c.rawCorrect;check.turns=c.turns;
 result[split][folder.slice(5)]=check;
 write(path+'-strict.json',base);
 fs.writeFileSync(path+'-corrections.json.gz',z.gzipSync(JSON.stringify(deltas)));
 console.log(split,folder,check.unknown,check.location,check.mean.toFixed(4));
}
for(const split of ['dev','test']){
 const corpus=lines(fs.readFileSync('runs/data/'+split+'.jsonl'));
 for(const mode of ['main','control','secondary','deployment']){
  const top='runs/'+mode;
  if(!fs.existsSync(top))continue;
  for(const name of fs.readdirSync(top)){
   const folder=top+'/'+name;
   if(fs.existsSync(folder+'/'+split+'.jsonl.gz'))rerate(folder,split,corpus);
  }
 }
}
const panel=read('independent/panel.json');
const independent=lines(z.gunzipSync(fs.readFileSync('results/independent.jsonl.gz')));
for(const k of ['worker','rules']){
 let i=0,correct=0;
 for(const p of panel)for(const t of p.turns){
   const y=independent[i++][k];
   if(y.exact&&(!t.relation||t.relation===y.relation))correct++;
 }
 result.independent[k]={correct,turns:i};console.log(k,correct);
}
write('results/strict.json',result);
