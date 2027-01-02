/* Shared decision policy. Model outputs may remove a proposed fact or abstain.
   The deterministic parser and proof checker own the actual source offsets. */
(function(root){
'use strict';
const R=root.Reader20;
function features(sub,rel,val='',status='asserted',names){
 const code=s=>{let h=0;for(const c of s.toLowerCase())h=(31*h+c.codePointAt(0))%65521;return h%32};
 const x=new Float32Array(64);
 for(const i of [code(sub),32+Math.max(0,names.indexOf(rel)),48+code(val)%8,56,60+({asserted:0,negated:1,possible:2}[status]??3)])x[i]=1;
 return x;
}
const cache=new WeakMap();
function grid(net,doc,p,ticks=4,allowed){
 const saved=cache.get(doc),A=net.cfg.rel;
 let state=saved;
 if(!saved||saved.net!==net||saved.ticks!==ticks||saved.allowed!==allowed){
 const facts=doc.facts.filter(f=>!allowed||allowed.includes(f.id)).slice(0,256),ids=facts.map(f=>f.id);

 let cells=facts.map(f=>net.cell(features(f.subjectName,f.relation,f.value,f.status,A),'write'));
 const snapshots=[];
 for(let t=0;t<ticks;t++){
  cells=cells.map((x,i)=>{
   const u=new Float32Array(128);u.set(x);
   for(const k of [i-16,i+16,i%16?i-1:-1,i%16===15?-1:i+1])if(cells[k])for(let j=0;j<64;j++)u[64+j]+=cells[k][j]*.25;
   const d=net.cell(u,'update',128);
   return x.map((v,k)=>v+.2*Math.tanh(d[k]));
  });
  snapshots.push(cells.map(x=>Math.sqrt(x.reduce((v,k)=>v+k*k,0))));
 }
 state={cells,snapshots,ids,ticks,net,allowed};cache.set(doc,state);
 }
 const {cells,ids,snapshots}=state;
 const q=net.cell(features(p.subject||'',p.relation||'','','asserted',A),'read');
 const scores=cells.map(x=>x.reduce((s,v,j)=>s+v*q[j],0));
 return {ticks,scores,ids,snapshots,overflow:(allowed?.length??doc.facts.length)-cells.length,selected:[]};
}
function annotate(doc,extract,check,relations){
 const admitted=[],rows=[];
 for(const f of doc.facts){
  const i=f.source.sentence-1,rec=extract[i],ix=relations.indexOf(f.relation);
  const support=check[f.id],type=rec.types[ix]??null;
  const keep=ix<1||type>=.08||support>=.15;
  rows.push({fact:f.id,relation:f.relation,type,support,keep});
  if(keep)admitted.push(f.id);
 }
 return {admitted,rows};
}
function encodeDoc(net,doc){
 const extract=doc.sentences.map((s,i)=>net.analyse(s.text,doc.sentences[i-1]?.text||''));
 const proof=Object.fromEntries(doc.facts.map(f=>[f.id,net.proof(doc.sentences[f.source.sentence-1].text,f.relation)]));
 const n=annotate(doc,extract,proof,net.cfg.rel);
 n.spans=extract.map(x=>x.tags);return n;
}
function draft(a,p){
 const s=a.subject||'that person',v=a.value;
 if(p.action==='CLARIFY')return a.candidates?.length?'Did you mean '+a.candidates.join(' or ')+'?':'Who did you mean?';
 if(p.action==='UNSUPPORTED')return 'I can’t answer that kind of question from this story.';
 if(p.action==='UNKNOWN')return 'The passage doesn’t give that detail.';
 if(p.action!=='ANSWER'||!v)return '';
 const phrase={lives_in:'lives in '+v,works_in:'works in '+v,worked_at:'works at '+v,origin:'used to live in '+v,
   trusts:'trusts '+v,colour:'is '+v,age:'is '+v+' years old',owns:'owns '+v,wants_to_visit:'wants to visit '+v,
   visited:'visited '+v,possible_move:'might move to '+v,location:'is in '+v,move_time:'moved '+v,
   moved_with:'moved with '+v,move_reason:'moved '+(/^to |^in order to /i.test(v)?v:'because '+v)};
 return phrase[p.relation]?s+' '+phrase[p.relation]+'.':'';
}
function render(a,frame,mode='template'){
 a.template=a.text;
 const relation=a.relation||'';
 a.frame=frame;
 a.raw=draft(a,frame);
 a.fallback=!a.raw?'empty_draft':a.action!==frame.action?'action_changed':
  relation!==frame.relation?'relation_changed':a.inverse||a.plan?.place?'direction_not_encoded':
  a.action==='ANSWER'&&(!a.raw.includes(a.value)||!a.raw.includes(a.subject))?'copy_failed':'';
 a.validated=a.fallback?a.template:a.raw;
 a.text=mode==='quote'&&a.action==='ANSWER'&&a.quote?a.quote:mode==='decoder'?a.validated:a.template;
 return a;
}
// No persistent index or history. Re-segment and read just the first matching sentence.
// The document fact IDs are attached only after inference, for highlighting and validation.
function scan(doc,q,net,options){
 const tokens=q.match(/\p{Lu}[\p{L}\p{M}’'-]*/gu)||[];
 const ss=R.segment(doc.text);
 const s=ss.find(s=>tokens.some(t=>s.text.split(/[^\p{L}\p{M}’'-]/u).includes(t)))||ss[0];
 const d=R.read(s?.text||''),p=R.plan(d,{},q),neural=net.query(q,'');
 const rel=p.requested&&neural.score>=.995&&neural.relation&&!p.pet?neural.relation:p.relation;
 let a=R.ask(d,{},q,{reader:'plain',relation:rel});
 if(a.action==='ANSWER'){
   const f=d.facts.find(f=>f.id===a.evidence[0]);
   const src=doc.facts.find(k=>k.source.sentence===s.sentence&&k.subjectName===f.subjectName&&k.relation===f.relation&&k.value===f.value&&k.status===f.status);
   if(src){
    a.evidence=[src.id];a.path[0].id=src.id;a.plan.subjectId=a.inverse?src.object:src.subject;
    a.subjectId=a.plan.subjectId;a.revision=doc.revision;a.documentId=doc.id;
   }
   if(!src||!R.validate(doc,a))a=R.ask(d,{},q,{reader:'plain',evidence:[]});
 }
 a.neural={...neural,decision:'raw sentence scan',evidence:[]};a.grid=null;
 return render(a,net.caption(a.action,a.relation||''),options.mode);
}
function decide(doc,state,question,net,n,options={}){
 if(options.reader==='passage')return scan(doc,question,net,options);
 const mode=options.reader||'graph',base=R.plan(doc,state,question,{});
 const neural=net.query(question,base.referenceSource==='explicit'&&base.requested?'':state.lastQuestion||'');
 const mismatch=!!base.requested&&neural.score>=.995&&neural.relation&&base.relation!==neural.relation&&!base.pet&&!base.resumed;
 const opts={reader:mode,relation:mismatch?neural.relation:base.relation,relationScore:neural.score,evidence:n.admitted};
 let g=null;
 if(mode==='grid'||mode==='hybrid'){
  g=net.grid?net.grid(base,options.ticks??4):grid(net,doc,base,options.ticks??4,n.admitted);
  if(mode==='grid'){
   const best=g.scores.indexOf(Math.max(...g.scores));
   g.selected=best>=0?[g.ids[best]]:[];
   opts.evidence=g.selected.filter(id=>n.admitted.includes(id));
   opts.reader='plain';
  }else{
   const candidate=R.resolve(doc,base,opts);
   g.graphCandidates=candidate.evidence;
   g.selected=g.graphCandidates.filter(id=>g.ids.includes(id)).sort((a,b)=>g.scores[g.ids.indexOf(b)]-g.scores[g.ids.indexOf(a)]);
   opts.evidence=g.selected;
  }
 }
 const a=R.ask(doc,state,question,opts);
 state.lastQuestion=question;
 a.neural={...neural,decision:mismatch?'verify disagreement':'check against typed evidence',
   evidence:n.rows.filter(r=>a.evidence.includes(r.fact))};
 a.grid=g;
 if(!R.validate(doc,a))throw Error('The source spans did not support the proposed reply.');
 return render(a,net.caption(a.action,a.relation||''),options.mode);
}
root.Logic20={grid,features,encodeDoc,annotate,draft,render,decide};
})(globalThis);
