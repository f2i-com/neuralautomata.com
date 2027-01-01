// Local seven-token windows. Names remain outside the model's vocabulary.
const fixed=values.flat();
const rules=Object.fromEntries(Object.entries(patterns).map(([k,v])=>[k,new RegExp(v,'iu')]));
const has=(k,s)=>rules[k].test(s);
function ok(w){
  return !!w && [...w].length<=32 && !blocklist.includes(norm(w)) && idx(fixed,w)<0 && /^\p{L}+(?:[-'’]\p{L}+)*$/u.test(w);
}
function classify(x){
  const pool=new Float64Array(96), tags=[];
  for(let j=0;j<x.length;j++){
    const e=[];
    for(let k=j-3;k<=j+3;k++)e.push(...T['emb.weight'][x[k]??0]);
    const h=linear(T,'layer',e).map(a=>Math.max(0,a));
    for(let k=0;k<96;k++)pool[k]=Math.max(pool[k],h[k]);
    tags.push(best(linear(T,'tags',h)));
  }
  const scores=linear(T,'decision',pool);
  return [tags,best(scores.slice(0,5)),best(scores.slice(5))];
}
function parse(text,people=[],topic="",last=new Map()){
  let t=text.trim().normalize("NFC").replace(/’/g,"'");
  const out={text,act:"",person:"",source:"",relation:"",value:"",reason:"",correction:false,error:""};
  const fail=error=>({...out,error});
  if(!t||[...t].length>240||/[;.!?]\s*\S|[^\p{L}\s:,.!?'–—-]/u.test(t))return fail("Use one short sentence.");
  let source="Narrator";
  for(const style of ['source','speech','according','withdraw']){
    const m=rules[style].exec(t);
    if(m){
      source=m[1];
      t=(style==='withdraw'?'I withdraw ':style==='speech'&&/\bthinks\b/i.test(t)?'I think ':'')+m[m.length-1];
      break;
    }
  }
  if(!ok(source)||t.includes(":"))return fail("Check the speaker label.");
  out.source=source;
  const previous=last.get(norm(source));
  const back=has('back',t)||/\bi was (?:wrong|mistaken)[.!]?$|\bi got .+ wrong\b/i.test(t);
  let repair=has('repair',t);
  if(has('aside',t)||(has('negative',t)&&!back&&!repair))return {...out,act:"aside",reason:"Unconfirmed or historical remark"};
  if(has('join',t))return fail("Split combined statements into separate turns.");
  t=t.replace(/\bI'm\b/gi,"I am").replace(/\b(we|they|you)'re\b/gi,"$1 are")
    .replace(/\b(what|where|who|he|she|it|that)'s\b/gi,"$1 is")
    .replace(/'s\b(?=\s+(?:a|an|the|now|based|working|in|following|helping)\b)/gi," is")
    .replace(/'s\b/gi,"");
  const contrast=/\s*,?\s+\b(?:not|rather than|instead of)\s+(\p{L}+(?:[-']\p{L}+)*)[.!]?$/iu.exec(t);
  if(contrast){
    const prefix=t.slice(0,contrast.index).trim();
    const tail=(prefix.match(/\p{L}+(?:[-']\p{L}+)*/gu)||[]).at(-1);
    if(!tail||(idx(fixed,tail)<0&&!/^\p{Lu}/u.test(tail)))return fail('Supply the replacement before the rejected alternative.');
    t=prefix;repair=true;
  }
  const words=t.match(/\p{L}+(?:[-']\p{L}+)*/gu)||[];
  if(!words.length||words.length>32)return fail("Use up to 32 words.");
  const x=words.map(w=>{
    const low=norm(w),k=idx(fixed,w);
    if(k>=0)return 4+Math.floor(k/4);
    if(refs.includes(low))return 2;
    if(selfWords.includes(low))return 3;
    if(ids.has(low))return ids.get(low);
    return idx(people,w)>=0||/^\p{Lu}/u.test(w)?1:7;
  });
  let [tags,a,r]=classify(x);
  const isq=(t.includes("?")||a===3)&&has('ask',t)&&!back;
  const indexes=f=>x.map((v,i)=>f(v)?i:-1).filter(i=>i>=0);
  const typed=indexes(z=>z>=4&&z<=6),named=indexes(z=>z===1);
  const low=t.toLowerCase(),neg=low.indexOf('not');
  if(/\bnot\b/i.test(t)){
    if(typed.length<2&&named.length<3)return fail("Use a positive correction or a withdrawal.");
    if(!t.includes(',')&&neg<low.indexOf(norm(words[typed[0]??named[0]])))return fail("Make the replacement explicit.");
  }
  if(t.includes('?')&&!isq)return fail("This question cannot record a report.");
  if(isq)a=3;
  else if(back&&!typed.length&&!(repair&&named.length>=2&&!has('ask',t)))a=1;
  else if((a===1||a===3)&&!back)return fail("Unclear action.");
  if(a===2)return {...out,act:"aside",reason:"No confirmed report detected"};
  if(a===1){
    const cues=anchors.map((group,i)=>words.some(w=>group.split(" ").includes(norm(w)))?i:-1).filter(i=>i>=0);
    if(cues.length>1)return fail('Withdraw only one field at a time.');
    if(cues.length)r=cues[0];
  }
  const short=a===4;
  if(short){a=0;repair=true;}
  if(!a&&!(has('evidence',t)||repair||(short&&previous)))return fail("No recognised assertion.");
  let j=-1;
  if(!a&&typed.length){
    j=typed.find(i=>tags[i]===2)??typed[0];
    if(typed.length>1){
      if(!/\b(?:not|instead of|rather than|sorry|meant)\b/i.test(t))return fail("Several possible values.");
      j=/\b(?:sorry|meant)\b/i.test(t)||(neg>=0&&neg<low.indexOf(norm(words[typed[0]])))?typed.at(-1):typed[0];
    }
    r=x[j]-4;
  }else if(!a)j=named.find(i=>tags[i]===2)??named.at(-1)??-1;
  if(!a&&j<0)return fail("Missing replacement value.");
  if(a&&typed.length)return fail("Unclear question or withdrawal.");
  const bodies=named.filter(i=>i!==j);
  if(bodies.length>1&&!/\b(?:not|instead of|rather than|sorry|meant)\b/i.test(t))return fail("More than one possible subject.");
  const reason=[];
  let person='';
  if(bodies.length)person=words[bodies.find(i=>tags[i]===1)??bodies[0]];
  else if(x.includes(2)){
    if(!topic)return fail("No clear person for the pronoun.");
    person=topic;reason.push("Recent subject → "+person);
  }else if(x.some((v,i)=>v===3&&tags[i]===1)&&!back&&!(repair&&short)&&!/\bi (?:mean|meant|should have said)\b/i.test(t)){
    person=source;reason.push("First person → "+person);
  }else if((short||a===1||repair)&&previous){
    person=previous[0];reason.push("Previous subject for "+source+" → "+person);
  }else if(a===3&&topic){
    person=topic;reason.push("Recent subject → "+person);
  }
  if(!ok(person))return fail("Name the person or supply a clear previous subject.");
  if(r===6||(short&&!typed.length)||(a===1&&!bodies.length&&!x.includes(2)&&!has('evidence',t))){
    if(!previous||norm(previous[0])!==norm(person))return fail("No matching earlier field for this speaker.");
    r=previous[1];reason.push("Previous field → "+relations[r]);
  }
  if(short&&!bodies.length&&previous&&r!==previous[1]&&!x.includes(2))return fail("Replacement does not match this speaker’s previous field.");
  let value="";
  if(!a){
    value=typed.length?fixed[idx(fixed,words[j])]:words[j];
    if((r<3)!==!!typed.length||(r>=3&&!ok(value)))return fail("Value does not match the field.");
  }
  if(a===3&&source==='Narrator')source="";
  if(a===1)reason.push("Withdraw this speaker’s report");
  if(!reason.length)reason.push("Explicit subject");
  const correction=!!(!a&&(repair||(previous&&norm(previous[0])===norm(person)&&previous[1]===r)));
  return {...out,source,person,value,relation:relations[r],act:acts[a],reason:reason.join(' · '),correction};
}
