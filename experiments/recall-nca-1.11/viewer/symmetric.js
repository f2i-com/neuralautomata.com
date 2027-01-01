// All facts and link outcomes come from the engine. The view separates the
// state at each step from the answers after the entire conversation.
(()=>{
"use strict";
function symmetricPanel(ui){
  const {$,node,makeButton,set,show,matching,relation,labels,askFor,actor,
    report,dialog,ask,inspectClause,select,transcript}=ui;
  const isLink=v=>!!v&&(v.split==="Symmetric comparison"||Array.isArray(v.pairNames)&&v.pairNames.length>0);
  const when=v=>Number.isInteger(v.linkTurn)?v.linkTurn:v.turn;
  const names=v=>(v.pairNames||[]).filter(Boolean);
  const field=v=>v.targetField||v.relation;
  const question=(v,name)=>name&&relation.includes(field(v))?askFor(name,relation.indexOf(field(v))):"";
  const label=v=>labels[relation.indexOf(field(v))]||"Unclear field";
  const same=(a,b)=>!!(a&&b&&matching(a,b));
  const entries=(v,name)=>(v.evidence||[]).filter(e=>!name||same(e.person||v.anchor,name));
  const state=v=>({resolved:"Resolved",conflict:"Conflict",waiting:"Waiting",agreed:"Agreed",ambiguous:"Ambiguous",cancelled:"Cancelled"})[v.status]||"Unclear";
  const supplied=v=>v.status==="resolved"&&report(v);
  const belongs=(a,v)=>when(a)===when(v)&&field(a)===field(v)&&names(a).every(x=>names(v).some(y=>same(x,y)));
  const trace=(v,all)=>all.lines.filter(l=>isLink(l)&&belongs(l,v));
  const open=(v,all)=>(all.pendingLinks||[]).some(l=>belongs(l,v));
  const title=v=>names(v).join(" & ")+" · "+label(v);
  const join=a=>a.join(", ");
  let mapping=false;
  function reset(){
    mapping=false;
    show("symmetric",false);
  }
  function explanation(v,all){
    const active=open(v,all),later=trace(v,all).some(l=>l.turn>v.turn);
    const why=v.reason||"There was no clear comparison to use.";
    if(supplied(v))return v.source+" reports "+actor(v)+".";
    switch(v.status){
      case "waiting":return "Neither person has a clear answer. "+(later?"A later turn revisits this comparison.":active?"The link is open. Either person can supply the fact.":why);
      case "conflict":return active||later?"The evidence is disputed. The link can wait for a correction.":"The reports disagree. No value was replaced.";
      case "agreed":return "Both people already have the same value. No new report is needed.";
      case "cancelled":return v.source+" withdrew the comparison before it could supply a report.";
      default:return why;
    }
  }
  function origins(v,all,entry){
    const candidates=[];
    for(const l of all.lines){
      if(l===v)break;
      if(l.relation!==field(v)||!same(l.person,entry.person||v.anchor)||!same(l.source,entry.source))continue;
      if(l.act==="withdraw")candidates.length=0;
      if(report(l)){candidates.length=0;if(same(l.value,entry.value))candidates.push(l);}
    }
    return candidates;
  }
  function inspectOrigin(line,all){
    const index=all.lines.filter(l=>l.turn===line.turn).indexOf(line);
    if(index>=0)inspectClause(index,line.turn);
  }
  function details(v,all){
    const start=when(v),words=transcript();
    const items=[node("h3","Link at turn "+(start+1)),node("p",words[start]||v.original),
      node("h3",state(v)+" at turn "+(v.turn+1)),node("p",explanation(v,all))];
    if(entries(v).length){
      const records=node("div",undefined,"lookupSources");
      for(const entry of entries(v)){
        const [l]=origins(v,all,entry);
        const text=entry.source+" · "+(entry.person||v.anchor)+" → "+entry.value;
        const b=l?makeButton(text+" ↗",()=>inspectOrigin(l,all),"record"):node("span",text,"record");
        records.append(b);
      }
      items.push(node("h3","Evidence then"),records);
    }
    if(v.reason)items.push(node("p",v.reason));
    return items;
  }
  function inspect(v,all){
    const items=[node("p",title(v))];
    const events=trace(v,all);
    for(const event of events){
      const content=details(event,all);
      items.push(...(event===events[0]?content:content.slice(2)));
      items.push(makeButton("Show turn "+(event.turn+1)+" in chat",()=>{
        $("detail").close();select(event);
      }));
    }
    const text=open(v,all)?"The link remains open.":"The link is closed.";
    items.push(node("h3","After all turns"),node("p",text));
    const qs=node("div",undefined,"queryLinks");
    for(const name of names(v)){
      const q=question(v,name);
      if(q)qs.append(makeButton(q,()=>{$("detail").close();ask(q);},""));
    }
    if(qs.childElementCount)items.push(qs);
    dialog("Link history",items);
  }
  function renderPending(all){
    const links=all.pendingLinks||[];
    show("pending",!!links.length);
    if(!links.length)return;
    set("pending",links.length+(links.length===1?" open link":" open links"));
    $("pending").onclick=()=>{
      const items=[node("p","These comparisons still need evidence after the last turn. Select a link to inspect it.")];
      for(const link of links){
        const matching=trace(link,all).at(-1);
        if(matching){
          const b=makeButton(title(link)+" ↗",()=>{$("detail").close();select(matching);},"link traceReport");
          items.push(node("h3","Turn "+(when(link)+1)+" · "+link.source+" · "+state(link)),b);
        }else items.push(node("p",title(link)));
      }
      dialog("Open links",items);
    };
  }
  function viewSide(v,all,name,i){
    const direct=entries(v,name);
    const isNew=supplied(v)&&same(v.recipient||v.person,name);
    const sources=[...new Set(direct.map(e=>e.source))];
    const values=[...new Set(direct.map(e=>e.value))];
    const value=isNew?v.value:values.length===1?values[0]:values.length>1?"Conflict":"Unknown";
    const author=isNew?v.source:join(sources)||"";
    const role=isNew?"New report":values.length>1?"Disputed":author?"Evidence":"No report";
    const answer=all.question;
    const selected=!!(name&&!all.error&&answer&&!answer.inverse&&field(v)===answer.relation&&same(answer.person,name));
    const q=question(v,name);
    const b=makeButton(undefined,()=>{
      if(!q)return;
      ask(q);$("sides").querySelectorAll(".side")[i]?.focus({preventScroll:true});
    },"side");
    b.disabled=!q;
    b.setAttribute("aria-pressed",String(selected));
    b.title=q||"No clear person";
    b.dataset.role=isNew?"new":values.length>1?"dispute":author?"known":"empty";
    const line=node("span",undefined,"valueLine");
    const description=({lives:"lives in",works:"works as",likes:"likes"})[field(v)]||field(v);
    if(description)line.append(node("span",description));
    line.append(node("b",value,"value"));
    b.append(node("span",role,"role"),node("strong",name||"Unclear","person"),line);
    if(isNew||values.length<=1)b.append(node("small",author?"From "+author:"No source","sourceBy"));
    else b.append(node("small",direct.map(e=>e.source+" → "+e.value).join(" · "),"sourceBy"));
    return b;
  }
  function connect(v,all){
    const direction=supplied(v)?(same(v.anchor,names(v)[0])?"right":"left"):v.status;
    const b=makeButton(undefined,()=>inspect(v,all),"connector");
    b.dataset.direction=direction;
    b.title="Inspect link history";
    b.setAttribute("aria-label",label(v)+". Inspect link history.");
    const stroke=node("span",undefined,"shaft");
    stroke.setAttribute("aria-hidden","true");
    stroke.append(node("i"),node("b"));
    const icon=({waiting:"…",agreed:"=",conflict:"×",cancelled:"×",ambiguous:"?"})[direction];
    if(icon)stroke.append(node("em",icon));
    const heading=supplied(v)?"Copies value":({waiting:"Open link",conflict:"No copy",agreed:"Equal",cancelled:"Closed"})[direction]||"No copy";
    b.append(node("span",heading),stroke);
    return b;
  }
  function render(v,all,lines,allowReport){
    const success=supplied(v);
    const visible=!mapping||!success;
    show("views",success);show("expansion",false);show("comparison",false);show("map",!visible);show("symmetric",visible);
    show("prior",visible);show("clause",!visible);show("details",true);
    set("prior","Link history");set("details",visible?"Inspect link":"Inspect clause");
    set("expansionTab","Link");
    $("rewrite").classList.toggle("shared",visible);
    $("expansionTab").setAttribute("aria-pressed",String(visible));
    $("mapTab").setAttribute("aria-pressed",String(!visible));
    set("readingTitle",visible?"Symmetric comparison":"Linked facts");
    if(!visible)return;
    set("whoLinked","Link by "+v.source+" · Turn "+(when(v)+1));
    set("linkState",state(v));$("linkState").dataset.status=v.status;
    $("prior").onclick=()=>inspect(v,all);
    const choices=lines.filter(isLink);
    show("linkOptions",choices.length>1);
    $("linkOptions").replaceChildren(...choices.map(l=>{
      const b=makeButton(title(l),()=>select(l),"");
      b.setAttribute("aria-pressed",String(l===v));return b;
    }));
    const [a,b]=names(v);
    $("sides").replaceChildren(viewSide(v,all,a,0),connect(v,all),viewSide(v,all,b,1));
    const note=$("linkNote");
    note.dataset.status=v.status;
    if(success){
      const prefix=when(v)!==v.turn?"Turn "+(v.turn+1)+" completes "+v.source+"’s report. ":v.source+" reports ";
      note.replaceChildren(node("span",prefix),node("strong",actor(v)+"."));
    }else note.textContent=explanation(v,all);
    const history=trace(v,all);
    show("history",history.length>1);
    $("history").replaceChildren(...history.flatMap((event,i)=>{
      const b=makeButton((event.turn+1)+" · "+state(event),()=>select(event),"");
      b.title="Show turn "+(event.turn+1);b.setAttribute("aria-pressed",String(v===event));
      return i?[node("span","→"),b]:[node("span","Turn"),b];
    }));
    show("supply",allowReport&&v.status==="waiting"&&open(v,all));
  }
  return {isLink,render,reset,renderPending,question,names,field,details,state,showMap(active){mapping=active;}};
}
window.symmetricPanel=symmetricPanel;
})();
