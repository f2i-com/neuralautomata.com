(()=>{
"use strict";
const $=id=>document.getElementById(id);
function node(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function makeButton(label,fn,cls="link"){
  const n=node("button",label,cls);
  n.type="button";n.onclick=fn;return n;
}
const set=(id,text)=>$(id).textContent=text;
const show=(id,visible)=>$(id).hidden=!visible;
const click=(id,fn)=>$(id).onclick=fn;
const submit=(id,fn)=>$(id).onsubmit=e=>{e.preventDefault();fn();};
const pct=(n,d=1)=>(100*n).toFixed(d)+"%";
const matching=(a,b)=>a.normalize("NFC").replace(/’/g,"'").toLowerCase()===b.normalize("NFC").replace(/’/g,"'").toLowerCase();
const palette=[["#1949c1","#d8e5ff"],["#006454","#d4eee8"],["#7847ad","#ebddff"],["#8f5112","#ffe5c9"],["#ae3358","#fbe1ef"],["#03536c","#d5ecfc"],["#40611b","#def1c8"],["#914522","#ffdbcd"]];
const api=window.Recall111,previous=window.Recall110;
if(!api||!previous){set("loading","The language models are unavailable. Open the complete offline lab.");return;}
const relation=api.relations,labels=["Colour","Location","Job","Trusts","Helps","Follows"];
const askFor=(name,i)=>["What colour does "+name+" like?","Where does "+name+" live?","What does "+name+" do for work?","Who does "+name+" trust?","Who does "+name+" help?","Who does "+name+" follow?"][i];
const presets={
  pair:["The same person",["Uma: Rafi follows Anouk.","Nell: Rafi and Edda follow the same person."],"Who does Edda follow?","Switch to Edda first to reverse the direction. Try Link first, then add a report from Uma.",1],
  hops:["Multi-hop · Who trusts whom?",["Mia: Lance trusts Alice.","Mia: Alice trusts Vera.","Jin: Orla trusts whoever Alice trusts."],"Who does the person Lance trusts trust?","Each answer supplies the next name. Select a read to inspect its source, or select Jin’s turn to see how Orla’s report was written.",1],
  mixed:["Multi-hop · Three verbs",["Mia: Lance trusts Alice.","Mia: Alice follows Vera.","Jin: Vera helps Orla."],"Who does the person the person Lance trusts follows help?","The sequence changes field at each step. Try asking “Lance → trusts → follows → helps?” instead.",2],
  through:["Multi-hop · A late link",["Mia: Lance trusts Edda.","Nell: Rafi and Edda follow the same person.","Uma: Rafi follows Anouk.","Jin: Anouk lives in Perth."],"Lance → trusts → follows → lives?","Inspect the second read to find the report that completed Nell’s comparison. The final read asks for a city.",3],
  chain:["Multi-hop · Six reads",["Mia: Lance trusts Alice.","Mia: Alice follows Vera.","Jin: Vera helps Orla.","Jin: Orla trusts Edda.","Uma: Edda follows Rafi.","Uma: Rafi helps Anouk."],"Lance → trusts → follows → helps → trusts → follows → helps?","Try removing the final field from the question. Inspect the sources to see how each step leads to the next.",5],
  hopMissing:["Multi-hop · Missing fact",["Mia: Lance trusts Alice.","Mia: Alice helps Vera.","Jin: Vera helps Orla."],"Lance → trusts → follows → helps?","A missing field stops the path. Add “Mia: Alice follows Vera.” to complete it.",1],
  hopConflict:["Multi-hop · Conflict",["Mia: Lance trusts Alice.","Jin: Lance trusts Vera.","Mia: Alice trusts Edda.","Jin: Vera trusts Edda."],"Who does the person Lance trusts trust?","Two speakers disagree at the first read. The path stops before either candidate can be used.",0],
  later:["Evidence arrives later",["Nell: Rafi and Edda follow the same person.","Uma: Rafi follows Anouk."],"Who does Edda follow?","Select Waiting to see what Nell knew before Uma spoke. The answers below always use the entire conversation.",1],
  indirect:["Reported speech",["Nell: Rafi and Edda follow the same person.","Uma: Maybe Rafi follows Anouk.","Uma: I heard Rafi follows Anouk."],"Who does Edda follow?","Compare Uma’s two turns. Only the last one provides a confirmed report.",2],
  clash:["A disputed report",["Uma: Rafi follows Anouk.","Kai: Rafi follows Zita.","Nell: Rafi and Edda follow the same person."],"Who does Edda follow?","Two sources disagree about Rafi. Add “Kai: Actually, Rafi follows Anouk.” and check which speaker now has a report for Edda.",2],
  clear:["A dispute clears",["Uma: Rafi follows Anouk.","Kai: Rafi follows Zita.","Nell: Rafi and Edda follow the same person.","Kai: Actually, Rafi follows Anouk."],"Who does Edda follow?","Select the first step in the history to see the conflicting reports, then the second step to see what changed.",3],
  agree:["Both already agree",["Uma: Rafi follows Anouk.","Kai: Edda follows Anouk.","Nell: Rafi and Edda follow the same person."],"Who does Edda follow?","Both people already have the same answer. Inspect the reports to check whether Nell added anything.",2],
  withdraw:["A withdrawn link",["Nell: Rafi and Edda follow the same person.","Nell: I take that back.","Uma: Rafi follows Anouk."],"Who does Edda follow?","Nell withdraws the comparison before Uma gives the missing information. Compare Rafi and Edda after all turns.",1],
  change:["A later correction",["Uma: Rafi follows Anouk.","Nell: Rafi and Edda follow the same person.","Uma: Actually, Rafi follows Zita."],"Who does Edda follow?","Nell’s report for Edda keeps the earlier value. Select Rafi to see what changed after the comparison.",1],
  city:["A city in common",["Uma: Edda lives in Darwin.","Nell: Rafi and Edda live in the same city."],"Where does Rafi live?","Edda is mentioned second but supplies the city for Rafi. Try changing her city to Perth.",1],
  work:["A shared job",["Nell: Rafi and Edda have the same job.","Uma: Rafi works as a nurse."],"What does Edda do for work?","Choose each name to check who supplies the job and who reports it for the other person.",1],
  colour:["A favourite colour",["Uma: Rafi likes green.","Nell: Rafi and Edda like the same colour."],"What colour does Edda like?","Change green to blue and ask about each person again.",1],
  trust:["The same confidant",["Uma: My notes say Rafi trusts Ivo.","Nell: Edda and Rafi both trust the same person."],"Who does Edda trust?","Select the report from Uma and inspect how the model read “My notes say”.",1],
  bridge:["Two kinds of link",["Uma: Rafi follows Anouk.","Nell: Edda follows the same person as Rafi.","Kai: Edda and Orla follow the same person."],"Who does Orla follow?","Trace Edda’s report back to Rafi. Select the second turn to inspect the one-way lookup.",2],
  named:["One-way comparison",["Gwen: Mara trusts Ivo and follows Zita.","Sanjay: Orla follows the same person as Mara."],"Who does Orla follow?","Mara is the reference. Inspect the field to see which of Gwen’s reports supplies the answer.",1],
  missing:["One-way with no evidence",["Sanjay: Orla follows the same person as Mara.","Gwen: Mara follows Zita."],"Who does Orla follow?","The one-way comparison needs evidence when Sanjay speaks. It cannot wait for Gwen’s report.",0],
  across:["Two different fields",["Gwen: Mara trusts Ivo and follows Zita.","Sanjay: Orla trusts whoever Mara follows."],"Who does Orla trust?","The comparison reads Mara’s Follows field and writes to Orla’s Trusts field. Select the field to see why Ivo was left out.",1],
  uniform:["Shared wording",["Ana: Jules lives in Hobart.","Cato: Jules likes blue and so does Saskia, at least for the uniforms.","Jin: Saskia helps Mina."],"What colour does Saskia like?","The colour field loses the qualifier about uniforms. Read the full turn for that detail.",1],
  linked:["Three linked facts",["Noor: Niko likes red.","Jin: Amara, who lives in Perth, helps Niko, who trusts Lúcia.","Ana: Lúcia follows Amara."],"Where does Amara live?","Check which person each linked fact describes.",1]
};
for(const [k,p] of Object.entries(presets))$("preset").add(new Option(p[0],k));
const custom=new Option("Custom transcript","custom");custom.disabled=true;custom.hidden=true;$("preset").add(custom);
let view="conversation",preset="pair",transcript="",question="",turn=-1;
let current=null,old=null,records=null,oldRecords=null;
let viewingPath=false,recentPath="";
function notice(message=""){set("alert",message);show("alert",!!message)}
function dialog(title,items,wide=false){
  
  $("detail").classList.toggle("wide",wide);
  set("detailTitle",title);$("content").replaceChildren(...items);
  if(!$("detail").open)$("detail").showModal();
  $("detail").scrollTop=0;
}
for(const b of document.querySelectorAll(".close"))b.onclick=()=>b.closest("dialog").close();
function identity(n,name,names){
  const i=names.findIndex(s=>matching(s,name));
  const [color,tint]=i<0?["#535f76","#e0e6ef"]:palette[i%palette.length];
  n.style.setProperty("--color",color);n.style.setProperty("--tint",tint);
  const tag=node("span",Array.from(name)[0]?.toUpperCase()||"·","tag");
  tag.setAttribute("aria-hidden","true");n.append(tag);
}
function card(cap,focus=false){
  const n=node("div",undefined,"card"+(focus?" focus":""));
  n.append(node("div",cap,"cap"));return n;
}
function answerNode(answer){
  const result=node("output",answer,"result");result.dataset.status=answer;return result;
}
function bar(name,p){
  const row=node("div",undefined,"prob"),meter=node("div",undefined,"meter"),fill=node("span");
  const score=node("output",pct(p,2));score.title=pct(p,6);
  fill.style.width=pct(Math.max(0,Math.min(1,p)),4);
  meter.append(fill);row.append(node("b",name),meter,score);return row;
}
function scoreList(scores){
  const n=node("div",undefined,"bars");
  for(const item of scores)n.append(bar(item.value,item.prob));
  return n;
}

const texts=()=>transcript.split("\n");
const linesFor=(i,data=current)=>data.lines.filter((v,j)=>(v.turn??j)===i);
const field=v=>labels[relation.indexOf(v.relation)]||"";
const actor=v=>[v.person,({lives:"lives in",works:"works as a"})[v.relation]||v.relation,v.value].filter(Boolean).join(" ");
function explain(v){
  if(!v||v.error)return "Skipped";
  if(symmetric.isLink(v)&&!report(v))return symmetric.state(v)+" · no new report";
  if(named.isNamed(v)&&v.act==="aside")return "No new report";
  if(v.act==="ask"){
    const type=relation.indexOf(v.relation)<3?"Question":v.inverse?"Incoming":"Outgoing";
    return [type,v.person,field(v)].join(" · ");
  }
  if(v.act==="aside")return "Aside · no write";
  if(v.act==="withdraw")return ["Withdrawn",v.source,v.person,field(v)].join(" · ");
  return actor(v)||"No change";
}
function why(v){
  if(!v)return "No reading.";
  if(v.act==="ask"&&v.source&&!v.error&&v.turn!==undefined)return "This question sets the context for a reply.";
  if(v.error||v.reason)return v.error||v.reason;
  if(v.act==="aside")return "Tentative wording leaves the current reports alone.";
  if(v.act==="withdraw")return "Only this speaker’s claim is removed.";
  if(v.act==="ask")return v.inverse?"Checks each person’s outgoing relation for a match.":"Looks up one field in memory.";
  return v.direction==="second"?"The second name is the subject.":"This report applies to "+v.person+".";
}
function prediction(data,version,focus){
  const n=card("Recall "+version,focus);
  const inverse=data.question?.inverse;
  n.append(answerNode(data.error?"Skipped":data.answer));
  if(data.error)n.append(node("p",data.error));
  else{
    const row=node("div",undefined,"titleline");
    const s=data.scores.find(v=>v.value===data.answer);
    if(paths.active(current))row.append(node("span",paths.active(data)?paths.summary(data):"Single read","mono"));
    else row.append(node("span",inverse?"Incoming":s?pct(s.prob):"","mono"));
    if(data.scores.length)row.append(makeButton(paths.active(data)?"Last read scores":"All scores",()=>{
      const reading=paths.active(data)?paths.describeLast(data):question;
      dialog("Recall "+version+" scores",[node("p",reading),node("p",paths.active(data)?"These scores apply only to the last attempted read. The path has no combined score.":inverse?
        "Each score measures support for the target in a different person’s outgoing field. Several people can match.":
        "The 30 output scores come from the grid reader. A high score can still follow a misunderstanding."),scoreList(data.scores)]);
    }));
    n.append(row);
  }
  return n;
}

const report=v=>!!(v&&!v.error&&v.act==="report");
const paths=window.pathPanel({$,node,makeButton,show,set,pct,askFor,relation,matching,report,dialog,inspectClause,ask,
  getEvidence:q=>api.run(transcript,q).evidence,
  inspectQuestion:()=>inspect(texts().length)
});
const chooseQuestion=v=>askFor(v.person,relation.indexOf(v.relation));
const incoming=v=>"Who "+v.relation+" "+v.value+"?";
const linksToPerson=v=>relation.indexOf(v.relation)>=3;
const verb=v=>({works:"works as",lives:"lives in"})[v.relation]||v.relation;
const currentLines=()=>linesFor(turn);
let chosen=0;
function askLink(q){
  const b=makeButton(q,()=>{$("detail").close();ask(q);},"");
  return b;
}
function breakdown(line,i,source){
  const n=node("div",undefined,"readingPart");
  const ordinal=i===undefined?"":"Clause "+(i+1);
  const kind=line?.split&&typeof line.split==="string"?line.split.replaceAll("_"," "):"";
  if(ordinal)n.append(node("span",[ordinal,kind].filter(Boolean).join(" · "),"mono"));
  n.append(node("strong",explain(line)));
  if(symmetric.isLink(line))n.append(node("p","Link from turn "+((line.linkTurn??line.turn)+1)+" · "+symmetric.state(line)));
  if(line?.inherited)n.append(node("p","From "+(Number.isInteger(line.fromTurn)?"turn "+(line.fromTurn+1)+" · ":"")+line.inherited,"copied"));
  if(line?.text&&line.text!==source)n.append(node("p",line.text,"rawText"));
  n.append(node("p",why(line)));
  return n;
}
function inspect(i){
  const items=[],words=texts();
  const indices=i===undefined?[...words.keys(),words.length]:[i];
  for(const j of indices){
    const q=j===words.length;
    items.push(node("h3",(q?"Question":"Turn "+(j+1))+" · "+(q?question:words[j])));
    const pair=node("div",undefined,"pair");
    for(const [data,version] of [[old,"1.10"],[current,"1.11"]]){
      const n=card("Recall "+version,data===current);
      const lines=q?[data.question]:linesFor(j,data);
      if(q&&data.error)n.append(node("strong","Skipped"),node("p",data.error));
      else if(q&&paths.active(data))n.append(...paths.breakdown(data));
      else if(q){
        const v=data.question;
        n.append(node("strong",explain(v)));
        n.append(node("p",v.inverse?incoming({...v,value:v.person}):chooseQuestion(v)));
      }else if(!lines.length)n.append(node("p","No clause found."));
      else lines.forEach((v,k)=>n.append(breakdown(v,k,words[j])));
      pair.append(n);
    }
    items.push(pair);
  }
  if(i!==undefined&&i<words.length)items.push(makeButton("Edit this turn",()=>{$("detail").close();openEditor(i);}));
  dialog("Compare readings",items,true);
}
function inspectClause(index,selectedTurn=turn){
  const lines=linesFor(selectedTurn),line=lines[index],source=texts()[selectedTurn]||line?.original;
  const items=[node("h3","Original turn "+(selectedTurn+1)),node("p",source)];
  if(!line){
    dialog("No recognised clause",items);return;
  }
  const pager=node("div",undefined,"pager");
  lines.forEach((v,k)=>{
    const b=makeButton(String(k+1),()=>inspectClause(k,selectedTurn),"");
    b.setAttribute("aria-pressed",String(index===k));
    b.setAttribute("aria-label","Inspect clause "+(k+1));
    pager.append(b);
  });
  if(lines.length>1)items.push(pager);
  if(symmetric.isLink(line))items.push(...symmetric.details(line,current));
  else if(named.isNamed(line))items.push(...named.details(line,current));
  else if(line.inherited){
    const prior=sharing.findSource(line,current.lines);
    const origin=prior?.turn??line.fromTurn;
    items.push(node("h3","Source clause"+(Number.isInteger(origin)?" · Turn "+(origin+1):"")),node("p",line.inherited,"copied"));
    if(prior){
      items.push(makeButton("Trace to "+prior.source+"’s report",()=>inspectClause(linesFor(origin).indexOf(prior),origin)));
    }
  }
  if((!named.isNamed(line)&&!symmetric.isLink(line))||report(line))items.push(node("h3",line.inherited?"Expanded clause":"Clause reading"),node("p",line.text,"quote"));
  if(Number.isFinite(line.scopeScore)){
    items.push(node("h3","Sharing score · "+line.scopeScore.toFixed(6)),
      node("p","The model scores each fact separately when deciding which wording to reuse. This score measures the choice to share a fact. The final answer has its own score."));
  }
  if(typeof line.split==="string"&&line.split)items.push(node("p","Split rule · "+line.split.replaceAll("_"," "),"mono"));
  items.push(node("h3","Reading in 1.11"),node("p",explain(line)),node("p",why(line)));
  if(report(line)){
    const slots=node("div",undefined,"attributes");
    for(const [key,value] of [["Speaker",line.source],["Person",line.person],["Field",field(line)],["Value",line.value]]){
      const pair=node("span");
      pair.append(node("small",key),node("b",value));slots.append(pair);
    }
    if(Number.isFinite(line.pointer)){
      const description=linksToPerson(line)?
        "The lower of the two probabilities for choosing the actor and target names.":
        "The probability assigned to the chosen person.";
      items.push(node("h3","Name binding · "+pct(line.pointer,2)),node("p",description+" This score applies only to name selection. The report can still be wrong."));
    }
    const questions=node("div",undefined,"queryLinks");
    questions.append(askLink(chooseQuestion(line)));
    if(linksToPerson(line))questions.append(askLink(incoming(line)),askLink(askFor(line.value,relation.indexOf(line.relation))));
    const snapshot=api.run(transcript,chooseQuestion(line));
    const active=snapshot.evidence.find(e=>matching(e.source,line.source));
    const message=active?("The current report from "+active.source+" is "+active.value+" ("+pct(active.strength,2)+" strength)."):
        "This speaker has no active report for that field.";
    items.push(slots,node("h3","After all turns"),node("p",message),questions);
  }
  items.push(makeButton("Edit this turn",()=>{$("detail").close();openEditor(selectedTurn);}));
  dialog("Clause "+(index+1)+" of "+lines.length,items);
}
const sharing=window.sharedPanel({$,makeButton,node,set,show,matching,field,actor,report,chooseQuestion,ask,inspectClause,identity,
  selectClause:(i,q)=>{if(i!==null)chosen=i;ask(q||chooseQuestion(currentLines()[i]));}});
const named=window.comparisonPanel({$,node,makeButton,set,show,matching,relation,labels,askFor,report,
  actor,identity,dialog,ask,inspectClause,chooseClause:i=>selectTurn(turn,i)});
const symmetric=window.symmetricPanel({$,node,makeButton,set,show,matching,relation,labels,askFor,actor,report,dialog,ask,inspectClause,
  select:line=>{viewingPath=false;turn=line.turn;chosen=Math.max(0,currentLines().indexOf(line));symmetric.showMap(false);displaySelection(true);},transcript:texts});
click("mapTab",()=>{symmetric.showMap(true);sharing.showMap(true);named.showMap(true);displaySelection(false);});
click("expansionTab",()=>{symmetric.showMap(false);sharing.showMap(false);named.showMap(false);displaySelection(false);});
const flow=window.makeFlow($("graph"),index=>{
  const line=currentLines()[index];
  if(!report(line))return;
  chosen=index;
  ask(chooseQuestion(line));
  $("graph").querySelector("[data-index='"+index+"']")?.focus({preventScroll:true});
});
function related(lines){
  const pair=sharing.pair();
  const v=lines[chosen];
  const requests=symmetric.isLink(v)?symmetric.names(v).filter(n=>symmetric.question(v,n)).map(person=>({person,relation:symmetric.field(v)})):
    named.isNamed(v)?named.shortcut(lines[chosen],current).map(([person,relation])=>({person,relation})):
    pair?.prior&&report(pair.prior)?[pair.prior,pair.line]:[];
  const paired=requests.length>0;
  $("queries").classList.toggle("currentFacts",!!paired);
  set("questionsTitle",paired?"After all turns in 1.11":"Questions to try");
  if(paired){
    show("related",true);
    $("queries").replaceChildren(...requests.map(v=>{
      const q=chooseQuestion(v);
      const value=records.rows.find(r=>matching(r.name,v.person))?.answers[relation.indexOf(v.relation)]||"Unknown";
      const b=makeButton(undefined,()=>{
        if(v.turn===turn)chosen=currentLines().indexOf(v);
        ask(q);$("ask").focus({preventScroll:true});
      },"");
      b.append(node("span",q),node("strong",value));
      b.setAttribute("aria-pressed",String(matching(question,q)));
      return b;
    }));
    return;
  }
  const qs=new Set();
  for(const v of lines){
    if(!report(v))continue;
    qs.add(chooseQuestion(v));
    if(linksToPerson(v)){
      qs.add(incoming(v));
      qs.add(askFor(v.value,relation.indexOf(v.relation)));
    }
  }
  for(const v of current.lines)if(report(v)&&qs.size<3)qs.add(chooseQuestion(v));
  const choices=[...qs].filter(q=>!matching(q,question)).slice(0,2);
  show("related",choices.length>0);
  $("queries").replaceChildren(...choices.map(q=>makeButton(q,()=>{
    ask(q,true);
    $("ask").focus({preventScroll:true});
  },"")));
}
function displaySelection(scroll){
  headline();
  show("pathPanel",viewingPath);
  show("rewrite",!viewingPath);
  show("resume",!!recentPath&&!viewingPath);
  if(viewingPath){
    for(const li of $("turns").children)li.firstElementChild.setAttribute("aria-pressed","false");
    for(const id of ["views","expansion","comparison","symmetric","map"])show(id,false);
    set("readingTitle","Multi-hop question");
    paths.render(current);
    return;
  }
  const lines=currentLines(),name=lines.find(v=>v.source)?.source;
  const edges=lines.flatMap((line,index)=>report(line)?[
    {line,index,social:linksToPerson(line),question:chooseQuestion(line),verb:verb(line)}
  ]:[]);
  [...$("turns").children].forEach((li,j)=>li.firstElementChild.setAttribute("aria-pressed",String(turn===j)));
  if(!lines[chosen]){
    const link=lines.findIndex(symmetric.isLink);chosen=link>=0?link:edges[0]?.index??0;
  }
  const v=lines[chosen];
  set("selection",["Turn "+(turn+1),name,edges.length+(edges.length===1?" fact":" facts")].filter(Boolean).join(" · "));
  show("mapHint",!!edges.length);
  const empty=v?.split==="No shared fact"?v.reason||"No confirmed report to reuse.":v?.act==="ask"?"A question sets context for a reply.":v?.act==="withdraw"?"A report was withdrawn.":"No confirmed facts in this turn.";
  if(!symmetric.isLink(v))symmetric.reset();
  if(symmetric.isLink(v)){
    sharing.reset();named.reset();
    symmetric.render(v,current,lines,preset==="pair"&&variant==="link"&&texts().length===1);
  }else if(named.isNamed(v)){
    sharing.reset();
    named.render(v,current,lines,chosen);
  }else{
    named.reset();
    sharing.render(current,lines,chosen);
  }
  flow(edges,chosen,empty);
  related(lines);
  $("clause").replaceChildren();
  if(v){
    $("clause").append(node("b",chosen+1,"number"),node("span",v.error||explain(v)));
  }else set("clause","No recognised clause.");

  const li=$("turns").children[turn];
  if(scroll&&li){
    const top=li.getBoundingClientRect().top-$("turns").getBoundingClientRect().top;
    if(top<0)$("turns").scrollTop+=top;
    else if(top+li.offsetHeight>$("turns").clientHeight)$("turns").scrollTop+=top+li.offsetHeight-$("turns").clientHeight;
  }
}
function selectTurn(i,exact){
  viewingPath=false;turn=i;
  sharing.reset();named.reset();symmetric.reset();
  const lines=currentLines();
  const link=lines.findIndex(symmetric.isLink);
  const inherited=link>=0?link:lines.findIndex(v=>named.isNamed(v)||v.inherited&&report(v));
  chosen=exact??(inherited<0?Math.max(0,lines.findIndex(report)):inherited);
  const v=lines[chosen];
  const q=symmetric.isLink(v)?symmetric.question(v,v.recipient||symmetric.names(v)[1]):named.isNamed(v)?named.question(v,v.recipient):report(v)?chooseQuestion(v):null;
  if(q){
    ask(q);
    $("turns").children[turn].firstElementChild.focus({preventScroll:true});
  }else displaySelection(true);
}
function showSource(e){
  const candidates=current.lines.filter(v=>report(v)&&matching(v.person,current.question.person)&&
      v.relation===current.question.relation&&matching(v.source,e.source)&&matching(v.value,e.value));
  const v=candidates.at(-1);
  if(!v)return;
  viewingPath=false;turn=v.turn;
  sharing.reset();named.reset();symmetric.reset();
  chosen=currentLines().indexOf(v);
  displaySelection(true);
  inspectClause(chosen);
}
function displayReports(){
  const q=current.question;
  $("sources").replaceChildren(node("h3",paths.active(current)?"Last read · 1.11":"1.11 reports"));
  if(q?.inverse&&!current.error)$("sources").append(node("p","Checked outgoing fields for matches to "+q.person+"."));
  else if(!current.evidence.length)$("sources").append(node("p",current.error?"Try rephrasing the question.":"No report for this field."));
  for(const v of current.evidence){
    const n=makeButton(undefined,()=>showSource(v),"record");
    identity(n,v.source,current.sources);
    n.append(node("span",v.source),node("span","→","arrow"),node("b",v.value));
    n.title="Inspect "+v.source+"’s report · "+pct(v.strength,2);
    $("sources").append(n);
  }
  if(!paths.active(current))$("sources").append(makeButton("Inspect question",()=>inspect(texts().length)));
}
function addWords(body,text,lines){
  // Highlight wording that triggered the comparison, even if the lookup failed.
  const cue=lines.some(symmetric.isLink)?/\b(?:the )?same (?:person|city|job|colou?r|place|one|occupation)\b/iu.exec(text):lines.some(named.isNamed)?/\b(?:(?:the )?same (?:person|city|job|colou?r|place|one|occupation) as|whoever|as many as)\b/iu.exec(text):lines.some(v=>v.inherited)&&/\b(?:so\s+(?:does|do|am|is|are|did|can)\s+[\p{L}’'-]+|(?:both|too|as well|likewise))\b/iu.exec(text);
  if(!cue){body.append(text);return;}
  body.append(text.slice(0,cue.index),node("mark",cue[0]),text.slice(cue.index+cue[0].length));
}
let variant="left";
function drawConversation(align){
  show("variation",preset==="pair");
  for(const b of $("variation").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.order===variant));
  const words=texts();
  let errors=0;
  const speakers=[];
  const top=$("turns").scrollTop;
  $("turns").replaceChildren(...words.map((text,i)=>{
    const lines=linesFor(i),v=lines[0];
    const li=node("li"),b=makeButton(undefined,()=>selectTurn(i),"turn");
    const name=(/^([^:]{1,32}):/.exec(text)||[])[1]||v?.source||"";
    if(name&&!speakers.some(s=>matching(s,name)))speakers.push(name);
    const body=node("span",undefined,"words");
    identity(b,name,records.sources);
    if(name&&text.startsWith(name+":")){
      body.append(node("b",name)," ");addWords(body,text.slice(name.length+1).trim(),lines);
    }else addWords(body,text,lines);
    b.append(body);
    const skipped=lines.filter(x=>x.error).length,facts=lines.filter(report).length;
    errors+=lines.length?skipped:1;
    const inherited=lines.some(v=>report(v)&&v.inherited);
    const comparison=lines.find(named.isNamed),pair=lines.find(symmetric.isLink);
    const source=current.lines.some(v=>v.inherited&&v.turn>i&&v.fromTurn===i);
    const badge=!lines.length?"Skipped":skipped?(skipped===lines.length?"Skipped":"Partial"):pair?symmetric.state(pair):comparison?(report(comparison)?"Lookup":"Blocked"):lines.some(x=>x.split==="No shared fact")?"No copy":facts>1?facts+" facts":inherited?"Shared":source?"Source":lines.length>1?lines.length+" clauses":
      v?.act==="withdraw"?"Withdrawn":v?.correction?"Correction":v?.direction==="second"?"Target first":v?.act==="aside"?"Aside":v?.act==="ask"?"Question":"";
    if(badge)b.append(node("small",badge,skipped||["Blocked","Conflict","Cancelled","Ambiguous"].includes(badge)?"":"changed"));
    b.title="Inspect turn "+(i+1);li.append(b);return li;
  }));
  $("turns").scrollTop=top;
  set("lineInfo",words.length+" turn"+(words.length===1?"":"s")+" · "+(errors?errors+" skipped":speakers.length+(speakers.length===1?" speaker":" speakers")));
  $("message").disabled=$("add").disabled=words.length>=96;
  $("message").placeholder=words.length>=96?"96 turns reached":"Jin: I take that back.";
  $("answers").replaceChildren(prediction(old,"1.10",false),prediction(current,"1.11",true));
  displayReports();symmetric.renderPending(current);
  const matches=v=>!current.error&&(report(v)&&current.question.relation===v.relation&&
    matching(current.question.person,current.question.inverse?v.value:v.person)||
    symmetric.isLink(v)&&!current.question.inverse&&symmetric.field(v)===current.question.relation&&symmetric.names(v).some(n=>matching(n,current.question.person))||
    named.isNamed(v)&&!current.question.inverse&&v.recipient&&(v.destinationField||v.targetField)===current.question.relation&&matching(current.question.person,v.recipient));
  if(align){
    if(turn<0||!currentLines().some(matches)){
      const last=current.lines.filter(matches).at(-1);
      turn=last?.turn??(turn<0?words.length-1:turn);
    }
    const lines=currentLines(),hit=lines.findIndex(matches);
    const link=lines.findIndex(v=>symmetric.isLink(v)&&matches(v));
    chosen=link>=0?link:hit<0?Math.max(0,lines.findIndex(report)):hit;
  }
  displaySelection(true);
}
function board(){
  set("counts",records.people.length+" / 16 names");
  set("slots",records.sources.length+" / 8 speakers");
  const th=node("thead"),header=node("tr"),tbody=node("tbody");
  for(const label of ["Name",...labels])header.append(node("th",label));
  th.append(header);
  for(const row of records.rows){
    const prev=oldRecords.rows.find(v=>matching(v.name,row.name));
    const tr=node("tr");tr.append(node("td",row.name));
    row.answers.forEach((value,j)=>{
      const b=makeButton(value,()=>{
        changeView("conversation");turn=-1;ask(askFor(row.name,j),true);
      });
      b.setAttribute("aria-label","Ask about "+row.name+" · "+labels[j]+" · "+value);
      if(value==="Unknown")b.classList.add("unknown");
      const td=node("td");td.append(b);
      const prior=prev?.answers[j]||"Unknown";
      if(!matching(prior,value)){td.className="changed";td.append(node("small","1.10 · "+prior));}
      tr.append(td);
    });
    tbody.append(tr);
  }
  $("facts").replaceChildren(th,tbody);
  $("registry").replaceChildren(...records.sources.map(v=>{
    const n=node("div",undefined,"record");identity(n,v,records.sources);n.append(node("span",v));return n;
  }));
  if(!records.rows.length)$("registry").append(node("p","No confirmed reports yet."));
}
function rerun(align=true){
  try{
    notice();
    current=api.run(transcript,question);old=previous.run(transcript,question);
    viewingPath=paths.active(current);
    if(viewingPath)recentPath=question;
    set("jump",viewingPath?"Try comparisons ↗":"Try multi-hop ↗");
    records=(current.error||current.question?.inverse)?api.run(transcript,"Where does Zoë live?"):current;
    oldRecords=old.error?previous.run(transcript,"Where does Zoë live?"):old;
    drawConversation(align);board();if(view==="grid")drawGrid();

  }catch(e){notice("This input could not be evaluated. "+e.message);}
}
function choosePreset(id){
  recentPath="";variant="left";preset=id;clearProbe();sharing.reset();named.reset();symmetric.reset();
  $("preset").value=id;
  const p=presets[id];
  transcript=p[1].join("\n");question=p[2];turn=p[4]??-1;$("turns").scrollTop=0;
  $("ask").value=question;$("message").value="";
  rerun();tip();
}
function tip(){
  set("tip",view==="grid"?"Try holding the readout at zero. A one-time erase can recover from neighbouring cells.":
      view==="people"?"Select an answer to ask both versions about that field.":
      presets[preset]?.[3]||"Select a turn to see its facts. The answer always reflects the full conversation.");
}
function openEditor(i){
  const draft=$("draft");
  draft.value=transcript;$("editor").showModal();draft.focus();
  if(i!==undefined){
    const lines=texts();
    const start=lines.slice(0,i).reduce((s,v)=>s+v.length+1,0);
    draft.setSelectionRange(start,start+lines[i].length);
  }
}
let lastPreset="pair";
function updateText(lines){
  preset="custom";$("preset").value=preset;transcript=lines.join("\n");turn=lines.length-1;chosen=0;clearProbe();sharing.reset();named.reset();symmetric.reset();
  chosen=-1;
  rerun(false);tip();
}
function ask(q,align=false){
  question=q;$("ask").value=q;clearProbe();rerun(align);
}

const allCells=Array.from({length:16},(_,i)=>i);
let mask=[];
function clearProbe(){
  mask=[];$("wait").value="0";$("mode").value="erase";
}
function options(){
  if(current.error||current.question?.inverse)return {};
  return {mode:$("mode").value,cells:mask.slice(),wait:Number($("wait").value)};
}
function probeCard(title,data,focus){
  const c=card(title,focus);
  c.append(answerNode(data.error?"Skipped":data.answer));
  const first=data.scores.find(v=>v.value===data.answer);
  if(paths.active(data))c.append(node("span",paths.summary(data),"mono"));
  else if(first&&!data.question?.inverse)c.append(node("span",pct(first.prob,2),"mono"));
  return c;
}
function drawGrid(){
  const enabled=!current.error&&!current.question?.inverse;
  show("options",enabled);show("reset",enabled);
  set("gridQuestion",question);
  set("ticks",$("wait").value);
  const trial=enabled?api.run(transcript,question,options()):current;
  const cells=Array.from($("cells").children);
  for(const i of allCells){
    const b=cells[i],mass=trial.grid[i];
    b.disabled=!enabled;
    b.textContent=current.error?"–":pct(mass,0);
    b.style.setProperty("--strength",Math.min(1,Math.max(0,mass)));
    b.classList.toggle("strong",mass>.55);
    b.setAttribute("aria-pressed",String(mask.includes(i)&&enabled));
    const label=(i===15?"Readout":i===0?"Input":"Cell "+(i+1))+" · "+pct(mass,4);
    b.setAttribute("aria-label",label);b.title=label;
  }
  set("probeHelp",current.error?"Ask a supported question to see the grid.":paths.active(trial)?paths.describeLast(trial)+" The cells show the field used in the last attempted read.":enabled?
    "Each cell shows its strongest signal for this field before the question travels. Select cells for a temporary edit.":
    "For incoming questions, cells show the strongest matching signal after the query. Switch to an outgoing question to edit cells.");
  $("trial").replaceChildren(probeCard("Original 1.11",current,false));
  if(enabled)$("trial").append(probeCard("Probe 1.11",trial,true));
  const n=$("evidence");
  n.replaceChildren();
  if(!enabled){
    n.append(node("p",current.error||"Incoming questions check outgoing relationships across people. Probe a single person’s field to compare speaker strengths."));
    return;
  }
  if(paths.active(trial))n.append(...paths.gridSummary(current,trial));
  n.append(node("h3",paths.active(trial)?"Evidence at the last read":"Evidence at the readout"));
  if(trial.evidence.length){
    for(const e of trial.evidence)n.append(bar(e.source+" → "+e.value,e.strength));
  }else n.append(node("p","No active reports reached the readout."));
  const summary=mask.length?(mask.length===1?"1 cell":mask.length+" cells")+
      ($("mode").value==="erase"?" erased once":" held at zero"):"No cells selected";
  n.append(node("h3","Temporary edit"),node("p",summary+" · "+$("wait").value+" silent ticks + 7 query ticks"+(paths.active(trial)?" per read":"")));
  n.append(node("p","The edit affects every field in those cells. This trial starts from the original transcript each time."));
  if(paths.active(trial))n.append(node("p","The changes below compare individual fields across the whole grid."));
  const title=trial.changes.length?trial.changes.length+(trial.changes.length===1?" changed answer":" changed answers"):"No answers changed";
  n.append(node("h3",title));
  for(const x of trial.changes){
    n.append(node("p",x.name+" · "+labels[relation.indexOf(x.relation)]+" · "+x.before+" → "+x.after));
  }
}
for(const i of allCells){
  const b=makeButton(undefined,()=>{
    mask=mask.includes(i)?mask.filter(x=>x!==i):[...mask,i].sort((a,b)=>a-b);
    drawGrid();
  },"cell");
  $("cells").append(b);
}
$("wait").oninput=drawGrid;$("mode").onchange=drawGrid;
click("reset",()=>{clearProbe();drawGrid();});
click("back",()=>changeView("conversation"));
click("readout",()=>{mask=[15];drawGrid();});
click("all",()=>{mask=allCells.slice();drawGrid();});
click("none",()=>{mask=[];drawGrid();});
function headline(){
  set("subtitle",view==="people"?"Which facts are still in memory?":view==="grid"?
    "Can the grid recover a fact after a cell loses its memory?":viewingPath?
    "Can each answer supply the name for the next question?":"Can the grid use evidence from either person, even if it arrives later?");
}
function changeView(id){
  view=id;
  for(const b of document.querySelectorAll("nav button")){
    const selected=b.dataset.view===id;
    b.setAttribute("aria-pressed",String(selected));show(b.dataset.view,selected);
  }
  headline();
  notice();tip();
  if(view==="grid")drawGrid();
  if(view==="conversation")displaySelection(true);
}
for(const b of document.querySelectorAll("nav button"))b.onclick=()=>changeView(b.dataset.view);
$("preset").onchange=e=>choosePreset(lastPreset=e.target.value);
click("jump",()=>{
  const id=viewingPath?"pair":"hops";
  choosePreset(lastPreset=id);changeView("conversation");
});
click("resume",()=>{if(recentPath)ask(recentPath,true);});
function opening(order,extra){
  recentPath="";variant=order;
  const [a,link]=presets.pair[1],b="Uma: Edda follows Anouk.";
  const rows=order==="link"?[link,...(extra?[extra]:[])]:order==="disagree"?[a,"Kai: Edda follows Zita.",link]:[order==="right"?b:a,link];
  transcript=rows.join("\n");turn=rows.length-1;chosen=extra?1:0;sharing.reset();named.reset();symmetric.reset();
  ask(askFor(order==="right"||extra===b?"Rafi":"Edda",5),true);
}
for(const b of $("variation").querySelectorAll("button"))b.onclick=()=>{
  if(preset==="pair")opening(b.dataset.order);
};
for(const b of $("supply").querySelectorAll("button"))b.onclick=()=>{
  if(preset==="pair"&&variant==="link")opening("link","Uma: "+b.dataset.supply+" follows Anouk.");
};
click("editAll",()=>openEditor());
click("restore",()=>{$("draft").setCustomValidity("");$("draft").value=presets[lastPreset][1].join("\n");});
click("parse",()=>inspect());
$("draft").oninput=e=>e.target.setCustomValidity("");
submit("editForm",()=>{
  const lines=$("draft").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length||lines.length>96){
    $("draft").setCustomValidity("Use between one and 96 lines.");$("draft").reportValidity();return;
  }
  $("editor").close();updateText(lines);
});
submit("addForm",()=>{
  const line=$("message").value.trim();
  if(!line||texts().length>=96)return;
  $("message").value="";updateText([...texts(),line]);
});
submit("askForm",()=>{
  const q=$("ask").value.trim();
  if(q)ask(q,true);
});
click("save",()=>{
  const setup={version:"1.11",view,transcript,question,turn,clause:chosen,...(view==="grid"?{probe:options()}:{})};
  const link=node("a");
  const url=URL.createObjectURL(new Blob([JSON.stringify(setup,null,2)],{type:"application/json"}));
  link.href=url;link.download="recall-1.11-"+view+".json";
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
});
click("details",()=>inspectClause(sharing.detailsIndex(chosen)));
click("inspect",()=>inspect(turn));
click("help",()=>dialog("How it works",[
  node("h3","Follow a symmetric comparison"),
  node("p","Nell says Rafi and Edda follow the same person. Either person can supply the missing fact. Select a name to ask both versions about that person. The speaker beneath each name tells you whose report was used."),
  node("p","Try Link first to start without evidence. Add a report from Uma, then step through the link history. The new report belongs to Nell, who made the comparison. If the original evidence later changes, the new report keeps the value it received."),
  node("p","If nobody has an answer, or a needed report is disputed, a link can stay open. Select the open link count under the transcript to find it. If both people have clear answers, the comparison leaves them alone, even if they differ. An immediate retraction by the original speaker can cancel a waiting link."),
  node("h3","Ask a multi-hop question"),
  node("p","Choose Try multi-hop to ask “Who does the person Lance trusts trust?” First read who Lance trusts. Use that name for the next question. Select a step to inspect its source. A conflict or missing value stops the path."),
  node("p","Use arrows for two to six successive reads. “Lance → trusts → follows → helps?” and “Lance -> trusts -> follows -> helps?” use the same fields. Only the last field can return a city, job or colour. The learned controller has 339 parameters. It chooses whether to continue, answer or stop at each read, subject to an evidence check. Percentages on individual steps describe only that read. An early mistake can change the rest of the path."),
  node("h3","Look up a named comparison"),
  node("p","“Orla follows the same person as Mara” first asks who Mara follows. The lookup reads Mara’s Follows field, then uses that value for Orla. Select either person to ask about them. Select the field or value to inspect the evidence and compare other fields."),
  node("p","In “Orla trusts whoever Mara follows”, the field read from Mara is Follows and the field written for Orla is Trusts."),
  node("p","The lookup shows what was available at that turn. A later correction to Mara’s report leaves Orla’s copy unchanged. Missing, conflicting or ambiguous evidence can block the comparison. In that case any earlier report for Orla stays in memory."),
  node("p","Select the speaker in Evidence to trace a comparison back through earlier turns. The reports beneath the answers show what was active at the end of the conversation."),
  node("h3","Shared wording"),
  node("p","The expansion pairs a source report with a new report that borrows its wording. Select either report to ask about it. If several facts carry over, choose their fields separately. Inspect source and Inspect expansion reveal the actual clauses."),
  node("p","The model can reuse the most recent group of accepted reports, up to six fields, across one intervening social remark. A different speaker can reuse wording to make a report of their own. Corrections apply to one speaker and field at a time."),
  node("p","The grid keeps one value per speaker, person and field. Details such as “for the uniforms” are lost. A colour read from the grid may apply to a narrower context than the answer suggests."),
  node("h3","Follow the links"),
  node("p","In Fact map, select an arrow label to ask both versions about one fact. The map shows what 1.11 read in that turn. Each arrow goes from a person to the reported value. The number follows the clause order. Select Inspect clause to see the original, the expanded wording and the field it used."),
  node("p","Answers always use the entire transcript. A later correction replaces that speaker’s report for the same person and field. Choose a speaker below the answers to inspect the source of a current report."),
  node("h3","What the model can remember"),
  node("p","The language system combines learned models and rules. It can handle some linked clauses, short replies and corrections. Ambiguous wording can still be misread. Use one speaker name and a colon for each turn. Up to 16 people and 8 speakers can be stored."),
  node("p","The six fields are colour, location, job, trust, help and following. The first three accept "+api.values.slice(0,3).map(v=>v.join(", ")).join(" · ")+". An outgoing question reads one field. An incoming question checks people’s outgoing relationships."),
  node("p","Unknown means no clear answer. Conflict means competing evidence. Skipped marks an unaccepted reading. A high model score does not guarantee the text was read correctly."),
  node("h3","Probe memory"),
  node("p","Grid probe repeats the question after an optional temporary edit. Erased cells can recover from neighbours. Cells held at zero cannot recover during that trial. Neither setting changes the chat."),
  node("p","Export setup saves your transcript, question and current selections in a JSON file on this device.")
]));
choosePreset("pair");
show("lab",true);show("loading",false);
})();
