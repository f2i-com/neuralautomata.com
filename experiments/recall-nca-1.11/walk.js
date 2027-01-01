  // Both projections are disposable. Only the final execution advances the live grid.
  function walkQ(live){
    const hops=[],n=path.fields.length;
    let person=path.start;
    for(let i=1;i<=n;i++){
      const relation=path.fields[i-1],r=relations.indexOf(relation);
      const p=idx(people,person),k=p<0?-1:p*6+r;
      if(live){tick({key:k,s:0,a:3,v:-1});quiet(6);}
      const row=live?raw(k):projectQ(k,7*i);
      const {answer:observed,scores}=read(row,people);
      const {decision,controlScore,ks,intact}=controlQ(i,n,row,scores);
      let action=decision,answer=observed,reason="";
      const matched=[...values.flat(),...people].indexOf(observed);
      if(!intact){answer="Unknown";action="stop";reason="Incomplete or mixed evidence";}
      else if(ks.size>1||observed==="Conflict"){answer="Conflict";action="stop";reason="Conflicting reports";}
      else if(!ks.has(matched)||!(r>=3?people:values[r]).includes(observed)){
        answer="Unknown";action="stop";reason="No confirmed value";
      }else if(decision==="stop"||((decision==="answer")!==(i===n))){
        answer="Unknown";action="stop";reason="Controller abstained or requested an invalid step";
      }
      hops.push({person,relation,answer,score:scores[0].prob,raw:observed,action,decision,controlScore,reason});
      if(action!=="continue")return {hops,answer,scores,person,relation,k,row};
      person=answer;
    }
  }
  function projectQ(k,ticks){
    let bank=fields.get(k);
    if(!bank)return blank();
    for(let t=0;t<ticks;t++)bank=bank.map((row,i)=>{
      if(!i||clamp.has(i))return row;
      const a=bank[i>3?i-4:i-1],b=bank[i%4?i-1:i-4];
      return row.map((x,j)=>.8*x+.1*(a[j]+b[j]));
    });
    return bank[15];
  }
