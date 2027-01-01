// Current-chat possession only. A date without a year is in one Monday–Sunday week.
const days='Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');
const wd=days.join('|');
const fold=x=>x.normalize('NFC').toLowerCase().replaceAll('’',"'");
const eq=(a,b)=>fold(a)===fold(b);
const day=x=>days.find(d=>eq(d,x));
const rank=x=>days.indexOf(day(x));
const name=String.raw`[\p{L}\p{M}'’-]+(?: [\p{L}\p{M}'’-]+)?`;
const word=String.raw`[\p{L}\p{M}-]+(?: [\p{L}\p{M}-]+)?`;
const rx=s=>new RegExp(s,'iu');
const hooks=rx('^(?:actually[,:]? |correction[,:]? |to correct that[,:]? )?(?:on )?('+wd+')[,:]? (.+)$');
const future=rx('^('+name+'?) (will|might|may|could|plans? to|hopes? to|hoped to|wanted to|intends? to) (borrow|move|visit|lend|return|hand|give)\\b(.*)');
const lent=rx('^('+name+'?) (lent|loaned|gave|handed) ('+name+'?) (?:a|an|the|my|her|his) ('+word+')$');
const gave=rx('^('+name+'?) (handed|passed|gave|returned|lent|loaned) (?:over )?(?:(?:the|a|an|my|her|his) ('+word+'?)|(it)) (?:back |over )?to ('+name+')$');
const when=rx('\\b('+wd+')(?:[’\\x27]s)?\\b');
const month=/\bin (January|February|March|April|May|June|July|August|September|October|November|December)\b/i;
const change=/^(?:actually|correction|to correct that)\b/i;
const statusPlan=/^(?:may|might|could)$/i;
function parts(text){
  return Array.from(text.matchAll(/[^.!?;\n]+[.!?;]*/gu),m=>{
    const span=m[0].trim(),start=m.index+m[0].indexOf(span);
    return {start,end:start+span.length,span};
  }).filter(e=>e.span);
}
export function graph(history,question='',max=128){
  const offset=Math.max(0,history.length-64);
  const nodes=[],edges=[],constraints=[],superseded=new Set();
  let focus='',limit=false;
  function add(e){if(nodes.length>=max){limit=true;return false}nodes.push(e);return true}
  const all=history.slice(offset).map(([u])=>parts(u));
  all.push(parts(question).slice(0,-1));
  for(const [ix,statements] of all.entries())for(const src of statements){
    const {span,start}=src;
    if(span.endsWith('?'))continue;
    const text=span.replace(/[.!;]+$/,'');
    const row={...src,sourceTurn:offset+ix,id:'event/'+(ix+offset)+'/'+start,source:'visible',relation:'event',polarity:'positive'};
    const ordering=text.match(rx('^('+wd+') (?:came |was |is )?(before|after) ('+wd+')$'));
    if(ordering){
      const pair=[day(ordering[1]),day(ordering[3])];
      constraints.push(eq(ordering[2],'before')?pair:pair.reverse());
      continue;
    }
    const hook=text.match(hooks),time=hook?day(hook[1]):day(text.match(when)?.[1]||'')||text.match(month)?.[1]||'';
    let body=(hook?hook[2]:text).replace(change,'').replace(/^[,:\s]+/,'');
    const plan=body.match(future);
    if(plan){
      const [,actor,modal,action,tail]=plan;
      const object=tail.match(/^\s+(?:the|an?) ([\p{L}-]+)/iu)?.[1]||(/^\s+it\b/i.test(tail)?focus:'');
      add({...row,time,actor,action:fold(action),object,recipient:'',cause:'',destination:tail.match(/\bto (.+?)(?: in | on |$)/)?.[1]||'',
           status:statusPlan.test(modal)?'possible':'plan'});
      continue;
    }
    if(!time||rank(time)<0)continue;
    const because=body.match(/ because (.+)$/i);
    const cause=because?.[1]||'';
    body=body.slice(0,because?.index??body.length).replace(/ for (?:the |a |one )?(?:week|day|night|weekend)$/i,'');
    const a=body.match(lent),b=body.match(gave);
    const brief=body.match(rx('^('+name+') (?:got|received|took) (?:the ('+word+')|it)(?:,? (?:not|instead of) '+name+')?$'));
    let actor=a?.[1]||b?.[1],recipient=a?.[3]||b?.[5]||brief?.[1];
    const object=a?.[4]||b?.[3]||brief?.[2]||focus;
    if(!recipient||!object||/^(?:the|a|it|they|someone|nobody|we|she|he|you|I)$/i.test(recipient))continue;
    const previous=nodes.filter(t=>t.status==='completed'&&eq(t.object,object)&&t.time===time&&!superseded.has(t.id));
    const corrected=change.test(text)||change.test(hook?.[2]||'')||!!brief&&/\b(?:instead of|not)\b/i.test(text);
    if(brief){
      if(!corrected||previous.length!==1)continue;
      actor=previous[0].actor;
    }
    if(!actor||/\b(?:if|maybe|not|never|says|said|would|could|possibly|reportedly|thinks|might)\b/i.test(actor))continue;
    focus=object;
    const verb=a?.[2]||b?.[2]||previous[0]?.action||'gave';
    const node={...row,actor,time,recipient,object,action:fold(verb),status:'completed',cause,subject:actor,value:recipient};
    if(!add(node))continue;
    if(corrected&&previous.length===1){
      superseded.add(previous[0].id);
      edges.push({from:node.id,to:previous[0].id,type:'corrects'});
    }
    if(cause)edges.push({from:node.id,to:node.id+'/reason',type:'because',span:cause,start:src.start+span.lastIndexOf(cause),end:src.start+span.lastIndexOf(cause)+cause.length});
  }
  const live=nodes.filter(t=>!superseded.has(t.id)&&t.status==='completed')
    .sort((a,b)=>rank(a.time)-rank(b.time)||a.sourceTurn-b.sourceTurn||a.start-b.start);
  const previous=new Map();
  for(const t of live){
    const prev=previous.get(fold(t.object));
    if(prev){
      edges.push({from:prev.id,to:t.id,type:'precedes'});
      if(eq(prev.recipient,t.actor))edges.push({from:prev.id,to:t.id,type:'transfer'});
    }
    previous.set(fold(t.object),t);
  }
  // The fixed week supplies the other precedence edges. An inverted or
  // reflexive edge closes a cycle in this order.
  const cycle=constraints.some(([a,b])=>rank(a)>=rank(b));
  return {nodes,live,edges,focus,cycle,limit,offset};
}

