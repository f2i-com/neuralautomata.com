// Controlled memory edits are independent of the transcript in app.js.
(()=>{
"use strict";
if(!window.labUI||!window.RecallReaders)return;
const {$,node,show,set,click,makeButton,dialog,pct,bar,notice}=window.labUI;
const engine=window.RecallReaders;
const labels={sum:"Sum and clip",max:"Maximum",scaled:"Scaled maximum"};
const details={
  sum:"Add the reports for each name and cap each total at one.",
  max:"Use only the strongest report for each name.",
  scaled:"Rescale each maximum using the total evidence and the strongest speaker row."
};
const speakers=["Priya","Noor","Jin","Ana","Elif","José","Fatima","Yuri"];
const answers=["Maya","Bill","Unknown","Conflict"];
const colors=["#1f4de2","#008570","#7c879d","#c4550f"];
const all=Array.from({length:16},(_,i)=>i);
const masks={input:[0],inverse:all.slice(1),all,reader:[15],none:[]};
const ns="http://www.w3.org/2000/svg";
const svg=(name,attrs={})=>{
  const n=document.createElementNS(ns,name);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  return n;
};
let frames=[],timer=null,selected="sum",cells=[0];
const edits=()=>["shared","partial","full"].includes($("mode").value);
const divided=()=>["partial","full","dissent","withdraw"].includes($("mode").value);
const wait=()=>Number($("wait").value);
const get=()=>({
  mode:$("mode").value,seed:Number($("seed").value),speakers:Number($("speakers").value),
  k:divided()?Number($("k").value):0,
  cells:edits()?cells.slice():[0],strength:edits()?Number($("strength").value)/100:1,
  clamp:edits()&&$("clamp").checked,reader:selected,wait:wait()
});
function settings(select,values,value,prefix=""){
  $(select).replaceChildren(...values.map(v=>new Option(prefix+v,v)));
  $(select).value=value;
}
function count(k){
  const n=Number($("speakers").value);
  settings("k",Array.from({length:n+1},(_,i)=>i),Math.min(n,k??($("mode").value==="withdraw"?n:n-1)));
}
function describe(o){
  const report=(n,name)=>n+" "+(n===1?"reports ":"report ")+name;
  const split=report(o.speakers-o.k,"Maya")+" and "+report(o.k,"Bill")+".";
  return {
    shared:"All speakers report Maya. Transplant Bill into the same cells for every speaker, then watch the edit spread.",
    partial:split+" Weaken only the Bill reports in selected cells.",
    full:split+" Weaken both sides in selected cells.",
    agreement:"All speakers report Maya. The grid is left intact.",
    dissent:split+" No edits are applied.",
    withdraw:"All speakers report Maya. "+(o.k===0?"No one withdraws.":o.k===1?"The last speaker withdraws.":"The last "+o.k+" withdraw their claims before the question."),
    clone:"Copy the shared transplant’s tick 28 readout to all 16 cells. The mixture is now stationary."
  }[o.mode];
}
function explain(o,f){
  const disagreement=["partial","full","dissent"].includes(o.mode)&&o.k>0&&o.speakers>o.k;
  const conflicts=engine.modes.filter(r=>f[r].answer==="Conflict");
  if(o.mode==="withdraw"&&o.k===o.speakers)return "No active reports remain. The reader should return Unknown.";
  if(disagreement){
    if(conflicts.length===3)return "The speakers really disagree. All three readers detect the conflict at this tick.";
    if(!conflicts.length)return "The speakers disagreed before the edit. No reader detects the original conflict at this tick.";
    return "The speakers really disagree. "+conflicts.map(k=>labels[k]).join(" and ")+(conflicts.length===1?" detects":" detect")+" the conflict. A weak report can disappear when only the largest contribution counts.";
  }
  if(conflicts.length){
    if(o.mode==="shared"||o.mode==="clone")
      return "Every speaker has the same mixture. Adding the copies can make both names look fully supported, even though no speakers disagree.";
    return "No speakers disagreed before the edit. Compare the two pooled values with the individual rows.";
  }
  if(o.mode==="shared"||o.mode==="clone")return "Each row carries the same evidence. Shift the wait or change the speaker count to see how repeated evidence affects the decision.";
  return "The original reports agree. Weak or missing evidence can still produce an uncertain answer.";
}
function updateMask(){
  $("mask").value=Object.keys(masks).find(k=>masks[k].join()===cells.join())||"custom";
}
function makeControls(){
  for(const k of Object.keys(labels)){
    const b=makeButton(undefined,()=>{stop();selected=k;plot();render();},"card");
    b.id="reader-"+k;b.append(node("span",labels[k],"cap"),node("span","","result"),node("span","","mono"));
    $("readers").append(b);
  }
  for(const i of all){
    const b=makeButton(undefined,()=>{
      cells=cells.includes(i)?cells.filter(j=>j!==i):[...cells,i].sort((a,b)=>a-b);
      updateMask();draw();
    },"cell");
    b.append(node("span"),node("i"),node("i"));$("grid").append(b);
  }
  for(const [i,name] of answers.entries()){
    const row=node("span"),key=node("i");key.style.background=colors[i];
    row.append(key,name,node("output"));$("key").append(row);
  }
  settings("speakers",all.slice(1,9),8);
  settings("seed",Object.keys(engine.seeds),1,"Seed ");
}
function init(mode="shared",reset=false){
  $("mode").value=mode;
  if(reset){
    $("speakers").value="8";$("seed").value="1";selected="sum";
  }
  count();
  cells=(mode==="partial"||mode==="full"?masks.inverse:masks.input).slice();
  updateMask();
  $("wait").value=mode==="partial"||mode==="full"?12:21;
  $("strength").value=100;$("clamp").checked=false;
  draw();
}
function draw(){
  stop();
  try{
    notice();
    const o=get();
    set("setup",describe(o));set("countTitle",o.mode==="withdraw"?"Withdrawals":"Reporting Bill");
    show("countLabel",divided());show("editOptions",edits());show("maskLabel",edits());
    set("power",pct(o.strength,0));
    set("gridCaption","Leading name and mean % · "+(edits()?"tap to edit":"fixed cells"));
    frames=engine.run(o);
    plot();render();
  }catch(e){notice("Unable to compute this trial. "+e.message);}
}
function grid(o,f){
  const buttons=$("grid").children;
  for(const i of all){
    const b=buttons[i],m=[0,0];
    f.cells[i].forEach(row=>row.forEach((v,k)=>m[k]+=v/o.speakers));
    const label=(i===0?"Input":i===15?"Readout":"Cell "+(i+1))+" · Maya "+pct(m[0],2)+" · Bill "+pct(m[1],2);
    b.title=label;b.setAttribute("aria-label",label);
    b.disabled=!edits();
    b.setAttribute("aria-pressed",String(edits()&&cells.includes(i)));
    b.firstChild.textContent=m[0]+m[1]<1e-6?"–":(m[0]>=m[1]?"M":"B")+Math.round(Math.max(...m)*100);
    b.children[1].style.width=pct(m[0],4);b.children[2].style.width=pct(m[1],4);
  }
  const body=$("raw").tBodies[0];
  body.replaceChildren(...f.rows.slice(0,o.speakers).map((row,i)=>{
    const tr=node("tr");tr.append(node("th",speakers[i]));
    row.forEach(v=>{const td=node("td",v.toFixed(3));td.title=v.toFixed(8);tr.append(td);});
    return tr;
  }));
}
function plot(){
  const chart=svg("svg",{viewBox:"0 0 640 136",preserveAspectRatio:"none"});
  for(const y of [4,68,132])chart.append(svg("path",{d:"M0 "+y+"H640",stroke:"#e2e7f1"}));
  for(const [i,c] of colors.entries()){
    const points=frames.map((f,j)=>(j*10)+","+(132-128*f[selected].p[i]).toFixed(3)).join(" ");
    chart.append(svg("polyline",{points,stroke:c,"stroke-width":2.2,fill:"none","vector-effect":"non-scaling-stroke"}));
  }
  chart.append(svg("line",{id:"cursor",y1:0,y2:136,stroke:"#10141e","stroke-width":1.65,"stroke-dasharray":"4 3"}));
  const axes=node("div",undefined,"line mono");
  for(const t of [0,16,32,48,64])axes.append(node("span",t));
  $("chart").replaceChildren(chart,axes);
  chart.onclick=e=>{
    const rect=chart.getBoundingClientRect();
    stop();jump(Math.round(64*(e.clientX-rect.left)/rect.width));
  };
}
function render(){
  const o=get(),f=frames[o.wait];
  set("tick","Tick "+f.tick);
  grid(o,f);
  for(const k of engine.modes){
    const b=$("reader-"+k);
    b.setAttribute("aria-pressed",String(k===selected));b.classList.toggle("focus",k===selected);
    b.children[1].textContent=f[k].answer;b.children[1].dataset.status=f[k].answer;
    b.children[2].textContent=pct(f[k].prob,2);
  }
  const pooled=f[selected].pooled;
  const summary=node("div",undefined,"titleline");
  summary.append(node("h3","Pooled evidence"),node("span",selected==="scaled"?"Gain × "+f.gain.toFixed(3):labels[selected],"mono"));
  $("pool").replaceChildren(summary,node("p",details[selected]),...pooled.map((v,i)=>{
    const line=bar(answers[i],v);
    line.lastChild.textContent=v.toFixed(4);
    line.querySelector(".meter span").style.background=colors[i];
    return line;
  }));
  set("chartTitle",labels[selected]+" scores");set("clock","Wait "+o.wait+" + 7 ticks");
  for(const key of ["x1","x2"])$("cursor").setAttribute(key,String(o.wait*10));
  $("prev").disabled=o.wait===0;$("next").disabled=o.wait===64;
  f[selected].p.forEach((p,i)=>$("key").children[i].lastChild.textContent=pct(p,1));
  set("evidence",f.detector.evidence==="Confirmed"?"Predicts agreement":f.detector.evidence==="Conflict"?"Predicts conflict":"Predicts no report");
  set("motion",f.detector.moving?"Expects change":"Expects stability");
  set("interpretation",explain(o,f));
}
function scores(){
  const f=frames[wait()];
  const x=f.rows.map(([a,b])=>{const row=Array(28).fill(0);row[12]=a;row[27]=b;return row;});
  const items=[node("p","The frozen model scores 28 possible values plus Unknown and Conflict. Each panel shows the two active names, both statuses and the total for the other 26 slots.")];
  for(const k of engine.modes){
    const p=engine.score(x,get().seed,k).p;
    items.push(node("h3",labels[k]),...f[k].p.map((v,i)=>bar(answers[i],v)),
      bar("Other slots",p.reduce((s,v,i)=>s+(i!==12&&i<27?v:0),0)));
  }
  items.push(node("h3","Scaled maximum"),node("p","The gain is "+f.gain.toFixed(5)+"×. Divide the total evidence capped at one by the mass of the heaviest speaker row. The gain is at least one, and empty rows collectively give a gain of one."));
  dialog("Reader scores at tick "+f.tick,items);
}
function stop(){clearInterval(timer);timer=null;set("play","Play");}
function jump(n){$("wait").value=Math.max(0,Math.min(64,n));render();}
click("play",()=>{
  if(timer!==null){stop();return;}
  if(wait()===64)jump(0);
  set("play","Pause");
  timer=setInterval(()=>{jump(wait()+1);if(wait()===64)stop();},190);
});
click("prev",()=>{stop();jump(wait()-1);});click("next",()=>{stop();jump(wait()+1);});
click("reset",()=>init("shared",true));
click("allScores",scores);
click("aboutDetector",()=>dialog("Experimental detector",[
  node("p","A separate model predicts what the evidence means and whether it will change. Its predictions never affect the three readers’ answers."),
  node("h3","What it sees"),
  node("p","The speaker rows at the readout now and four ticks earlier, plus the current rows at the input. Try Copy a mixed state. The scores at wait 21 match the shared transplant, but the detector can see that the copied state has stopped changing."),
  node("h3","Known failure"),
  node("p","The detector missed every Unknown example in the held-out test. Try Withdraw reports with everyone withdrawn. An empty grid can look identical to a grid where every report was erased.")
]));
$("wait").oninput=()=>{stop();render();};
$("mode").onchange=()=>init($("mode").value);
$("speakers").onchange=()=>{count();draw();};
$("mask").onchange=()=>{cells=masks[$("mask").value].slice();draw();};
$("strength").oninput=draw;
for(const key of ["k","seed","clamp"])$(key).onchange=draw;
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
makeControls();count();
window.poolLab={draw,stop,get};
})();
