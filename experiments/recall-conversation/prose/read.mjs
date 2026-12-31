// Proposals are untrusted drafts. This module has no store or network and
// never approves a write. The caller decides which proposals to remember.
export const maxLength=4096;
const clean=s=>s.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ');
const set=s=>new Set(s.split('|'));
const vocabulary={
  job:set('accountant|actor|architect|artist|astronaut|astronomer|baker|barber|biologist|botanist|builder|bus driver|carpenter|cashier|chef|chemist|civil engineer|coder|cook|dancer|data analyst|dentist|designer|developer|doctor|driver|electrician|engineer|farmer|firefighter|florist|gardener|graphic designer|journalist|lawyer|librarian|manager|marine biologist|mechanic|musician|nurse|painter|paramedic|pet sitter|pharmacist|photographer|physician|pianist|pilot|plumber|police officer|potter|professor|programmer|researcher|scientist|shopkeeper|singer|software developer|software engineer|student|surgeon|tailor|teacher|technician|translator|tutor|vet|veterinarian|waiter|writer|zookeeper'),
  instrument:set('accordion|acoustic guitar|banjo|bass|bass guitar|bassoon|cello|clarinet|double bass|drum|drums|electric guitar|flute|french horn|guitar|harmonica|harp|keyboard|mandolin|oboe|organ|piano|recorder|saxophone|sitar|trombone|trumpet|tuba|ukulele|viola|violin|xylophone'),
  pet:set('bird|budgie|bunny|canary|cat|chicken|dog|duck|ferret|fish|gecko|goldfish|guinea pig|hamster|horse|kitten|lizard|mouse|parakeet|parrot|pony|puppy|rabbit|rat|snake|tortoise|turtle'),
  hobby:set('acting|archery|astronomy|baking|basketball|birdwatching|bird watching|camping|ceramics|chess|climbing|coding|collecting stamps|cooking|cricket|crochet|cycling|dancing|diving|drawing|fishing|football|gardening|golf|hiking|jogging|kayaking|knitting|making music|origami|painting|photography|playing chess|pottery|puzzles|reading|rock climbing|rowing|running|sailing|sewing|singing|skating|sketching|skiing|soccer|surfing|swimming|tennis|travelling|traveling|walking|woodworking|writing|yoga')
};
const forbidden=/\b(?:no|never|not|neither|nor|either|or|unless|but|would|could|should|may|might|if|perhaps|maybe|reportedly|apparently|allegedly|possibly|probably|likely|presumably|supposedly|suppose|guess|imagine|believe|think|doubt|unsure|heard|said|says|claims|thinks|rumour|rumor|used to|previously|formerly|once|no longer|will|tomorrow|yesterday|soon|next|last|was|were|wasn't|won't|can't|cannot|without|sometimes)\b|n't\b/i;
const reserved=/\b(?:he|she|him|his|her|they|their|them|me|my|it|you|we|us|ours|your|i|this|that|these|those|both|someone|somebody|nobody|anyone|everyone|people|unknown|name|unavailable|disputed|now|currently|also|actually|according|please|remember|confirm|yes|can|is|a|an|the|are|tell|where|when|what|who|which|why|does|how|and|lives?|works?|plays?|friends?|likes?|in|as|with|to|at)\b/i;
const proper=/^\p{Lu}[\p{L}\p{M}'-]*(?: \p{Lu}[\p{L}\p{M}'-]*){0,3}$/u;
function named(s){
  return typeof s==='string'&&s.length<=48&&proper.test(s)&&!reserved.test(s)&&
    !forbidden.test(s)&&!/'s\b/i.test(s);
}
const roles={city:'city','home city':'city',job:'job',profession:'job',occupation:'job',
  instrument:'instrument','musical instrument':'instrument',pet:'pet',hobby:'hobby',
  'favourite hobby':'hobby','favorite hobby':'hobby',friend:'friend','best friend':'friend'};
