import {sample} from './decoder.mjs';

// Exact fields only. Translating an open-ended "pet" to "dog" or treating
// an arbitrary "coach" as an employer would assert extra information.
const types=new Map();
for(const name of ['city','instrument','hobby','job','sport','preference',
                   'workplace','employer','language','birthday','birthplace'])types.set(name,name);
for(const name of ['mentor','friend','coach','tutor','teacher','trainer','manager','adviser',
                   'advisor','pal','colleague','neighbour','neighbor','partner','sibling',
                   'brother','sister','parent'])types.set(name,'link');
for(const name of ['pet','favourite colour','favorite color','favourite color','favorite colour',
                   'colour','color','favourite food','favorite food','book','favourite book',
                   'favorite book','country','home town','home city','age','constellation',
                   'pastime','occupation','profession','nickname','school'])types.set(name,'attribute');

// A post-generation check. These regular languages reject mismatched
// predicates, missing slots, repetitions and unapproved added information.
// The decoder cannot see the validator or the text being copied.
const accepted=new Map([
  ['link', /^(?:S ’s R is V|V is S ’s R|S has V as A R)$/],
  ['city', /^(?:S lives in V|S ’s home city is V|V is where S lives)$/],
  ['instrument', /^(?:S plays T V|The instrument S plays is T V|S ’s instrument is T V)$/],
  ['hobby', /^(?:S enjoys V as a hobby|S ’s hobby is V|For fun , S enjoys V)$/],
  ['job', /^(?:S works as A V|(?:By profession , )?S is A V)$/],
  ['sport', /^(?:S ’s sport is V|(?:For sport , )?S takes part in V)$/],
  ['preference', /^S (?:likes|enjoys|is fond of) V$/],
  ['workplace', /^(?:S works at V|V is where S works|S ’s workplace is V)$/],
  ['employer', /^(?:S works for V|V employs S|S ’s employer is V)$/],
  ['language', /^(?:S speaks V|The language S speaks is V|S ’s language is V)$/],
  ['birthday', /^(?:S ’s birthday is V|I have V as S ’s birthday|The birthday I have for S is V)$/],
  ['birthplace', /^(?:S was born in V|V is where S was born|S ’s birthplace is V)$/],
  ['attribute', /^(?:S ’s R is V|I have V listed as S ’s R|The R I have for S is V)$/],
  ['custom', /^(?:For S , I have V under R|I have V listed under R for S|S has V listed under R)$/]
]);
const sigil=new Map([['{s}','S'],['{v}','V'],['{r}','R'],['{a}','A'],['{the}','T']]);
export function validate(kind,tokens){
  if(tokens.at(-1)!=='<end>'||tokens.at(-2)!=='.')return 'unfinished';
  for(const marker of ['{s}','{v}'])if(tokens.filter(t=>t===marker).length!==1)return 'slot-count';
  const frame=tokens.slice(0,-2).map(t=>sigil.get(t)??t).join(' ');
  return accepted.get(kind)?.test(frame)?'ok':'unapproved-wording';
}

function article(value){
  if(/^(?:an?|the)\s/i.test(value))return '';
  if(/^(?:honest|hour|heir|honou?r)/i.test(value))return 'an';
  if(/^(?:uni(?:vers|form|on)|user|euro|one\b)/i.test(value))return 'a';
  if(/^[A-Z]{2,}(?:\b|$)/.test(value))return /^[AEFHILMNORSX]/.test(value)?'an':'a';
  return /^[aeiou]/i.test(value)?'an':'a';
}

function render(tokens,kind,{subject,relation,value}){
  let result='';
  for(const token of tokens){
    let word=token;
    if(token==='{s}')word=subject;
    else if(token==='{v}')word=value;
    else if(token==='{r}')word=kind==='custom'?'“'+relation+'”':relation;
    else if(token==='{a}')word=article(kind==='link'?relation:value);
    else if(token==='{the}')word=/^(?:an?|the)\s/i.test(value)?'':'the';
    if(!word)continue;
    if(result&&token!=='.'&&token!==','&&token!=='’s')result+=' ';
    result+=word;
  }
  return result;
}

function readFact(fact){
  if(!fact||typeof fact!=='object')return;
  const result={};
  for(const [key,limit] of [['subject',40],['relation',48],['value',80]]){
    // Don't evaluate getters or coerce non-string values.
    const v=Object.getOwnPropertyDescriptor(fact,key)?.value;
    if(typeof v!=='string'||v.length>limit||!v.trim()||
       /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029<>]/u.test(v))return;
    result[key]=v;
  }
  return result;
}

const fallback=(reason,text)=>({text,generated:false,reason,tokens:[],rawTokens:[],
  scores:[],score:null,relation:null,kind:null});

// Returns plain text only. Always display via textContent, never as HTML.
// There is no network call, dynamic code, string interpolation of dollar
// directives, write to memory or retry after an invalid sentence.
export function write(fact,seed=1){
  let data;
  try{data=readFact(fact)}catch{}
  if(!data)return fallback('invalid-input','I need one short person, field and value.');
  const {subject,relation,value}=data;
  const kind=types.get(relation.toLowerCase())||'custom';
  const plain=subject+' · '+relation+' · '+value;
  if(!Number.isSafeInteger(seed)||[subject,relation,value].some(v=>
    v.trim()!==v||/[?!;{}“”]|[.](?:\s|$)/.test(v))){
    return {...fallback('literal-only',plain),relation,kind};
  }
  const {tokens:rawTokens,scores}=sample(kind,seed);
  const reason=validate(kind,rawTokens);
  const generated=reason==='ok';
  const tokens=generated?rawTokens.slice(0,-1):[];
  return {text:generated?render(tokens,kind,data):plain,generated,reason,
    relation,kind,tokens,rawTokens,scores,score:Math.min(...scores)};
}
