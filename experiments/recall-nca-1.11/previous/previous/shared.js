// Shared wording in English. Lexical and inflection tables come from Python.
const pat19=Object.fromEntries(Object.entries(data19.patterns).map(([k,p])=>[k,new RegExp(p,k==="trim"?"giu":"iu")]));
const forms19=data19.forms.map(([p,...rest])=>[new RegExp("^(?:"+p+")$","iu"),...rest]);
const rewrite19=data19.rewrite.map(([p,s])=>[new RegExp(p,"iu"),s]);
const strip19=t=>t.replace(pat19.trim,"");
function bearer19(w,src){
  if(["i","me","myself"].includes(norm(w)))return src;
  return /^\p{Lu}/u.test(w)&&ok(w)&&!pat19.refuse.test(w)&&!cfg.stop.includes(norm(w))&&!ids.has(norm(w))?w:"";
}
function request19(text,src){
  if(!text||[...text].length>240||text.includes("?")||pat19.weak.test(text))return null;
  let s=strip19(text).replace(pat19.filler,"");
  const tail=pat19.tail.exec(s);
  if(tail&&!pat19.predicate.test(tail[0]))s=s.slice(0,tail.index).trim();
  for(const [p,aux,who,limit,nominal] of forms19){
    const m=p.exec(s);if(!m)continue;
    const names=who<0?[src]:m[who].split(/ and /i).map(w=>bearer19(w,src));
    if(!names.every(Boolean))continue;
    const a=aux?norm(m[aux]):"";
    const kind=["do","does","did"].includes(a)?"do":a?"be":"either";
    const f=limit>0?norm(m[limit]):limit<0?"both":"";
    let focus=/first|former/.test(f)?"first":/second|last|latter/.test(f)?"last":/both|all/.test(f)?"both":"plain";
    let field=-1;
    if(nominal){field=data19.fields.findIndex(x=>new RegExp("^(?:"+x+")$","iu").test(m[nominal]));focus="field";}
    return {names,kind,focus,field};
  }
  return null;
}
function split19(text,src,depth=0){
  const s=strip19(text);
  if(!s||[...s].length>600||text.includes("?")||depth>=8)return [[text,null]];
  const direct=request19(s,src);
  if(direct)return [[s,direct]];
  if(pat19.deny.test(s))return [[s,false]];
  const cuts=[...s.matchAll(new RegExp(pat19.sep.source,"giu"))];
  for(const [i,edge] of cuts.entries()){
    const left=strip19(s.slice(0,edge.index));
    if(!left)continue;
    const right=strip19(s.slice(edge.index+edge[0].length));
    if(pat19.deny.test(right)&&!pat19.weak.test(left))return [...split19(left,src,depth+1),[right,false]];
    for(const end of [null,...cuts.slice(i+1,i+4)]){
      const mid=strip19(s.slice(edge.index+edge[0].length,end?.index));
      const req=request19(mid,src);
      if(!req)continue;
      if(pat19.weak.test(left)&&!/\b(?:not|rather than)\s+\p{L}+(?:[-']\p{L}+)*$/iu.test(left))return [[left,null],[mid,false]];
      return [...split19(left,src,depth+1),[mid,req],...(end?split19(s.slice(end.index+end[0].length),src,depth+1):[])];
    }
  }
  for(const edge of cuts){
    const req=request19(s.slice(0,edge.index),src);
    if(req)return [[strip19(s.slice(0,edge.index)),req],...split19(s.slice(edge.index+edge[0].length),src,depth+1)];
  }
  return [[text,null]];
}
function plan19(input){
  const [src,body]=speaker17(clean17(input));
  let out=body.split(rx17.break).filter(s=>s.trim()).flatMap(s=>split19(s.trim(),src));
  if(!out.some(([,req])=>req!==null)&&out.slice(1).some(([s])=>pat19.anaphora.test(s)&&!pat19.group.test(s)))out=[[body,null]];
  return [src,out];
}
function distribute19(s,src,group){
  const m=pat19.list.exec(s),g=pat19.group.exec(s);
  if(!m&&!g)return;
  const names=m?m[1].split(/,\s*(?:and )?| and /i).map(w=>bearer19(w,src)):group;
  if(names.length<2||!names.every(Boolean))return;
  const phrases=[];
  for(const part of (m?m[2]:g[1]).split(pat19.cut)){
    const v=pat19.verb.exec(part);
    if(!v||/\b(?:and|or|respectively|while|but|whereas|who|which)\b/i.test(v[2]))return;
    let verb=data19.sing[norm(v[1])],value=v[2];
    const j=pat19.pluraljob.exec(value);
    if(j&&["works","is"].includes(verb)){verb="works as a";value=norm(j[1]);}
    phrases.push([verb,value]);
  }
  if(phrases.length)return names.flatMap((name,i)=>phrases.map(([v,w])=>
    name+" "+v+" "+(names.length===2&&pat19.selves.test(w)?names[1-i]:w)+"."));
}
function expand19(s,src,group,pending){
  if(pending&&relations.indexOf(pending.relation)>=3){
    const m=pat19.shortnames.exec(s);
    if(m){
      const names=m[1].split(/ and /i).map(w=>bearer19(w,src));
      const {person,relation,inverse}=pending;
      if(names.every(Boolean)&&(inverse||names.length===1))
        return names.map(x=>(inverse?[x,relation,person]:[person,relation,x]).join(" ")+".");
    }
  }
  const intro=pat19.intro.exec(s);
  if(intro&&!pat19.predicate.test(intro[0]))s=s.slice(intro[0].length);
  for(let r=0;r<3;r++){
    const m=pat19["gap"+r].exec(s);
    if(!m)continue;
    const items=[];
    for(let i=1;i<m.length&&m[i];i+=2)
      for(const w of m[i].split(/ and /i))items.push([bearer19(w,src),m[i+1]]);
    if(items.every(([p])=>p))return items.map(([p,v])=>p+" "+cfg.marks[r]+" "+v+".");
  }
  const pair=pat19.contrast.exec(s);
  if(pair){
    const listed=distribute19(pair[1],src,group);
    if(listed&&pat19.predicate.test(pair[2]))return [...listed,pair[2]+"."];
  }
  return distribute19(s,src,group);
}
function explicit19(s,src,group,pending){
  const body=strip19(s);
  if(s.includes("?")||[...s].length>600||pat19.weak.test(body))return;
  const listed=expand19(body,src,group,pending);
  if(listed)return listed;
  for(const [p,tmpl] of rewrite19){
    const match=p.exec(body);
    if(!match)continue;
    if(p.source.includes("(trusts|helps|follows)")&&![1,3,4,5].every(i=>/^\p{Lu}/u.test(match[i])&&ok(match[i])))continue;
    const out=body.replace(p,tmpl);
    return [(src?out.replace(/\b(?:me|I)\b/gi,()=>src):out)+"."];
  }
}
function scope19(f,req){
  const x=[...["do","be"].map(a=>a===f.verb),...["do","be","either"].map(a=>a===req.kind),
    ...["plain","both","first","last","field"].map(a=>a===req.focus),
    ...relations.map((_,i)=>i===f.rel),...relations.map((_,i)=>i===req.field),
    f.root,f.last,f.first,f.inside,f.single,f.passive,f.same,f.live].map(Number);
  const [w,b,u,c]=data19.params;
  const h=w.map((row,i)=>Math.max(0,dot18(row,x)+b[i]));
  return 1/(1+Math.exp(-Math.max(-40,Math.min(40,dot18(u[0],h)+c[0]))));
}
