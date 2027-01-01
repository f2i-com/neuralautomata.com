  // A pending link has endpoints, relation and authorship. Values stay in the grid.
  let links111=[];
  function observe111(link){
    const names=link.pairNames,checks=names.map(person=>lookup110(person,link.targetField));
    const ev=checks.flatMap((x,i)=>x[2].map(e=>({person:names[i],...e})));
    const states=checks.map(x=>x[0]);
    if(states.includes("ambiguous"))return ["ambiguous",null,ev,false];
    if(states.includes("conflict"))return ["conflict",null,ev,true];
    const ready=states.flatMap((x,i)=>x==="resolved"?[i]:[]);
    if(!ready.length)return ["waiting",null,ev,true];
    if(ready.length===2)return [checks[0][1]===checks[1][1]?"agreed":"conflict",null,ev,false];
    const i=ready[0];
    return ["resolved",[names[i],names[1-i],checks[i][1],checks[i][2][0].source],ev,false];
  }
  function forgetUndo111(src){
    for(const link of links111)if(norm(link.source)===norm(src))link.undo=false;
  }
  function* skip111(src,status,info={}){
    yield [src,null,false,"Evidence check",null,{refused:config111.reason[status],...info}];
    pending=null;frames19=[];group19=[];gap19=0;
  }
  function* decide111(link,op,turn){
    const {source:src,targetField:field,pairNames,linkTurn}=link;
    let status="ambiguous",take=null,evidence=[],keep=false;
    if(op==="undo"){
      if(links111.some(q=>same111(link,q))){
        links111=links111.filter(q=>!same111(link,q));
        status="cancelled";
      }
    }else if(op!=="reject"){
      if(op==="link"){
        forgetUndo111(src);
        links111=links111.filter(q=>!same111(link,q));
      }
      [status,take,evidence,keep]=observe111(link);
      if(keep){
        if(links111.length<config111.limit){
          const unchanged=op==="retry"&&status===link.status;
          link.status=status;
          links111.push(link);
          if(unchanged)return;
        }else status="capacity";
      }
    }
    const info={pairNames,linkTurn,targetField:field,anchor:"",recipient:"",destinationField:field,evidence,status,
      split:"Symmetric comparison",fromTurn:null,pointer:null,scopeScore:null,inherited:""};
    if(!take){yield* skip111(src,status,info);return;}
    const [a,p,v,owner]=take,r=relations.indexOf(field),text=claim19(p,r,v);
    Object.assign(info,{anchor:a,recipient:p,inherited:owner+": "+claim19(a,r,v),act:"report",person:p,relation:field,
      value:v,source:src,error:"",direction:"",reason:config111.reason[status],correction:false,inverse:false,text:src+": "+text});
    yield [src,text,false,info.split,null,info];
    const line=lines.at(-1);
    if(!line.error){frames19=describe19([line],text,turn);group19=[p];gap19=0;}
    else {frames19=[];group19=[];gap19=0;}
    pending=null;
  }
  function* settle111(emitted,turn){
    const changes=emitted.filter(l=>!l.error&&["report","withdraw"].includes(l.act)).map(l=>[l.person,l.relation]);
    for(const [p,r] of changes){
      for(const link of [...links111]){
        if(r!==link.targetField||!link.pairNames.some(n=>norm(p)===norm(n)))continue;
        links111.splice(links111.indexOf(link),1);
        const n=lines.length;
        yield* decide111(link,"retry",turn);
        const l=lines.at(-1);
        if(n!==lines.length&&l.act==="report"&&!l.error)changes.push([l.person,l.relation]);
      }
    }
  }
  function* withdraw111(src,body){
    const l=interpret(src+": "+body+".");
    if(!l.error&&l.act==="report"){
      const p=idx(people,l.person),s=idx(sources,src),r=relations.indexOf(l.relation);
      const i=idx(r<3?values[r]:people,l.value),v=i+(r<3?r*4:12);
      if(p>=0&&s>=0&&i>=0&&fields.get(p*6+r)?.[0]?.[s*28+v]>=.999){
        yield [src,body+".",false,"Quoted withdrawal",null,{act:"withdraw",value:"",reason:"The speaker withdrew a matching report."}];
        frames19=[];group19=[];gap19=0;
        return;
      }
    }
    yield* skip111(src,"stale");
  }
  function* run111(input,turn){
    const [src,body]=speaker17(clean17(input)),owner=src||"Narrator";
    let parts=body.split(rx17.break).filter(t=>t.trim()).flatMap(t=>plan111(t.trim(),src));
    if(!parts.some(([kind])=>kind!=="ordinary"))parts=[["raw",input]];
    for(const [kind,unit] of parts){
      const start=lines.length;
      const undo=links111.slice().reverse().find(l=>norm(l.source)===norm(owner)&&l.undo);
      if(kind==="pair"){
        const [pairNames,targetField,op]=unit;
        let link={pairNames,targetField,linkTurn:turn,source:owner,undo:true};
        if(op==="undo")link=links111.find(q=>same111(link,q))||link;
        yield* decide111(link,op,turn);
      }else if(kind==="undo"&&undo)yield* decide111(undo,"undo",turn);
      else if(kind==="blocked")yield* skip111(owner,"uncertain");
      else if(kind==="withdraw")yield* withdraw111(owner,unit);
      else yield* run110(kind==="raw"||!src?unit:src+": "+unit,turn);
      const emitted=lines.slice(start);
      for(const l of emitted){
        if(kind==="record"&&l.act==="report"&&l.split!=="Named comparison")l.split="Reported evidence";
        if(!l.error&&["report","withdraw"].includes(l.act))forgetUndo111(l.source);
      }
      if(links111.length)yield* settle111(emitted,turn);
    }
    base.pendingLinks=links111.map(({undo,...link})=>link);
  }
