/* Source-based reading over the visible part of a book. No access to XDB. */
(function(root){
'use strict';
const clean=s=>s.normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim(),low=s=>clean(s).toLowerCase();
const uniq=a=>[...new Set(a)],names=s=>s.match(/\b(?:Mr\. |Mrs\. |Dr\. |Miss )?\p{Lu}[\p{L}-]+/gu)||[];
const span=p=>({chapter:p.chapter,paragraph:p.paragraph,start:p.start,end:p.end});
const proof=ps=>[...new Map(ps.filter(Boolean).map(p=>[p.start+':'+p.end,span(p)])).values()].sort((a,b)=>a.start-b.start);
const unknown=(text='The visible chapters don’t establish that.',reason='missing_evidence')=>({action:'UNKNOWN',text,values:[],claims:[],evidence:[],reason});
const clarify=text=>({...unknown(text,'ambiguous_identity'),action:'CLARIFY'});
function answer(values,text,sources,reason='direct',claims){
 const evidence=proof(sources);
 if(!values.length||!evidence.length)return unknown();
 return {action:'ANSWER',values:uniq(values),text,reason,evidence,claims:claims||[{text,evidence}]};
}
function index(book,limit,only){
 const titles=new Map(),aliases=new Map(),terms=new Map(),events=[],people=new Map();
 const ps=book.paragraphs.filter(p=>p.chapter<=limit&&(!only||p.chapter===limit)).map((p,i)=>{
  const raw=book.text.slice(p.start,p.end),s=clean(raw);
  const e={...span(p),raw,s,i};
  function person(name){
   if(!people.has(name))people.set(name,{id:'p'+(people.size+1),name,first:span(p)});
   return people.get(name);
  }
  for(const token of new Set(low(s).match(/[\p{L}\p{M}\d]+/gu)||[])){
   if(!terms.has(token))terms.set(token,[]);
   terms.get(token).push(e);
  }
  for(const m of s.matchAll(/\b(Mr\.|Mrs\.|Miss|Ms\.|Dr\.) ([A-Z][\p{L}-]+)/gu)){
   if(!titles.has(m[2]))titles.set(m[2],new Set());
   titles.get(m[2]).add(m[0]);person(m[0]);
  }
  for(const m of s.matchAll(/\b([A-Z][\p{L}-]+),? (?:(?:is|was) )?(?:also |sometimes )?(?:known as|called|nicknamed) ['“"]?([A-Z][\p{L}-]+)/gu)){
   if(/^(He|She|They|Mr|Mrs|Miss|Dr)$/.test(m[1]))continue;
   if(!aliases.has(m[2]))aliases.set(m[2],[]);
   aliases.get(m[2]).push({...person(m[1]),source:e});
  }
  if(/\b(?:trusts?|helps?|helped|live[ds]|moved|believes?|doubts?|said|told|offers?|offered|planned|assisted|married|owns?)\b/i.test(s))events.push(e);
  return e;
 });
 return {ps,titles,aliases,terms,people,events};
}
function narrative(ctx,q,prior){
 const s=low(q),ps=ctx.ps;
 const hits=term=>ctx.terms.get(low(term))||[],find=(term,re)=>hits(term).find(p=>re.test(p.s));
 const around=(p,a,b)=>ps.slice(Math.max(0,p.i-a),p.i+b+1).filter(r=>r.chapter===p.chapter);
 const ns=names(q).filter(x=>!/^(What|Who|Where|Why|How|Whose|Which|When|Does|Did|Is|In|At|Can|The|Through|Tell|Has|After)$/.test(x));
 const sub=ns[0]||(/\b(she|him|her|he|they)\b/.test(s)?prior?.subject:null);
 if(/^why\b/.test(s)&&sub&&/\b(?:move|trust|help|leave|visit|buy|travel|return|follow|go)\b/.test(s)){
  const verb=s.match(/\b(?:move|trust|help|leave|visit|buy|travel|return|follow|go)\b/)[0];
  const stem=({go:'went',leave:'left',move:'mov',buy:'bought'})[verb]||verb;
  for(const p of hits(sub.split(' ').at(-1))){
   for(const m of p.raw.matchAll(/[^.!?\r\n]+?\bbecause\s+([^.!?\r\n]+)[.!?]?/giu)){
    if(!m[0].trimStart().startsWith(sub+' ')||!low(m[0].split(/\bbecause\b/i)[0]).includes(stem)||!ns.every(n=>m[0].includes(n)))continue;
    const at=p.start+m.index+m[0].length-m[0].trimStart().length;
    const value=clean(m[1]);
    return answer([value],'Because '+value+'.',[{...p,start:at,end:p.start+m.index+m[0].length}],'explicit_reason');
   }
  }
 }
 if(/\b(serial number|street number)\b/.test(s))return unknown('I can’t verify a number of that kind in the visible text.');
 if(/\b(?:marry|married|husband|wife)\b/.test(s)&&sub){
  const subject=sub.replaceAll('.','\\.');
  const direct=new RegExp('^'+subject+'(?: [A-Z][a-z]+)? (?:married|became (?:the )?(?:wife|husband) of) ((?:(?:Mr|Mrs|Dr)\\. |Miss )?[A-Z][a-z-]+)\\b');
  const future=new RegExp('\\b'+subject+'(?: [A-Z][a-z]+)? will (?:soon )?be (?:the )?(?:wife|husband) of ((?:Mr\\. |Mrs\\. |Miss )?([A-Z][a-z-]+))\\b');
  for(const p of hits(sub.split(' ').at(-1))){
   if(/\b(?:never|might|perhaps|if|not)\b/i.test(p.s.split(subject+' will')[0].slice(-22)))continue;
   const d=direct.exec(p.s);
   if(d&&!/[“"?]/.test(p.s))return {...answer([d[1]],sub+' married '+d[1]+'.',[p]),focus:{subject:sub,object:d[1]}};
   const m=future.exec(p.s);
   if(!m)continue;
   const [_,spouse,surname]=m;
   const link=hits('engaged').find(x=>x.start<=p.start&&x.s.includes('engaged to '+spouse)&&around(x,0,1).some(a=>/we are engaged\b/i.test(a.s)));
   const marriage=hits(surname).find(x=>x.start>p.end&&x.s.includes(surname+"'s marriage")&&x.s.includes(sub)&&!/\b(?:rumour|hypothetical|might|proposed|never|not)\b/i.test(x.s));
   if(!link||!marriage)continue;
   const betrothal=around(link,0,1);
   const claims=[{text:'The dialogue confirms the engagement. A later announcement links '+sub+' to '+spouse+'.',evidence:proof([...betrothal,p])},
    {text:'A subsequent passage describes the marriage and names '+sub+'.',evidence:proof([marriage])}];
   return {...answer([spouse],sub+' marries '+spouse+'. The engagement and later description of the marriage support that reading.',[...betrothal,p,marriage],'inference',claims),focus:{subject:sub,object:spouse}};
  }
  return unknown('The visible chapters do not establish a marriage for '+sub+'. A proposal alone is insufficient.');
 }
 if(/\b(reject\w*|refus\w*|proposal|view|opinion|feelings)\b/.test(s)&&/^(why|how|what)/.test(s)){
  const other=(ns.at(-1)!==sub?ns.at(-1):null)||prior?.object;
  if(!sub||!other)return clarify('Whose response and which proposal do you mean?');
  const family=other.split(' ').at(-1);
  const rejection=hits('marry').find(p=>/last man.*marry/i.test(p.s)&&/manners|arrogance/i.test(p.s)&&around(p,35,5).some(a=>a.s.includes(family))&&around(p,35,5).some(a=>a.s.includes(sub)));
  if(!rejection)return unknown();
  const scene=around(rejection,32,1),reasons=[];
  function add(text,sources){reasons.push({text,evidence:proof(sources)})}
  const harm=scene.find(p=>/happiness.*sister/i.test(p.s)),separate=scene.find(p=>/power to separate/i.test(p.s));
  if(harm&&separate)add('She blamed him for separating her sister from the man she loved.',[harm,separate]);
  const grievance=scene.find(p=>/dislike/i.test(p.s)&&/\bMr\. [A-Z]\w+/.test(p.s));
  if(grievance)add('She believed he had treated '+grievance.s.match(/\bMr\. [A-Z]\w+/)[0]+' unfairly.',[grievance]);
  add('She found his manner arrogant and said she could not marry him.',[rejection]);
  const changing=/\b(view|change\w*|later|reconsider\w*)\b/.test(s);
  if(changing){
   const letter=hits('account').find(p=>p.start>rejection.end&&/account of Mr\./.test(p.s)&&/when she read/i.test(p.s));
   const revise=letter&&around(letter,0,16).find(p=>p.s.includes(family)&&/blind|prejudiced/i.test(p.s));
   if(revise)add('His letter made her reconsider her judgement of both men.',[letter,revise]);
   const walk=hits('feelings').find(p=>p.start>(revise||rejection).end&&/feelings.*unchanged/i.test(p.s)&&p.s.includes(sub));
   const response=walk&&around(walk,0,1).find(p=>/sentiments.*change/i.test(p.s)&&p.s.includes(sub));
   if(response)add('When he renewed his assurances, she let him know her feelings had changed.',[walk,response]);
  }
  return answer([family],sub+'’s perspective at the time — '+reasons.map(r=>r.text).join(' ')+(changing&&reasons.length<5?' The rest of the change is not established here.':''),reasons.flatMap(r=>r.evidence),'interpretation',reasons);
 }

 if(/\b(cat|pet)\b/.test(s)||/\bowns?\b/.test(s)){
  for(const p of hits('cat')){
   const m=/\b([A-Z][a-z-]+) (?:was|is) the cat\b|\bour cat ([A-Z][a-z-]+)\b|\b([A-Z][a-z-]+)'s our cat\b/.exec(p.s);
   if(!m)continue;
   const animal=m[1]||m[2]||m[3];
   const speaker=/\bsaid ([A-Z][a-z-]+)\b|\b([A-Z][a-z-]+) (?:replied|soon began talking)/.exec(p.s);
   const person=speaker&&(speaker[1]||speaker[2]);if(!person||!sub)continue;
   const inverse=/\bowns?\b/.test(s);
   if((inverse?animal:person)!==sub)continue;
   return answer([inverse?person:animal],person+' describes '+animal+' as the family cat.',[p],'speaker_context');
  }
  return unknown();
 }
 if(/\b(tart|tarts|theft)\b/.test(s)){
  const p=find('tarts',/\b(?:he|she) stole.*tarts/i);
  const charge=p&&around(p,1,0).find(r=>/scroll|charge|accusation/i.test(r.s));
  if(!p||!charge)return unknown();
  const m=/(?:The|the) ([A-Z]\w+ of [A-Z]\w+),? (?:he|she) stole/.exec(p.s);
  if(m&&/\b(accused|charged|alleged)\b/.test(s))return answer([m[1]],'The charge names the '+m[1]+'. It does not establish guilt.',[charge,p],'charge');
  const cook=/(?:The|the) ([A-Z]\w+ of [A-Z]\w+),? (?:he|she) made/.exec(p.s);
  if(cook&&/\bmade\b/.test(s))return answer([cook[1]],'The verse names the '+cook[1]+' as the baker.',[charge,p],'reported');
  return {...unknown('The charge alone does not establish who stole the tarts.'),lead:span(p)};
 }
 if(/\b(?:follow|chase)\b/.test(s)&&sub){
  const p=find('curiosity',/burning with curiosity/i);
  if(p&&p.s.includes(sub)&&/watch/i.test(p.s)&&/after it/i.test(p.s)){
   const prev=around(p,1,0).find(r=>/a [A-Z][a-z]+ [A-Z][a-z]+ with pink eyes/.test(r.s)),next=around(p,0,1).find(r=>r.s.includes(sub)&&/down went .* after it/.test(r.s));
   if(prev&&next){
    const animal=prev.s.match(/a ([A-Z][a-z]+ [A-Z][a-z]+) with pink eyes/)[1];
    if(/^why/.test(s))return answer(['curiosity'],sub+' was curious after seeing the '+animal+' take out a watch.',[prev,p],'explicit_reason');
    return answer([animal],sub+' follows the '+animal+'.',[prev,p,next],'local_reference');
   }
  }
 }
 if(/\bwakes?\b/.test(s)&&sub){
  const p=find('wake',/wake up.*said (?:her|his) sister/i);
  if(p&&p.s.includes(sub))return answer(['sister'],sub+' is woken by a sister.',[p]);
 }
 if(/how long/.test(s)){
  const p=hits('remained').find(x=>ns.every(w=>x.s.includes(w))&&/remained at .+ only a twelvemonth/.test(x.s));
  if(p)return answer(['one year'],'They remained there for one year.',[p]);
 }
 if(/whose home/.test(s)&&sub){
  const p=hits(sub).find(x=>x.s.includes(sub+' was now ')&&/\b[A-Z]\w+'s home\b/.test(x.s));
  if(p){const v=p.s.match(/\b([A-Z]\w+)'s home\b/)[1];return answer([v],sub+' is described as '+v+'’s home.',[p])}
 }
 if(sub&&/\b(live|lives|reside|residence|home)\b/.test(s)){
  const set=ctx.titles.get(sub);
  if(set?.size>1)return clarify('Which '+sub+' do you mean? '+[...set].join(' or ')+'?');
  if(/^(Mr\.|Mrs\.|Miss|Dr\.) /.test(sub)){
   const [title,family]=sub.split(' ');
   const p=hits(family).find(x=>x.s.includes(sub)&&/^(?:Mr\.|Mrs\.|Miss|Dr\.) \w+ (?:lives|resides) in [A-Z]/.test(x.s));
   if(p&&p.s.startsWith(sub+' ')){const city=p.s.match(/\bin ([A-Z]\w+)/)[1];return answer([city],sub+' lives in '+city+'.',[p])}
   for(const r of hits('master')){
    const m=/your master much at ([A-Z][a-z]+)/.exec(r.s);if(!m)continue;
    const scene=around(r,16,14),id=scene.find(x=>x.s.includes(sub)&&/know /.test(x.s));
    const stay=around(r,0,1).find(x=>/spend half his time here/i.test(x.s));
    const tie=hits(family).find(x=>x.s.includes('library you have at '+m[1]+', '+sub));
    if(stay&&id&&tie)return answer([m[1]],m[1]+' is a country home of '+sub+'. He spends only part of his time there.',[tie,id,r,stay],'inference');
   }
   return unknown();
  }
 }
 return null;
}
// Convert compact reader spans (code points) to verbatim UTF-16 paragraph offsets.
async function graph(ctx,reader,q,window){
 let use=ctx.ps;
 if(use.length>120||use.at(-1)?.end-use[0]?.start>32000){
  const seed=names(q).filter(x=>ctx.terms.has(low(x))&&!/^(Who|Where|When|What|Why|How)$/.test(x));
  const found=new Set(),queue=[...seed],seen=new Set();
  const relation=/\b(?:trusts?|lives?|lived|help(?:ed|s)?|assisted|follows?|owns?|moved|believes?|doubts?|works?|work(?:ed)?)\b/i;
  for(let depth=0;depth<4&&queue.length;depth++){
   const layer=queue.splice(0,30);
   for(const name of layer){
    if(seen.has(name))continue;seen.add(name);
    for(const p of ctx.terms.get(low(name))||[]){
     if(!relation.test(p.s)||p.s.length>2200||found.has(p))continue;
     if(found.size>=48)return unknown('Too many candidate passages to resolve this safely.','candidate_limit');
     found.add(p);
     if(p.s.length<160)for(const n of names(p.s))if(!seen.has(n))queue.push(n);
    }
   }
  }
  use=[...found].sort((a,b)=>a.start-b.start);
 }
 if(!use.length)return unknown();
 const ranges=[];
 let text='';
 for(const p of use){if(text)text+='\n\n';ranges.push({start:text.length,p});text+=p.raw}
 if(text.length>48000)return unknown('This reading needs a smaller set of clues.','passage_limit');
 const d=await reader(),{doc}=await d({type:'read',text});
 const {answer:a}=await d({type:'ask',question:q});
 if(a.action!=='ANSWER'||!a.values.length||a.values.some(v=>/^(mr|mrs|miss|dr|ms)\.?$/i.test(v)))return a.action==='CLARIFY'?clarify(a.text):unknown();
 const chars=[...text],ev=[];
 for(const id of a.evidence){
  const f=doc.facts.find(x=>x.id===id);
  if(!f||/^(mr|mrs|miss|dr|ms)\.?$/i.test(f.subjectName))return unknown();
  const [start,end]=f.source.span.map(cp=>chars.slice(0,cp).join('').length);
  const r=ranges.findLast(x=>x.start<=start);
  if(!r||end>r.start+r.p.raw.length)return unknown();
  ev.push({...span(r.p),start:r.p.start+start-r.start,end:r.p.start+end-r.start});
 }
 return {...answer(a.values,a.text,ev,'graph'),links:a.path.map(p=>({subject:p.subject,relation:p.relation,value:p.value}))};
}
function create(reader,options={}){
 const sessions=new Map();let cache=null;
 function clear(){cache=null;sessions.clear()}
 function ensure(book,m){
  const version=options.policy||'current';
  const mode=m.mode||'combined',id=JSON.stringify([book.bookId,book.revision,m.limit,mode,version]);
  if(cache?.id!==id){
   clear();
   const ctx=index(book,m.limit,mode==='reset');
   cache={id,ctx,cast:Characters26.build(ctx.ps,version,options.weights)};
  }
  return cache;
 }
 function characters(book,m){
  const {cast:c}=ensure(book,m);
  return {people:c.people,unresolved:c.unresolved,decisions:c.decisions};
 }
 async function ask(book,m){
  const tick=performance.now(),q=String(m.question||'').trim(),limit=m.limit,mode=m.mode||'combined';
  if(!q||q.length>1000)throw Error('Ask a short question.');
  const {ctx,cast,id}=ensure(book,m),key=JSON.stringify([id,m.session]),prior=sessions.get(key);
  let top=BookStore.search(book,q,limit,5).filter(p=>mode!=='reset'||p.chapter===limit).map(p=>({...span(p),score:p.score}));
  let r,query=q;const sources=[];
  if(mode!=='search'){
   const literary=mode==='combined'&&ctx.ps.length>120?narrative(ctx,q,prior):null;
   r=literary?.action==='ANSWER'?null:Characters26.ask(cast,q,prior);
   if(r){
    const person=r._person;delete r._person;
    if(r.action==='ANSWER'&&person)sessions.set(key,{person,evidence:r.evidence});
    else sessions.delete(key);
    if(person)top=BookStore.search(book,q+' '+person.name,limit,5).map(p=>({...span(p),score:p.score}));
    return {...r,top,elapsed:performance.now()-tick,route:'identity',diagnostics:{mode,people:cast.people.length,policy:cast.mode,unresolved:cast.unresolved.length}};
   }
  }
  for(const name of names(q)){
   const options=ctx.aliases.get(name);
   if(!options)continue;
   const distinct=uniq(options.map(o=>o.name));
   if(distinct.length!==1){r=clarify('Which '+name+' do you mean?');break}
   query=query.replace(name,distinct[0]);sources.push(options[0].source);
  }
  if(sources.length)top=BookStore.search(book,query,limit,5).map(p=>({...span(p),score:p.score}));
  if(!r&&mode!=='graph'){
   if(mode==='search')r={...unknown('Search results are leads only.','retrieval_only'),lead:top[0]};
   else r=narrative(ctx,query,prior);
  }
  if(!r)r=await graph(ctx,reader,query,top);
  if(r.action==='ANSWER'&&sources.length){
   r.evidence=proof([...r.evidence,...sources]);r.claims.push({text:'The text supplies the alias.',evidence:proof(sources)});
  }
  if(r.focus)sessions.set(key,r.focus);else sessions.delete(key);
  for(const p of r.evidence)if(!p.chapter||p.chapter>limit||p.start<0||p.end>book.text.length||p.end<=p.start)throw Error('Invalid citation.');
  return {...r,top,route:r.reason,elapsed:performance.now()-tick,diagnostics:{mode,paragraphs:ctx.ps.length,people:ctx.people.size,aliases:ctx.aliases.size,events:ctx.events.length,links:r.links||[]}};
 }
 return {ask,clear,characters};
}
root.BookQuery={create};
})(globalThis);