const role=s=>Object.hasOwn(roles,s.toLowerCase())?roles[s.toLowerCase()]:null;
function valueFor(field,text){
  if(field==='city'||field==='friend')return named(text)?text:null;
  let word=text.replace(/^(?:an?|the) /i,'');
  if(field==='pet'){
    const pet=/^(.+?) (?:called|named) (.+)$/i.exec(word);
    if(pet){
      if(!named(pet[2]))return null;
      word=pet[1];
    }
  }
  const v=word.toLowerCase();
  return vocabulary[field]?.has(v)?v:null;
}
const link=/^(?:he|she|they)$/i;
function reference(text){
  if(/^(?:she|her) /i.test(text))return 'she';
  if(/^(?:he|his) /i.test(text))return 'he';
  if(/^(?:they|their) /i.test(text))return 'they';
  return null;
}
function clause(text,focus,continued,explicit){
  let subject,relation,raw,match,correction=explicit;
  match=/^(?:(.+?)'s|(her|his|their)) (.+?) is (?:now |currently )?(.+)$/i.exec(text);
  if(match){
    subject=match[2]?focus:match[1];
    relation=role(match[3]);
    raw=match[4];
    correction||=/ is now /i.test(text);
  }else{
    const split=/^(?:(.+?) )??((?:(?:now|currently|also) ){0,2}(?:lives?|is|are|works?|plays?|owns?|have|has|moved|enjoys?) .+)$/i.exec(text);
    if(!split)return;
    const who=split[1];
    subject=who&&link.test(who)?focus:who||(continued?focus:null);
    const body=split[2].replace(/^(?:(?:now|currently|also) ){1,2}/i,'');
    correction||=/\bnow\b|\bmoved to\b/i.test(split[2]);
    const forms=[
      ['city',/^(?:lives? in|(?:has |have )?moved to|(?:is|are) (?:now |currently )?(?:based|living) in) (.+)$/i],
      ['instrument',/^plays? (.+)$/i],
      ['pet',/^(?:owns?|has|have) (?:a |an )?(?:pet )?(.+)$/i],
      ['friend',/^(?:is|are) (?:best )?friends with (.+)$/i],
      ['job',/^(?:works? as|(?:is|are) (?:now )?working as|(?:is|are) (?:now )?an?) (.+)$/i],
      ['hobby',/^enjoys? (.+)$/i]
    ];
    for(const [key,re] of forms){
      const matched=re.exec(body);
      if(matched){relation=key;raw=matched[1];break}
    }
  }
  if(!named(subject)||!relation||!raw)return;
  const value=valueFor(relation,raw);
  if(!value||relation==='friend'&&value.toLowerCase()===subject.toLowerCase())return;
  return {subject,relation,value,correction};
}

function segments(text){
  const out=[];
  for(const line of text.split(/[\r\n]+/)){
    const parts=line.split(/([.!?]+)(?=\s|$)/);
    for(let i=0;i<parts.length;i+=2){
      const s=(parts[i]+(parts[i+1]||'')).trim();
      if(s)out.push(s);
    }
  }
  return out;
}

export function extract(text){
  const proposals=[],skipped=[];
  if(typeof text!=='string'||!text.trim())return {proposals,skipped};
  if(text.length>maxLength)return {proposals,skipped:[text]};
  let focus=null,chain=null;
  for(const source of segments(text)){
    let line=clean(source).replace(/[.!]$/,'');
    const explicit=/^(?:actually|correction|in fact|i meant)(?:[:,])? /i.test(line);
    line=line.replace(/^(?:actually|correction|in fact|i meant|remember that|remember)(?:[:,])? /i,'');
    let valid=!!line&&!forbidden.test(line)&&!/[.!?;:"<>]/.test(line);
    const parts=line.split(/,\s*(?:and )?| and /i);
    const staged=[],mentions=new Set();
    for(let i=0;valid&&i<parts.length;i++){
      const part=parts[i].trim(),ref=reference(part);
      const p=clause(part,focus,i>0,explicit);
      if(!p||ref&&chain&&ref!==chain){valid=false;break}
      if(p.subject!==focus)chain=null;
      if(ref)chain=ref;
      staged.push({...p,source});
      mentions.add(p.subject);
      if(p.relation==='friend')mentions.add(p.value);
      focus=mentions.size===1?p.subject:null;
    }
    // A failed clause blocks the entire sentence and breaks references
    // from later sentences. Partial interpretations are never committed.
    if(valid)proposals.push(...staged);
    else{skipped.push(source);focus=chain=null}
  }
  return {proposals,skipped};
}

export function question(text){
  if(typeof text!=='string'||text.length>240)return null;
  const s=clean(text).replace(/[?.]$/,'').replace(/^(what|where|who)'s /i,'$1 is ')
    .replace(/^please /i,'');
  if(!s||forbidden.test(s)||/[.!?;:"<>]/.test(s))return null;
  let subject,relation;
  const m=/^(?:(?:what|who|which) is |(?:tell me|show me|remind me of|can you tell me) )(.+?)'s (.+)$/i.exec(s);
  if(m){
    subject=m[1];relation=role(m[2]);
  }else{
    const forms=[
      ['city',/^where does (.+?) (?:currently )?live(?: now)?$/i],
      ['city',/^(?:what|which) city does (.+?) live in$/i],
      ['city',/^(?:what|which) city is (.+?) based in$/i],
      ['city',/^where is (.+?) (?:based|living)$/i],
      ['city',/^(?:tell me|can you tell me) where (.+?) lives$/i],
      ['job',/^what does (.+?) (?:do(?: for (?:a living|work))?|work as)$/i],
      ['job',/^(?:what|which) job does (.+?) have$/i],
      ['instrument',/^(?:what|which)(?: (?:musical )?instrument)? does (.+?) play$/i],
      ['pet',/^(?:what|which)(?: kind of| type of)? (?:pet|animal) does (.+?) (?:have|own)$/i],
      ['friend',/^who is (.+?) (?:best )?friends with$/i],
      ['hobby',/^what does (.+?) (?:do for fun|enjoy doing|enjoy)$/i],
      ['hobby',/^(?:what|which) hobby does (.+?) have$/i]
    ];
    for(const [key,re] of forms){
      const x=re.exec(s);
      if(x){subject=x[1];relation=key;break}
    }
  }
  if(subject&&/^\p{Ll}[\p{Ll}\p{M}'-]*$/u.test(subject))
    subject=subject[0].toUpperCase()+subject.slice(1);
  return relation&&named(subject)?{subject,relation}:null;
}
