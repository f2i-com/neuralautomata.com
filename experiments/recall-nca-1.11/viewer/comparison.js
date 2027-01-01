// Show the engine's read at the time of a comparison. A later question can
// return a different answer. The renderer never supplies a value to the model.
(()=>{
"use strict";
function comparisonPanel(ui){
  const {$,node,makeButton,set,show,matching,relation,labels,askFor,report,
    actor,identity,dialog,ask,inspectClause,chooseClause}=ui;
  const isNamed=v=>!!v&&!v.pairNames&&v.split!=="Symmetric comparison"&&(v.split==="Named comparison"||!!(v.status&&v.targetField&&v.recipient));
  const resolved=v=>v.status==="resolved"&&report(v);
  const field=v=>labels[relation.indexOf(v.targetField)]||v.targetField||"Unclear";
  const destination=v=>v.destinationField||v.targetField;
  const question=(v,name,field=destination(v))=>name&&relation.includes(field)?askFor(name,relation.indexOf(field)):"";
  const key=v=>[v.source,v.relation].map(s=>s.normalize("NFC").replace(/’/g,"'").toLowerCase()).join(":");
  const stateName=v=>resolved(v)?"Resolved":({unknown:"Unknown",conflict:"Conflict",ambiguous:"Ambiguous"})[v.status]||"Blocked";
  const evidence=v=>Array.isArray(v.evidence)?v.evidence:[];
  let mapping=false;

  // Only earlier, still active writes can be traced from an evidence row.
  // The comparison itself is the authority on which values it actually read.
  function earlier(v,all){
    if(!v.anchor)return [];
    const book=new Map();
    for(const item of all.lines){
      if(item===v)break;
      if(item.error||!item.person||!matching(item.person,v.anchor))continue;
      if(item.act==="withdraw")book.delete(key(item));
      if(report(item))book.set(key(item),item);
    }
    return [...book.values()];
  }
  function findOrigin(v,all,entry){
    return earlier(v,all).find(l=>l.relation===v.targetField&&matching(l.source,entry.source)&&matching(l.value,entry.value));
  }
  function trace(v,all){
    const index=all.lines.filter(x=>x.turn===v.turn).indexOf(v);
    if(index>=0)inspectClause(index,v.turn);
  }
  function evidenceRow(v,all){
    const row=node("div",undefined,"lookupSources");
    if(!evidence(v).length){
      row.append(node("p","No supporting reports for this field."));
      return row;
    }
    for(const entry of evidence(v)){
      const prior=findOrigin(v,all,entry);
      const n=prior?makeButton(undefined,()=>trace(prior,all),"record"):node("span",undefined,"record");
      identity(n,entry.source,all.sources);
      n.append(node("span",entry.source),node("span","→","arrow"),node("b",entry.value));
      if(prior){
        n.title="Inspect turn "+(prior.turn+1)+" · "+actor(prior);
        n.append(node("small","↗","traceArrow"));
      }
      row.append(n);
    }
    return row;
  }
  function decision(v){
    const n=node("div",undefined,"decision");
    if(resolved(v)){
      n.append(node("span",v.source+" reports "),node("strong",actor(v)+"."));
    }else{
      n.classList.add("blocked");
      n.append(node("strong","No report added. "),node("span",(v.reason||v.error||"No unique value could be read.").replace(/\s*No report was added\.$/i,"")));
    }
    return n;
  }
  function details(v,all){
    const focus=[v.anchor||"Unclear person",field(v),stateName(v)].join(" · ");
    return [node("h3","Evidence at turn "+(v.turn+1)),node("p",focus),evidenceRow(v,all),decision(v)];
  }
  function inspectLookup(v,all){
    const items=[node("p",v.original||v.text),...details(v,all)];
    const others=earlier(v,all).filter(x=>x.relation!==v.targetField);
    if(others.length){
      items.push(node("h3","Other fields for "+v.anchor),node("p","These reports concern a different field. They cannot supply the requested value."));
      for(const item of others)items.push(makeButton(item.source+" · "+actor(item)+" ↗",()=>trace(item,all),"link traceReport"));
    }
    items.push(node("h3","Ask after all turns"));
    const qs=node("div",undefined,"queryLinks");
    for(const [name,relation] of [[v.anchor,v.targetField],[v.recipient,destination(v)]]){
      const q=question(v,name,relation);
      if(q)qs.append(makeButton(q,()=>{$("detail").close();ask(q);},""));
    }
    if(qs.childElementCount)items.push(qs);
    else items.pop();
    dialog("Field lookup",items);
  }
  function shortcut(v,all){
    const questions=[];
    if(question(v,v.anchor,v.targetField)){
      const other=earlier(v,all).find(r=>r.relation!==v.targetField);
      if(other)questions.push([other.person,other.relation]);
      questions.push([v.anchor,v.targetField]);
    }
    if(question(v,v.recipient))questions.push([v.recipient,destination(v)]);
    return questions;
  }
  function reset(){
    mapping=false;
    show("comparison",false);
    set("prior","Inspect source");set("expansionTab","Expansion");
  }
  function render(v,all,lines,index){
    const success=resolved(v);
    const visible=!mapping||!success;
    show("views",success);show("expansion",false);show("map",!visible);show("comparison",visible);
    show("prior",visible);show("clause",!visible);show("details",true);
    set("prior","Inspect lookup");set("details",visible?"Inspect comparison":"Inspect clause");
    set("expansionTab","Lookup");
    $("rewrite").classList.toggle("shared",visible);
    $("expansionTab").setAttribute("aria-pressed",String(visible));
    $("mapTab").setAttribute("aria-pressed",String(!visible));
    set("readingTitle",visible?"Named comparison":"Linked facts");
    if(!visible)return;
    set("compareTurn","Turn "+(v.turn+1)+" · "+v.source);
    set("cmpStatus",stateName(v));$("cmpStatus").classList.toggle("blocked",!success);
    const choices=lines.flatMap((l,i)=>isNamed(l)?[[l,i]]:[]);
    show("otherComparisons",choices.length>1);
    $("otherComparisons").replaceChildren(...choices.map(([l,i])=>{
      const b=makeButton([l.recipient,field(l)].filter(Boolean).join(" · "),()=>chooseClause(i),"");
      b.setAttribute("aria-pressed",String(i===index));
      return b;
    }));
    const lookup=()=>inspectLookup(v,all);
    $("prior").onclick=lookup;
    const q=all.question;
    const getsAnswer=(name,field)=>!!(name&&q&&!all.error&&!q.inverse&&q.relation===field&&matching(q.person,name));
    const step=(label,value,key,name)=>{
      const field=key==="recipient"?destination(v):v.targetField;
      const text=name&&question(v,name,field);
      const li=node("li");
      const b=makeButton(undefined,text?()=>{
        ask(text);
        $(key).focus({preventScroll:true});
      }:lookup,"step");
      b.id=key;b.title=text||"Inspect lookup";
      if(text)b.setAttribute("aria-pressed",String(getsAnswer(name,field)));
      b.setAttribute("aria-label",label+" · "+value+". "+b.title);
      b.append(node("span",label),node("strong",value));li.append(b);
      return li;
    };
    $("steps").replaceChildren(
      step("Reference",v.anchor||"Unclear","anchor",v.anchor),
      step("Field",field(v),"fieldLookup"),
      step("Value",success?v.value:stateName(v),"lookupValue"),
      step("New subject",v.recipient||"Unclear","recipient",v.recipient)
    );
    $("steps").classList.toggle("failed",!success);
    $("lookupValue").classList.toggle("blocked",!success);
    $("support").replaceChildren(node("span","Evidence"),evidenceRow(v,all));
    $("effect").replaceChildren(decision(v));
  }
  return {isNamed,render,reset,question,shortcut,details,showMap(active){mapping=active;}};
}
window.comparisonPanel=comparisonPanel;
})();
