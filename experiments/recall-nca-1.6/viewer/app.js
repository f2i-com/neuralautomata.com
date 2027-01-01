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
const api=window.Recall16,previous=window.Recall15;
if(!api||!previous){set("loading","The language models are unavailable. Open the complete offline lab.");return;}
const relation=api.relations,labels=["Colour","Location","Job","Trusts","Helps","Follows"];
const askFor=(name,i)=>["What colour does "+name+" like?","Where does "+name+" live?","What does "+name+" do for work?","Who does "+name+" trust?","Who does "+name+" help?","Who does "+name+" follow?"][i];
const presets={
  correction:["Correcting a detail",["Noor: Zoë lives in Perth.","Jin: Luca likes green.","Ana: Zoë works as a pilot.","Jin: Luca helps Émile.","Noor: Actually, make that Hobart."],"Where does Zoë live?","Try asking “What does Zoë do for work?” Her job should survive a change of address."],
  pronoun:["Following a pronoun",["Ana: Amaya likes gold.","Jin: Kai lives in Perth.","Jin: He works as a pilot.","Jin: Actually, he’s a teacher now."],"What is his occupation?","Check which person the model has in mind. A pronoun can refer to someone other than the intended speaker."],
  withdrawal:["Taking back a claim",["Noor: Zoë trusts Émile.","Jin: Zoë trusts Søren.","Jin: I take that back."],"Who does Zoë trust?","Remove the last line in Edit text to see what happens before Jin withdraws the claim."],
  phrasing:["An unfamiliar update",["Beth: Miki follows Anders.","Freddy: Anders trusts Iván.","Keiko: Anders gives Miki a hand.","Beth: Miki follows Iván these days."],"Who does Miki follow?","Try changing “these days” to another phrase. Check whether each reader keeps or replaces the old report."],
  dispute:["Three different accounts",["Noor: Tai lives in Sydney.","Jin: Tai lives in Sydney.","Ana: Tai lives in Hobart.","Noor: Maybe Tai lives in Darwin."],"Where does Tai live?","Try “Ana: I take that back.” A disagreement can disappear when a speaker withdraws a claim."],
  empty:["Missing context",["Noor: Actually, make that Hobart.","Jin: Céline trusts Émile."],"Where does Céline live?","Give Noor a first statement before the correction, then repeat the question."],
  self:["Speaking in first person",["Yara: I live in Perth.","Kofi: I live in Darwin.","Yara: I work as a nurse.","Kofi: I like red."],"Where does Yara live?","Try asking each speaker’s name in turn. First-person statements use the speaker as their subject."]
};
for(const [k,p] of Object.entries(presets))$("preset").add(new Option(p[0],k));
const custom=new Option("Custom transcript","custom");custom.disabled=true;custom.hidden=true;$("preset").add(custom);
let view="conversation",preset="correction",transcript="",question="",turn=-1;
let current=null,old=null,records=null,oldRecords=null;
let timer=null,mask=[0],lastMask=null,frames=null;
function notice(message=""){set("alert",message);show("alert",!!message)}
function dialog(title,items,wide=false){
  stop();
  $("detail").classList.toggle("wide",wide);
  set("title",title);$("content").replaceChildren(...items);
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
function showScores(data,version){
  dialog("Recall "+version+" scores",[node("p",question),node("p","The model assigns scores to all possible answers. A high score can still come from a misread sentence."),scoreList(data.scores)]);
}
function prediction(data,version,focus){
  const n=card("Recall "+version,focus);
  n.append(answerNode(data.error?"Skipped":data.answer));
  if(data.error)n.append(node("p",data.error));
  else {
    const item=data.scores.find(v=>v.value===data.answer);
    const line=node("div",undefined,"titleline");
    if(item)line.append(node("span",pct(item.prob),"mono"));
    if(data.scores.length)line.append(makeButton("All scores",()=>showScores(data,version)));
    n.append(line);
  }
  return n;
}
function description(v){
  if(!v)return "No interpretation available";
  if(v.error)return v.error;
  const field=labels[relation.indexOf(v.relation)];
  if(v.act==="ask")return [v.person,field,"Question"].filter(Boolean).join(" · ");
  if(v.act==="aside")return "Unconfirmed remark";
  if(v.act==="withdraw")return [v.source,"Withdrawn",v.person,field].filter(Boolean).join(" · ");
  return [v.source,v.person,field,v.value].filter(Boolean).join(" · ")||"No change";
}
function roleDescription(v){
  if(!v)return "No interpretation";
  if(v.error)return "Skipped";
  if(!v.person||!v.value||v.act==="aside")return description(v);
  const verb=({lives:"lives in",works:"works as a"})[v.relation]||v.relation;
  return [v.person,verb,v.value].join(" ");
}
function rationale(v){
  if(v?.error)return v.error;
  if(v?.reason)return v.reason;
  if(v?.act==="aside")return "A tentative remark leaves the existing reports in place.";
  if(v?.act==="withdraw")return "Only this speaker’s claim was withdrawn.";
  return v?.act==="ask"?"The question reads a field without replacing its value.":"The report is associated with this speaker and field.";
}
function inspect(i){
  const rows=[];
  const indices=i===undefined?Array.from({length:current.lines.length+1},(_,j)=>j):[i];
  for(const j of indices){
    const q=j===current.lines.length;
    const a=q?current.question:current.lines[j],b=q?old.question:old.lines[j];
    rows.push(node("h3",(q?"Question":"Turn "+(j+1))+" · "+(q?question:a.text)));
    const pair=node("div",undefined,"pair");
    for(const [v,title,f] of [[b,"Recall 1.5",false],[a,"Recall 1.6",true]]){
      const panel=card(title,f);
      panel.append(node("strong",v?.error?"Skipped":description(v)));
      if(f||v?.error)panel.append(node("p",rationale(v)));
      pair.append(panel);
    }
    rows.push(pair);
  }
  if(i!==undefined&&i<current.lines.length)rows.push(makeButton("Edit this line",()=>{$("detail").close();openEditor(i);}));
  dialog("How the readers interpreted the text",rows,true);
}
function selectTurn(i,scroll=false){
  turn=i;
  const q=i===current.lines.length;
  const v=q?current.question:current.lines[i];
  [...$("turns").children].forEach((li,j)=>li.firstElementChild.setAttribute("aria-pressed",String(i===j)));
  set("contextTitle",q?"Question in 1.6":"Turn "+(i+1)+" in 1.6");
  $("reason").replaceChildren(node("strong",roleDescription(v)),node("p",rationale(v)));
  const earlier=q?old.question:old.lines[i];
  if(earlier?.error&&!v?.error)$("reason").append(node("p","Recall 1.5 skipped this "+(q?"question.":"turn."),"prior"));
  click("inspect",()=>inspect(i));
  const n=$("turns").children[i];
  if(scroll&&n){
    const top=n.getBoundingClientRect().top-$("turns").getBoundingClientRect().top;
    if(top<0)$("turns").scrollTop+=top;
    else if(top+n.offsetHeight>$("turns").clientHeight)$("turns").scrollTop+=top+n.offsetHeight-$("turns").clientHeight;
  }
}
function drawConversation(){
  const lines=current.lines,errors=lines.filter(v=>v.error).length;
  $("turns").replaceChildren(...lines.map((v,i)=>{
    const li=node("li"),b=makeButton(undefined,()=>selectTurn(i),"turn");
    const text=v.text, name=v.source||(/^([^:]{1,32}):/.exec(text)||[])[1]||"";
    const words=node("span",undefined,"words");
    identity(b,name,records.sources);
    if(name&&text.startsWith(name+":"))words.append(node("b",name)," ",text.slice(name.length+1).trim());
    else words.textContent=text;
    b.append(words);
    if(v.error||v.correction||v.act==="withdraw"){
      const badge=node("small",v.error?"Skipped":v.act==="withdraw"?"Withdrawn":"Correction");
      if(!v.error)badge.className="changed";
      b.append(badge);
    }
    b.title="Inspect turn "+(i+1);li.append(b);return li;
  }));
  set("lineInfo",lines.length+" turn"+(lines.length===1?"":"s")+" · "+(errors?errors+" skipped":records.sources.length+" speakers"));
  $("message").disabled=$("add").disabled=lines.length>=96;
  $("message").placeholder=lines.length>=96?"96 turns reached":"Jin: I take that back.";
  $("answers").replaceChildren(prediction(old,"1.5",false),prediction(current,"1.6",true));
  const q=current.question;
  set("field",current.error?"":[q.person,labels[relation.indexOf(q.relation)]].filter(Boolean).join(" · "));
  $("sources").replaceChildren(...current.evidence.map(v=>{
    const n=node("div",undefined,"record");
    identity(n,v.source,current.sources);
    n.append(node("span",v.source),node("span","→","arrow"),node("b",v.value));return n;
  }));
  if(!$("sources").children.length)$("sources").append(node("p",current.error?"Try rephrasing your question.":"No active report for this field."));
  $("sources").append(makeButton("Inspect question",()=>selectTurn(lines.length)));
  selectTurn(turn<0?lines.length-1:Math.min(turn,lines.length),true);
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
        question=askFor(row.name,j);turn=current.lines.length;
        $("ask").value=question;changeView("conversation");rerun();
      });
      b.setAttribute("aria-label","Ask about "+row.name+" · "+labels[j]+" · "+value);
      if(value==="Unknown")b.classList.add("unknown");
      const td=node("td");td.append(b);
      const prior=prev?.answers[j]||"Unknown";
      if(!matching(prior,value)){td.className="changed";td.append(node("small","1.5 · "+prior));}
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
function rerun(){
  try{
    notice();
    current=api.run(transcript,question);old=previous.run(transcript,question);
    records=current.error?api.run(transcript,"Where does Zoë live?"):current;
    oldRecords=old.error?previous.run(transcript,"Where does Zoë live?"):old;
    drawConversation();board();
    if(current.error)selectTurn(current.lines.length);
  }catch(e){notice("This input could not be evaluated. "+e.message);}
}
function choosePreset(id){
  preset=id;
  $("preset").value=id;
  const p=presets[id];
  transcript=p[1].join("\n");question=p[2];turn=-1;
  $("ask").value=question;$("message").value="";
  rerun();tip();
}
function tip(){
  const msg=view==="transplant"?"Try the same edit on the other 15 cells. Watch which name survives at 64 ticks.":
    view==="people"?"Select a name’s property to compare the two readers on a full question.":
    presets[preset]?.[3]||"Select a turn to check how each model interpreted your words.";
  set("tip",msg);
}
function openEditor(i){
  const draft=$("draft");
  show("editorNotice",false);draft.value=transcript;$("editor").showModal();draft.focus();
  if(i!==undefined){
    const lines=transcript.split("\n");
    const start=lines.slice(0,i).reduce((s,v)=>s+v.length+1,0);
    draft.setSelectionRange(start,start+lines[i].length);
  }
}
function updateText(lines){
  preset="custom";$("preset").value=preset;
  transcript=lines.join("\n");turn=-1;rerun();tip();
}
$("preset").onchange=e=>choosePreset(e.target.value);
click("editAll",()=>openEditor());
click("parse",()=>inspect());
submit("editorForm",()=>{
  const lines=$("draft").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length||lines.length>96){
    set("editorNotice","Use between one and 96 lines.");show("editorNotice",true);return;
  }
  $("editor").close();updateText(lines);
});
submit("addForm",()=>{
  const line=$("message").value.trim();
  if(!line||current.lines.length>=96)return;
  $("message").value="";updateText([...transcript.split("\n"),line]);
});
submit("askForm",()=>{
  const q=$("ask").value.trim();
  if(!q)return;
  question=q;turn=current.lines.length;rerun();
});

