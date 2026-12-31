import {answer,prompt} from './decode.mjs';
import {start} from './engine.mjs';

const el=id=>document.getElementById(id);
const feed=el('feed'),entry=el('entry'),send=el('send'),state=el('state');
const welcome=el('welcome');
let model,history=[],useHistory=true,last=null,running=false,stop=false,seed=17;
const examples={
  plan:{history:[['I picked Monday.','Okay.'],['It is Friday, not Monday.','Got it.']],q:'What is the day now?'},
  listen:{history:[['I am worried about my presentation.','I see.'],['Just listen for now.','Okay.']],q:'What would you say?'},
  story:{history:[],q:'Tell me a story about a fox.'}
};

function controls(){
  send.textContent=running?'Stop':'Send ↑';
  send.disabled=!model||(!running&&!entry.value.trim());
  el('limit').textContent=entry.value.length+' / 480';
  el('reset').disabled=running;
  el('retry').disabled=running||!last;
  entry.disabled=running;
  for(const id of ['sample','on','off'])el(id).disabled=running;
  el('on').setAttribute('aria-pressed',String(useHistory));
  el('off').setAttribute('aria-pressed',String(!useHistory));
}
function meter(n,dropped){
  el('fill').style.width=(n/160*100)+'%';
  el('measure').textContent=n+' / 160 input tokens';
  el('detail').textContent=!useHistory?'Only the question goes to the model.':
    dropped?dropped+' older tokens left out of this reply.':'A token is a piece of text. The oldest pieces drop out first.';
}
function bottom(){feed.scrollTop=feed.scrollHeight}
function message(label,value,user=false){
  const wrap=document.createElement('div'),who=document.createElement('div'),text=document.createElement('div');
  wrap.className=user?'msg you':'msg';
  who.className='who';
  who.textContent=label;
  text.textContent=value;
  wrap.appendChild(who);
  wrap.appendChild(text);
  feed.appendChild(wrap);
  bottom();
  return text;
}
function compose(example){
  if(running)return;
  feed.textContent='';
  history=example?example.history.slice():[];
  last=null;useHistory=true;seed=17;
  if(!example)feed.appendChild(welcome);
  for(const [q,a] of history){
    message('Example · You',q,true);
    message('Example · Recall',a);
  }
  entry.value=example?example.q:'';
  el('sample').checked=false;
  state.textContent=example?'Edit the question or send it as written.':'Enter sends · Shift + Enter adds a line';
  el('hint').textContent=history.length?'Prepared conversation · Your turn':'Write a message';
  meter(0,0);
  controls();
  entry.focus();
}
async function submit(again){
  if(running){stop=true;return}
  if(!model||again&&!last)return;
  const q=again?last.q:entry.value.trim();
  if(!q)return;
  const before=again?last.before:history.slice(-12);
  const input=useHistory?before:[];
  try{prompt(q,input)}catch(e){state.textContent=e.message;return}
  const sample=el('sample').checked?seed++:0;
  running=true;stop=false;
  if(!again)entry.value='';
  controls();
  welcome.remove();
  el('hint').textContent='Write a message';
  message(again?'Same question':'You',q,true);
  const label='Recall · '+(useHistory?'history on':'history off')+(sample?' · seed '+sample:'');
  const text=message(label,'Reading…');
  try{
    const next=await answer(model,{question:q,history:input,seed:sample});
    let result;
    do{
      result=await next();
      meter(result.input,result.omitted);
      text.textContent=result.text||'Reading…';
      state.textContent=result.read<result.input?'Reading '+result.read+' / '+result.input+' tokens':'Writing · '+result.count+' tokens';
      bottom();
    }while(!result.done&&!stop);
    if(stop||!result.text.trim()){
      text.textContent=(result.text||'')+(stop?' [Stopped]':' [No reply]');
      state.textContent='This turn was left out of history.';
      if(!again)entry.value=q;
    }else{
      last={q,before};
      history=before.concat([[q,result.text]]);
      state.textContent=result.count+' reply tokens'+(result.count===96?' · length limit':'')+(again?' · latest answer kept for follow-ups':'');
    }
  }catch(e){
    text.textContent='Could not finish this answer.';
    state.textContent=e.message;
    if(!again)entry.value=q;
  }finally{
    running=false;
    // A native textarea can receive the key before SoftN relays preventDefault.
    if(!entry.value.trim())entry.value='';
    controls();bottom();
  }
}
for(const button of document.querySelectorAll('[data-example]')){
  button.addEventListener('click',()=>compose(examples[button.getAttribute('data-example')]));
}
for(const id of ['on','off'])el(id).addEventListener('click',()=>{
  useHistory=id==='on';
  controls();
  state.textContent=useHistory?'Earlier turns are available again.':'The next reply will only see the question.';
});
el('reset').addEventListener('click',async()=>{compose();if(model)await model.reset()});
el('retry').addEventListener('click',()=>submit(true));
entry.addEventListener('input',controls);
entry.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(!running)submit(false)}
});
send.addEventListener('click',()=>submit(false));
controls();
start().then(m=>{
  model=m;
  el('online').textContent='On device · ZIPP in SoftN';
  controls();
}).catch(e=>{
  el('online').textContent='Model unavailable';
  state.textContent=e.message;
  console.error(e.message);
});
