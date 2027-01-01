// Successive question reads use the answers from the engine. A read's score
// belongs to one field. Do not combine it into an invented path probability.
(()=>{
"use strict";
function pathPanel(ui){
  const {$,node,makeButton,show,set,pct,askFor,relation,matching,report,dialog,inspectClause,ask,getEvidence,inspectQuestion}=ui;
  const active=data=>!!(!data?.error&&data?.path?.fields?.length>1&&data?.hops?.length);
  const describe=h=>askFor(h.person,relation.indexOf(h.relation))||h.person+" · "+h.relation;
  const last=data=>data.hops.at(-1);
  const halted=data=>last(data).action==="stop";
  const summary=data=>data.hops.length+" of "+data.path.fields.length+" reads";
  const describeLast=data=>"Read "+data.hops.length+" · "+describe(last(data));
  const next=h=>h.action==="continue"?"Use "+h.answer+" next":h.action==="stop"?"Stop":"Answer";
  const score=h=>Number.isFinite(h.score)?pct(h.score,2):"";
  function note(data){
    const h=last(data);
    if(!halted(data))return "Each answer supplies the next name. Scores apply to one read at a time.";
    const remaining=data.path.fields.length-data.hops.length;
    const text=h.reason?h.reason.replace(/[.!?]+$/,"")+".":h.answer==="Conflict"?"Conflicting reports prevent a unique answer.":"No clear answer was available.";
    return text+(remaining?" Skipped "+(remaining===1?"the last read.":remaining+" remaining reads."):"");
  }
  function inspectStep(h,index,data){
    const items=[node("h3",describe(h)),node("p","Grid output · "+(h.raw||h.answer)+" · "+score(h)),
      node("p",h.action==="continue"?"The next read uses "+h.answer+" as its subject.":h.action==="stop"?note(data):"This is the last requested field.")];
    if(h.decision){
      items.push(node("h3","Controller decision"),node("p","Proposed · "+h.decision+" · "+pct(h.controlScore,2)),
        node("p","Executed · "+h.action+" · "+h.answer),
        node("p","A learned controller with 339 parameters chooses whether to continue, answer or stop. An evidence check can block a step. The controller score measures the proposed action only."));
    }
    items.push(node("h3","Reports for "+h.person));
    const records=node("div",undefined,"lookupSources");
    for(const e of getEvidence(describe(h))||[]){
      const line=data.lines.filter(l=>report(l)&&matching(l.source,e.source)&&matching(l.value,e.value)&&
        matching(l.person,h.person)&&l.relation===h.relation).at(-1);
      const text=e.source+" → "+e.value;
      if(line){
        const index=data.lines.filter(l=>line.turn===l.turn).indexOf(line);
        records.append(makeButton(text+" · Turn "+(line.turn+1)+" ↗",()=>inspectClause(index,line.turn),"record"));
      }else records.append(node("span",text,"record"));
    }
    if(records.childElementCount)items.push(records);
    else items.push(node("p","No active reports for this field."));
    const links=node("div",undefined,"queryLinks");
    links.append(makeButton("Ask only this step",()=>{$("detail").close();ask(describe(h),true);},""));
    links.append(makeButton("Inspect full question",inspectQuestion,""));
    items.push(links);
    dialog("Read "+(index+1)+" of "+data.path.fields.length,items);
  }
  function steps(data,interactive){
    return data.hops.map((h,i)=>{
      const li=node("li",undefined,"read");
      const row=interactive?makeButton(undefined,()=>inspectStep(h,i,data),"hop"):node("div",undefined,"hop");
      row.dataset.action=h.action;
      row.append(node("span",i+1,"ordinal"));
      const q=node("div",undefined,"readQ");
      q.append(node("span",describe(h)),node("small",next(h)));
      const result=node("div",undefined,"readAnswer");
      result.append(node("strong",h.answer),node("small",h.raw&&h.raw!==h.answer?"Raw "+h.raw+" · "+score(h):score(h)));
      row.append(q,result);
      if(interactive){
        row.title="Inspect read "+(i+1);
        row.append(node("span","↗","traceArrow"));
      }
      li.append(row);
      return li;
    });
  }
  function breakdown(data){
    const list=node("ol",undefined,"pathList");
    list.append(...steps(data,false));
    return [node("strong",summary(data)),node("p",[data.path.start,...data.path.fields].join(" → ")),list,node("p",note(data))];
  }
  function gridSummary(original,trial){
    const n=node("div",undefined,"pathProbe");
    for(const [label,data] of [["Original",original],["Probe",trial]]){
      const item=node("div");
      item.append(node("h3",label+" reads"));
      const list=node("ol",undefined,"pathList");
      list.append(...steps(data,false));
      item.append(list);
      n.append(item);
    }
    const summary=[n,node("p",note(trial))],h=last(trial);
    if(h.decision&&h.action!==h.decision){
      summary.push(node("p","The controller proposed “"+h.decision+"” ("+pct(h.controlScore,2)+"). The evidence check changed the action to “"+h.action+"”.","overridden"));
    }
    return summary;
  }
  function render(data){
    const stopped=halted(data);
    const status=(stopped?"Stopped · ":"")+summary(data);
    set("pathLead",data.question.text);set("pathStatus",status);$("pathStatus").classList.toggle("halted",stopped);
    $("inspectPath").onclick=inspectQuestion;
    $("hopList").replaceChildren(...steps(data,true));
    set("pathNote",note(data));
    show("related",true);
    set("questionsTitle","Ask one step on its own");
    $("queries").classList.add("currentFacts");
    $("queries").replaceChildren(...data.hops.map((h,i)=>{
      const q=describe(h),b=makeButton(undefined,()=>ask(q,true),"");
      b.append(node("span",(i+1)+" · "+q),node("strong",h.answer));
      return b;
    }));
  }
  return {active,summary,describeLast,render,breakdown,gridSummary};
}
window.pathPanel=pathPanel;
})();
