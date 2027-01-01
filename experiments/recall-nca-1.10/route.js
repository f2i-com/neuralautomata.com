  function lookup110(anchor,field){
    // Internal field query. Leave the dialogue's last question and speaker untouched.
    const r=relations.indexOf(field),p=idx(people,anchor),key=p<0?-1:6*p+r;
    tick({key,s:0,a:3,v:-1});quiet(6);
    const row=fields.get(key)?.[15]||blank(),value=read(row,people).answer;
    const reports=[];
    for(const [i,source] of sources.entries()){
      const x=Array.from(row.slice(i*28,i*28+28)),k=best(x);
      if(x[k]<1e-7)continue;
      if(x[k]<.999||x.reduce((a,b)=>a+b,0)-x[k]>=.001||k>=12+people.length)
        return ["ambiguous","",reports];
      reports.push({source,value:[...values.flat(),...people][k]});
    }
    const unique=new Set(reports.map(e=>e.value));
    if(!unique.size)return ["unknown","",reports];
    if(unique.size>1)return ["conflict","",reports];
    if(!unique.has(value)||!(r<3?values[r]:people).includes(value))return ["ambiguous","",reports];
    return ["resolved",value,reports];
  }
  function* run110(input,turn){
    const [src,body]=speaker17(clean17(input)),prefix=src?src+": ":"";
    if(!rx110.cue.test(body)){yield* run19(input,turn);return;}
    if([...body].length<=1200&&!rx110.strong.test(body)&&!rx110.short.test(strip19(body))&&!body.split(rx17.break).some(s=>candidate110(strip19(s)))){
      yield* run19(input,turn);return;
    }
    const parts=[...body].length>1200?[body]:body.split(rx17.break).filter(s=>s.trim()).flatMap(s=>divide110(s.trim()));
    for(const unit of parts){
      const req=parse110(strip19(unit),src,topic,pending);
      if(!req){yield* run19(prefix+unit,turn);continue;}
      const [recipient,anchor,destinationField,targetField,blocked]=req;
      const [status,value,evidence]=blocked?["ambiguous","",[]]:lookup110(anchor,targetField);
      const inherited=value?evidence[0].source+": "+claim19(anchor,relations.indexOf(targetField),value):"";
      const meta={recipient,anchor,destinationField,targetField,status,evidence,inherited,scopeScore:null,pointer:null,fromTurn:null};
      if(value){
        const text=prefix+claim19(recipient,relations.indexOf(destinationField),value);
        for(const [source,clause,implied] of run19(text,turn))
          yield [source,clause,implied,"Named comparison",null,meta];
      }else{
        yield [src,null,false,"Named comparison",null,{...meta,refused:config110.reasons[status]}];
        pending=null;frames19=[];group19=[];gap19=0;
      }
    }
  }
