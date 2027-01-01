// 1.8 clause pointer. The GRU and both pointer heads use exactly the archived weights.
const cfg=config18, W18=cfg.model.weights, L18=cfg.L;
const rules18=Object.fromEntries(Object.entries(cfg.rules).map(([k,v])=>[k,new RegExp(v,k==="TOKEN"?"gu":"iu")]));
const gloss18=cfg.gloss.map(([p,r])=>[new RegExp(p,"giu"),r]);
const dot18=(a,b)=>{let y=0;for(let i=0;i<a.length;i++)y+=a[i]*b[i];return y;};
const layer18=(matrix,bias,x)=>matrix.map((row,i)=>bias[i]+dot18(row,x));
function scan18(x,rev){
  const get=k=>W18["gru."+k+"_l0"+(rev?"_reverse":"")];
  let h=new Float64Array(40);
  const states=Array(L18);
  for(let step=0;step<L18;step++){
    const i=rev?L18-1-step:step;
    const a=layer18(get("weight_ih"),get("bias_ih"),x[i]);
    const b=layer18(get("weight_hh"),get("bias_hh"),h);
    for(let k=0;k<40;k++){
      const r=1/(1+Math.exp(-a[k]-b[k])),z=1/(1+Math.exp(-a[40+k]-b[40+k]));
      const y=Math.tanh(a[80+k]+r*b[80+k]);
      h[k]=y+z*(h[k]-y);
    }
    states[i]=Array.from(h);
  }
  return states;
}
function predict18(types,events){
  const names=types.flatMap((v,i)=>v==="n"?[i]:[]);
  const x=Array.from({length:L18},(_,i)=>W18["embedding.weight"][cfg.model.vocab.indexOf(types[i]||"pad")]);
  const f=scan18(x,false),b=scan18(x,true);
  const layer=(k,i)=>layer18(W18[k+".weight"],W18[k+".bias"],f[i].concat(b[i]));
  const keys=names.map(i=>layer("k",i));
  return events.map(([i,r])=>{
    const q=layer("q",i),skip=layer("skip",i);
    const pair=[0,1].map(h=>{
      const part=t=>t.slice(h*32,h*32+32);
      const scores=names.map((j,k)=>{
        const d=Math.min(32,Math.max(0,j-i+16));
        const target=part(keys[k]).map((v,t)=>v+W18.rkey[h][d][t]);
        return dot18(part(q),target)/Math.sqrt(32)+W18.rel[h][d];
      });
      scores.push(skip[h]);
      const k=best(scores);
      return [names[k]??L18,1/scores.reduce((sum,z)=>sum+Math.exp(z-scores[k]),0)];
    });
    return [i,r,...pair];
  });
}
function wordmap18(s){
  const types=[],words=[],events=[];
  for(let w of (s.match(rules18.TOKEN)||[])){
    const low=norm(w);
    let kind,field;
    if(Object.hasOwn(cfg.fix,low)){
      [field,w]=cfg.fix[low];kind="clj"[field];events.push([types.length,field]);
    }else if(Object.hasOwn(cfg.actions,low)){
      [kind,field]=cfg.actions[low];events.push([types.length,field]);
    }else if(Object.hasOwn(cfg.lex,low))kind=cfg.lex[low];
    else if(",;—–".includes(w))kind=",";
    else if(/^\p{Lu}/u.test(w)&&ok(w)&&!cfg.stop.includes(low)&&!ids.has(low)&&!rules18.REFUSE.test(low))kind="n";
    else continue;
    if(["and","pref",","].includes(kind)&&types.at(-1)===kind)continue;
    types.push(kind);words.push(w);
  }
  return {types,words,events};
}
function grounded18(types,i){
  let start=i;
  while(start>0&&!(types[start-1].length===1&&"cljvpg".includes(types[start-1])))start--;
  let end=i+1;
  while(end<types.length&&!["and",",","while","but","who","where","c","l","j","v","p","g"].includes(types[end]))end++;
  if(types.slice(i+1,end).includes("old"))return false;
  let local=types.slice(start,i);
  local=local.slice(1+Math.max(local.lastIndexOf("and"),local.lastIndexOf("but"),local.lastIndexOf("while")));
  if(local.some(v=>["doubt","old","no"].includes(v)))return false;
  if(types[i]==="p"&&!types.slice(i+1,end).includes("by"))return false;
  if(types[i]==="c")return local.includes("like")||local.includes("pref")||types.slice(i+1,i+6).includes("pref");
  if(types[i]==="l")return local.includes("live")||local.includes("home")||types.slice(i+1,i+3).includes("home")||local.slice(-2).join(" ")==="is in";
  if(types[i]==="j")return local.includes("work")||local.includes("is")||["a","the"].includes(types[i-1])||["is","n"].includes(types[i+1]);
  return true;
}
function projection18(body,speaker,topic){
  const rx=rules18;
  if(body.includes("?")||[...body].length>600)return;
  let m=rx.REMOTE.exec(body);
  if(m&&!/\b(?:that|saying)\b/i.test(m[1]))return [["I retract my claim about "+m[1],"Withdrawal",null]];
  m=rx.SAID.exec(body);
  if(m)return [["I retract my claim about "+m[2]+"'s "+m[1]+".","Withdrawal",null]];
  if(rx.PROTECTED.test(body)||rx.START.test(body))return;
  const paired=m=>m&&[1,2].every(i=>ok(m[i])&&/^\p{Lu}/u.test(m[i]));
  m=rx.EACH.exec(body);
  if(paired(m)){
    let v=cfg.singular[norm(m[3])];
    if(v==="is"&&[4,5].every(j=>cfg.fix[norm(m[j])]?.[0]===2))v="is a";
    return [1,2].map(i=>[m[i]+" "+v+" "+m[i+3]+".","Paired list",null]);
  }
  m=rx.PAIR.exec(body);
  if(paired(m)&&!/\b(?:and|who|but|while|respectively)\b/i.test(m[4]))return [1,2].map(i=>[m[i]+" "+cfg.singular[norm(m[3])]+" "+m[4],"Shared predicate",null]);
  let s=body;
  for(const [p,r] of gloss18)s=s.replace(p,r);
  s=s.trim();
  if(/^(?:he|she|they|i)(?!\p{L})/iu.test(s)&&wordmap18(s).events.length<2)return;
  if(speaker)s=s.replace(/\bI (?=(?:help|trust|follow|am|live|work|like|prefer)\b)/gi,()=>speaker+" ");
  if(topic)s=s.replace(/^(?:he|she|they)\b/i,()=>topic);
  const prefix=rx.PREFACE.exec(s);
  if(prefix&&!wordmap18(prefix[0]).events.length)s=s.slice(prefix[0].length);
  const {types,words,events}=wordmap18(s);
  if(!types.includes("n")||!events.length||types.length>L18)return;
  if(events.length>=2&&!topic&&types[0]==="pron")return [[null,"Unclear antecedent",null]];
  if(types.includes("doubt")&&types.indexOf("doubt")<events[0][0]&&!types.includes("but"))return [[null,"Unconfirmed",null]];
  if(events.length<2){
    if(types.length<5&&!/(?<!\p{L})(?:put|whom|when|where|orders|on|formerly|according|every|weekend|says|turns out|work as)(?!\p{L})/iu.test(body))return;
    if(types.some(v=>["no","old","doubt","visit"].includes(v))||has("repair",body))return;
    if(types.length>1&&["c","j","l"].includes(types[0])&&!types.includes("who"))return;
  }
  if(types.some(v=>["no","old","doubt"].includes(v))&&!types.some(v=>["but","while","and"].includes(v)))return;
  if(["follows the advice","follows advice","trusts nobody","follows orders"].some(v=>norm(s).includes(v)))return;
  const result=[];
  for(const [i,r,[a,pa],[b,pb]] of predict18(types,events)){
    if(a===L18||pa<.55||!grounded18(types,i))continue;
    if(r>=3&&(b===L18||b===a||pb<.55))continue;
    let label=events.length>1?"Linked fact":"Context";
    if(r>=3&&a>b)label="Reversed roles";
    if(events.length>1&&i&&types[i-1]==="who")label="Relative clause";
    if(events.length>1&&types.slice(0,i).includes("where"))label="Place clause";
    result.push([words[a]+" "+cfg.marks[r]+" "+words[r>=3?b:i]+".",label,Number((r>=3?Math.min(pa,pb):pa).toFixed(6))]);
  }
  if(result.length)return result;
  if(events.length>=2)return [[null,"No clear report",null]];
}
const expandRules18=cfg.expand.map(([p,r])=>[new RegExp(p,"iu"),r]);
function expand18(s){
  if(s.includes("?")||s.length>600)return [s];
  let m=rules18.BACK.exec(s);
  if(m)return expand18(m[1]).concat(expand18(m[2]));
  m=rules18.BACKPAIR.exec(s);
  if(m)return [m[1],"I retract my claim about "+m[2]];
  if(/\b(?:retract|withdraw|disregard|ignore|strike|drop|forget|take back)\b/i.test(s))return [s];
  if(/\b(?:if|might|would|possibly|could|never|either|not|perhaps|maybe|rumou?r|joking|think|thinks|wonder|or|suppose)\b/i.test(s))return [s];
  let rows=[s];
  for(const [p,r] of expandRules18)rows=rows.flatMap(row=>row.replace(p,r).split("\n").map(v=>v.trim()).filter(Boolean));
  return rows;
}
function* pieces18(body){
  for(let s of body.split(rx17.break)){
    s=s.trim();if(!s)continue;
    const m=s.length<=600&&rules18.CUT.exec(s);
    if(m&&rules18.SCOPE.test(m[1])&&!s.includes("?")){
      let left=m[1];
      for(const [p,r] of gloss18)left=left.replace(p,r);
      const {types,words}=wordmap18(left.trim());
      const actors=words.filter((w,i)=>types[i]==="n");
      s=m[2].replace(/^(?:for now|now|actually|in fact|in reality)[, ]+/i,"");
      if(actors.length)s=s.replace(/^(?:she|he|they)\b/i,()=>actors[0]);
    }
    yield* expand18(s);
  }
}
function* units18(text,topic){
  const [src,body]=speaker17(clean17(text)),prefix=src?src+": ":"";
  let mention="";
  for(let s of pieces18(body)){
    s=s.trim();if(!s)continue;
    let revised=s;
    for(const [p,r] of rewrite17)revised=revised.replace(p,r);
    const m=rules18.MENTION.exec(s)||intro17.exec(revised);
    if(mention&&ok(mention))s=s.replace(possessive17,mention+"'s").replace(subject17,mention);
    mention=m?(m[1]||m[2]||m[4]||""):"";
    const z=projection18(s,src,topic());
    if(z){for(const [word,label,prob] of z)yield [src,word,false,label,prob];}
    else{for(const v of clauses17(prefix+s))yield [...v,"",null];}
  }
}
