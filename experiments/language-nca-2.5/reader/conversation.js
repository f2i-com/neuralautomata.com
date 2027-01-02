/* Post-study reader. Preserve the two frozen experiments and their scores. */
(function(root){
'use strict';
const D=root.Discourse25,words=ts=>ts.map(t=>t.w).join(' '),names=ts=>ts.filter(t=>t.name).map(t=>t.raw);
const has=(a,x)=>a.includes(x),unique=a=>[...new Set(a)];
function time(text){
 const s=text.toLowerCase();
 const at=/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/.exec(s);
 if(at&&Number(at[1])<24&&Number(at[2]||0)<60)return 60*(at[3]?Number(at[1])%12+(at[3]==='pm'?12:0):Number(at[1]))+Number(at[2]||0);
 for(const [k,v] of Object.entries({'midnight':0,'dawn':360,'breakfast':480,'morning':540,'before lunch':660,'before noon':660,'noon':720,'after lunch':780,'after noon':780,'afternoon':900,'dusk':1080,'evening':1140,'night':1260}))
  if(new RegExp('\\b'+k+'\\b').test(s))return v;
 return null;
}
function apply(doc,opt){
 D.apply(doc,opt);
 const {turns}=doc.discourse;
 const spoken=turns.filter(t=>t.speakers.length);
 for(const t of turns){
  const sent=doc.sentences[t.source.sentence-1],tokens=D.tokens(sent.text),s=words(tokens);
  t.minute=time(sent.text.split(/(?:told|said|spoke|whispered|replied)\b/i)[0]);
  if(/^speaking to /.test(s)&&s.includes(',')&&t.speakers.length>=2){
   const first=tokens.findIndex(v=>v.w===',');
   t.listeners=names(tokens.slice(0,first));t.speakers=t.speakers.filter(v=>!has(t.listeners,v));
   const f=doc.facts.find(f=>f.id===t.id);if(f)f.speaker=t.speakers[0];
   for(const e of doc.timeline.filter(e=>e.id===t.id)){e.speakers=t.speakers;e.speaker=t.speakers[0]}
  }
  if(t.speakers.length||t.claims.length||t.decision.label!=='hear')continue;
  const ix=tokens.findIndex(v=>/^(overheard|heard)$/.test(v.w));
  if(ix<0||tokens.length!==ix+2||!tokens[ix+1].name)continue;
  const who=tokens[ix+1].raw;
  const options=spoken.filter(r=>r.source.sentence<t.source.sentence&&has(r.speakers,who));
  t.heardFrom=who;
  if(options.length!==1)continue;
  const r=options[0];
  t.claims=r.claims;t.via=unique([...r.via,r.id]);t.reason='Linked to the only earlier message by '+who+'. Listening establishes no private belief.';
 }
 if(spoken.length>=2&&spoken.every(t=>t.minute!==null)&&unique(spoken.map(t=>t.minute)).length===spoken.length){
  spoken.sort((a,b)=>a.minute-b.minute);
  spoken.forEach((t,i)=>{t.order=i+1;t.timeProof=spoken.filter(x=>x!==t).map(r=>r.id)});
  turns.sort((a,b)=>(a.order||Infinity)-(b.order||Infinity));
 }
 return doc;
}
function answer(doc,state,q,model,n,opt={}){
 const base=()=>D.answer(doc,state,q,model,n,opt);
 const ts=D.tokens(q),s=words(ts),who=names(ts),{turns}=doc.discourse;
 if(!turns.length||!/\b(who|whose|whom|which|what)\b/.test(s))return base();
 const spoken=turns.filter(t=>t.speakers.length),rows=[];
 const finish=(kind,note,render=v=>v+'.')=>D.reply(doc,state,q,opt,kind,rows,who[0]||'',note,render);
 const withClock=t=>t.timeProof?{...t,via:unique([...t.via,...t.timeProof])}:t;
 const ordinal=/\b(first|second|third|fourth|last|earliest|latest)\b/.exec(s)?.[0];
 const rank=/last|latest/.test(ordinal)?spoken.length-1:Math.max(0,['first','second','third','fourth'].indexOf(ordinal));
 const ordered=ordinal&&spoken[rank],x=ts.findIndex(t=>/^(helped|helping|help|assisted)$/.test(t.w));
 if(ordered&&ordered.timeProof&&/\b(spoke|speak|speakers?)\b/.test(s)&&!/\b(relay\w*|inside|account|whose|statement|message|report|say|said|help\w*|address\w*)\b/.test(s)){
  for(const v of ordered.speakers)rows.push([v,withClock(ordered)]);
  return finish('order','Compare explicit same-day time cues in the outer conversation.',v=>v+' spoke '+ordinal+'.');
 }
 // A question about the report can state a position rather than a speaker's name.
 const embedded=/\b(inside|innermost|inner|original|retelling|relay\w*|pass along|account|version|story|statement|message|repeated)\b/.test(s);
 const outerScope=/\b(?:outside|excluding|apart from)\b/.test(s);
 const role=/\b(listener|addressee|recipient|address\w*|talking to|speaking to)\b/.test(s)?'listeners':
  /\b(whose (?:words|statement|message|report)|innermost speaker|original speaker|inner speaker)\b/.test(s)?'speakers':
  /\bhelper\b/.test(s)?'actors':/\breceived the help\b/.test(s)?'targets':
  /\bwho (?:actually )?(?:helped|assisted)\b/.test(s)?'actors':null;
 if(role&&embedded&&!outerScope&&(ordered||who.length)){
  const scope=ts.findIndex(t=>/^(?:inside|in|within|according|from)$/.test(t.w));
  const subject=scope>=0?names(ts.slice(scope+1))[0]:who[0];
  const item=x>=0&&ts[x+1]?.name?ts[x+1].raw:null;
  for(const t of spoken){
   if(ordered?t!==ordered:!has(t.speakers,subject))continue;
   for(const c of t.claims){
    if(c.polarity!=='positive'||c.status!=='completed')continue;
    const inner=c.layers.at(-1);
    if(!inner&&(/inside|innermost|original|whose/.test(s)||role==='listeners'||role==='speakers'))continue;
    if(inner&&/^(?:believe|doubt|reject|suspend)$/.test(inner.op))continue;
    if(item&&role==='actors'&&!has(c.targets,item))continue;
    const reference=who.filter(name=>name!==subject&&name!==item);
    if(reference.length&&!reference.every(v=>c.layers.some(l=>has([...l.speakers,...l.listeners],v))))continue;
    for(const v of inner?.[role]||c[role]||[])rows.push([v,ordered?withClock(t):t]);
   }
  }
  return finish('nested','Nested roles refer only to what the outer speaker reported.',v=>'The account identifies '+v+' as '+({actors:'giving help',targets:'receiving help',listeners:'the listener',speakers:'the speaker'})[role]+'.');
 }
 if((/\b(?:address|speaking to|talking to|speak directly to)\b/.test(s)&&who.length&&x<0&&!/\b(say|said|inside|according)\b/.test(s))||
   /\bdirectly from the speaker\b/.test(s)){
  const origin=x<0?who.at(-1):null;
  if(!origin&&x<0)return base();
  for(const t of spoken){
   if(t.overheard||origin&&!has(t.speakers,origin))continue;
   if(x>=0&&!t.claims.some(c=>c.polarity==='positive'&&c.status==='completed'&&has(c.actors,ts[x-1]?.raw)&&has(c.targets,ts[x+1]?.raw)))continue;
   for(const v of t.listeners)rows.push([v,t]);
  }
  return finish('listener','Only directly addressed listeners count.',v=>v+' was addressed directly.');
 }
 const heard=ts.findIndex(t=>/^(heard|overheard)$/.test(t.w));
 if(heard>=0&&ts[0].w==='who'&&names(ts.slice(0,heard)).length===0&&!/\b(according|account|did|not|never|before|after)\b/.test(s)){
  const only=ts[heard].w==='overheard';
  const origin=ts[heard+1]?.name&&/^(?:say|speak|speaking|tell|talk|report)$/.test(ts[heard+2]?.w)?ts[heard+1].raw:null;
  if(!origin&&x<0)return base();
  for(const t of turns){
   if(only&&!t.overheard||origin&&t.heardFrom!==origin&&!has(t.speakers,origin))continue;
   if(x>=0&&!t.claims.some(c=>c.polarity==='positive'&&c.status==='completed'&&has(c.actors,ts[x-1]?.raw)&&has(c.targets,ts[x+1]?.raw)))continue;
   for(const v of t.listeners)rows.push([v,t]);
  }
  return finish('listener','Distinguish addressees from people who overheard an earlier message.',v=>v+(only?' overheard the report.':' heard the report.'));
 }
 return base();
}
root.Discourse25={...D,apply,answer};
})(globalThis);
