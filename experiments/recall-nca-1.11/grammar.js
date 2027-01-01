// The English expressions are compiled once from language.py.
const rx111=Object.fromEntries(Object.entries(config111.patterns).map(([k,r])=>[k,new RegExp(r,"iu")]));
const pairs111=config111.forms.map(([r,k])=>[new RegExp(r,"iu"),k]);
function findPair111(s){
  if(!rx111.trigger.test(s))return null;
  let first=null;
  for(const [rule,field] of pairs111){
    const match=rule.exec(s);
    if(match&&(!first||match.index<first[0].index))first=[match,field];
  }
  return first;
}
function plan111(sentence,source,depth=0){
  let s=strip19(sentence);
  const raw=[["ordinary",sentence]];
  if(!s||[...s].length>600||depth>6)return raw;
  const q=sentence.includes("?"),revoke=rx111.withdraw.exec(s),pair=findPair111(s);
  if(pair){
    const [m,field]=pair;
    const pre=s.slice(0,m.index).trim(),post=s.slice(m.index+m[0].length);
    const a=person110(m[1],source),b=person110(m[2],source);
    const tail=post?rx111.next.exec(post):null,join=rx111.join.exec(pre);
    if(!q&&join&&rx111.predicate.test(pre.slice(0,join.index)))
      return [...plan111(pre.slice(0,join.index),source,depth+1),...plan111(s.slice(m.index).trim(),source,depth+1)];
    if(tail&&!q&&tail[0].length)
      return [...plan111(s.slice(0,m.index+m[0].length),source,depth+1),...plan111(post.slice(tail[0].length),source,depth+1)];
    const drop=revoke||rx111.revoke_pair.test(s);
    const blocked=q||!a||!b||norm(a)===norm(b)||rx111.block.test(s)||rx111.uncertain.test(s)||(!drop&&rx111.unsure_pair.test(s));
    const extra=rx111.continue.exec(post);
    if(extra&&!blocked&&!drop){
      const rest=a+" and "+b+" "+post.slice(extra[0].length);
      if(findPair111(rest))return [["pair",[[a,b],field,"link"]],...plan111(rest,source,depth+1)];
    }
    return [["pair",[[a||m[1],b||m[2]],field,blocked?"reject":drop?"undo":"link"]]];
  }
  if(rx111.undo.test(s)&&!q)return [["undo",sentence]];
  if(q)return raw;
  if(revoke){
    const body=s.slice(revoke[0].length).trim();
    if(rx111.fact.test(body))return [["withdraw",body]];
    return raw;
  }
  if(rx111.uncertain.test(s)&&rx111.predicate.test(s))return [["blocked",sentence]];
  const typed=rx111.typed.exec(s);
  if(typed){
    const field=config111.typed[norm(typed[2])]??2;
    return [["record",typed[1]+" "+cfg.marks[field]+" "+typed[3]+"."]];
  }
  const intro=rx111.intro.exec(s);
  if(intro&&!rx111.predicate.test(intro[0]))s=s.slice(intro[0].length);
  const report=rx111.report.exec(s);
  if(report){
    const content=s.slice(report[0].length);
    if(rx111.block.test(s))return [["blocked",sentence]];
    if(rx111.hearsay.test(report[0])&&rx111.trigger.test(content))return [["blocked",sentence]];
    if(rx111.fact.test(content))return [["record",content+"."]];
  }
  const fact=rx111.fact.exec(s);
  if(intro&&fact&&person110(fact[1],source)&&!rx111.block.test(sentence))return [["record",s+"."]];
  return raw;
}
const same111=(a,b)=>norm(a.source)===norm(b.source)&&a.targetField===b.targetField&&
  a.pairNames.every(x=>b.pairNames.some(y=>norm(y)===norm(x)));
