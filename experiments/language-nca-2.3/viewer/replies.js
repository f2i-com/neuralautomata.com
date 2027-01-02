/* A deterministic surface realiser. Only the selected, validated paths can supply
   subjects and values. Inverse traversal never changes who did what. */
(function(root){
'use strict';
const unique=xs=>[...new Set(xs)];
const list=(xs,word='and')=>xs.length<3?xs.join(' '+word+' '):xs.slice(0,-1).join(', ')+', '+word+' '+xs.at(-1);
const clean=s=>String(s??'').trim();
const same=(xs,ys)=>xs.length===ys.length&&xs.every(x=>ys.includes(x));
const verbs={
  trusts:['trusts','trust'],knows:['knows','know'],helps:['helps','help'],follows:['follows','follow'],
  owns:['owns','own'],lives_in:['lives in','live in'],works_in:['works in','work in'],
  worked_at:['works at','work at'],visited:['visited','visited'],wants_to_visit:['wants to visit','want to visit'],
  origin:['used to live in','used to live in'],possible_move:['might move to','might move to'],
  colour:['is','are'],age:['is','are'],moved_with:['moved with','moved with']
};
function clause(h,subjects=[h.subject],objects=[h.value],two=false){
  const person=list(subjects),value=list(objects);
  if(h.relation==='move_reason')return person+' moved '+(/^(?:to |in order to |so that )/i.test(value)?value:'because '+value);
  if(h.relation==='move_time')return person+' moved '+(/^(?:last|this|next|yesterday|today|on |in )/i.test(value)?value[0].toLowerCase()+value.slice(1):'on '+value);
  if(h.relation==='location'){
    // A temporary stay never entails residence. Keep ambiguous place wording neutral.
    const stayed=/\b(?:stayed|remained|left behind)\b/iu.test(h.sourceText);
    return person+(stayed?' stayed in ':' '+(subjects.length>1?'are':'is')+' in ')+value;
  }
  if(h.relation==='owns'&&objects.length===1&&/^[a-z]/u.test(value)){
    const article=/^[aeiou]/u.test(value)?'an':'a';
    return person+(subjects.length>1?' own ':' owns ')+article+' '+value;
  }
  const forms=verbs[h.relation];
  if(!forms)return '';
  const verb=forms[Number(subjects.length>1)];
  const quantity=h.relation==='age'?(value==='1'||value==='one'?' year old':' years old'):'';
  return person+(two&&subjects.length===2?' both ':' ')+verb+' '+value+quantity;
}
function combine(edges){
  const byFact=[...new Map(edges.map(h=>[h.id,h])).values()];
  const first=byFact[0];
  if(!first)return '';
  const subjects=unique(byFact.map(h=>h.subject)),objects=unique(byFact.map(h=>h.value));
  if(byFact.every(h=>h.relation===first.relation)&&verbs[first.relation]){
    if(objects.length===1)return clause(first,subjects,objects,true);
    if(subjects.length===1&&first.relation!=='age')return clause(first,subjects,objects);
  }
  // Only join facts with their original partners. A cross-product invents relationships.
  const clauses=byFact.map(h=>clause(h));
  if(clauses.includes(''))return '';
  return clauses.length===2?clauses.join(', and '):clauses.join('. ');
}
function quote(doc,a){
  const spans=new Map(),cp=Array.from(doc.text);
  const wanted=new Set(a.evidence||[]);
  for(const f of doc.facts){
    if(!wanted.has(f.id))continue;
    const [lo,hi]=f.source?.span||[];
    if(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=0&&hi<=cp.length&&hi>lo)spans.set(lo,cp.slice(lo,hi).join(''));
  }
  return [...spans].sort(([k],[j])=>k-j).map(([,s])=>s).join(' ');
}
function verifiedPaths(doc,a){
  if(!a.paths?.length||a.revision!=null&&a.revision!==doc.revision||a.documentId&&a.documentId!==doc.id)return null;
  const cp=Array.from(doc.text);
  const groups=[];
  for(const path of a.paths){
    if(!path.length)return null;
    const group=[];
    for(const hop of path){
      const f=doc.facts.find(f=>f.id===hop.id);
      if(!f||!a.evidence?.includes(f.id)||f.relation!==hop.relation||f.value!==hop.value||f.subjectName!==hop.subject||
         f.negation||f.supersededBy||(f.status&&f.status!=='asserted'&&!(f.status==='passage'&&f.relation==='wants_to_visit'&&f.modality==='intention')&&!(f.status==='possible'&&f.relation==='possible_move')))return null;
      const [lo,hi]=f.source.span;
      if(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<0||lo>=hi||hi>cp.length)return null;
      if(f.revision!=null&&f.revision!==doc.revision||f.documentId&&f.documentId!==doc.id)return null;
      const source=cp.slice(lo,hi).join('');
      if(f.wording!=null&&source!==f.wording)return null;
      if(hop.source?.span&&String(hop.source.span)!==String(f.source.span))return null;
      group.push({...hop,sourceText:source});
    }
    groups.push(group);
  }
  const ends=unique(groups.map(xs=>xs.at(-1)).map(h=>h.inverse?h.subject:h.value));
  return same(ends,unique(a.values||[]))?groups:null;
}
function missing(a){
  const choices=unique((a.candidates||[]).map(x=>typeof x==='string'?x:x?.name).filter(Boolean));
  if(a.action==='CLARIFY'){
    if(a.reason==='conflicting_evidence')return choices.length?'The passage gives different answers. Should I use '+list(choices,'or')+'?':'The passage gives different answers. Which should I use?';
    return choices.length>1?'Did you mean '+list(choices,'or')+'?':'Who did you mean?';
  }
  if(a.action==='UNSUPPORTED')return 'I can’t answer that kind of question from a passage yet.';
  if(a.reason==='relation_disagreement')return 'I’m unsure which detail you want. Could you rephrase that?';
  if(a.route?.steps?.length>1||['missing_link','cycle','missing_step'].includes(a.reason))return 'I can’t trace that whole connection in the passage.';
  const s=clean(a.route?.start||a.subject);
  if(!s)return 'I couldn’t find an answer in the passage.';
  const step=a.route?.steps?.[0];
  const rel=step?.relation||a.relation;
  const gap=(step?.inverse||a.inverse)?
    {trusts:'who trusts '+s,follows:'who follows '+s,knows:'who knows '+s,helps:'who helps '+s,owns:'who owns '+s,
     visited:'who visited '+s,lives_in:'who lives in '+s,works_in:'who works in '+s}:
    {trusts:'who '+s+' trusts',follows:'who '+s+' follows',helps:'who '+s+' helps',knows:'who '+s+' knows',owns:'what '+s+' owns',
     lives_in:'where '+s+' lives',works_in:'where '+s+' works',visited:'where '+s+' visited',origin:'where '+s+' lived before',
     wants_to_visit:'where '+s+' wants to visit',possible_move:'where '+s+' might move',age:'how old '+s+' is',
     move_time:'when '+s+' moved',move_reason:'why '+s+' moved',colour:'what colour '+s+' is'};
  return gap[rel]?'The passage doesn’t say '+gap[rel]+'.':'I couldn’t find an answer in the passage.';
}
function render(doc,a,mode='conversation'){
  const prior=a.text||'';
  let raw='',template=prior,fallback='';
  const cited=a.action==='ANSWER'?quote(doc,a):'';
  if(a.action!=='ANSWER'){
    const text=missing(a);
    template=prior||text;
    raw=prior&&a.reason!=='relation_disagreement'&&a.action!=='UNSUPPORTED'?prior:text;
    if(a.reason==='relation_disagreement')template=raw;
  }else if(a.route&&a.paths?.length){
    const groups=verifiedPaths(doc,a);
    if(!groups){
      // Do not turn an inconsistent presentation record into a factual reply.
      fallback='unverified_path';
      template='I couldn’t verify that answer against the passage.';
    }else{
      const last=groups.map(p=>p.at(-1));
      const end=combine(last);
      const nested=groups.some(p=>p.length>1);
      const values=unique(a.values);
      template=end?end+'.':list(values)+'.';
      raw=template;
      if(nested&&groups.length===1){
        const path=groups[0];
        const first=path.slice(0,-1);
        const prefix=combine(first);
        if(path.length===2&&prefix&&end&&path[0].id!==path[1].id){
          raw=list(values)+'. '+prefix+', and '+end+'.';
        }else if(prefix&&end&&first.every(h=>h.id!==last[0].id)){
          raw=template+' '+prefix+'.';
        }
      }else if(nested&&last.length>1){
        const prefix=combine(groups.flatMap(path=>path.slice(0,-1)));
        if(prefix&&end&&prefix!==end&&prefix.length<160)raw=template+' '+prefix+'.';
      }
      if(!end)fallback='value_only';
    }
  }else{
    // Older proof types include moved-with links and owner inference. Preserve that wording.
    template=prior||'I couldn’t verify that answer against the passage.';
    raw=prior;
    if(!prior)fallback='no_wording';
  }
  a.raw=raw;a.template=template;a.fallback=fallback;
  a.validated=fallback?template:raw;
  a.quote=fallback==='unverified_path'?'':cited;
  a.text=mode==='quote'&&a.quote?a.quote:mode==='template'?template:a.validated;
  return a;
}
root.Replies21={render};
if(typeof module!=='undefined'&&module.exports)module.exports=root.Replies21;
})(globalThis);
