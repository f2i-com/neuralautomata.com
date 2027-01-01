(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n=document.createElement(tag);
    if (text!==undefined) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  };
  const on=(id,event,f)=>$(id).addEventListener(event,f);
  const click=(id,f)=>on(id,"click",f);
  const submit=(id,f)=>on(id,"submit",e=>{e.preventDefault(); f()});
  const set=(id,v)=>$(id).textContent=v;
  const show=(id,yes)=>$(id).hidden=!yes;
  const slots=Array.from({length:16},(_,i)=>i);
  const labels=["Colour","Location","Job","Trusts","Helps","Follows"];
  const askAbout=(p,r)=>["What colour does "+p+" like?", "Where does "+p+" live?",
    "What does "+p+" do for work?", "Who does "+p+" trust?", "Who does "+p+" help?", "Who does "+p+" follow?"][r];
  const dispute=["Noor: Zoë likes red.","Jin: Zoë lives in Perth.","Ana: Zoë works as a pilot.",
    "Noor: Zoë trusts Émile.","Jin: Zoë trusts Émile.","Ana: Zoë trusts Søren."];
  const names="Will Bill Zoë Émile Akira Lía Aïcha Niamh Jean-Luc Ada Renée Søren Xia Óscar Łucja O’Neil".split(" ");
  const colors=["red","blue","green","gold"];
  const full=names.map((n,i)=>"Noor: "+n+" likes "+colors[i%4]+".");
  const cases={
    dispute:[dispute,askAbout("Zoë",3)],
    resolve:[[...dispute, "Ana: I retract my claim about who Zoë trusts."],askAbout("Zoë",3)],
    single:[["Noor: Zoë likes red.","Jin: She lives in Perth.","Ana: She works as a pilot."],"Where does she live?"],
    eight:[["Noor: Zoë lives in Perth.","Jin says Zoë moved to Perth.","Ana: Zoë is based in Perth.",
      "Priya: Zoë lives in Perth.","Elif: Zoë now lives in Perth.","José: Zoë calls Perth home.",
      "Fatima: Zoë lives in Perth.","Yuri: Zoë is living in Darwin.","Pia: Zoë lives in Hobart."],askAbout("Zoë",1)],
    fresh:[["Émile: I live in Sydney.","Priya: Aïcha lives in Perth.","Noor: Jean-Luc helps Émile.",
      "Jin says Aïcha trusts Émile.","Ana: Maybe Aïcha lives in Darwin.","Émile: I trust Aïcha."],askAbout("Aïcha",1)],
    fields:[["Noor: Will likes red.","Noor: Will lives in Perth.","Jin: Will works as a pilot.",
      "Ana: Bill likes blue.","Jin: Bill lives in Hobart.","Noor: Actually, Will likes green."],askAbout("Will",0)],
    sixteen:[full,askAbout("Will",0)],
    full:[[...full,"Noor: Mira likes gold."],askAbout("Mira",0)]
  };
  const api=window.Recall15;
  if (!api) {set("loading","Model unavailable. Open the complete lab with the engine included."); return;}
  const rel=api.relations;
  let transcript="",query="",run=null,example="dispute",page="conversation",activeCell=15,runEdit=null;
  let mask=[0],timer=null,editCell=15,reuse=null;
  const colorPairs=[["#1e50bd","#e0eaff"],["#007365","#d7f3ee"],["#863e9e","#f0e3fa"],["#92510b","#fae8c9"],
    ["#a43c65","#fae1ee"],["#54631c","#e7f2c7"],["#364ea0","#d8e4fd"],["#7c4936","#f6e5dd"]];
  function identity(node,name,index,showIndex=false) {
    const [fg,bg]=colorPairs[index<0?0:index%colorPairs.length];
    node.style.setProperty("--color",fg);
    node.style.setProperty("--tint",bg);
    const letter=showIndex?String(index+1):Array.from(name||"·")[0].toUpperCase();
    node.append(el("span",letter,"tag"));
  }
  const nfmt=n=>String(n+1).padStart(2,"0");
  const field=r=>labels[rel.indexOf(r)]||r;
  const fmt=p=>p>0&&p<.001?"<0.1%":(p*100).toFixed(1)+"%";
  const pos=i=>i===0?"Input":i===15?"Reader":"Cell "+(i+1);
  const read=(name,r)=>run.rows.find(x=>x.name===name)?.answers[r];
  const vals=(r)=>r<3?api.values[r]:run.people;
  const submitted=()=>transcript.split("\n").filter(Boolean);
  function notice(text="") {set("alert",text);show("alert",!!text)}
  function dialog(title,...children) {
    set("title",title);$("content").replaceChildren(...children);
    $("detail").showModal();$("detail").scrollTop=0;
  }
  function options(id,items,preferred,labels=items){
    $(id).replaceChildren(...items.map((v,i)=>new Option(labels[i],v)));
    if(items.includes(preferred))$(id).value=preferred;
  }
  function chooseCase(key) {
    stop(); example=key;
    transcript=cases[key][0].join("\n");query=cases[key][1];
    $("preset").value=key;$("ask").value=query;$("message").value="";
    activeCell=15;
    rerun();
    if(page==="edit")resetEdit();
  }
  function drawTranscript(){
    const errors=run.lines.filter(v=>v.error).length;
    $("turns").replaceChildren(...run.lines.map((line,i)=>{
      const li=el("li"),b=el("button",undefined,"turn"),words=el("span");
      const name=line.source||"";
      identity(b,name,run.sources.indexOf(name));
      const text=line.text||submitted()[i]||"";
      const hasName=name&&text.startsWith(name+":");
      if(hasName)words.append(el("b",name)," ",text.slice(name.length+1).trim());
      else words.textContent=text;
      b.append(words);
      if(line.error)b.append(el("small","Skipped"));
      b.title="Inspect turn "+(i+1);
      b.onclick=()=>parseDetail(i);li.append(b);return li;
    }));
    set("lineInfo",run.lines.length+" turn"+(run.lines.length===1?"":"s")+" · "+(errors?errors+" skipped":run.sources.length+" of 8 speakers"));
    $("add").disabled=run.lines.length>=96;
    $("message").placeholder=run.lines.length>=96?"96 turns reached":"Ana: Zoë trusts Émile.";
    $("message").disabled=$("add").disabled;
    $("turns").scrollTop=errors?$("turns").scrollHeight:0;
  }
  function parseDetail(index){
    const details=[];
    const all=[...run.lines,run.question];
    all.forEach((v,i)=>{
      if(index!==undefined&&index!==i)return;
      if(!v)return;
      const isQuestion=i===all.length-1;
      details.push(el("h3",(isQuestion?"Question":"Turn "+(i+1))+" · "+(v.text||(isQuestion?query:submitted()[i]))));
      if(v.error)details.push(el("p","Skipped. "+v.error));
      else details.push(el("p",[v.act,v.source,v.person,field(v.relation),v.value].filter(Boolean).join("  ·  ")));
    });
    if(index!==undefined){
      const b=el("button","Edit this line","link");
      b.onclick=()=>{$("detail").close();openEditor(index)};
      details.push(b);
    }
    dialog("How the text was read",...details);
  }
  function bar(item){
    const row=el("div",undefined,"prob"),meter=el("div",undefined,"meter"),fill=el("span"),n=el("output",fmt(item.prob));
    fill.style.width=Math.max(0,Math.min(100,item.prob*100))+"%";
    n.title=(item.prob*100).toFixed(6)+"%";
    meter.append(fill);row.append(el("b",item.value),meter,n);
    return row;
  }
  function showScores(d){
    const scores=Array.from(d.scores).sort((a,b)=>b.prob-a.prob);
    const top=scores.slice(0,3),other=scores.slice(3).reduce((s,i)=>s+i.prob,0);
    if(scores.length>3)top.push({value:"Others",prob:other});
    $("bars").replaceChildren(...top.map(bar));
    $("probabilities").onclick=()=>{
      const list=el("div");list.id="allBars";list.append(...scores.map(bar));
      dialog("Model scores",el("p",scores.length?"The model assigns these probabilities to the possible answers. Small values are rounded.":"The name was absent, so no classifier was evaluated."),list);
    };
  }
  function records(d) {
    $("sources").replaceChildren(...d.evidence.map(v=>{
      const box=el("div",undefined,"record");
      identity(box,v.source,d.sources.indexOf(v.source));
      box.append(el("span",v.source),el("span","→","arrow"),el("b",v.value));
      if(Number.isFinite(v.strength))box.title="Strength "+v.strength.toFixed(5);
      return box;
    }));
    const tip=d.answer==="Conflict"?"Active reports disagree. Even a single dissenting speaker can produce Conflict.":
      d.answer==="Unknown"?"No active report was found for this question.":
      d.evidence.length>1?"These speakers agree. A later report replaces only that speaker’s earlier answer.":
      "A single report can supply an answer. Try the same question after adding another opinion.";
    set("explain",tip);
  }
  function grid(id,data,focus,update,brush=false){
    const parent=$(id);
    if(!parent.childElementCount){
      for(const i of slots){
        const b=el("button",undefined,"cell");
        b.onclick=()=>update(i);
        parent.append(b);
      }
    }
    for(const i of slots){
      const button=parent.children[i],raw=data[i]||0,x=Math.max(0,Math.min(1,raw));
      const bg=brush?(x?"#174dec":"#edf1fa"):
        "rgb("+[232-229*x,247-130*x,243-140*x].map(Math.round).join(",")+")";
      button.style.background=bg;
      button.style.color=x>.54?"#fff":"#234156";
      button.title=pos(i)+(brush?(x?" selected":" unselected"):" · "+raw.toFixed(5));
      button.setAttribute("aria-label",button.title);
      button.setAttribute("aria-pressed",String(brush?!!x:focus===i));
      button.classList.toggle("current",!brush&&i===focus);
      button.textContent=brush?(x?"✓":String(i+1)):String(Math.round(100*x));
    }
  }
  function drawCells(i){
    activeCell=i;
    grid("cells",run.grid,i,drawCells);
    set("cellInfo",pos(i)+" · "+(100*run.grid[i]).toFixed(1)+"% evidence before asking. Select any cell to inspect it.");
  }
  function drawAnswer(){
    const ok=!run.error;
    show("response",ok);show("invalid",!ok);
    if(!ok){set("invalid",run.error);return}
    set("answer",run.answer);$("answer").dataset.answer=run.answer;
    set("field",run.question.person+" · "+field(run.question.relation));
    drawCells(activeCell);showScores(run);records(run);
  }
  function rerun(){
    notice();reuse=null;stop();
    try{
      run=api.run(transcript,query);
      // An invalid final question is separate from a valid transcript. A
      // disposable standard question lets visitors inspect the table anyway.
      if(run.error&&run.people.length&&!run.rows.length)
        run.rows=api.run(transcript,askAbout(run.people[0],0)).rows;
      drawTranscript();drawAnswer();
      const empty=!run.people.length;
      document.querySelector('[data-view="edit"]').disabled=empty;
      if(empty&&page==="edit")view("conversation");
      if(page==="people")drawPeople();
      drawTip();
    }catch(e){notice(e.message||String(e));show("response",false)}
  }
  function sendQuestion(q){
    query=q.trim();$("ask").value=query;
    view("conversation");rerun();
  }
  function updateText(input,scroll=false){
    const lines=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(!lines.length||lines.length>96||lines.some(s=>s.length>200))return false;
    transcript=lines.join("\n");example="custom";$("preset").value=example;
    rerun();
    if(scroll)$("turns").scrollTop=$("turns").scrollHeight;
    return true;
  }
  function openEditor(i){
    $("draft").value=transcript;$("draft").setCustomValidity("");
    $("editor").showModal();$("draft").focus();
    if(Number.isInteger(i)){
      const from=submitted().slice(0,i).reduce((s,t)=>s+t.length+1,0);
      $("draft").setSelectionRange(from,from+submitted()[i].length);
    }
  }
  function table(rows,base=null,target=null,allowAsk=false){
    const t=el("table"),head=el("thead"),body=el("tbody"),row=el("tr");
    for(const l of ["#","Person",...labels])row.append(el("th",l));
    head.append(row);
    rows.forEach(({name,answers},i)=>{
      const tr=el("tr");tr.append(el("td",nfmt(i),"mono"),el("td",name));
      const prev=base?.find(p=>p.name===name)?.answers;
      answers.forEach((a,r)=>{
        const td=el("td"),changed=prev&&prev[r]!==a;
        if(target&&target[0]===name&&target[1]===r)td.className="target";
        else if(changed)td.className="changed";
        if(changed)td.append(el("s",prev[r])," → ");
        if(allowAsk){
          const b=el("button",a,a==="Unknown"?"link unknown":"link");
          b.title=askAbout(name,r);b.onclick=()=>sendQuestion(b.title);td.append(b);
        }else td.append(el(changed?"b":"span",a));
        tr.append(td);
      });
      body.append(tr);
    });
    t.append(head,body);return t;
  }
  function drawPeople(){
    const d=reuse||run;
    set("counts",d.people.length+" / 16 people · "+d.sources.length+" / 8 speakers");
    $("facts").replaceChildren(...Array.from(table(d.rows,run.rows,null,!reuse).children));
    $("registry").replaceChildren(...d.sources.map((name,i)=>{
      const n=el("div",undefined,"record");identity(n,name,i,true);n.append(el("span",name));return n;
    }));
    show("slots",!!run.people.length);
    show("askHint",!reuse&&!!run.people.length);
    if(!reuse)options("evict",run.people);
    show("restore",!!reuse);
    set("reuseStatus",!run.people.length?"No people have slots yet. Add a report in Conversation.":reuse?
      "Preview only. "+$("reuse").value.trim()+" has taken "+$("evict").value+"’s slot. Check the new row and any changed facts above. Undo to ask about the original conversation.":
      "Use a temporary copy to check whether a new name inherits any old facts.");
  }
  function editSetup(){
    const r=rel.indexOf($("relation").value),p=$("person").value;
    return {question:askAbout(p,r),options:{mode:$("mode").value,cells:mask.slice(),source:$("speaker").value,
      value:$("value").value,strength:+$("strength").value,wait:+$("wait").value}};
  }
  function updateValues(){
    const r=rel.indexOf($("relation").value),p=$("person").value,all=vals(r);
    const pick=(r===0?"green":all[0]);
    options("value",all,pick!==read(p,r)?pick:all.find(v=>v!==pick));
  }
  function resetEdit(){
    stop();editCell=15;
    options("person",run.people,run.question?.person);
    options("relation",rel,run.question?.relation,labels);
    options("speaker",run.sources,run.evidence?.[0]?.source);
    $("mode").value="edit";$("mask").value="source";mask=[0];
    $("strength").value=1;$("wait").value=64;updateValues();
    // When one speaker dissents, start with an edit that tests agreement.
    // The model still computes the result for every wait and every mask.
    const reports=run.evidence||[];
    const one=reports.find(v=>reports.length>1&&reports.filter(x=>x.value===v.value).length===1);
    if(one){
      $("speaker").value=one.source;
      $("value").value=reports.find(x=>x.value!==one.value).value;
    }
    drawEdit();
  }
  function setMask(cells){
    stop();mask=cells.sort((a,b)=>a-b);
    $("mask").value=!mask.length?"none":mask.length===16?"all":mask.length===15&&!mask.includes(0)?"inverse":
      mask.length===1&&mask[0]===0?"source":mask.length===1&&mask[0]===15?"reader":"custom";
    drawEdit();
  }
  function readEditCell(i) {
    editCell=i;
    const data=$("mode").value==="edit"?runEdit.donorGrid:runEdit.grid;
    grid("trace",data,i,readEditCell);
    set("projection",pos(i)+" · "+(data[i]*100).toFixed(1)+"%");
  }
  function drawEdit(){
    notice();
    const {question,options:o}=editSetup(),isEdit=o.mode==="edit";
    show("donor",isEdit);set("power",Math.round(o.strength*100)+"%");
    set("investigation",question);set("selected",mask.length+" of 16 selected");
    set("metric",isEdit?"Donor strength":"Field evidence");
    set("operation",isEdit?"This engineered edit changes one report in the selected cells. Other speakers keep their own reports.":
      o.mode==="clamp"?"The selected cells lose all memories at each tick, including during the question.":"The selected cells lose all memories once. Information can still arrive from upstream.");
    grid("brush",slots.map(i=>Number(mask.includes(i))),null,i=>setMask(mask.includes(i)?mask.filter(v=>v!==i):[...mask,i]),true);
    try{
      const d=api.run(transcript,question,o);
      if(d.error)throw Error(d.error);
      runEdit=d;readEditCell(editCell);
      $("comparisons").replaceChildren(...[["Before",d.before],["Immediate",d.immediate],["After "+o.wait+" tick"+(o.wait===1?"":"s"),d.answer]].map(([k,v])=>{
        const box=el("div");box.append(el("span",k),el("b",v));return box;
      }));
      set("clock",o.wait+" / 64");
      $("prev").disabled=o.wait===0;$("next").disabled=o.wait===64;
      set("timing","Six quiet ticks before the edit. Each answer adds seven question ticks. Cell values are percentages before asking.");
      const others=d.changes.filter(v=>v.name!==$("person").value||v.relation!==$("relation").value);
      set("inspect","Inspect all facts · "+others.length+" other change"+(others.length===1?"":"s")+" →");
      show("inspect",true);
    }catch(e){
      stop();notice(e.message||String(e));runEdit=null;
      $("trace").replaceChildren();$("comparisons").replaceChildren();set("projection","Unavailable");
      set("clock","");set("timing","");show("inspect",false);
    }
  }
  function inspect(){
    if(!runEdit)return;
    const scroll=el("div",undefined,"scroll");scroll.tabIndex=0;
    scroll.append(table(runEdit.rows,run.rows,[$("person").value,rel.indexOf($("relation").value)]));
    $("detail").classList.add("wide");
    dialog("After the edit",el("p","The selected field is blue. A crossed-out answer marks a change from the original grid. Other changed fields are shaded amber."),scroll);
  }
  function stop(){clearInterval(timer);timer=null;set("play",+$("wait").value===64?"Replay":"Play")}
  function step(amount){
    $("wait").value=+$("wait").value+amount;
    drawEdit();
    if(+$("wait").value===64)stop();
  }
  function toggle(){
    if(timer!==null){stop();return}
    if(+$("wait").value===64){$("wait").value=0;drawEdit()}
    set("play","Pause");
    timer=setInterval(()=>step(1),matchMedia("(prefers-reduced-motion: reduce)").matches?320:145);
  }
  function drawTip(){
    set("tip",page==="edit"?"Try Input only and All except input. Compare the answer straight away and after 64 quiet ticks.":
      page==="people"?"Try One name too many to see what happens when the 16 person slots are full.":
      example==="dispute"?"Try adding “Ana: I retract my claim about who Zoë trusts.” Then ask the same question again.":
      example==="eight"?"The ninth speaker, Pia, has no free slot. Select the last line to see why the report was skipped.":
      example==="single"?"Add “Noor: Aïcha likes blue.” Then ask “Where does she live?” again. With two people, use a name instead.":
      example==="sixteen"?"Open Memory edits to change Will’s colour and inspect all 15 other people.":
      "Select a line to inspect the model’s interpretation. Use Edit text to change the conversation.");
  }
  function view(name){
    stop();notice();page=name;
    for(const button of document.querySelectorAll("[data-view]")){
      const chosen=button.dataset.view===page;
      button.setAttribute("aria-pressed",String(chosen));show(button.dataset.view,chosen);
    }
    if(name==="people"){reuse=null;drawPeople()}
    if(name==="edit")resetEdit();
    drawTip();
  }
  function help(){
    const hints=[
      ["What can I type?","Use one short sentence per line. Try “Jin: Zoë lives in Perth.”, “Ana: I am a nurse.” or “Noor says Zoë trusts Émile.” Use a single word for each name. The parser can misread unfamiliar phrasing. Select any line to see what it understood."],
      ["How is language handled?","A trained classifier identifies the kind of statement, the relationship and the words that fill each role. Names use a shared input token and receive separate slots as they appear. A rule handles pronouns such as she when there is exactly one person in memory."],
      ["What can I ask?","Try “Where does Zoë live?” or “Who does Zoë trust?” The grid handles favourite colours, cities, jobs and whom a person trusts, helps or follows. Choose People & facts to ask by selecting a cell."],
      ["Which values work?","Colours are red, blue, green and gold. Cities are Sydney, Perth, Hobart and Darwin. Jobs are baker, nurse, pilot and teacher. The other fields take a person’s name."],
      ["What counts as evidence?","Each speaker can update or retract their own claim. A disagreement gives Conflict, even if most speakers agree. With no active claims, expect Unknown. A remark such as “Noor: Maybe Zoë likes red.” should leave the earlier report alone."],
      ["Where is memory?","Each cell receives information from above and to its left. The upper-left corner receives the input. The lower-right cell answers six hops later. Cell percentages show the strongest evidence for the current field before asking. They do not measure agreement."],
      ["What is being edited?","Memory edits lets you alter a selected speaker’s report directly in selected cells or erase entire cells. Each comparison starts from the conversation again. The browser adds six quiet ticks before the intervention. Each question takes seven ticks and uses a separate branch."],
      ["What are the limits?","Use up to 16 people and 8 speakers. The editor accepts 96 lines of up to 200 characters. Keep names within 32 characters and each turn within 24 tokens. Everything runs locally. Switching examples or reloading replaces your edits."]
    ];
    dialog("How it works",...hints.flatMap(([k,v])=>[el("h3",k),el("p",v)]));
  }
  function save(){
    const setup={version:"1.5",text:transcript,question:query,view:page};
    if(page==="edit")Object.assign(setup,editSetup());
    if(page==="people"&&reuse)setup.options={evict:$("evict").value,reuse:$("reuse").value.trim()};
    const blob=new Blob([JSON.stringify(setup,null,2)],{type:"application/json"});
    const a=el("a");a.href=URL.createObjectURL(blob);a.download="recall-1.5-setup.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  for(const b of document.querySelectorAll("button.close"))b.onclick=()=>b.closest("dialog").close();
  for(const b of document.querySelectorAll("[data-view]"))b.onclick=()=>view(b.dataset.view);
  on("detail","close",()=>$("detail").classList.remove("wide"));
  on("preset","change",()=>chooseCase($("preset").value));
  click("editAll",()=>openEditor());click("parse",()=>parseDetail());click("help",help);click("save",save);
  on("draft","input",()=>$("draft").setCustomValidity(""));
  submit("editorForm",()=>{
    if(updateText($("draft").value))$("editor").close();
    else{$("draft").setCustomValidity("Enter 1–96 nonblank lines, with up to 200 characters each.");$("draft").reportValidity()}
  });
  $("message").maxLength=200;$("ask").maxLength=200;
  submit("askForm",()=>sendQuestion($("ask").value));
  submit("addForm",()=>{
    const msg=$("message").value.trim();
    if(msg&&updateText(transcript+"\n"+msg,true))$("message").value="";
  });
  submit("slots",()=>{
    const evict=$("evict").value,name=$("reuse").value.trim().normalize("NFC");
    if(!/^\p{L}+(?:[-'’]\p{L}+)*$/u.test(name)){set("reuseStatus","Use one name, including optional apostrophes or hyphens.");return}
    if(!name||run.people.some(x=>x.toLowerCase()===name.toLowerCase())){set("reuseStatus","Choose an unused name.");return}
    try{
      const d=api.run(transcript,run.error?askAbout(evict,0):query,{evict,reuse:name});
      if(d.error||!d.people.includes(name))throw Error(d.error||"Unable to reserve that name.");
      reuse=d;drawPeople();
    }catch(e){set("reuseStatus",e.message||String(e))}
  });
  function restore(){reuse=null;drawPeople()}
  click("restore",restore);
  on("evict","change",()=>{if(reuse){const name=$("evict").value;restore();$("evict").value=name}});
  on("reuse","input",()=>{if(reuse)restore()});
  for(const id of ["person","relation","speaker","value","mode"])on(id,"change",()=>{
    stop();if(id==="person"||id==="relation")updateValues();drawEdit();
  });
  on("mask","change",()=>setMask({source:[0],reader:[15],inverse:slots.slice(1),all:slots.slice(),none:[]}[$("mask").value]));
  for(const id of ["strength","wait"])on(id,"input",()=>{stop();drawEdit()});
  click("invert",()=>setMask(slots.filter(i=>!mask.includes(i))));
  click("reset",resetEdit);click("play",toggle);click("prev",()=>{stop();step(-1)});click("next",()=>{stop();step(1)});
  click("inspect",inspect);
  chooseCase("dispute");show("loading",false);show("lab",true);
})();
