import {createLearner} from './adapting/learn.mjs';
import {respond} from './adapting/dialogue.mjs';
import {review} from './reading/guard.mjs';
import {fields,related} from './story/board.mjs';
import {say,params} from './free/model.mjs';

const sample='Mira is friends with Leo. Leo calls Hobart home. Leo earns a living as a baker. Mira calls Perth home.';
const prompts={'talk-fox':'Tell me a story about a fox','talk-more':'Another one','talk-hello':'Hello!','talk-day':'I had a great day','talk-joke':'Tell me a joke','talk-hop':'Where does Mira’s friend live?'};
const key='na-phrases-v1';
const sentence=s=>s[0].toUpperCase()+s.slice(1);
const memoryNote='Use fictional examples. Replies never become saved facts automatically.';

export function talkUI(root,story,tick,goStore){
  const {board}=story;
  const $=id=>root.getElementById(id);
  const set=(id,text)=>{$(id).textContent=String(text)};
  const hide=(id,v)=>{$(id).hidden=!!v};
  const attr=(id,k,v)=>$(id).setAttribute(k,String(v));
  const press=(id,x)=>attr(id,'aria-pressed',x);
  const learner=createLearner();
  let index=0,field='city',free=true,busy=false,history=[],page=0,preview=null,selected=[],lastRevision=0;
  try{
    const raw=localStorage.getItem(key);
    if(raw)learner.restore(JSON.parse(raw));
  }catch{set('adapt-state','Saved wording was unavailable. Train an example for this session.')}
  function data(){
    const n=board.stats().known;
    set('talk-count',n+' / 64 facts');lastRevision=board.stats().revision;
    set('scene-state',story.canSave()?'On-device models':'Session memory');
  }
  function lesson(){
    const list=learner.save(),n=list.length;
    index=Math.max(0,Math.min(index,n-1));
    set('adapt-count',n+' / 20 phrases');hide('adapt-history',!n);
    set('adapt-list',n?sentence(list[index].text)+' → '+list[index].relation:'');
    $('adapt-prev').disabled=index===0;$('adapt-next').disabled=index+1>=n;
    for(const f of fields)press('teach-'+f,field===f);
  }
  function persist(message){
    try{
      if(learner.save().length)localStorage.setItem(key,JSON.stringify(learner.save()));
      else localStorage.removeItem(key);
      set('adapt-state',message);
    }catch{set('adapt-state',message+' Storage is unavailable. Only this visit changed.')}
    lesson();
  }
  function showLesson(){
    lesson();
    const r=learner.save()[index];
    if(r){field=r.relation;$('adapt-input').value=sentence(r.text);lesson()}
  }
  function mode(){
    press('talk-free',free);press('talk-careful',!free);
    set('talk-mode',free?'A '+String(params).replace(/(\d{3})$/,',$1')+'-parameter Transformer writes freely. It can invent details. Questions about saved facts use memory.':
      'A neural model chooses a topic and writes a reply. Everyday checks its wording against reviewed sentences.');
  }
  let inspectTokens=false,token=0;
  function showToken(){
    const latest=history[history.length-1-page*3],on=inspectTokens&&latest?.tokens?.length;
    hide('generation-view',!on);hide('see-tokens',!latest?.tokens?.length);
    attr('see-tokens','aria-expanded',!!on);set('see-tokens',on?'Hide generation ↑':'Inspect generation ↓');
    set('dialogue-context',on?latest.prompt.join(' '):'');
    set('token-text',on?latest.tokens.slice(0,token+1).join(' '):'');
    if(!on)return;
    set('token-number','Token '+(token+1)+' of '+latest.tokens.length);
    set('token-chosen',latest.tokens[token]+' · '+(100*latest.scores[token]).toFixed(1)+'%');
    $('token-back').disabled=!token;$('token-next').disabled=token===latest.tokens.length-1;
  }
  function draw(){
    token=0;inspectTokens=false;showToken();
    const n=history.length,rows=history.slice().reverse().slice(page*3,page*3+3);
    hide('talk-welcome',n>0);hide('talk-log',!n);hide('chat-pages',n<=3);
    set('talk-turns',n+(n===1?' message':' messages'));set('chat-page',(page+1)+' / '+Math.ceil(n/3));
    $('chat-back').disabled=(page+1)*3>=n;$('chat-next').disabled=!page;
    for(let i=0;i<3;i++){
      const row=rows[i];
      hide('turn'+i,!row);
      set('sent'+i,row?.user||'');set('said'+i,row?.reply||'');set('origin-label'+i,row?.label||'');
    }
    const r=rows[0];
    hide('talk-evidence',!r);set('talk-route',r?.intent==='memory'?'Evidence in memory':'How this reply was made');
    set('talk-path',r?.path||'');set('talk-explanation',r?.note||'');
  }
  async function send(input){
    const user=input.trim();
    if(!user){set('talk-state','Enter a message first.');return}
    set('talk-state','Thinking…');await tick();
    const row=await respond({text:user,history,board,learner,tick,free,generate:say,seed:history.length+1});
    if(history.length>=60)history.shift();
    history.push({...row,user});page=0;
    if($('talk-input').value.trim()===user)$('talk-input').value='';
    set('talk-state',memoryNote);draw();
    $('said0').scrollIntoView?.({block:'nearest'});
  }
  function close(){
    preview=null;selected=[];hide('read-items',true);
    for(let i=0;i<5;i++){set('read-fact'+i,'');set('read-source'+i,'')}
    set('read-omitted','');
  }
  function picks(){
    const items=preview.items;
    for(let i=0;i<5;i++){
      const it=items[i];
      hide('read-pick'+i,!it);
      if(!it)continue;
      $('read-pick'+i).disabled=it.duplicate;
      press('read-pick'+i,selected[i]);set('read-box'+i,selected[i]?'✓':it.duplicate?'–':'');
      set('read-fact'+i,it.subject+' · '+it.relation+' · '+it.value);
      set('read-source'+i,(it.duplicate?'Already saved · ':it.current?'Current value '+it.current+' · ':'')+it.source);
    }
    const count=selected.filter(Boolean).length;
    hide('read-save',!items.length||items.every(r=>r.duplicate));
    $('read-save').disabled=!count;
    set('read-save',count?'Save '+count+(count===1?' fact':' facts'):'Select a fact first');
  }
  function inspect(){
    close();
    const text=$('read-input').value;
    const next=board.inspect(text,review);
    if(next.items.length>5){set('read-state','Use up to five proposed facts at once. Split the passage and try again.');return}
    preview={...next,text};selected=next.items.map(it=>!it.duplicate&&!it.conflict);
    hide('read-items',false);picks();
    set('read-omitted',next.skipped.length?'Unrecognised · '+next.skipped.join(' '):'');
    set('read-state',!next.items.length?'Try one named person and one fact per sentence.':
      next.items.some(it=>it.conflict)?'Different values found. Tick the replacement if you agree.':
      next.items.every(r=>r.duplicate)?'These facts are already in memory.':'Check the names and values before saving.');
  }
  function save(){
    if(!preview||preview.text!==$('read-input').value){inspect();return}
    const next=board.preview(preview.text,review);
    if(JSON.stringify(next.items)!==JSON.stringify(preview.items)){inspect();return}
    const count=board.commit(selected.map((yes,i)=>yes?i:-1).filter(i=>i>=0));
    story.persist();story.changed();close();data();
    set('read-state','Saved '+count+(count===1?' fact':' facts')+(story.canSave()?' locally.':' for this visit only.')+' Try a question in Chat.');
  }
  async function act(id){
    if(busy)return;
    if(id==='open-store'){goStore();return}
    busy=true;attr('talk-lab','aria-busy',true);
    try{
      if(id==='see-tokens'){inspectTokens=!inspectTokens;showToken()}
      else if(id==='token-back'||id==='token-next'){token+=id==='token-back'?-1:1;showToken()}
      else if(id==='talk-send')await send($('talk-input').value);
      else if(prompts[id])await send(prompts[id]);
      else if(id==='talk-new'){
        history=[];page=0;board.start();story.changed();close();$('read-input').value='';$('talk-input').value='';
        set('read-state','Enter a new passage to review.');set('talk-state','New chat. Approved facts and phrases are still available.');draw();
      }else if(id==='talk-free'||id==='talk-careful'){free=id==='talk-free';mode()}
      else if(id==='chat-back'||id==='chat-next'){page+=id==='chat-back'?1:-1;draw()}
      else if(id==='read-ask')await send(prompts['talk-hop']);
      else if(id==='read-sample'||id==='read-change'){
        $('read-input').value=id==='read-sample'?sample:'Leo calls Darwin home.';inspect();
      }else if(id==='read-check')inspect();
      else if(id==='read-save')save();
      else if(id.startsWith('read-pick')){
        const i=Number(id.slice(9)),row=preview.items[i];
        if(row&&!row.duplicate){
          selected[i]=!selected[i];
          if(selected[i])preview.items.forEach((other,k)=>{if(k!==i&&related(other,row))selected[k]=false});
          picks();
        }
      }else if(id.startsWith('teach-')){field=id.slice(6);lesson()}
      else if(id==='adapt-fit'){
        learner.teach($('adapt-input').value,field);index=learner.save().length-1;
        persist('Trained with '+learner.save().length+' examples. The new question maps to '+field+'. Try it on a saved person.');
      }else if(id==='adapt-try'){
        const entries=board.entries().filter(x=>x.relation===field);
        const name=(entries.find(x=>x.subject==='Leo')||entries[0])?.subject;
        if(!name)throw Error('First save a '+field+' fact to try this phrase.');
        const phrase=$('adapt-input').value.trim();
        if(!/\[name\]/i.test(phrase))throw Error('Include [name] in your question.');
        const prompt=phrase.replace(/\[name\]/i,name);
        if(!learner.infer(prompt,[name]))throw Error('Train this phrase first. If it is ambiguous, add a distinctive word.');
        set('adapt-state','Trying the new phrase with '+name+'.');await send(prompt);
      }else if(id==='adapt-prev'||id==='adapt-next'){index+=id==='adapt-prev'?-1:1;showLesson()}
      else if(id==='adapt-delete'){
        const list=learner.save();list.splice(index,1);learner.restore(list);
        persist('Removed the phrase and retrained on the rest.');showLesson();
      }
    }catch(e){set(id.startsWith('read-')?'read-state':id.startsWith('adapt-')?'adapt-state':'talk-state',e.message||'Please try a shorter example.')}
    finally{busy=false;attr('talk-lab','aria-busy',false)}
  }
  for(const id of ['see-tokens','token-back','token-next','talk-send','talk-new','talk-free','talk-careful','chat-back','chat-next',...Object.keys(prompts),
    'read-check','read-sample','read-change','read-save','read-ask','open-store','adapt-fit','adapt-try','adapt-prev',
    'adapt-next','adapt-delete',...fields.map(f=>'teach-'+f),...Array.from({length:5},(_,i)=>'read-pick'+i)])$(id).onclick=()=>act(id);
  $('talk-input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault?.();act('talk-send')}};
  $('read-input').oninput=()=>{close();set('read-state','Choose Read passage to find facts.')};
  $('read-input').value=sample;
  mode();draw();showLesson();data();inspect();
  return ()=>{
    if(board.stats().revision!==lastRevision){
      close();$('read-input').value='';history=[];page=0;draw();
      set('read-state','Saved facts changed in Story. The map has been refreshed.');
    }
    data();
  };
}