// All probabilities come from the local trained readers, with one independent
// branch per wait. Redrawing the cursor never edits either model’s input.
const allCells=Array.from({length:16},(_,i)=>i);
const masks={input:[0],reader:[15],all:allCells,inverse:allCells.slice(1),none:[]};
const scenarios={
  both:"Both sources report Maya. Replace Maya with Bill in both memory banks, then let the grid share the edit.",
  A:"Both sources start with Maya. Change only A’s memory to Bill. B still holds Maya.",
  B:"Both sources start with Maya. Change only B’s memory to Bill. A still holds Maya.",
  real:"A reports Bill and B reports Maya through ordinary conversation. The sources really do disagree.",
  correction:"After both sources name Maya, A reports Bill and B follows with Bill. The two reports now agree.",
  clone:"Copy the two mixtures from the reader at tick 28 into every cell. The same evidence now stays still.",
  missing:"After agreeing on Maya, both sources withdraw their reports. No claim remains for this question."
};
const editing=()=>["both","A","B"].includes($("mode").value);
const chosenWait=()=>Number($("wait").value);
const seed=()=>Number($("seed").value);
const getOpts=()=>({mode:$("mode").value,seed:seed(),mask:mask.slice(),strength:Number($("strength").value),rate:Number($("rate").value)});
const cache=new Map();
function series(opts){
  const key=JSON.stringify(opts);
  if(!cache.has(key)){
    const data=window.Transition16.run(opts);
    if(data.length!==65)throw Error("Incomplete wait range.");
    if(cache.size>35)cache.delete(cache.keys().next().value);
    cache.set(key,data);
  }
  return cache.get(key);
}
const svg=(tag,attrs)=>{
  const item=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [key,value] of Object.entries(attrs))item.setAttribute(key,value);
  return item;
};
function chart(data,lag,jump){
  const outer=node("div",undefined,"chart");
  const y=node("div",undefined,"yaxis"),x=node("div",undefined,"xaxis");
  for(const v of ["100","50","0%"])y.append(node("span",v));
  for(const v of [0,16,32,48,64])x.append(node("span",v));
  const s=svg("svg",{class:"figure",viewBox:"0 0 640 100",preserveAspectRatio:"none","aria-hidden":"true"});
  for(const y of [0,50,100])s.append(svg("line",{x1:0,y1:y,x2:640,y2:y,stroke:"#dfe4ee"}));
  const lines=[["#b65c08",v=>v.conflict],["#00715f",v=>v.evidenceProb[1]],["#214cd9",v=>v.settling]];
  for(const [i,[stroke,get]] of lines.entries()){
    const points=data.map((v,j)=>(j?"L":"M")+(10*j)+" "+((1-get(v))*100).toFixed(3)).join(" ");
    s.append(svg("path",{d:points,stroke,"stroke-dasharray":i===2?"5 3":"none"}));
  }
  s.append(svg("line",{class:"cursor",x1:lag*10,x2:lag*10,y1:0,y2:100,stroke:"#232c47","stroke-width":1.5}));
  outer.append(y,s,x);
  s.onclick=e=>{
    const bounds=s.getBoundingClientRect();
    jump(Math.min(64,Math.max(0,Math.round((e.clientX-bounds.left)*64/bounds.width))));
  };
  return outer;
}
function seedDetails(){
  if(!frames)return;
  const lag=chosenWait(),items=[node("p","The vertical marker shows the selected wait. Select a seed or any point on a curve to inspect that run."),document.querySelector(".key").cloneNode(true)];
  for(let i=1;i<=5;i++){
    const data=series({...getOpts(),seed:i}),f=data[lag],peak=Math.max(...data.map(d=>d.conflict));
    const row=node("div",undefined,"smallChart"),choice=node("div");
    const jump=n=>{$("detail").close();$("seed").value=String(i);$("wait").value=String(n);runExperiment();};
    choice.append(makeButton("Seed "+i,()=>jump(lag)),node("small","Peak "+pct(peak,1)));
    row.append(choice,chart(data,lag,jump));
    const old=f.answer+" ("+pct(f.confidence)+")";
    items.push(row,node("p","At "+lag+" · "+old+" → "+f.evidence+" · "+(f.unsettled?"Unsettled":"Settled")));
  }
  dialog("Compare all five seeds",items,true);
}
function experimentDetails(){
  const f=frames[chosenWait()];
  const old=[["Maya",f.maya],["Bill",f.bill],["Conflict",f.conflict],["Unknown",f.unknown]];
  old.push(["Other names & colours",Math.max(0,1-old.reduce((s,v)=>s+v[1],0))]);
  const improved=["Confirmed","Conflict","Unknown"].map((label,i)=>[label,f.evidenceProb[i]]);
  const panel=entries=>scoreList(entries.map(([value,prob])=>({value,prob})));
  dialog("Reader scores",[
    node("p","Seed "+seed()+" · Wait "+f.wait+" · Read tick "+f.tick),
    node("h3","Frozen 1.4 answer"),panel(old),
    node("h3","New evidence estimate"),panel(improved),
    node("h3","Predicted movement"),panel([["Unsettled",f.settling],["Settled",1-f.settling]]),
    node("p","Confirmed means the two sources appear to agree. A mixed projection need not identify a single name. The other score estimates whether the reader’s memory will continue to change."),
    node("h3","Evidence at the input corner"),
    node("p",inputEvidence()),
    node("h3","Remaining fields"),node("p",f.bystanders+" of 63 other answers preserved on this branch.")]);
}
function inputEvidence(){
  if($("mode").value==="missing")return "Neither source has an active report.";
  const [a,b]=[frames[0].gridA[0],frames[0].gridB[0]];
  const state=x=>x===1?"Bill":x===0?"Maya":pct(1-x,3)+" Maya and "+pct(x,3)+" Bill";
  return "Source A holds "+state(a)+". Source B holds "+state(b)+". "+
    (Math.abs(a-b)<1e-8?"The input banks agree.":"The input banks differ.")+
    (editing()?" Only the input’s local projection is shown here. The rest of the grid can be different.":"");
}
function setMask(next,remember=true){
  if(remember)lastMask=mask.slice();
  mask=[...next].sort((a,b)=>a-b);
  const preset=Object.entries(masks).find(([key,list])=>list.join(",")===mask.join(","));
  $("mask").value=preset?preset[0]:"custom";
  $("undo").disabled=!lastMask;
}
function toggle(i){
  if(!editing())return;
  setMask(mask.includes(i)?mask.filter(k=>k!==i):mask.concat(i));
  runExperiment();
}
function makeGrid(bank){
  $("grid"+bank).replaceChildren(...allCells.map(i=>makeButton("",()=>toggle(i),"cell")));
}
function drawGrid(bank,values){
  const edited=editing()&&["both",bank].includes($("mode").value);
  [...$("grid"+bank).children].forEach((cell,i)=>{
    const v=values[i],label=i===0?"input":i===15?"reader":"cell "+(i+1);
    const selected=edited&&mask.includes(i),amount=pct(v,2);
    const col=[226,239,244].map((base,j)=>Math.round(base+v*([4,108,96][j]-base)));
    cell.style.backgroundColor="rgb("+col.join(",")+")";
    cell.style.color=v>.6?"white":"#102339";
    cell.textContent=Math.round(v*100);
    cell.disabled=!edited;
    cell.setAttribute("aria-pressed",String(selected));
    cell.title="Source "+bank+" · "+label+" · Bill "+amount+(selected?" · Edited":"");
    cell.setAttribute("aria-label",cell.title);
  });
}
function projection(name,raw){
  const p=node("div",undefined,"projection");
  const m=node("div",undefined,"projectBar"),one=node("b"),two=node("i");
  one.style.width=pct(raw[0],6);two.style.width=pct(raw[1],6);
  m.append(one,two);
  p.append(node("strong",name),node("span","Maya "+pct(raw[0]),"mono"),m,node("span","Bill "+pct(raw[1]),"mono"));
  p.title="Maya "+pct(raw[0],6)+" · Bill "+pct(raw[1],6);return p;
}
function renderFrame(){
  if(!frames)return;
  const w=chosenWait(),f=frames[w];
  set("clock","Wait "+w+(w===1?" tick":" ticks"));
  set("readClock","Wait "+w+" + 7 query ticks → read at tick "+f.tick+" · Seed "+seed());
  set("gridClock","Tick "+w);
  $("prev").disabled=w===0;$("next").disabled=w===64;
  for(const b of document.querySelectorAll("[data-lag]"))b.setAttribute("aria-pressed",String(Number(b.dataset.lag)===w));
  drawGrid("A",f.gridA);drawGrid("B",f.gridB);
  const left=card("Frozen 1.4"),right=card("New reader",true);
  left.append(answerNode(f.answer),node("p",pct(f.confidence,2)+" answer score"));
  const prediction=f.unsettled?"Unsettled":f.evidence;
  const chance=f.settling>.999?">99.9%":f.settling<.001?"<0.1%":pct(f.settling);
  right.append(answerNode(prediction),node("p",f.unsettled?f.evidence+" · "+chance+" changing":chance+" changing"));
  $("judgement").replaceChildren(left,right);
  $("mass").replaceChildren(projection("A",f.bankA),projection("B",f.bankB));
  const cursor=$("plot").querySelector(".cursor");
  cursor.setAttribute("x1",w*10);cursor.setAttribute("x2",w*10);
  $("plot").setAttribute("aria-label","At wait "+w+", frozen Conflict "+pct(f.conflict)+", new Conflict "+pct(f.evidenceProb[1])+", unsettled "+pct(f.settling)+".");
  const agree=f.bankA.every((v,i)=>Math.abs(v-f.bankB[i])<.00001);
  let message;
  if(editing()&&Number($("rate").value)===0)message="At zero mixing no edit can spread. The new reader never saw this rate during training.";
  else if($("mode").value==="clone")message="The banks agree on a stable mixture. Neither name has a unique claim.";
  else if(agree&&f.answer==="Conflict")message="The banks match, yet the frozen reader calls their mixture a conflict.";
  else if(agree&&f.evidence==="Unknown")message="Neither bank has a clear report.";
  else if(f.unsettled)message="The reader expects the stored evidence to keep changing.";
  else if(!agree&&f.evidence==="Conflict")message="The banks differ and the new reader detects disagreement.";
  else message="The new reader predicts stable evidence.";
  set("explanation",message+" "+f.bystanders+"/63 other answers preserved.");
  if(w===64)stop();
  else if(timer===null)set("play","Play");
}
function runExperiment(){
  stop();
  try{
    notice();
    const opts=getOpts();
    const enabled=editing();
    set("scenarioText",scenarios[opts.mode]);
    show("options",enabled);show("maskInfo",enabled);
    $("rate").closest("label").hidden=!enabled;
    set("alpha",pct(opts.strength,0));
    set("selected",mask.length+" of 16 selected");
    set("gridHint","Each number is Bill’s share in that cell, in percent."+(enabled?" Tap a cell to change the outlined mask.":""));
    frames=series(opts);
    $("plot").replaceChildren(chart(frames,chosenWait(),jump));
    renderFrame();
  }catch(e){
    frames=null;
    notice("The transplant run is unavailable. "+e.message);
    show("timelines",false);
  }
  show("timelines",!!frames);
}
function stop(){
  if(timer!==null)clearInterval(timer);
  timer=null;set("play",chosenWait()===64?"Replay":"Play");
}
function jump(n){
  stop();$("wait").value=String(n);renderFrame();
}
function play(){
  if(timer!==null){stop();return;}
  if(chosenWait()===64)jump(0);
  set("play","Pause");
  timer=setInterval(()=>{$("wait").value=String(chosenWait()+1);renderFrame();},matchMedia("(prefers-reduced-motion: reduce)").matches?440:160);
}
function reset(){
  $("mode").value="both";$("strength").value="1";$("seed").value="1";
  $("rate").value="0.2";$("wait").value="21";
  lastMask=null;setMask([0],false);runExperiment();
}
function changeView(next){
  stop();view=next;notice();
  const transplant=next==="transplant";
  show("scenario",transplant);show("pick",!transplant);
  for(const b of document.querySelectorAll("[data-view]")){
    const active=next===b.dataset.view;
    b.setAttribute("aria-pressed",String(active));show(b.dataset.view,active);
  }
  set("subtitle",transplant?"Can the reader tell disagreement from an update still spreading?":"Can the grid follow a correction when the speaker leaves out the name?");
  if(transplant)runExperiment();
  else if(next==="conversation")selectTurn(turn,true);
  tip();
}
for(const b of document.querySelectorAll("[data-view]"))b.onclick=()=>changeView(b.dataset.view);
for(const b of document.querySelectorAll("[data-lag]"))b.onclick=()=>jump(Number(b.dataset.lag));
for(const id of ["mode","seed","rate"])$(id).onchange=runExperiment;
$("mask").onchange=()=>{setMask(masks[$("mask").value]);runExperiment();};
$("strength").oninput=runExperiment;
$("wait").oninput=()=>jump(chosenWait());
click("prev",()=>jump(chosenWait()-1));click("next",()=>jump(chosenWait()+1));click("play",play);
click("invert",()=>{setMask(allCells.filter(i=>!mask.includes(i)));runExperiment();});
click("undo",()=>{if(lastMask){const saved=lastMask;lastMask=null;setMask(saved,false);runExperiment();}});
click("reset",reset);click("seeds",seedDetails);click("allScores",experimentDetails);
for(const bank of ["A","B"])makeGrid(bank);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
click("help",()=>{
  const paragraphs=view==="transplant"?[
    ["One field in a 4 × 4 grid","The frozen Recall 1.4 model stores separate claims from A and B. This experiment starts with two 64-field histories. In one, both sources say Will trusts Maya. In the other they both report Bill."],
    ["An engineered transplant","An edit takes the donor’s evidence for this field and blends it into the selected cells and banks. The input is at the upper left, the reader at the lower right. Every quiet tick mixes a fraction of each cell’s memory with its upstream neighbours. The input retains its own memory."],
    ["Two different clocks","The maps show Bill’s component before a new question. The horizontal bars show the evidence at the reader seven ticks later. Every point in the chart comes from a separate query on a copy. The slider is the number of quiet ticks before that question."],
    ["Two different judgments","The frozen model chooses a name, Conflict or Unknown. The new reader estimates Confirmed, Conflict or Unknown separately from the chance of continued change. Confirmed means the sources appear to agree, even when neither name is clearly favoured. The large headline shows Unsettled when predicted change reaches 50%. A conflict can also be unsettled."],
    ["Try the controls","Compare the first experiment with genuine disagreement, an ordinary correction and the stable mixed copy. The stable copy contains an equal pair of mixed reports throughout the grid, with no single correct name. These controls use the settled evidence directly. The new reader can make mistakes on partial edits and does not know the mixing rate."]
  ]:[
    ["One line per turn","Use short English sentences about a colour, home, job, or whom a person trusts, helps or follows. Use red, blue, green or gold for colour. Use Sydney, Perth, Hobart or Darwin for home. Jobs can be baker, nurse, pilot or teacher."],
    ["Who is speaking?","Put a speaker’s name before a colon. First person refers to the speaker. A pronoun can use the most recent subject. A short correction can pick up the previous field from the same speaker. These cues can be wrong when several people are in play."],
    ["Two live models","Recall 1.5 and 1.6 each read the transcript and the same question locally. Selecting a turn reveals each interpretation. Asking again replays the edited transcript. Answer scores can be high even when a sentence was skipped or misunderstood."],
    ["Separate reports","A new claim updates only one speaker’s field. A retraction removes that speaker’s claim. A disagreement produces Conflict. No active report means Unknown. There are 16 slots for people and eight for speakers."],
    ["A separate experiment","In Transplants, edit an older frozen network to see how the evidence moves through its grid. Changing the transplant has no effect on your conversation."]
  ];
  dialog("How it works",paragraphs.flatMap(([h,p])=>[node("h3",h),node("p",p)]));
});
click("save",()=>{
  const output={version:"1.6",view,transcript,question,transplant:{...getOpts(),wait:chosenWait()}};
  const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:"application/json"}));
  const a=node("a");a.href=url;a.download="Recall-NCA-1.6.json";document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
});
show("loading",false);show("lab",true);
setMask([0],false);choosePreset("correction");
})();
