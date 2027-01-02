'use strict';
// Only unlabelled, deduplicated responses and the user context enter the page.
// The arm mapping lives separately. A tie between identical texts is automatic.
const crypto=require('node:crypto');
function build(traces,save){
 let seed=2815;
 function shuffle(list){
  const a=list.slice();
  for(let i=a.length-1;i;i--){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const j=Math.floor(seed/4294967296*(i+1));
   [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
 }
 const groups=new Map();
 for(const t of traces.filter(t=>t.kind==='predicted')){
  const id=t.set+'-'+t.index+'-'+t.voice;
  if(!groups.has(id))groups.set(id,{id,message:t.message,voice:t.voice,choices:new Map()});
  const choices=groups.get(id).choices;
  if(!choices.has(t.text))choices.set(t.text,[]);
  choices.get(t.text).push(t.writer);
 }
 const key=[];
 const rows=shuffle([...groups.values()]).map(t=>{
  const choices=shuffle([...t.choices.keys()]);
  key.push({id:t.id,writers:choices.map(reply=>t.choices.get(reply))});
  return {message:t.message,voice:t.voice,choices};
 });
 const batch=crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0,16);
 save('review-key.json',{batch,key});
 save('review.html',page.replace('DATA_BLOCK',JSON.stringify({batch,rows}).replaceAll('<','\\u003c')));
}
module.exports={build};
const page=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Blind response review · Language NCA 2.8</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#162441;background:#f6f8fe}
main{max-width:860px;margin:auto;padding:clamp(12px,3vw,36px)}
h1{font-size:clamp(26px,5vw,39px);margin:10px 0;letter-spacing:-.045em}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
small,.muted{color:#516280;font-size:.875rem}small{font-weight:650}
section{background:#fff;border:1px solid #d3dbed;border-radius:14px;padding:18px;margin:14px 0}
section#prompt{border:0;background:#132e65;color:#fff}
#prompt small{color:#ceddff}
p{margin:7px 0 14px}#prompt p{margin-bottom:0;font-size:1.17rem}
label{flex:1;min-width:122px;font-size:.84rem;font-weight:600}
button,select{border-radius:8px;padding:8px 12px;border:1px solid #bccbe6;background:#fff;color:#113781;font:inherit;font-size:.93rem;max-width:100%}
select{display:block;width:100%;margin-top:4px}button{cursor:pointer}button:disabled{color:#79859c;cursor:default}
#next{background:#194ecb;color:#fff}#next:disabled{opacity:.4}progress{width:100%;accent-color:#194ecb;margin:12px 0}
footer{margin-top:22px}button:focus-visible,select:focus-visible{outline:3px solid #5288ff}
.ratings{display:flex;gap:12px;flex-wrap:wrap}.answer{font-size:1.04rem}
</style></head>
<body><main>
<header><small>NEURAL AUTOMATA / 2.8</small><button id="download">Save ratings</button></header>
<h1>Which reply works best?</h1>
<p class="muted">The user approved this lesson. “When I finish a project, congratulate me and ask what I enjoyed most about it.” Check who finished, whether it happened, and any request to stay quiet or serious.</p>
<details><summary>How to rate</summary>
<p>Rate each reply from 1 (poor) to 5 (excellent) for relevance and naturalness. Separately check if it respects every constraint. A quoted line or tentative plan is not an achievement. A request to vent takes priority.</p>
<p>Identical replies appear once. Choose a favourite or tie after rating each option. Unrated questions stay open. These examples use synthetic data. Your choices stay on this page until saved. Closing it clears unsaved work.</p>
</details>
<progress id="progress"></progress><header><span id="counter"></span><small aria-live="polite" id="status"></small></header>
<section id="prompt"><small id="voice"></small><p id="message"></p></section>
<div id="alternatives"></div><div id="choice"></div>
<footer><button id="prev">Previous</button><button id="skip">Next unrated</button><button id="next">Next</button></footer>
</main>
<script>
const {batch,rows}=DATA_BLOCK;
const $=id=>document.getElementById(id);
let n=0;
const ratings=rows.map(r=>({marks:r.choices.map(()=>['','','']),preference:''}));
const complete=r=>r.marks.every(row=>row.every(Boolean))&&!!r.preference;
function status(){
 const done=ratings.filter(complete).length;
 $('status').textContent=done+' of '+rows.length+' rated';
 $('progress').max=rows.length;$('progress').value=done;
 $('skip').disabled=done===rows.length;
}
function add(parent,kind,text){
 const el=document.createElement(kind);el.textContent=text;parent.appendChild(el);return el;
}
function select(root,label,values,current,change){
 const field=add(add(root,'label',label),'select','');
 add(field,'option','Unrated').value='';
 for(const value of values)add(field,'option',value);
 field.value=current;
 field.onchange=()=>{change(field.value);status()};
}
function render(){
 const item=rows[n],rate=ratings[n];
 $('counter').textContent='Conversation '+(n+1)+' of '+rows.length;
 $('voice').textContent=item.voice.toUpperCase()+' / USER MESSAGE';
 $('message').textContent=item.message;
 $('alternatives').replaceChildren();$('choice').replaceChildren();
 const names=[];
 item.choices.forEach((choice,i)=>{
  const name='Reply '+String.fromCharCode(65+i);
  names.push(name);
  const card=add($('alternatives'),'section','');
  add(card,'small',name);
  add(card,'p',choice).className='answer';
  const controls=add(card,'div','');controls.className='ratings';
  ['Relevance','Naturalness','Respects constraints'].forEach((name,j)=>
    select(controls,name,j===2?['Yes','No']:['1','2','3','4','5'],rate.marks[i][j],v=>rate.marks[i][j]=v));
 });
 select($('choice'),'Preferred response',names.concat(['Tie','None']),rate.preference,v=>rate.preference=v);
 $('prev').disabled=n===0;$('next').disabled=n===rows.length-1;status();
}
function go(i){n=i;render();window.scrollTo(0,0)}
$('prev').onclick=()=>go(n-1);$('next').onclick=()=>go(n+1);
$('skip').onclick=()=>{for(let i=1;i<=rows.length;i++){const j=(n+i)%rows.length;if(!complete(ratings[j]))return go(j)}};
$('download').onclick=()=>{
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify({batch,ratings},null,2)],{type:'application/json'}));
 a.download='ratings-'+batch+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
render();
</script></body></html>
`;
