  // Only (person, field, source) addresses and grammar survive between turns.
  // Read the selected candidate from the input cell at the time of sharing.
  let frames19=[],group19=[],gap19=0;
  const claim19=(p,r,v)=>p+" "+cfg.marks[r]+" "+v+".";
  function describe19(records,text,turn){
    const book=new Map();
    for(const row of records){
      const key=[norm(row.person),row.relation,norm(row.source)].join(":");
      book.delete(key);book.set(key,row);
    }
    const reports=[...book.values()].slice(-6);
    const insideFirst=pat19.inside.test(text),trailing=/,\s*(?:who|whom|whose|where)\b/i.test(text);
    const result=reports.map((l,i)=>{
      const rel=relations.indexOf(l.relation);
      const passive=rel>=3&&pat19.passive.test(text)&&(l.direction==="second"||l.split==="Reversed roles"||reports.length===1);
      const be=passive||(rel===2&&!/\b(?:work|works|earn|earns)\b/i.test(text))||(rel===1&&/\b(?:is|are|am) (?:now |still )?(?:based|living|in)\b/i.test(text));
      const inside=(insideFirst?i===0:i>0&&trailing)&&reports.length>1;
      return {p:idx(people,l.person),s:idx(sources,l.source),rel,verb:be?"be":"do",inside,passive,turn};
    });
    const head=result.slice().reverse().find(f=>!f.inside)||result.at(-1);
    const core=result.flatMap((f,i)=>!f.inside&&f.p===head.p?[i]:[]);
    return result.map((f,i)=>({...f,first:i===core[0],last:i===core.at(-1),root:f.p===head.p,single:core.length===1,
                                same:i>0&&f.p===result[i-1].p}));
  }
  function resolve19(req){
    if(!req)return [];
    const out=[];
    for(const f of frames19){
      const row=fields.get(f.p*6+f.rel)?.[0]?.slice(f.s*28,(f.s+1)*28);
      if(!row)continue;
      const k=best(Array.from(row)),v=[...values.flat(),...people][k];
      if(!v||row[k]<.999||row.reduce((s,x)=>s+x,0)-row[k]>=.001)continue;
      const score=scope19({...f,live:true},req);
      if(score<.5)continue;
      const actor=people[f.p],r=f.rel;
      for(const name of req.names){
        const [person,value]=f.passive?[actor,name]:[name,v];
        out.push([claim19(person,r,value),sources[f.s]+": "+claim19(actor,r,v),Number(score.toFixed(6)),f]);
      }
    }
    return out;
  }
  function* run19(input,turn){
    const [src,parts]=plan19(input),prefix=src?src+": ":"";
    for(let [body,req] of parts){
      const begin=lines.length;
      let copies=[];
      if(req!==null){
        copies=resolve19(req);
        if(!copies.length)yield [src,null,false,"No shared fact",null,{refused:"No compatible, confirmed report in context."}];
        for(const [t,previous,score,f] of copies){
          for(const [source,value,implied,split,pointer] of units18(prefix+t,()=>topic)){
            yield [source,value,implied,"Shared wording",pointer,{inherited:previous,fromTurn:f.turn,scopeScore:score}];
          }
        }
      }else if(pat19.cue.test(body)&&(pat19.weak.test(body)||body.includes("?"))){
        yield [src,null,false,"No shared fact",null,{refused:"Unconfirmed wording cannot create a report."}];
      }else{
        if(/^who(?:\s+|'s )/i.test(body)&&!body.includes("?")&&topic)body=body.replace(/^who\b/i,()=>topic);
        const variants=explicit19(body,src,group19,pending);
        for(const clause of variants||[body]){
          for(const [source,value,implied,split,pointer] of units18(prefix+clause,()=>topic)){
            yield [source,value,implied,variants?"Expanded wording":split,pointer];
          }
        }
      }
      const reports=lines.slice(begin).filter(l=>l.act==="report"&&!l.error);
      if(reports.length){
        frames19=describe19(reports,body,turn);
        if(copies.length&&copies.length===frames19.length)
          frames19.forEach((f,i)=>Object.assign(f,{verb:copies[i][3].verb,passive:copies[i][3].passive}));
        const oldGroup=copies.filter(x=>!x[3].passive).map(x=>people[x[3].p]);
        group19=[...new Set([...oldGroup,...reports.map(l=>l.person)])];gap19=0;
      }else if(pat19.social.test(strip19(body))&&!gap19)gap19=1;
      else{frames19=[];group19=[];gap19=0;}
    }
  }
