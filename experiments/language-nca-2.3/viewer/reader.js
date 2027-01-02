/* Deterministic, document-local evidence store and dialogue planner.
   No persistence or model access is available to this module. */
(function(root) {
'use strict';
const version='reading-2.3';
const normal=s=>String(s||'').normalize('NFC').toLowerCase().replace(/[’]/gu,"'").replace(/\s+/gu,' ').trim();
const uniq=xs=>Array.from(new Set(xs));
const chars=s=>Array.from(s);
const slice=(s,span)=>chars(s).slice(...span).join('');
function offsets(s) {
  const units=[0],points=[0];
  let n=0;
  for(const c of s) {
    if(c.length===2)points.push(n);
    points.push(++n);
    units.push(units.at(-1)+c.length);
  }
  return {units,points};
}
function toUTF16(s,span) {
  const a=offsets(s).units;
  return span.map(i=>{ if(a[i]==null)throw new RangeError('Invalid code-point offset');return a[i]; });
}
function toCodePoints(s,span) {
  const {units,points}=offsets(s);
  return span.map(i=>{if(points[i]==null||units[points[i]]!==i)throw new RangeError('Invalid UTF-16 offset');return points[i];});
}
function segment(text,boundaries) {
  const a=chars(text),list=[];
  let start=0;
  function push(lo,hi) {
    while(lo<hi&&/\s/u.test(a[lo]))lo++;
    while(hi>lo&&/\s/u.test(a[hi-1]))hi--;
    if(hi>lo)list.push({sentence:list.length+1,text:a.slice(lo,hi).join(''),span:[lo,hi]});
  }
  if(boundaries) {
    for(const b of boundaries) {
      const [i,j]=b.span||b;
      if(i<start||j<=i||j>a.length)throw new RangeError('Invalid labelled boundaries');
      push(i,j);start=j;
    }
    return list;
  }
  for(let i=0;i<a.length;i++) {
    if(!/[.!?。！？\r\n]/u.test(a[i]))continue;
    if(a[i]==='.'&&(/\b(?:Mr|Mrs|Dr|Ms|St|Prof|Sr|Jr|Mt)$/u.test(a.slice(Math.max(start,i-6),i).join(''))||
        /\d/u.test(a[i-1])&&/\d/u.test(a[i+1])))continue;
    if(/[\r\n]/u.test(a[i])) {push(start,i);start=i+1;continue;}
    let j=i+1;
    while(j<a.length&&/[.!?！？”"»’')\]]/u.test(a[j]))j++;
    if(j===a.length||/\s/u.test(a[j])) {push(start,j);start=j;i=j-1;}
  }
  push(start,a.length);
  return list;
}
const part="[\\p{Lu}\\p{Lt}][\\p{L}\\p{M}\\p{Nd}_]*(?:[’'–-][\\p{L}\\p{M}\\p{Nd}_]+)*";
const name=part+'(?: +' +part+'){0,3}';
const pron='(?:[Ss]he|[Hh]er|[Hh]im|[Hh]is|[Hh]e|[Ii]t|[Tt]hey|[Tt]hem|[Tt]heir)';
const actor='(?:'+name+'|'+pron+')';
const day='(?:(?:[Ll]ast|[Tt]his|[Nn]ext|[Oo]n|[Ii]n) +)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|[Jj]anuary|[Ff]ebruary|[Mm]arch|[Aa]pril|[Mm]ay|[Jj]une|[Jj]uly|[Aa]ugust|[Ss]eptember|[Oo]ctober|[Nn]ovember|[Dd]ecember|[Yy]esterday|[Tt]oday|[Tt]omorrow|[Ww]eek|[Mm]onth|[Yy]ear|[12]\\d{3})';
const animal='(?:cat|kitten|dog|puppy|rabbit|bird|parrot|horse|fish|turtle|lizard|hamster|pet|pony|ferret|goat|mouse|rat|gecko|guinea pig|budgie|canary)';
const knownColours='(?:black|brown|white|grey|gray|green|yellow|orange|blue|silver|gold|golden|purple|pink|red|ginger|tan|cream|striped|spotted|tabby|calico|tortoiseshell|chestnut|russet|charcoal|sandy|beige|copper|rust|teal|brindle|black-and-white|snow-white)';
const links=new Set(['trusts','owns','moved_with','follows','helps','knows']);
const locationKeys=new Set(['lives_in','works_in','origin','location','visited','possible_move','wants_to_visit']);
const relations=new Set([...links,...locationKeys,'move_time','move_reason','colour','age','worked_at']);
const timeRE=new RegExp('(?<![\\p{L}\\d])('+day+')(?![\\p{L}\\d])','du');
const reasonRE=/\b(?:because|since|so that|in order to|to be closer to|to live closer to|to help|to look after|to start|to join|to find|to study|to work)\b\s+([^.!?;”"]+)/du;
const quoteAttribution=/\b(?:said|says|thinks|believes|reported|claimed|heard|wrote|told|suggested|announced)\b/i;
const condition=/\b(?:if|unless|suppose|assuming|imagine|might|could|may|would|possibly)\b/iu;
const negative=/\b(?:not|never|no longer|(?:doesn|didn|isn|wasn|wouldn|don|hasn)['’]t)\b/iu;
const stopName=/^(?:[Tt]he|[Ss]omeone|[Aa]nother|[Aa]|[Ll]ast|Now|Next|Then|Because|After|Before|Correction|Instead|Actually|This|One|On|In|But|From|And|Later|Also|There|At|Today|Yesterday|His|Her|Their|They|It|She|He|My|Meanwhile|Please|When)$/u;
const verbPrefix="(?:(?:also|currently|still|now|later|recently|previously|first|formerly|just|then|once|actually|originally|really|already|usually|has|have|had|does|did|was|is|will|didn['’]t|doesn['’]t|isn['’]t|wasn['’]t|hasn['’]t|not|never|no longer|might|may|could|would|possibly) +)*";
const reversePet=new RegExp('^(?<v>'+name+') +is +(?<s>'+name+')[’\\x27]s +(?:(?<colour>'+knownColours+') +)?(?<species>'+animal+')[.! ]*$','du');
const patterns=[];
function define(source,key,opts={}) {
  patterns.push({re:new RegExp('(?<![\\p{L}\\p{N}])(?:(?<s>'+actor+')(?:[’\']s)? +|^)(?<qual>'+verbPrefix+')'+source,'du'),key,...opts});
}
function obj(key){return '(?<'+key+'>'+name+')';}
const place=obj('v');
const who='(?<v>'+actor+')';
const travel='(?:moved|moves|move|relocated|relocates|relocate|shifted|transferred|resettled|travelled|traveled|went|left)';
define(travel+' +(?:away +)?(?:from +)?'+obj('from')+' +(?:to|for|into) +'+place,'lives_in',{move:true});
define(travel+' +(?:back +)?(?:to|into) +'+place+' +from +'+obj('from'),'lives_in',{move:true});
define(travel+' +(?:along +)?(?:with|alongside|together with) +'+who,'moved_with');
define('(?:came|went|joined|accompanied|followed|travelled|traveled|relocated) +(?:along |together )?(?:with |alongside )?'+who+'(?: +(?:on|during|in) +(?:the|her|his|their) +move)?','moved_with',{companionship:true});
define('(?:moved|moves|move|relocated|relocates|relocate|shifted|resettled|settled) +(?:back +)?(?:to|into|in) +'+place,'lives_in',{move:true});
define('(?:hopes?|wants?|plans?|intends?|would like|wishes?|aims?|is hoping|is planning|longs?|eager|keen|excited|planning|hoping|intending|dying|would love|looks forward) +to +(?:visit|travel to|see|go to|tour|take a trip to) +'+place,'wants_to_visit');
define('(?:dreams? of|is planning|plans?|looks forward to|is considering|would love) +(?:a trip to|visiting|a visit to|travelling to|going to|to visit) +'+place,'wants_to_visit');
define('(?:hopes?|wants?|plans?|intends?|is thinking about|is considering) +(?:to move|to relocate|moving|relocating) +to +'+place,'possible_move');
define('(?:visited|has been to|travelled to|traveled to|went to|toured|visits|took a trip to|spent (?:a week|a day|time) in|paid a visit to) +'+place,'visited');
define('(?:works?|worked|employed|working|earns a living|has a job|job is|office is|workplace is|place of work is|goes to work|commutes|heads to work|travels to work|travels for work|does shifts|does (?:his|her|their) job) +(?:(?:as|at|for) +(?<job>[^,.;!?]{1,66}?) +)?(?:in|at|to|near) +'+place,'works_in');
define('(?:works?|worked|working) +at +(?:an? |the )?(?<v>[\\p{L}\\p{M}\\- ]+?)(?= +(?:and|but)|[.,!?;]|$)','worked_at');
define('(?:owns?|has|keeps?|adopted|cares for|looks after|is the owner of) +(?:an? |the |one )?(?:(?<colour>[\\p{L}-]+) +)?(?<species>'+animal+') +(?:named |called |known as |by the name of )?'+place,'owns',{pet:true});
define('(?:(?<colour>[\\p{L}-]+) +)?(?<species>'+animal+') +(?:is called|is named|is|goes by|answers to) +'+place,'owns',{pet:true});
define('(?:owns?|has|keeps?|adopted) +'+place+',? +(?:an? |the )?(?:(?<colour>[\\p{L}-]+) +)?(?<species>'+animal+')','owns',{pet:true});
define('(?:owns?|has) +(?:an? |the )?(?<v>(?:[\\p{L}-]+ +)?(?:book|bike|bicycle|car|umbrella|guitar|laptop|camera|boat|truck|backpack|violin|scooter|piano|notebook|watch|bag|tablet|skateboard|kite|radio|flute|rucksack|map|canoe|kayak|sled|suitcase|scarf|pen|lamp|drum|tent|desk|compass|painting|saxophone))\\b','owns',{literal:true});
define('(?:owns?|keeps?) +'+who,'owns');
define('(?:lives?|resides?) +(?:above|below|near|beside) +(?:the |an? )?[a-z]+ +in +'+place,'lives_in');
define('(?:works?|lives?) +in +the +(?:city|town|village) +of +'+place,'works_in',{locality:true});
define('(?:trusts?|trusted|places (?:her|his|their) trust in|has placed (?:her|his|their) trust in|relies on|depends on|puts (?:her|his|their) trust in|has faith in|has confidence in|counts on|confides in|believes in) +'+who,'trusts');
define('(?:helps?|helped|assists?|assisted|aids?|aided|lends a hand to|gives a hand to|gives help to) +'+who,'helps');
define('(?:follows?|followed) +'+who,'follows');
define('(?:knows?|knew|is acquainted with|is familiar with) +'+who,'knows');
define('(?:lives?|living|lived|resides?|residing|resided|based|settled|has a home|makes (?:her|his|their) home|home is|home|house is|is at home|has settled|has been living|stays permanently) +(?:now +)?(?:in|at) +'+place,'lives_in');
define('(?:calls?|called|considers?) +'+place+' +(?:her |his |their )?home','lives_in');
define('(?:a resident of|a local in|a native resident of|living at home in|residing in|domiciled in|at home in|makes a home in|has made a home in|has put down roots in) +'+place,'lives_in');
define('(?:home is|home town is|hometown is|city of residence is) +'+place,'lives_in');
define('(?:comes? from|came from|grew up in|from|born in|originally from|used to live in) +'+place,'origin');
define('(?:stayed|stays|staying|remained|remains|left behind|still|currently|now|located|spotted|seen) +(?:behind +)?(?:in|at) +'+place,'location');
define('(?:in|at) +'+place,'location',{copula:true});
define('(?:aged |age is |turned |turns )?(?<v>\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:[- ]years?[- ]old| +years? +of +age|(?=\\s*[.!?;]|$))','age',{copula:true});
define('(?:fur is |coat is |colour is |color is |has a )?(?<v>'+knownColours+')\\b','colour',{copula:true});
const placeFirst=new RegExp('(?<v>'+name+') +is +(?:where +(?<s>'+name+') +(?<r>lives|works|resides|stays)|(?:the +)?(?<r2>home|workplace) +of +(?<s2>'+name+'))','du');
const objectFirst=new RegExp('(?<v>'+name+') +(?:is|gets|was|has been) +(?<qual>(?:not |never |also |still )*)(?<r>trusted|owned|helped|followed|known|assisted|aided) +(?:by|to) +(?<s>'+name+')','du');
const objectRelative=new RegExp('(?<v>'+name+') +is +(?:the +)?(?:one|person|individual|friend|colleague)(?: +(whom|who|that))? +(?<s>'+name+') +(?<qual>(?:does not |never )*)(?<r>trusts?|follows?|helps?|knows?|assists?|owns?)\\b','du');
const belongs=new RegExp('(?<v>'+name+') +(?<r>belongs) +to +(?<s>'+name+')','du');
const subjectsTogether=new RegExp('^(?<a>'+name+') +and +(?<b>'+name+') +(?<r>both +)?(?<verb>trust|follow|help|assist|know|own) +(?<v>'+name+')[.?!]?$','du');
const passivePair=new RegExp('^(?<v>'+name+') +is +(?<verb>trusted|helped|known|followed|owned|assisted) +by +(?<a>'+name+') +and +(?<b>'+name+')[.?!]?$','du');
const objectsTogether=new RegExp('^(?<s>'+name+') +(?<verb>trusts|follows|helps|assists|knows|owns) +(?:both +)?(?<a>'+name+') +and +(?<b>'+name+')[.?!]?$','du');
const relationOf=s=>/^(?:trust)/.test(s)?'trusts':/^follow/.test(s)?'follows':/^know/.test(s)?'knows':/^(?:own|belong)/.test(s)?'owns':'helps';

const quoted=/^[“"‘«]|[“"«][^”"»]+[”"»]/u;
const moveTime=s=>{
  const m=s.match(timeRE);
  if(!m)return null;
  const first=m[0];
  return [first,m.indices[0][1]-first.length];
};
const trimTail=s=>s.replace(/(?:\s*(?:,|[.?!;]))+\s*$/u,'').trimEnd();
function codeSpan(map,offset,a,b){return [map.points[offset+a],map.points[offset+b]];}
function segmentClauses(s) {
  const result=[];
  const cuts=/(?:\s*;\s*|\s*,?\s+\b(?:and then|and|but|while|whereas|yet|then)\s+|,\s+(?=\p{Lu}[\p{L}\p{M}’'-]*\s+(?:works?|lives?|wants?|visited|moved|is|has|trusts?|owns?)\b))/dgu;
  let lo=0;
  function add(hi) {
    const t=s.slice(lo,hi);
    const text=t.trim();
    if(text)result.push({text,offset:lo+t.length-t.trimStart().length});
  }
  for(const m of s.matchAll(cuts)) {
    if(/\b(?:because|so that)\b/u.test(s.slice(lo,m.index))&&!/^\p{Lu}/u.test(s.slice(m.index+m[0].length)))continue;
    if(m[0].trim().startsWith(',')&&/^(?:Last|On|Next|In|This|Later|Then|Now|Yesterday|Today|Actually|Correction|After)\b/u.test(s.slice(lo,m.index)))continue;
    add(m.index); lo=m.index+m[0].length;
  }
  add(s.length);return result;
}
function fingerprint(s) {
  let h=2166136261;
  for(const c of s)h=Math.imul(h^c.codePointAt(0),16777619);
  return 'doc-'+(h>>>0).toString(36);
}

function read(input,opts={}) {
  const text=String(input??''),map=offsets(text);
  const id=opts.id||fingerprint(text),revision=opts.revision??1;
  const doc={version,id,revision,key:JSON.stringify([id,revision,fingerprint(text)]),text,sentences:segment(text,opts.boundaries),clauses:[],entities:[],facts:[],events:[],mentions:[],unresolved:[],rejected:[],stats:{duplicates:0,truncated:0}};
  if(opts.facts) {
    // Controlled diagnostic only. Gold annotations never enter the default path.
    for(const e of opts.entities||[])doc.entities.push({...e,aliases:[...(e.aliases||[])]});
    for(const [i,f] of opts.facts.entries()) {
      const s=doc.entities.find(e=>e.id===f.subject||e.name===f.subject||e.name===f.subjectName);
      const o=doc.entities.find(e=>e.id===f.object||e.name===f.value);
      const src={...(f.source||{})};
      if(!src.span)src.span=doc.sentences[src.sentence-1]?.span;
      if(!src.span)throw new RangeError('A diagnostic fact needs source evidence.');
      doc.facts.push({revision,status:'asserted',negation:false,...f,id:f.id||'f'+(i+1),subject:s?.id||f.subject,
        subjectName:s?.name||f.subjectName||f.subject,object:f.object||o?.id||null,source:src,value:String(f.value)});
    }
    doc.events=JSON.parse(JSON.stringify(opts.events||[]));
    return doc;
  }
  if(opts.split)return separate(doc,opts);
  let recent=[],focus=null,lastMove=null;
  const seen=new Set(),sentences=doc.sentences;
  function entity(raw,span,type='person',role='subject',preferred=null) {
    if(!raw||!span)return null;
    const key=normal(raw);
    let e=null,options=[];
    const pr=/^(he|him|his|she|her|it|they|them|their)$/u.test(key);
    if(pr) {
      if(opts.context===false)options=[];
      else if(preferred)options=[preferred];
      else options=recent.filter(x=>key==='it'?x.type==='pet':/^(he|him|his|she|her)$/.test(key)?x.type==='person':true);
      e=options.length?options[0]:null;
      if(!e)doc.unresolved.push({text:raw,span,candidates:options.map(x=>x.id)});
    } else {
      if(stopName.test(raw))return null;
      e=doc.entities.find(x=>normal(x.name)===key||x.aliases.some(s=>normal(s)===key));
      if(!e){
        e={id:'e'+(doc.entities.length+1),name:raw,aliases:[],type,span};
        doc.entities.push(e);
      }
      if(type==='pet')e.type='pet';
    }
    doc.mentions.push({text:raw,span,role,entity:e?.id||null,pronoun:pr,candidates:options.map(x=>x.id)});
    return e;
  }
  function activate(e) {
    if(e)recent=[e,...recent.filter(x=>x.id!==e.id)].slice(0,12);
  }
  for(const sent of sentences) {
    const start=map.units[sent.span[0]],time=moveTime(sent.text);
    const together=sent.text.match(subjectsTogether)||sent.text.match(passivePair)||sent.text.match(objectsTogether);
    if(together){
      const g=together.groups, ix=together.indices.groups, rel=relationOf(g.verb);
      const sp=k=>codeSpan(map,start,...ix[k]);
      for(const key of ['a','b']){
        const a=g.s?'s':key,b=g.s?key:'v';
        const e=entity(g[a],sp(a)),o=entity(g[b],sp(b),'person','object');
        if(!e||!o||e.id===o.id)continue;
        doc.facts.push({id:'f'+(doc.facts.length+1),subject:e.id,subjectName:e.name,object:o.id,
          relation:rel,value:o.name,status:'asserted',source:{sentence:sent.sentence,span:[...sent.span]},
          subjectSpan:sp(a),objectSpan:sp(b),clauseSpan:sent.span,speaker:'narrator',time:null,
          interval:{from:null,to:null},negation:false,modality:'actual',revision,documentId:id,
          supersedes:null,method:'coordinated',wording:sent.text});
        activate(o);activate(e);
      }
      focus=g.s?findEntity(doc,g.s):null;
      doc.clauses.push({sentence:sent.sentence,text:sent.text,span:sent.span});
      continue;
    }
    const parts=segmentClauses(sent.text);
    let shared=null;
    for(const [idx,cl] of parts.entries()) {
      const base=start+cl.offset;
      let t=cl.text;
      // Mask an appositive while retaining its exact UTF-16 position in the source.
      const app=t.match(new RegExp('(?<s>'+name+')\\s*(?<aside>[(,]\\s*(?:also known as|also called|nicknamed|known as|called|aka) +(?<a>'+name+')\\s*[,)]|[(]“(?<nick>'+name+')”[)])','du'));
      if(app) {
        const alias=app.groups.a||app.groups.nick;
        const e=entity(app.groups.s,codeSpan(map,base,...app.indices.groups.s));
        if(e&&!e.aliases.includes(alias)){
          e.aliases.push(alias);
          doc.mentions.push({text:alias,span:codeSpan(map,base,...(app.indices.groups.a||app.indices.groups.nick)),entity:e.id,role:'alias'});
        }
        t=t.replace(app.groups.aside,' '.repeat(app.groups.aside.length));
      }
      const span=(i,j)=>codeSpan(map,base,i,j);
      const clauseSpan=span(0,t.length);
      doc.clauses.push({sentence:sent.sentence,text:cl.text,span:clauseSpan});
      const alias=t.match(new RegExp('(?<s>'+name+'),? (?:also known as|also called|nicknamed|goes by) (?<a>'+name+')','du'));
      if(alias) {
        const e=entity(alias.groups.s,span(...alias.indices.groups.s));
        if(e&&!e.aliases.includes(alias.groups.a)){
          e.aliases.push(alias.groups.a);activate(e);
          doc.mentions.push({text:alias.groups.a,span:span(...alias.indices.groups.a),entity:e.id,role:'alias'});
        }
      }
      let match=null,rule=null;
      const first=t.match(placeFirst),inv=t.match(objectFirst)||t.match(objectRelative)||t.match(belongs);
      const owned=t.match(reversePet);
      if(owned){rule={key:'owns',pet:true};match=owned}
      else if(first) {
        rule={key:({lives:'lives_in',works:'works_in',resides:'lives_in',stays:'location',home:'lives_in',workplace:'works_in'})[first.groups.r||first.groups.r2]};
        match=first;
      } else if(inv) {
        rule={key:relationOf(inv.groups.r)};
        match=inv;
      } else {
        for(const p of patterns) {
          const m=p.re.exec(t);if(!m)continue;
          const subj=m.groups.s,qual=m.groups.qual||'';
          if(!subj&&!shared)continue;
          if(p.copula&&!qual&&!/(?:aged|turned|turns|age is|fur is|coat is|colour is|color is|has a|currently|now) /u.test(m[0]))continue;
          if(p.companionship&&/\bfollowed\b/u.test(m[0])&&!/\bmove\b/u.test(m[0]))continue;
          if(p.companionship&&/^(?:to|in|at|from|on)$/u.test(m.groups.v))continue;
          if(!match||m.index<match.index) {match=m;rule=p;}
        }
      }
      if(!match)continue;
      const g=match.groups,mi=match.indices.groups,qual=g.qual||'';
      let k=rule.locality&&/\blives?\b/.test(match[0])?'lives_in':rule.key;
      const reported=quoted.test(t)||quoteAttribution.test(t.slice(0,match.index))||
        (idx&&quoteAttribution.test(sent.text.slice(0,cl.offset))&&quoted.test(sent.text));
      const neg=/\b(?:neither|nor|no one|nobody)\b/iu.test(t)||negative.test(qual)||/\bnever\b/i.test(match[0]);
      const hypothetical=condition.test(qual)||condition.test(t.slice(0,match.index))||/\b(?:if|unless|provided)\b/i.test(t.slice(match.index+match[0].length));
      if(rule.move&&hypothetical)k='possible_move';
      if(k==='lives_in'&&!rule.move&&(/\b(?:previously|formerly|once|originally)\b/iu.test(qual)||/\blived\b/u.test(match[0])&&!/\bhas\b/u.test(qual)))k='origin';
      let raw=g.s||g.s2,sSpan=raw?span(...(mi.s||mi.s2)):shared?.span;
      if(raw) {
        const stripped=raw.replace(/^(?:(?:Now|Then|And|But|Today|Yesterday|Recently|Later|Meanwhile|Afterwards|Last (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))\s+)+/u,'').replace(/[’']s$/u,'');
        if(stripped!==raw) {
          const off=(mi.s||mi.s2)[0]+raw.indexOf(stripped);
          sSpan=span(off,off+stripped.length);raw=stripped;
        }
      }
      const e=raw?entity(raw,sSpan,'person','subject',/^(?:she|he|they|it)$/iu.test(raw)&&focus&&
        (normal(raw)==='it'?focus.type==='pet':focus.type==='person')?focus:null):shared?.entity;
      if(!e||!sSpan)continue;
      const src={sentence:sent.sentence,span:[...sent.span]};
      const correction=/\b(?:correction|actually|instead|corrected|rather|after all|now|currently|no longer)\b/iu.test(t);
      const reporter=reported?(t.slice(0,match.index).match(new RegExp(name,'u'))?.[0]||'reported'):null;
      const status=reported?'reported':neg?'negated':k==='possible_move'?'possible':hypothetical?'conditional':'asserted';
      const statusTime=rule.move&&time?time[0]:null;
      const add=(who,subjSpan,key,value,objSpan,extra={})=>{
        if(value==null||!objSpan)return null;
        const data={id:'f'+(doc.facts.length+1),subject:who.id,subjectName:who.name,relation:key,value,
          status,source:src,subjectSpan:subjSpan,objectSpan:objSpan,clauseSpan,
          speaker:reporter||'narrator',time:statusTime,interval:{from:statusTime,to:null},
          negation:neg,modality:reported?'reported':k==='possible_move'||hypothetical?'possible':
            key==='wants_to_visit'?'intended':key==='visited'||key==='origin'?'past':'actual',
          revision,documentId:id,supersedes:null,object:null,method:'rules',wording:sent.text,...extra};
        const sig=[...objSpan,data.subject,data.relation,data.value].join('|');
        if(seen.has(sig)){doc.stats.duplicates++;return null;}
        seen.add(sig);
        if(status==='asserted'&&(correction||rule.move&&['lives_in','move_time','move_reason','origin'].includes(key))) {
          for(const old of doc.facts)if(old.subject===who.id&&old.relation===key&&old.status==='asserted') {
            old.status='superseded';old.supersededBy=data.id;old.interval.to=statusTime||'subsequent correction';
            data.supersedes=old.id;
          }
        }
        doc.facts.push(data);
        return data;
      };
      const valSpan=span(...mi.v);
      let obj=null,val=g.v;
      if(links.has(k)&&!rule.literal) {
        const owner=lastMove&&k==='moved_with'&&lastMove.subject!==e.id&&
          doc.entities.find(x=>x.id===lastMove.subject);
        obj=entity(val,valSpan,rule.pet?'pet':'person','object',owner||null);
        if(!obj||obj.id===e.id)continue;
        val=obj.name;
      }
      if(!val)continue;
      const extra={object:obj?.id||null};
      if(rule.move&&k==='lives_in'&&status==='asserted') {
        const event={id:'m'+(doc.events.length+1),subject:e.id,participants:[e.id],facts:[],origin:g.from||null,
          destination:val,time:statusTime,reason:null,source:src};
        extra.event=event.id;
        const record=(key,value,sp)=>{
          const f=add(e,sSpan,key,value,sp,{event:event.id});
          if(f)event.facts.push(f.id);
        };
        if(g.from)record('origin',g.from,span(...mi.from));
        record(k,val,valSpan);
        if(time)record('move_time',time[0],codeSpan(map,start,time[1],time[1]+time[0].length));
        const reason=t.match(reasonRE);
        if(reason){
          const rel=/^(?:because|since|so that)\b/iu.test(reason[0])?1:0;
          const why=trimTail(reason[rel]),i=reason.indices[rel][0];
          event.reason=why;record('move_reason',why,span(i,i+why.length));
        }
        doc.events.push(event);lastMove=event;
      } else {
        if(k==='moved_with'&&obj&&status==='asserted'){
          const event=doc.events.filter(m=>m.subject===obj.id).at(-1);
          if(event){
            event.participants=uniq([...event.participants,e.id]);
            extra.event=event.id;
          }
        }
        if(g.job){extra.job=g.job;extra.jobSpan=span(...mi.job);}
        if(g.species){extra.species=normal(g.species);if(obj)obj.species=extra.species;}
        const main=add(e,sSpan,k,val,valSpan,extra);
        if(main&&extra.event)doc.events.find(m=>m.id===extra.event).facts.push(main.id);
        if(obj&&g.colour&&new RegExp('^'+knownColours+'$','iu').test(g.colour))
          add(obj,valSpan,'colour',g.colour,span(...mi.colour));
      }
      if(!reported){
        if(obj)activate(obj);
        activate(e);focus=e;shared={entity:e,span:sSpan};
      }
    }
  }
  if(root.Movement21)root.Movement21.bind(doc);
  return doc;
}

function separate(doc,opts) {
  for(const sent of doc.sentences) {
    const d=read(sent.text,{id:doc.id,revision:doc.revision});
    const shift=p=>p?.map(x=>sent.span[0]+x);
    const names=new Map(),facts=new Map(),events=new Map();
    for(const e of d.entities){
      let found=findEntity(doc,e.name);
      if(!found){
        found={...e,id:'e'+(doc.entities.length+1),span:shift(e.span)};
        doc.entities.push(found);
      }
      names.set(e.id,found.id);
    }
    d.facts.forEach((f,i)=>facts.set(f.id,'f'+(doc.facts.length+1+i)));
    d.events.forEach((e,i)=>events.set(e.id,'m'+(doc.events.length+1+i)));
    const source={sentence:sent.sentence,span:sent.span};
    for(const f of d.facts){
      const clone={...f,id:facts.get(f.id),subject:names.get(f.subject),object:names.get(f.object)||null,
        supersedes:facts.get(f.supersedes)||null,source};
      if(f.event)clone.event=events.get(f.event);
      if(f.supersededBy)clone.supersededBy=facts.get(f.supersededBy);
      for(const k of ['objectSpan','subjectSpan','clauseSpan','jobSpan'])if(f[k])clone[k]=shift(f[k]);
      doc.facts.push(clone);
    }
    for(const e of d.events)doc.events.push({...e,id:events.get(e.id),subject:names.get(e.subject),participants:e.participants.map(id=>names.get(id)),facts:e.facts.map(id=>facts.get(id)),source});
    for(const m of d.mentions)doc.mentions.push({...m,span:shift(m.span),entity:names.get(m.entity)||null,candidates:m.candidates.map(id=>names.get(id))});
    for(const m of d.unresolved)doc.unresolved.push({...m,span:shift(m.span)});
    for(const c of d.clauses)doc.clauses.push({...c,span:shift(c.span),sentence:sent.sentence});
    doc.stats.duplicates+=d.stats.duplicates;
  }
  return doc;
}


function findEntity(doc,x) {
  return doc.entities.find(e=>e.id===x||[e.name,...e.aliases||[]].some(n=>normal(n)===normal(x)));
}
function entitiesIn(doc,question) {
  const q=normal(question);
  return doc.entities.flatMap(e=>{
    const matches=[e.name,...e.aliases||[]].map(n=>{
      const esc=normal(n).replace(/[.*+?^$()|[\]\\]/gu,'\\$&');
      const m=q.match(new RegExp('(?<![\\p{L}\\p{N}])'+esc+'(?![\\p{L}\\p{N}])','u'));
      return m?{entity:e,pos:m.index,len:m[0].length}:null;
    }).filter(Boolean);
    return matches.length?[matches.sort((a,b)=>a.pos-b.pos)[0]]:[];
  }).sort((a,b)=>a.pos-b.pos||b.len-a.len).filter((x,i,a)=>!i||a[i-1].pos+a[i-1].len<=x.pos).map(x=>x.entity);
}
const unrepresented=/\b(?:how long|how (?:did|does|will) .* (?:visit|travel)|what (?:time|month|year) .*trip|which school|job title|for a living|predict|forecast|next move|next year|will .*next|will .* live|weather|favourite|favorite|distance|height|tall|price|how much|salary|capital|birthday|born|population|probably|opinion|how many)\b/iu;
function questionRelation(q,tail,previous) {
  if(unrepresented.test(q)||/^(?:i see|understood|got it|i understand|thanks|thank you|i get it|okay)[.!?]*$/u.test(q))return '';
  if(/\b(?:why|motive|motivation|reason|what made|what prompted|what caused|what led)\b/u.test(q)&&/\b(?:mov\w*|relocat\w*|change|leav\w*|left|shift\w*)\b/u.test(q))return 'move_reason';
  if(/^(?:who|whom)\b.*\b(?:with|accompanied|joined)\b.*\bmov\w*/u.test(q))return 'moved_with';
  if(/\bwould\b.*\b(?:like|love)\b.*\b(?:visit|go|travel|tour|see)\b/u.test(q))return 'wants_to_visit';
  if(/\b(?:when|which month|what month|which day|what day|date|time|how long ago|day of the week)\b/u.test(q)&&/\b(?:mov\w*|relocat\w*|change\w*|left|shift\w*)\b/u.test(q))return 'move_time';
  if(/\b(?:age|how old|years old|aged)\b/u.test(q))return 'age';
  if(/\b(?:colou?r|hue|shade|coat|fur)\b/u.test(q))return 'colour';
  if(/\b(?:moved?|relocated?|went|travell?ed|came|go)\s+(?:along\s+)?(?:with|alongside)\b|\b(?:accompanied|joined)\b/u.test(q))return 'moved_with';
  if(/\b(?:visit\w*|tour\w*|trip|travell?ing|travel|go to|see)\b/u.test(q)||/\b(?:hop\w*|want\w*|keen|eager|plan\w*|wish\w*|long\w*)\b.*\bgo\b/u.test(q)) {
    return /\b(?:want\w*|intend\w*|plan\w*|hope\w*|hoping|aim\w*|wish\w*|would like|would love|keen|eager|future|intention|bucket list|interested|longs?|dream\w*|next trip|looking forward)\b/u.test(q)?'wants_to_visit':'visited';
  }
  if(/\b(?:might|could|possible|possibly|potential|considering|consider|thinking about|may|plans? to|hopes? to|wants? to)\b.*\b(?:move|moving|relocat\w*|live)\b/u.test(q)||
    /\b(?:possible|potential|hypothetical)\s+(?:new +)?(?:home|move|destination|relocation)\b/u.test(q))return 'possible_move';
  if(/\b(?:work\w*|job|employ\w*|commut\w*|earns? a living|office|occupation|shift)\b/u.test(q))return 'works_in';
  if(/\b(?:before|prior|previous|old home|original|originally|formerly|former|earlier|used to live|origin|came from|come from|moved? from|move out of|leave|left|relocate from|from where|out of|last home)\b/u.test(q)||
     /\bfrom\s*\??$/u.test(q)&&/\b(?:move|relocat\w*|come|living)\b/u.test(q))return 'origin';
  if(/\b(?:stay\w*|remain\w*|located|location|whereabouts|find|seen|at present|at the moment)\b/u.test(q)&&!/\b(?:home|liv\w*)\b/u.test(q))return 'location';
  if(/\b(?:home|residen\w*|address|live|lives|living|lived|reside|resides|residing|based|move|moved|moves|relocate|relocated|settle|settled|destination|end up|ended up|new city|current city|new town|current town|housing|hometown|locality)\b/u.test(q))return 'lives_in';
  if(/^(?:where|what city|which city|which town|what town|in which (?:town|city))\b/u.test(q))return 'location';
  if(/\b(?:trusts?|trusted|confides? in|relies? on|rely on|has faith in|have faith in|counts? on|depends? on)\b/u.test(tail||q))return 'trusts';
  if(/\b(?:follow|follows)\b/u.test(tail||q))return 'follows';
  if(/\b(?:help|helps)\b/u.test(tail||q))return 'helps';
  if(/\b(?:know|knows)\b/u.test(tail||q))return 'knows';
  if(/^(?:and )?(?:what about|how about|and|what of|same question|as for)\b/u.test(q))return previous||'';
  if(/\b(?:owns?|belongs?|owner|keeps?|have|has|possesses|pet|cat|dog)\b/u.test(q)&&/^(?:what|which|who|whom|whose)\b/u.test(q))return 'owns';
  if(/^(?:when|why)(?:\s+(?:was|is|exactly|then|did|that|again|so|she|he|it|they|move|though))*[?.!]*$/u.test(q))return previous?(q.startsWith('when')?'move_time':'move_reason'):'';
  if(/^(?:and\s+)?(?:now|currently|after that|today)[?.!]*$/u.test(q)&&previous==='origin')return 'lives_in';
  return '';
}
const targets={lives_in:'place',origin:'place',location:'place',possible_move:'place',visited:'place',works_in:'place',worked_at:'workplace',wants_to_visit:'place',
               trusts:'person',moved_with:'person',owns:'entity',follows:'person',helps:'person',knows:'person',colour:'colour',age:'number',move_reason:'reason',move_time:'time'};
function current(doc,state,mode) {
  if(mode==='none'||state.key!==doc.key)return {};
  return mode==='last'?(state.previous||{}):state;
}
function plan(doc,state,input,options={}) {
  const question=String(input??'').trim(),raw=normal(question);
  const q=raw.replace(/^(?:and then|and|well|okay|ok|so|then|also|but|can you tell me|could you tell me|do you know|tell me)\b[, ]*/u,'');
  const past=current(doc,state,options.history);
  const named=entitiesIn(doc,question);
  const last=past.answerEntity||past.topic||null;
  const petQuery=new RegExp('\\b(?:her|his|their|the|its|[\\p{L}]+[’\\x27]s) +(?:[\\p{L}]+ +)?('+animal+')\\b','u').exec(q);
  const abstractPet=petQuery&&/^(?:what about|how about|what of|and|as for)\b/u.test(q);
  const pending=past.pending;
  const onlyName=question.replace(/[?!.]/gu,'').trim();
  const direct=findEntity(doc,onlyName);
  const allowedReply=direct||/^(?:i mean|i meant|i choose|i meant to ask about|it['’]s|the (?:first|second) one|yes,? )/.test(raw);
  const pendingChoice=direct||(/^(?:the )?(first|second)(?: one)?[.?!]*$/.test(raw)&&pending?findEntity(doc,pending.candidates[raw.includes('first')?0:1]):null)||named[0];
  if(pending&&allowedReply&&pendingChoice&&pending.candidates.includes(pendingChoice.name)){
    const p={...pending.plan,subject:pendingChoice.name,subjectId:pendingChoice.id,candidates:[],question,
             resumed:true,pronoun:false,referenceSource:'clarification',reason:'ready'};
    return p;
  }
  const priorRelation=past.relation;
  const lastLink=Array.from(q.matchAll(/\b(trusts?|follows?|helps?|knows?)\b/gu));
  const tail=q.slice(lastLink.at(-1)?.index||0);
  const relation0=abstractPet?priorRelation||'lives_in':questionRelation(q,tail,priorRelation);
  const observed=options.relation;
  const relation=observed&&relations.has(observed)&&relation0?observed:relation0;
  const p={version,question,subject:'',subjectId:null,relation,requested:relation0,path:[],time:relation==='origin'||relation==='visited'?'past':
     relation==='wants_to_visit'||relation==='possible_move'?'future':'current',type:targets[relation]||'unknown',candidates:[],reason:'ready',
     referenceSource:'explicit',pronoun:false,resumed:false,source:relation===observed?'model':'rules'};
  const bare=/^[\p{L} ’'-]{1,45}[.!]?$/u.test(question)&&!/[?]/u.test(question)&&!relation;
  if(pending&&bare&&!/^(?:i see|got it|understood|i understand|thank|thanks|ok|okay|hello|great|fine|yes|no|right|interesting|sure)\b/u.test(q)){
    return {...pending.plan,question,reason:'pending_choice',candidates:pending.candidates};
  }
  if(!relation)return {...p,reason:'outside_scope'};
  if(/\bthere\b/u.test(q)&&/^(?:who|which person)\b/u.test(q)&&past.place&&locationKeys.has(relation)) {
    p.place=past.place;
    p.pronoun=true;p.referenceSource='context';p.path=[relation];p.type='person';
    return p;
  }
  const unknownNames=[];
  for(const m of question.matchAll(new RegExp('(?<![\\p{L}\\p{N}])('+part+')(?![\\p{L}\\p{N}])','gu'))){
    const n=normal(m[1]).replace(/'s$/u,'');
    if(m.index===0||/^(?:a|an|i|and|but|what|who|which|where|does|is|she|he|his|her|him|it|they|their|was|how|why|when|can|could|about|the|of|then|before|after|there|now|cat|dog|pet|please|thanks|did|that|last|you)$/u.test(n))continue;
    if(named.some(e=>normal(e.name).split(' ').includes(n)||e.aliases?.some(a=>normal(a)===n)))continue;
    if(doc.facts.some(f=>locationKeys.has(f.relation)&&normal(f.value).split(' ').includes(n)))continue;
    unknownNames.push(m[1]);
  }
  if(!named.length&&unknownNames.length)return {...p,subject:unknownNames[0],reason:'unknown_subject'};
  let subject=named[0];
  const owners=doc.facts.filter(f=>f.relation==='owns'&&f.object&&f.status==='asserted');
  const ownerRef=petQuery&&relation!=='owns'&&!named.some(e=>e.type==='pet');
  const inherit=/\b(?:he|she|it|they|his|her|him|them|their|that|there|its)\b/u.test(q)||
    /^(?:and|before|after|now|when|where|why|how about|what about)\b/u.test(raw);
  if(!subject&&ownerRef){
    let owner=past.owner||last;
    const remembered=owners.find(f=>f.object===owner);
    if(remembered)owner=remembered.subject;
    subject=owner&&findEntity(doc,owner);
  }
  if(!subject&&inherit&&last){
    if(past.jointFocus?.length>1&&/\b(?:he|she|they|her|his)\b/u.test(q)&&!petQuery) {
      return {...p,candidates:past.jointFocus,reason:'ambiguous_reference',pronoun:true,referenceSource:'context'};
    }
    subject=findEntity(doc,last);
    p.pronoun=true;p.referenceSource='context';
  }
  if(!subject&&doc.entities.length===1&&!inherit)subject=doc.entities[0];
  if(!subject){
    const candidates=doc.entities.slice(0,6).map(e=>e.name);
    return {...p,candidates,reason:candidates.length?'ambiguous_reference':'missing_subject'};
  }
  p.subject=subject.name;p.subjectId=subject.id;
  if(ownerRef) {
    p.path.push('owns');p.pet=petQuery[1];
  }
  p.inverse=relation==='owns'&&/^(?:who owns|who is the owner of|whose|who does .* belong to)/u.test(q)||
            relation==='trusts'&&/^who trusts\b/u.test(q);
  if(relation==='moved_with'&&/^who (?:moved|went|came|relocated|travelled|traveled) with/u.test(q))p.inverse=true;
  const cross=lastLink.slice(0,Math.max(0,lastLink.length-(links.has(relation)&&lastLink.at(-1)?.[1].replace(/s$/,'')+'s'===relation?1:0)));
  if(cross.length){
    for(const m of cross)p.path.push(m[1].replace(/s$/,'')+'s');
  }
  p.path.push(relation);
  if(p.path.length>3)p.reason='path_limit';
  return p;
}


function quote(doc,result) {
  return uniq((result.evidence||[]).map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean).map(f=>slice(doc.text,f.source.span))).join(' ');
}
function template(a) {
  const s=a.subject||'that person',v=a.value;
  if(a.action==='CLARIFY') {
    const choices=a.candidates;
    const names=choices.length>1?choices.slice(0,-1).join(', ')+' or '+choices.at(-1):choices[0];
    return a.reason==='conflicting_evidence'?'The passage gives conflicting answers. Which should I use, '+names+'?':
      names?'Do you mean '+names+'?':'Who do you mean?';
  }
  if(a.action==='UNSUPPORTED')return 'I can follow people, pets, places and moves in the passage. I can’t answer that kind of question yet.';
  if(a.action==='UNKNOWN'){
    if(a.reason==='no_completed_move')return 'The passage gives no confirmed destination for '+s+'.';
    if(a.reason==='unknown_subject')return 'I can’t find '+s+' in the passage.';
    if(a.reason==='missing_link'||a.reason==='cycle')return 'The passage doesn’t give me all the links needed to answer that.';
    const gap={age:'how old '+s+' is',colour:'what colour '+s+' is',lives_in:'where '+s+' lives',
      location:'where '+s+' is',works_in:'where '+s+' works',origin:'where '+s+' lived before',
      move_reason:'why '+s+' moved',move_time:'when '+s+' moved',trusts:'who '+s+' trusts',
      wants_to_visit:'where '+s+' wants to visit',visited:'where '+s+' visited',possible_move:'where '+s+' might move'};
    return gap[a.relation]?'The passage doesn’t say '+gap[a.relation]+'.':'I couldn’t find that information in the passage.';
  }
  if(a.plan?.place)return v+(a.relation==='works_in'?' works in ':' lives in ')+a.plan.place+'.';
  if(a.inverse)return a.relation==='owns'?v+' owns '+s+'.':a.relation==='trusts'?v+' trusts '+s+'.':v+' moved with '+s+'.';
  const companion=a.path.find(x=>x.relation==='moved_with');
  if(companion&&a.relation==='lives_in')return s+' moved to '+v+' with '+companion.value+'.';
  if(a.path.at(-1)?.relation==='location')return s+' stayed in '+v+'.';
  const phrases={age:'is '+v+' years old',colour:'is '+v,lives_in:'lives in '+v,location:'is in '+v,
    works_in:'works in '+v,worked_at:'works at '+v,origin:'previously lived in '+v,
    move_time:'moved '+(/^(?:last|this|next|yesterday|today|on |in )/i.test(v)?v[0].toLowerCase()+v.slice(1):'on '+v),
    move_reason:'moved '+(/^(?:to |in order to )/i.test(v)?v:'because '+v),trusts:'trusts '+v,owns:'owns '+v,
    wants_to_visit:'wants to visit '+v,visited:'visited '+v,possible_move:'might move to '+v,moved_with:'moved with '+v,
    knows:'knows '+v,follows:'follows '+v,helps:'helps '+v};
  return phrases[a.relation]?s+' '+phrases[a.relation]+'.':String(v)+'.';
}
function supported(doc,f) {
  if(f.negation||f.status&&f.status!=='asserted'&&!(f.status==='passage'&&f.relation==='wants_to_visit'&&f.modality==='intention')&&!(f.status==='possible'&&f.relation==='possible_move')||['possible','hypothetical','conditional'].includes(f.modality)&&f.relation!=='possible_move')return false;
  if(f.revision!=null&&f.revision!==doc.revision||f.documentId&&f.documentId!==doc.id)return false;
  const src=f.source,sp=src?.span,inside=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)&&p[0]>=sp[0]&&p[1]<=sp[1]&&p[1]>p[0];
  if(!sp||!inside(sp)||!inside(f.objectSpan)||!inside(f.subjectSpan))return false;
  const sent=doc.sentences[src.sentence-1];
  if(!sent||sent.span[0]!==sp[0]||sent.span[1]!==sp[1])return false;
  const sm=slice(doc.text,f.subjectSpan),om=slice(doc.text,f.objectSpan);
  const pr=/^(?:she|he|him|his|her|it|their|they|them)$/iu;
  const nameMatches=(s,id,name)=>normal(name)===normal(s)||doc.entities.find(e=>e.id===id)?.aliases?.some(a=>normal(a)===normal(s));
  if(!nameMatches(sm,f.subject,f.subjectName)&&!pr.test(sm))return false;
  return nameMatches(om,f.object,f.value)||links.has(f.relation)&&!!f.object&&pr.test(om);
}
function validate(doc,a) {
  if(a.action!=='ANSWER')return ['UNKNOWN','UNSUPPORTED','CLARIFY'].includes(a.action)&&a.value===''&&!a.evidence?.length;
  if(!a.evidence?.length||a.evidence.length>3||a.evidence.length!==a.path?.length||a.revision!==doc.revision||a.documentId!==doc.id)return false;
  const fs=a.evidence.map(id=>doc.facts.find(f=>f.id===id));
  if(fs.some((f,i)=>!f||!supported(doc,f)||f.id!==a.path[i].id||f.relation!==a.path[i].relation||f.value!==a.path[i].value||f.subjectName!==a.path[i].subject))return false;
  for(let i=1;i<fs.length;i++)if(fs[i-1].object!==fs[i].subject)return false;
  const f=fs.at(-1);
  if(a.plan?.place)return a.relation===f.relation&&normal(f.value)===normal(a.plan.place)&&f.subjectName===a.value&&fs.length===1;
  if(!a.inverse&&normal(f.value)!==normal(a.value)||a.inverse&&normal(f.subjectName)!==normal(a.value))return false;
  if(!a.inverse&&fs[0].subject!==a.plan?.subjectId||a.inverse&&fs[0].object!==a.plan?.subjectId)return false;
  if(a.relation!==a.plan.relation)return false;
  if(a.relation!==f.relation&&!(a.relation==='location'&&f.relation==='lives_in'||a.relation==='lives_in'&&f.relation==='location'&&findEntity(doc,a.subject)?.type==='pet'))return false;
  const path=fs.map(x=>x.relation);
  if(path.at(-2)==='moved_with'&&a.relation!=='moved_with')path.splice(-2,1);
  return path.length===a.plan.path.length&&path.slice(0,-1).every((r,i)=>r===a.plan.path[i]);
}
function resolve(doc,p,options={}) {
  const whitelist=Array.isArray(options.evidence)?new Set(options.evidence):null;
  const allow=f=>!whitelist||whitelist.has(f.id);
  const all=doc.facts.filter(f=>allow(f)&&supported(doc,f));
  const lookup=(e,k,inverse=false)=>all.filter(f=>(inverse?f.object:f.subject)===e.id&&f.relation===k);
  const taken=[],visited=new Set();
  let subject=findEntity(doc,p.subjectId);
  let answerEntity=null;
  const result=(action,reason,value='',candidates=[])=>{
    if(action==='ANSWER'&&options.reader==='plain'&&taken.length!==1){action='UNKNOWN';reason='one_step_only';value='';}
    const facts=action==='ANSWER'?taken:[];
    const a={version,documentId:doc.id,revision:doc.revision,action,reason,subject:subject?.name||p.subject||'',
      subjectId:subject?.id||null,answerEntity:action==='ANSWER'?answerEntity?.id||null:null,relation:p.relation,time:p.time,
      type:p.type,inverse:p.inverse||false,value,evidence:facts.map(f=>f.id),candidates,
      confidence:{reference:subject?1:0,relation:p.relation?(options.relationScore??1):0,evidence:action==='ANSWER'?1:0},plan:p,
      path:facts.map(f=>({id:f.id,subject:f.subjectName,relation:f.relation,value:f.value,source:f.source}))};
    if(action==='ANSWER'&&!validate(doc,a))return result('UNKNOWN','invalid_proof');
    a.text=template(a);a.quote=quote(doc,a);return a;
  };
  if(p.reason==='outside_scope'||p.reason==='path_limit')return result('UNSUPPORTED',p.reason);
  if(p.candidates.length)return result('CLARIFY',p.reason,'',p.candidates);
  if(p.requested&&p.requested!==p.relation)return result('UNKNOWN','relation_disagreement');
  if(p.place){
    const samePlace=all.filter(f=>f.relation===p.relation&&normal(f.value)===normal(p.place));
    const names=uniq(samePlace.map(f=>f.subjectName));
    if(!names.length)return result('UNKNOWN','missing_evidence');
    if(names.length>1)return result('CLARIFY','conflicting_evidence','',names);
    subject=findEntity(doc,samePlace[0].subject);answerEntity=subject;taken.push(samePlace[0]);
    return result('ANSWER','supported',names[0]);
  }
  if(!subject)return result('UNKNOWN',p.reason);
  const trail=[...p.path];
  while(trail.length) {
    if(taken.length>=3)return result('UNKNOWN','path_limit');
    let rel=trail.shift();
    const key=[subject.id,rel].join('/');
    if(visited.has(key))return result('UNKNOWN','cycle');visited.add(key);
    const inverse=p.inverse&&trail.length===0;
    let rows=lookup(subject,rel,inverse);
    if(rel==='lives_in'&&/\b(?:move|moved|relocate|relocated)\b/iu.test(p.question)&&
       !/\b(?:before|currently|lives?|living)\b/iu.test(p.question)){
      rows=rows.filter(f=>f.event||/\b(?:moved|relocated|resettled|shifted|transferred)\b/iu.test(f.wording));
      if(!rows.length&&subject.type!=='pet')return result('UNKNOWN','no_completed_move');
    }
    if(rel==='owns'&&p.pet&&p.pet!=='pet'){
      rows=rows.filter(f=>!f.species||f.species===p.pet);
    }
    if(!rows.length&&rel==='location')rows=lookup(subject,'lives_in');
    if(!rows.length&&rel==='lives_in'&&subject.type==='pet')rows=lookup(subject,'location');
    if(!rows.length&&['lives_in','location'].includes(rel)&&subject.type==='pet'){
      const withWhom=lookup(subject,'moved_with');
      const companions=uniq(withWhom.map(f=>f.object)).filter(Boolean);
      const other=companions.length===1?findEntity(doc,companions[0]):null;
      if(other&&taken.length<2) {
        const edge=withWhom[0];
        const moved=lookup(other,'lives_in').filter(f=>edge.event?edge.event===f.event:
          doc.events.some(m=>m.subject===other.id&&m.facts.includes(f.id)&&m.participants.includes(subject.id))||
          lookup(other,'origin').some(t=>t.source.sentence===f.source.sentence));
        if(moved.length){taken.push(edge);rows=moved;}
      }
    }
    if(!rows.length)return result('UNKNOWN',trail.length?'missing_link':'missing_evidence');
    const values=uniq(rows.map(f=>inverse?f.subjectName:f.value));
    if(values.length!==1)return result('CLARIFY','conflicting_evidence','',values);
    const row=rows[0];
    if(doc.facts.some(f=>f.subject===row.subject&&f.relation===row.relation&&f.negation&&normal(f.value)===normal(row.value)))return result('UNKNOWN','contradiction');
    taken.push(row);
    const next=links.has(row.relation)?findEntity(doc,inverse?row.subject:row.object):null;
    if(trail.length) {
      if(!next)return result('UNKNOWN','missing_link');
      subject=next;
    } else {
      answerEntity=next;
      return result('ANSWER','supported',values[0]);
    }
  }
  return result('UNKNOWN','missing_evidence');
}
function ask(doc,state,question,options={}) {
  if(!state||typeof state!=='object')throw new TypeError('Supply a mutable turn state.');
  if(state.key!==doc.key) {
    for(const k of Object.keys(state))delete state[k];
    state.key=doc.key;
  }
  const p=plan(doc,state,question,options);
  const a=resolve(doc,p,options);
  const step={question:p.question};
  if(a.action==='CLARIFY'&&a.reason!=='conflicting_evidence'){
    step.pending={plan:p,candidates:a.candidates};
    if(!state.pending||p.reason!=='pending_choice')state.pending=step.pending;
  } else if(a.action==='ANSWER'||a.action==='UNKNOWN'){
    if(p.resumed)delete state.pending;
    if(a.subjectId) {
      step.topic=a.subjectId;step.relation=a.relation;
      if(a.action==='ANSWER'&&locationKeys.has(a.relation))step.place=p.place||a.value;
      step.answerEntity=a.answerEntity;
      step.candidates=uniq([a.answerEntity,a.subjectId,...state.candidates||[]].filter(Boolean)).slice(0,5);
      step.owner=p.pet?p.subjectId:null;
      step.jointFocus=[];
      if(p.pet&&a.subjectId!==p.subjectId&&p.subjectId)step.jointFocus=[p.subject,a.subject].filter(Boolean);
      Object.assign(state,step);
    }
  }
  state.lastQuestion=p.question;
  if(a.action==='ANSWER')state.lastAnswer={subject:a.subject,value:a.value,entity:a.answerEntity,relation:a.relation};
  state.previous=step;
  return a;
}
const api={version,supported,findEntity,entitiesIn,questionRelation,read,segment,plan,ask,resolve,quote,validate,template,toUTF16,toCodePoints};
root.Reader20=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