export function eventQuery(question){
  const tail=parts(question).at(-1)?.span||'';
  const q=tail.replace(/[?.!]+$/,'').trim();
  let m=q.match(rx('^who (?:held|had|has|was holding|got|received) (?:the ('+word+'?)|(it)) (?:on|after|following|at the end of) ('+wd+')(?:[’\\x27]s)?(?: handover| transfer| return)?$'));
  if(m)return {kind:'holder',object:m[1],time:day(m[3])};
  m=q.match(rx('^why did ('+name+'?) (?:hand|pass|give|return|lend) (?:over )?(?:the ('+word+'?)|it)(?: over| back)?(?: to '+name+'?)?(?: on ('+wd+'))?$'));
  if(m)return {kind:'cause',actor:m[1],object:m[2],time:m[3]&&day(m[3])};
  m=q.match(rx('^did (?:the )?('+wd+') (?:loan|handover|transfer) (?:happen|take place|go ahead)$'));
  if(m)return {kind:'loan',time:day(m[1])};
  m=q.match(rx('^did ('+name+'?) (?:actually )?borrow (?:the ('+word+')|it) on ('+wd+')$'));
  if(m)return {kind:'loan',actor:m[1],object:m[2],time:day(m[3])};
  if(/^who (?:owns|is the owner of) (?:the |this |that |it)/i.test(q))return {kind:'ownership'};
}

export function trace(history,question,options={}){
  const ask=eventQuery(question);
  if(!ask)return null;
  const g=graph(history,question,options.maxEvents??128);
  const plan={type:'event',expected:ask.kind,anchor:ask.actor||'',relations:['event'],...ask};
  const base={plan,events:g.nodes,edges:g.edges,reason:'',value:null,evidence:[],status:'unknown'};
  const fail=(reason,status='unknown',evidence=[])=>({...base,status,reason,evidence});
  if(g.limit)return fail('There were too many events. Could you repeat the transfers?','exhausted');
  if(g.cycle)return fail('The dates conflict. Which handover came first?','clarify');
  if(ask.kind==='ownership')return fail('The story describes possession. Ownership is unknown.');
  const obj=ask.object||g.focus;
  if(!obj)return fail('Which object do you mean?','clarify');
  const items=g.live.filter(t=>eq(t.object,obj));
  const targets=items.filter(t=>(!ask.time||eq(t.time,ask.time))&&(!ask.actor||eq(ask.kind==='loan'?t.recipient:t.actor,ask.actor)));
  if(!targets.length){
    const future=g.nodes.filter(e=>e.status!=='completed'&&e.time===ask.time&&(!e.object||eq(e.object,obj)));
    if(future.length)return fail('That was a plan. I have no evidence it happened.','unknown',future);
    return fail('Which transfer happened on that day?');
  }
  if(targets.length>1)return fail('Which handover do you mean?','clarify',targets);
  const end=targets[0],seen=new Set(),proof=[];
  for(const t of items){
    if(proof.length>=(options.maxSteps??64)||seen.has(t.id))return fail('The event search reached its limit.','exhausted',proof);
    seen.add(t.id);
    const prev=proof.at(-1);
    proof.push(t);
    if(!prev&&!['lent','loaned'].includes(t.action))
      return fail('Who first lent the '+obj+' to '+t.actor+'?','unknown',proof);
    if(prev&&(prev.time===t.time||!eq(prev.recipient,t.actor)))
      return fail(prev.time===t.time?'Which transfer happened first on '+t.time+'?':prev.recipient+' had the '+obj+'. How did '+t.actor+' get it?','clarify',proof);
    if(t.id===end.id)break;
  }
  if(ask.kind==='cause'&&!end.cause)return fail('No reason was stated.','unknown',proof);
  const value=ask.kind==='cause'?end.cause:ask.kind==='loan'?'yes':end.recipient;
  const prefix=proof.map(t=>t.time+': '+t.actor+' gave '+t.recipient+' the '+t.object+
    (ask.kind==='cause'&&end===t?' because '+end.cause:'')+'.').join(' ');
  const exact=ask.kind==='cause'?'Because '+value+'.':ask.kind==='loan'?'Yes.':value+' had the '+obj+' after '+end.time+'.';
  return {...base,evidence:proof,value,status:'verified',reason:'Complete sequence',prefix,exact};
}
