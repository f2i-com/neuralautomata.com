// Named comparisons. The patterns come from comparison.py. No transcript search.
const rx110=Object.fromEntries(Object.entries(config110.patterns).map(([k,v])=>[k,new RegExp(v,"iu")]));
const rules110=config110.rules.map(([pattern,...rest])=>[new RegExp(pattern,"iu"),...rest]);
function person110(w,src){
  w=w.replace(/'s$/i,"");
  return w&&!rx110.denyname.test(w)?bearer19(w,src):"";
}
function candidate110(s){
  for(const [rx,who,anchor,write,read] of rules110){
    const m=rx.exec(s);
    if(!m)continue;
    const field=k=>typeof k==="number"?config110.verb[norm(m[k])]:k;
    return [m[who],m[anchor],field(write),field(read)];
  }
}
function parse110(s,src,topic,pending){
  if(!rx110.cue.test(s))return;
  if([...s].length>600)return ["","","","",true];
  if(topic&&rx110.implied.test(s))s=topic+" "+s;
  let c=candidate110(s);
  const short=rx110.short.exec(s);
  if(!c&&short&&pending&&!pending.inverse){
    const hint=norm(short[1]||""),r=relations.indexOf(pending.relation);
    if(hint&&![["colour","color"],["city"],["job"],["person","one"]][Math.min(r,3)].includes(hint))
      return ["","","","",true];
    c=[pending.person,short[2],pending.relation,pending.relation];
  }
  if(!c&&(rx110.other.test(s)||short||!rx110.strong.test(s)))return;
  if(!c)return ["","","","",true];
  const [who,name,write,read]=c;
  const p=rx110.pronoun.test(who)?topic:person110(who,src),a=person110(name,src);
  return [p||"",a,write,read,!p||!a||rx110.weak.test(s)||s.includes("?")];
}
function divide110(s,depth=0){
  if(depth>=8||s.includes("?")||!rx110.cue.test(s)||rx110.weak.test(s))return [s];
  const pair=rx110.pair.exec(strip19(s));
  if(pair&&candidate110(pair[1]+" "+pair[3]))return [1,2].map(i=>pair[i]+" "+pair[3]);
  for(const m of s.matchAll(new RegExp(rx110.split.source,"gui"))){
    const a=strip19(s.slice(0,m.index)),b=strip19(s.slice(m.index+m[0].length));
    if(!a||!b||!(rx110.right.test(b)||rx110.pair.test(b)))continue;
    if(rx110.cue.test(a)||rx110.cue.test(b)){
      if(candidate110(s)&&!candidate110(a)&&!candidate110(b))continue;
      return [...divide110(a,depth+1),...divide110(b,depth+1)];
    }
  }
  return [s];
}
