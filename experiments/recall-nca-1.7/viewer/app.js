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
const api=window.Recall17,previous=window.Recall16;
if(!api||!previous){set("loading","The language models are unavailable. Open the complete offline lab.");return;}
const relation=api.relations,labels=["Colour","Location","Job","Trusts","Helps","Follows"];
const askFor=(name,i)=>["What colour does "+name+" like?","Where does "+name+" live?","What does "+name+" do for work?","Who does "+name+" trust?","Who does "+name+" help?","Who does "+name+" follow?"][i];
const presets={
  direction:["Who follows whom?",["Jin: Davi lives in Perth.","Ana: Maël helps Céline.","Ken: Davi is the one Maël follows.","Jin: Céline likes green.","Ana: Maël works as a pilot."],"Who does Maël follow?","Try all three questions. Asking who follows Davi is different from asking who Davi follows.",2],
  replies:["One-word replies",["Ken: Where does Rosa live?","Maya: Perth.","Ken: What about Luna?","Maya: Sydney."],"Where does Rosa live?","Click “Sydney.” Then use the suggested question to check what the model remembers about Luna.",1],
  chatter:["Catching up",["Noor: Hey everyone! Quick update, Eira lives in Perth and works as a nurse.","Téo: Oh, nice!","Jin: By the way, Saša is the one Eira trusts.","Noor: Actually, make that a teacher.","Jin: Maybe Eira trusts Lúcia."],"What does Eira do for work?","Ask “Who does Eira trust?” to see whether a tentative remark changes Jin’s earlier report.",3],
  passive:["A helping hand",["Noor: Lúcia is helped by Dev.","Ana: Lúcia helps Yuki.","Jin: Yuki trusts Dev."],"Who does Dev help?","Ask “Who does Lúcia help?” to trace the next link.",0],
  clauses:["Two facts in one turn",["Noor: Inez likes gold.","Jin: Rafael trusts Inez.","Maya: Inez lives in Perth and works as a nurse."],"Where does Inez live?","Ask “What does Inez do for work?” to check the second clause."],
  incoming:["Several followers",["Noor: Dev follows Yuki.","Ana: Yuki is the one Hye follows.","Jin: Yuki follows Émile."],"Who follows Yuki?","Try “Who does Yuki follow?” and compare the direction.",1],
  correction:["Changing a detail",["Noor: Zoë lives in Perth.","Jin: Luca likes green.","Ana: Zoë works as a pilot.","Jin: Luca helps Émile.","Noor: Actually, make that Hobart."],"Where does Zoë live?","Ask “What does Zoë do for work?” to see if her job survives a change of address."],
  dispute:["Three accounts",["Noor: Tai lives in Sydney.","Jin: Tai lives in Sydney.","Ana: Tai lives in Hobart."],"Where does Tai live?","Add “Ana: I take that back.” to resolve the disagreement."],
  unsafe:["Conditional claims",["Jin: Kai trusts Asha.","Noor: Kai likes gold.","Ana: If Kai trusts Asha, Kai follows Dev."],"Who does Kai follow?","Remove the condition in Edit text. See which reports make it into memory."]
};
for(const [k,p] of Object.entries(presets))$("preset").add(new Option(p[0],k));
const custom=new Option("Custom transcript","custom");custom.disabled=true;custom.hidden=true;$("preset").add(custom);
let view="conversation",preset="direction",transcript="",question="",turn=-1;
let current=null,old=null,records=null,oldRecords=null;
function notice(message=""){set("alert",message);show("alert",!!message)}
function dialog(title,items,wide=false){
  window.poolLab?.stop();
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
const linesFor=i=>current.lines.filter((v,j)=>(v.turn??j)===i);
const field=v=>labels[relation.indexOf(v.relation)]||"";
const actor=v=>[v.person,({lives:"lives in",works:"works as a"})[v.relation]||v.relation,v.value].filter(Boolean).join(" ");
function explain(v){
  if(!v||v.error)return "Skipped";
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
function inspect(i){
  const items=[],words=texts();
  const indices=i===undefined?[...words.keys(),words.length]:[i];
  for(const j of indices){
    const q=j===words.length;
    items.push(node("h3",(q?"Question":"Turn "+(j+1))+" · "+(q?question:words[j])));
    const pair=node("div",undefined,"pair");
    for(const [data,version,lines] of [[old,"1.6",[old.lines[j]]],[current,"1.7",linesFor(j)]]){
      const n=card("Recall "+version,data===current);
      for(const v of (q?[data.question]:lines.length?lines:[null])){
        const r=relation.indexOf(v?.relation);
        const reading=q&&r>=3&&v?.act==="ask"?
          (v.inverse?"Who "+v.relation+" "+v.person+"?":askFor(v.person,r)):why(v);
        n.append(node("strong",q&&data.error?"Skipped":explain(v)),node("p",q&&data.error?data.error:reading));
      }
      pair.append(n);
    }
    items.push(pair);
    if(q&&current.question?.inverse&&!old.error&&!current.error&&relation.indexOf(old.question?.relation)>=3&&!old.question?.inverse&&matching(old.answer,current.answer))
      items.push(node("p","The answers match, but each version looked in a different direction. Check the original report in All readings."));
  }
  if(i!==undefined&&i<words.length)items.push(makeButton("Edit this turn",()=>{$("detail").close();openEditor(i);}));
  dialog("Compare readings",items,true);
}
function prediction(data,version,focus){
  const n=card("Recall "+version,focus);
  const inverse=data.question?.inverse;
  n.append(answerNode(data.error?"Skipped":data.answer));
  if(data.error)n.append(node("p",data.error));
  else{
    const row=node("div",undefined,"titleline");
    const s=data.scores.find(v=>v.value===data.answer);
    row.append(node("span",inverse?"Incoming":s?pct(s.prob):"","mono"));
    if(data.scores.length)row.append(makeButton("All scores",()=>{
      dialog("Recall "+version+" scores",[node("p",question),node("p",inverse?
        "Each score measures support for the target in a different person’s outgoing field. Several people can match.":
        "The 30 output scores come from the grid reader. A high score can still follow a misunderstanding."),scoreList(data.scores)]);
    }));
    n.append(row);
  }
  return n;
}
function displayRoles(v){
  const track=node("div",undefined,"direction");
  track.append(node("b",v.person,"from"),node("span",v.relation,"verb"),node("b",v.value,"to"));
  $("reason").append(track);
}
function linksFor(lines){
  const qs=new Set();
  for(const v of lines){
    if(v.error||v.act!=="report")continue;
    const r=relation.indexOf(v.relation);
    qs.add(askFor(v.person,r));
    if(r>=3){
      qs.add("Who "+v.relation+" "+v.value+"?");
      qs.add(askFor(v.value,r));
    }
  }
  if(!qs.size)return;
  const group=node("div",undefined,"queries");
  for(const q of qs){
    const btn=makeButton(q,()=>{
      ask(q);
      const replacement=[...$("reason").querySelectorAll("button")].find(n=>n.textContent===q);
      replacement?.focus({preventScroll:true});
    },"");
    btn.setAttribute("aria-pressed",String(matching(question,q)));
    group.append(btn);
  }
  $("reason").append(group);
}
function selectTurn(i,scroll=false){
  turn=i;
  const lines=linesFor(i);
  [...$("turns").children].forEach((li,j)=>li.firstElementChild.setAttribute("aria-pressed",String(i===j)));
  set("contextTitle","Turn "+(i+1)+" in 1.7"+(lines.length>1?" · "+lines.length+" readings":""));
  $("reason").replaceChildren();
  for(const v of lines){
    if(!v.error&&v.act==="report"&&relation.indexOf(v.relation)>=3)displayRoles(v);
    else $("reason").append(node("strong",explain(v)));
    if(v.error||v.reason||v.direction==="second"||v.act!=="report")
      $("reason").append(node("p",why(v)));
  }
  if(!lines.length)$("reason").append(node("p","No sentence to interpret."));
  const earlier=old.lines[i];
  if(lines.length===1&&lines[0].direction==="second"&&!lines[0].error&&earlier?.act==="report"&&!earlier.error&&actor(earlier)!==actor(lines[0])){
    $("reason").lastChild.textContent="Recall 1.6 read this as “"+actor(earlier)+"”.";
  }
  linksFor(lines);
  click("inspect",()=>inspect(i));
  const n=$("turns").children[i];
  if(scroll&&n){
    const top=n.getBoundingClientRect().top-$("turns").getBoundingClientRect().top;
    if(top<0)$("turns").scrollTop+=top;
    else if(top+n.offsetHeight>$("turns").clientHeight)$("turns").scrollTop+=top+n.offsetHeight-$("turns").clientHeight;
  }
}
function drawConversation(){
  const words=texts();
  let errors=0;
  const top=$("turns").scrollTop;
  $("turns").replaceChildren(...words.map((text,i)=>{
    const lines=linesFor(i),v=lines[0];
    const li=node("li"),b=makeButton(undefined,()=>selectTurn(i),"turn");
    const name=(/^([^:]{1,32}):/.exec(text)||[])[1]||v?.source||"";
    const body=node("span",undefined,"words");
    identity(b,name,records.sources);
    if(name&&text.startsWith(name+":"))body.append(node("b",name)," ",text.slice(name.length+1).trim());
    else body.textContent=text;
    b.append(body);
    const skipped=lines.filter(x=>x.error).length;
    errors+=lines.length?skipped:1;
    const badge=!lines.length?"Skipped":skipped?(skipped===lines.length?"Skipped":"Partial"):lines.length>1?lines.length+" clauses":
      v?.act==="withdraw"?"Withdrawn":v?.correction?"Correction":v?.direction==="second"?"Target first":v?.act==="aside"?"Aside":v?.act==="ask"?"Question":"";
    if(badge)b.append(node("small",badge,skipped?"":"changed"));
    b.title="Inspect turn "+(i+1);li.append(b);return li;
  }));
  $("turns").scrollTop=top;
  set("lineInfo",words.length+" turn"+(words.length===1?"":"s")+" · "+(errors?errors+" skipped":records.sources.length+" speakers"));
  $("message").disabled=$("add").disabled=words.length>=96;
  $("message").placeholder=words.length>=96?"96 turns reached":"Jin: I take that back.";
  $("answers").replaceChildren(prediction(old,"1.6",false),prediction(current,"1.7",true));
  const q=current.question;
  $("sources").replaceChildren(node("h3","1.7 reports"));
  if(q?.inverse&&!current.error)$("sources").append(node("p","Checked outgoing reports for matches to "+q.person+"."));
  else if(!current.evidence.length)$("sources").append(node("p",current.error?"Try rephrasing the question.":"No report for this field."));
  for(const v of current.evidence){
    const n=node("div",undefined,"record");
    identity(n,v.source,current.sources);
    n.append(node("span",v.source),node("span","→","arrow"),node("b",v.value));$("sources").append(n);
  }
  $("sources").append(makeButton("Inspect question",()=>inspect(words.length)));
  selectTurn(turn<0?words.length-1:Math.min(turn,words.length-1),true);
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
        question=askFor(row.name,j);
        $("ask").value=question;changeView("conversation");rerun();
      });
      b.setAttribute("aria-label","Ask about "+row.name+" · "+labels[j]+" · "+value);
      if(value==="Unknown")b.classList.add("unknown");
      const td=node("td");td.append(b);
      const prior=prev?.answers[j]||"Unknown";
      if(!matching(prior,value)){td.className="changed";td.append(node("small","1.6 · "+prior));}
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
    records=(current.error||current.question?.inverse)?api.run(transcript,"Where does Zoë live?"):current;
    oldRecords=old.error?previous.run(transcript,"Where does Zoë live?"):old;
    drawConversation();board();

  }catch(e){notice("This input could not be evaluated. "+e.message);}
}
function choosePreset(id){
  preset=id;
  $("preset").value=id;
  const p=presets[id];
  transcript=p[1].join("\n");question=p[2];turn=p[4]??-1;$("turns").scrollTop=0;
  $("ask").value=question;$("message").value="";
  rerun();tip();
}
function tip(){
  set("tip",view==="pooling"?"Try “Weaken one side” at wait 12. The same pooled scores can hide a different history.":
    view==="people"?"Select any answer to ask the same question in both versions.":
    presets[preset]?.[3]||"Choose a turn to see how the readers handled it. Check the question separately.");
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
let lastPreset="direction";
function updateText(lines){
  preset="custom";$("preset").value=preset;transcript=lines.join("\n");turn=-1;
  rerun();tip();
}
function ask(q){
  question=q;$("ask").value=q;rerun();
}
function changeView(id){
  view=id;
  window.poolLab?.stop();
  for(const b of document.querySelectorAll("nav button")){
    const selected=b.dataset.view===id;
    b.setAttribute("aria-pressed",String(selected));show(b.dataset.view,selected);
  }
  const pool=id==="pooling";
  show("pick",!pool);show("scenario",pool);
  set("subtitle",pool?"Can the reader tell disagreement from a change in memory?":
    id==="people"?"Which facts survive a correction or disagreement?":"Who follows whom when the names come in reverse order?");
  notice();tip();
  if(pool){
    if(window.poolLab)window.poolLab.draw();
    else notice("Reader module unavailable. Open the complete offline lab.");
  }
}
for(const b of document.querySelectorAll("nav button"))b.onclick=()=>changeView(b.dataset.view);
$("preset").onchange=e=>choosePreset(lastPreset=e.target.value);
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
  if(q)ask(q);
});
click("save",()=>{
  const setup={version:"1.7",view,...(view==="pooling"?{readers:window.poolLab.get()}:{transcript,question,turn})};
  const link=node("a");
  const url=URL.createObjectURL(new Blob([JSON.stringify(setup,null,2)],{type:"application/json"}));
  link.href=url;link.download="recall-1.7-"+view+".json";
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
});
click("help",()=>dialog("How it works",[
  node("h3","Conversation"),
  node("p","Select a turn to see who did what. The arrow points from the person doing the action to its recipient. Click a suggested question or ask your own. Each version starts fresh with the same text and answers locally."),
  node("p","Try a question followed by a short answer, corrections, withdrawals or joined statements. The language model and rules convert text to events for a 4 × 4 memory grid. The question reads its far corner. Incoming questions check outgoing fields across people."),
  node("h3","What fits in memory"),
  node("p","Up to 16 people and 8 speakers. Each speaker can report one value per person and field. The six fields cover colour, location, job, trust, help and following. Values for the first three are "+api.values.slice(0,3).map(v=>v.join(", ")).join(" · ")+"."),
  node("p","Unknown means no clear answer. Conflict means competing evidence. Skipped means a turn or question was rejected. Check All readings for mistakes. This small model can still misunderstand natural language."),
  node("h3","Readers"),
  node("p","This independent experiment starts with controlled reports about Will. Compare three ways to combine speaker evidence before the same trained output layer. The conversation uses sum and clip. Changing readers here leaves your text alone."),
  node("p","Choose cells on the grid, then step through silent ticks. Each point branches from the original edit and spends seven extra ticks asking the question. Cells show the mean evidence across speakers. The table shows the separate rows at the bottom right."),
  node("p","Export setup saves the active experiment as JSON locally. It includes your transcript when using the conversation or people view.")
]));
window.labUI={$,node,show,set,click,makeButton,dialog,pct,bar,notice};
choosePreset("direction");
show("lab",true);show("loading",false);
})();
