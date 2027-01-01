// Pair reports only when 1.9 supplies an explicit inheritance trace.
// The display never invents an answer or inserts a report into memory.
(()=>{
"use strict";
function sharedPanel(ui){
  const {$,makeButton,node,set,show,matching,field,actor,report,chooseQuestion,inspectClause,identity,selectClause}=ui;
  const clean=s=>s.replace(/^[^:]{1,40}:\s*/,"").replace(/[.!?]+$/,"").trim();
  let mode="auto",selected=null;
  function reset(){mode="auto";selected=null;}
  function findSource(line,all){
    if(!line?.inherited)return null;
    const source=Number.isInteger(line.fromTurn)?line.fromTurn:line.turn;
    const available=all.slice(0,all.indexOf(line)).filter(v=>v.turn===source&&report(v));
    const text=clean(line.inherited);
    const exact=available.filter(v=>matching(clean(v.text),text)||matching(actor(v),text));
    if(exact.length)return exact.at(-1);
    const same=available.filter(v=>v.relation===line.relation&&matching(v.value,line.value));
    return same.length===1?same[0]:null;
  }
  function pairButton(v,kind,all,active,line,passive){
    const question=v&&(passive?"Who "+v.relation+" "+v.value+"?":chooseQuestion(v));
    const b=makeButton(undefined,()=>{
      if(!v)return;
      selectClause(v.turn===line.turn?all.lines.filter(x=>x.turn===line.turn).indexOf(v):null,question);
      $("route").querySelector("."+kind)?.focus({preventScroll:true});
    },"reportCard "+kind);
    const original=kind==="source";
    b.setAttribute("aria-pressed",String(active));
    b.append(node("span",original?"Source":"Expansion","role"));
    if(!v){
      b.disabled=true;
      b.append(node("span",clean(line.inherited),"name"));
      return b;
    }
    b.title=question;
    b.setAttribute("aria-label",(original?"Source. ":"Expansion. ")+actor(v)+". Reported by "+v.source+". "+question);
    b.append(node("strong",passive?v.value:v.person,"name"));
    const repeated=node("span",undefined,"phrase");
    const phrase=passive?"is "+passive+" by "+v.person:actor(v).slice(v.person.length).trim();
    const highlight=node("mark",phrase);
    if(v.relation==="likes"&&["red","blue","green","gold"].includes(v.value)){
      const dot=node("i",undefined,"swatch "+v.value);dot.setAttribute("aria-hidden","true");highlight.append(dot);
    }
    repeated.append(highlight);
    const by=node("span",undefined,"by");
    identity(by,v.source,all.sources);by.append(node("span",v.source+" · Turn "+(v.turn+1)));
    b.append(repeated,by);return b;
  }
  function render(all,lines,index){
    const choices=lines.flatMap((line,i)=>report(line)&&line.inherited&&!line.targetField?[{line,index:i,prior:findSource(line,all.lines)}]:[]);
    const noCopy=lines.find(v=>v.split==="No shared fact");
    selected=choices.find(p=>p.index===index)||choices.find(p=>p.prior===lines[index])||choices[0];
    const visible=!!selected&&mode!=="map";
    show("views",!!selected);
    show("map",!visible);show("expansion",visible);show("clause",!visible);
    show("prior",visible&&!!selected.prior);
    show("details",visible||!!lines[index]);
    set("readingTitle",visible?"Shared wording":selected?"Linked facts":noCopy?"No shared fact":"Linked facts");
    set("details",visible?"Inspect expansion":"Inspect clause");
    $("rewrite").classList.toggle("shared",visible);
    $("expansionTab").setAttribute("aria-pressed",String(visible));
    $("mapTab").setAttribute("aria-pressed",String(!visible));
    if(!visible)return;
    const {line,prior}=selected;
    const q=all.question;
    const passive=prior&&matching(prior.person,line.person)&&!matching(prior.value,line.value)&&
      ({helps:"helped",follows:"followed",trusts:"trusted"})[line.relation];
    const isAsked=v=>v&&q&&!all.error&&!!q.inverse===!!passive&&q.relation===v.relation&&matching(passive?v.value:v.person,q.person);
    const from=prior?.turn??line.fromTurn;
    const link=Number.isInteger(from)&&from!==line.turn?"Turns "+(from+1)+" → "+(line.turn+1):"Turn "+(line.turn+1);
    set("turnLink",link+" · "+(choices.length===1?field(line):choices.length+" shared facts"));
    const fields=$("fields");
    fields.replaceChildren();
    if(choices.length>1){
      for(const entry of choices){
        const key=field(entry.line);
        const label=choices.filter(other=>field(other.line)===key).length>1?entry.line.person+" · "+key:key;
        const button=makeButton(label,()=>{
          selectClause(entry.index);
          $("fields").querySelector("[aria-pressed=true]")?.focus({preventScroll:true});
        },"");
        button.setAttribute("aria-pressed",String(entry===selected));fields.append(button);
      }
    }else fields.append(node("span","Select a report to ask","prompt"));
    const arrow=node("span",undefined,"bridge");arrow.setAttribute("aria-label","supplies wording to");
    arrow.append(node("i"));
    $("route").replaceChildren(pairButton(prior,"source",all,isAsked(prior)===true,line,passive),
      arrow,pairButton(line,"expanded",all,isAsked(line)===true,line,passive));
    set("shareNote",prior&&!matching(prior.source,line.source)?
      line.source+" uses "+prior.source+"’s wording and makes a separate report.":
      "The highlighted words carry over to "+(passive?line.value:line.person)+".");
    $("prior").onclick=()=>{
      if(prior)inspectClause(all.lines.filter(v=>v.turn===prior.turn).indexOf(prior),prior.turn);
    };
  }
  return {render,reset,findSource,pair:()=>selected?.prior&&matching(selected.prior.value,selected.line.value)?selected:null,showMap(flag){mode=flag?"map":"auto";},
    detailsIndex(i){return mode!=="map"&&selected?selected.index:i;}};
}
window.sharedPanel=sharedPanel;
})();
