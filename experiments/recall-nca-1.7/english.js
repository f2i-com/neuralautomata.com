// 1.7 extended front end over the frozen 1.6 text and memory networks.
const test17=(key,t)=>rx17[key].test(t);
const words17=new Map(role17.vocabulary.map((word,id)=>[word,id]));
function predict17(tokens,query){
  const n=words17.size,x=Array(4*n+2).fill(0);
  x[4*n+Number(query)]=1;
  let span=1;
  for(const token of tokens){
    if(token==="A"||token==="B")span++;
    else if(words17.has(token)){
      const id=words17.get(token);
      x[id]=x[span*n+id]=1;
    }
  }
  const [w,b,u,c]=role17.weights;
  const layer=(a,w,b)=>w.map((row,i)=>row.reduce((sum,v,j)=>sum+a[j]*v,b[i]));
  const z=layer(layer(x,w,b).map(a=>Math.max(0,a)),u,c),start=query?2:0;
  return [["first","second","outgoing","incoming"][start+best(z.slice(start,start+2))],3+best(z.slice(4))];
}

function speaker17(text){
  for(const key of ["source","speech","according"]){
    const m=rules[key].exec(text);
    if(m)return [m[1],((key==="speech"&&/\bthinks\b/i.test(text))?"I think ":"")+m[2]];
  }
  return ["",text];
}
const clean17=t=>t.trim().normalize("NFC").replace(/’/g,"'");
function* clauses17(text){
  const [src,body]=speaker17(clean17(text));
  let mention="";
  for(let sentence of body.split(rx17.break)){
    sentence=sentence.trim();
    for(const [p,r] of rewrite17)sentence=sentence.replace(p,r);
    if(!sentence)continue;
    const m=intro17.exec(sentence);
    if(m){
      mention=m[1]||m[2]||m[4];
      yield [src,sentence,false];continue;
    }
    if(mention&&ok(mention))sentence=sentence.replace(possessive17,mention+"'s").replace(subject17,mention);
    mention="";
    const aside=has("aside",sentence)||has("negative",sentence)||sentence.includes("?")||has("back",sentence)||test17("reject",sentence);
    let parts=aside?[sentence]:sentence.split(rx17.join);
    if(parts.length>1&&!parts.every(p=>has("evidence",p)||test17("rel",p)))parts=[sentence];
    for(let i=0;i<parts.length;i++)yield [src,parts[i].trim(),i>0&&test17("implied",parts[i])];
  }
}
function decode17(text,people,topic,last){
  let [src,t]=speaker17(clean17(text));
  if(!src)src="Narrator";
  if(!ok(src)||!t||[...t].length>240||/[;.!?]\s*\S|[^\p{L}\s,.!?'–—-]/u.test(t))return;
  let quote=rules.quote.exec(t);
  if(quote&&test17("rel",quote[1])&&!/^(?:about )?(?:who|whom|which)\b/i.test(quote[1]))t=quote[1];
  else if(has("back",t))return;
  else quote=null;
  if(!test17("rel",t))return;
  const out={text,act:"aside",source:src,person:"",relation:"",value:"",reason:"No confirmed relationship",correction:false,error:"",direction:"",inverse:false};
  const tail=rx17.replace.exec(t);
  if(tail)t=t.slice(0,tail.index);
  if(has("aside",t)||has("negative",t)||test17("reject",t)||test17("refuse",t)||test17("object",t)||has("join",t))return out;
  const query=t.includes("?");
  if(query&&!test17("wh",t))return {...out,error:"Ask who is involved.",act:""};
  t=t.replace(/\b(who|it|that)'s\b/gi,"$1 is").replace(/'s\b(?=\s+(?:the|a|following|helping|trusted|followed|helped)\b)/gi," is");
  const words=t.replace(/'s\b/gi,"").match(/\p{L}+(?:[-']\p{L}+)*/gu)||[];
  if(words.length>32)return;
  const slots=[],tokens=[];
  for(const word of words){
    const w=norm(word);
    let item="";
    if(["i","me"].includes(w)&&!(w==="i"&&/\bi (?:meant|mean|think|know|can|was|got)\b/i.test(t)||w==="me"&&/\b(?:tell|remind) me\b/i.test(t)))item=src;
    else if(["she","he","they"].includes(w))item=topic;
    else if(["them","him","her"].includes(w)&&(w!=="her"||!/\bher trust\b/i.test(t)))return;
    else if(ok(word)&&(idx(people,word)>=0||/^\p{Lu}/u.test(word)&&!ids.has(w)&&!words17.has(w)&&!filler17.includes(w)))item=word;
    if(item){slots.push(item);tokens.push(slots.length===1?"A":"B");}
    else tokens.push(w);
  }
  if(slots.length!==2-Number(query)){
    if(!query&&slots.length<2&&has("repair",t))return;
    return {...out,act:"",error:"Name the two people or ask about one."};
  }
  if(!slots.every(ok))return;
  if(!query&&/^(?:who|which|whom|whose|does|is|do|are|can|did|why|how|where|when|tell me|remind me)\b/i.test(t))return out;
  const [direction,r]=predict17(tokens,query);
  if(direction==="second")slots.reverse();
  const previous=last.get(norm(src));
  const correction=!query&&!quote&&!!(tail||has("repair",t)||previous&&norm(previous[0])===norm(slots[0])&&previous[1]===r);
  return {...out,source:query&&src==="Narrator"?"":src,person:slots[0],relation:relations[r],value:query?"":slots[1],
    act:query?"ask":quote?"quote":"report",direction,inverse:direction==="incoming",correction,
    reason:{incoming:"Find actors in the grid",outgoing:"Find the target in the grid",first:"First mention is the actor",second:"Second mention is the actor"}[direction]};
}
