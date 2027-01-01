// This code runs inside one live session, before sending each decoded turn.
  const cues=new Map();
  let pair=[];
  function interpret(text){
    const clean=text.trim().normalize("NFC").replace(/’/g,"'");
    const label=rules.label.exec(clean), prefix=label?label[1]+": ":"",body=label?label[2]:clean;
    const quote=rules.quote.exec(body),restate=rules.restate.exec(body),two=rules.pair.exec(body);
    let input=clean,kind="",reason="";
    if(quote&&has('evidence',quote[1])&&!has('ask',quote[1])){
      input=prefix+quote[1];kind="quote";
    }else if(restate&&has('evidence',restate[1])){
      input=prefix+restate[1];kind="restate";
    }else if(two){
      const a=groups[norm(two[1])],b=groups[norm(two[3])];
      const choices=pair.length===2&&a!==b?[pair,[pair[1],pair[0]]].filter(([p,q])=>
        (cues.get(norm(p))??a)===a&&(cues.get(norm(q))??b)===b):[];
      if(choices.length===1){
        const [p,q]=choices[0];
        input=prefix+p+" "+two[2]+" "+q+".";
        reason=two[1]+" → "+p+" · "+two[3]+" → "+q;
        kind="pair";
      }else kind="ambiguous";
    }
    const record=parse(input,people,topic,last);
    record.text=text;
    if(kind==="ambiguous")return {...record,act:"",error:"Name the people. The two pronouns are ambiguous."};
    if(kind==="quote"){
      if(record.act!=="report"){
        const fallback=parse(text,people,topic,last);
        return fallback.act==="withdraw"?fallback:{...record,act:"",error:"Cannot identify the report to withdraw."};
      }
      const p=idx(people,record.person),r=relations.indexOf(record.relation),s=idx(sources,record.source);
      let v=idx(r<3?values[r]:people,record.value);
      if(v>=0)v+=r<3?r*4:12;
      if(Math.min(p,s,v)<0||(fields.get(p*6+r)?.[0][s*28+v]??0)<.999)
        return {...record,act:"",error:"Quoted claim does not match this speaker’s active report."};
      return {...record,act:"withdraw",correction:false,reason:"Quoted claim matches the active report"};
    }
    if(kind==="pair"&&!record.error)record.reason=reason;
    if(kind==="restate"&&record.act==="report"){
      record.reason="Explicit restatement";
      record.correction=true;
    }
    return record;
  }
  function remember(line){
    if(!["report","ask"].includes(line.act))return;
    const p=line.person, v=line.value, key=norm(p);
    const m=rules.subject.exec(line.text.split(":").at(-1).trim());
    if(m&&idx(people,p)>=0){
      const group=groups[norm(m[1])];
      cues.set(key,(cues.get(key)??group)===group?group:"ambiguous");
    }
    if(line.act==="report")pair=relations.indexOf(line.relation)>=3&&key!==norm(v)?[p,v]:[];
  }
