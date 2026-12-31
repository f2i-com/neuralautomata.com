import {createBoard,related,askAbout} from './story/board.mjs';
import {reply,params} from './story/reply.mjs';

const sample='Mira lives in Perth. She plays the cello. Leo is a baker. He lives in Hobart.';
const long=sample+' Nia lives in Rome. She has a cat. Finn is a pilot. His hobby is chess. Eva lives in Oslo. She plays the violin. Juno has a dog. Juno lives in York. Arlo works as a chef. He lives in Dublin.';
const correction='Actually, Mira now lives in Darwin.';
const shortcuts={city:'Where does Mira live?',item:'What does Mira play?',job:'What is Leo’s job?',pet:'What pet does Leo have?'};
const storage='na-story-v1';
const format=r=>r.subject+' · '+r.relation+' · '+r.value;
const label={literal:'Saved wording',verified:'Checked answer',clarify:'Needs confirmation',unsupported:'Try rephrasing'};

export async function storyUI(root,runtime,tick){
  const $=id=>root.getElementById(id);
  const set=(id,v)=>{$(id).textContent=String(v)};
  const mark=(id,k,v)=>$(id).setAttribute(k,String(v));
  const hide=(id,v)=>{$(id).hidden=!!v};
  const board=await createBoard(runtime);
  let saving=true,busy=false,details=false,items=[],selected=[],reviewPage=0,savedPage=0,rows=[],highlight=null,input='';
  const message=text=>set('story-message',text);
  const ctx=$('story-map').getContext('2d');
  function status(){set('scene-state',saving?'Local memory':'This visit only')}
  try{
    const raw=localStorage.getItem(storage);
    if(raw)board.load(JSON.parse(raw));

  }catch{saving=false}
  function persist(){
    try{
      if(board.stats().known)localStorage.setItem(storage,JSON.stringify(board.save()));
      else localStorage.removeItem(storage);
      saving=true;
    }catch{saving=false}
    status();
  }
  function paging(name,page,n){
    hide(name+'-pages',n<=5);
    set(name+'-page',(page+1)+' / '+Math.ceil(n/5));
    $(name+'-prev').disabled=page===0;$(name+'-next').disabled=(page+1)*5>=n;
  }
  function paint(){
    const stats=board.stats(),cells=board.cells(),key=highlight===null?0:cells[highlight];
    for(let i=0;i<cells.length;i++){
      const n=cells[i];
      ctx.fillStyle=!n?'#dce5f2':n===key?'#087865':'#3768ed';
      ctx.fillRect((i%16)*10,Math.floor(i/16)*10,9,9);
    }
    set('story-count',stats.known+' / 64 facts');
    set('story-window',board.recent().length+' / 12 in chat');
    set('story-cells',stats.known?stats.copies+' active cells. '+(key?'Green marks the cells used for this answer. ':'')+'Choose a saved fact to ask about it.':'Each square is a memory cell. Saving a fact writes it to nearby cells on this 16 × 16 map.');
    mark('story-map','aria-label',stats.copies+' active memory cells out of 256');
    rows=board.entries().reverse();
    if(savedPage*5>=rows.length)savedPage=0;
    for(let i=0;i<5;i++){
      const r=rows[savedPage*5+i];hide('saved-row'+i,!r);
      set('saved-key'+i,r?r.subject+' · '+r.relation:'');set('saved-val'+i,r?.value||'');
    }
    paging('saved',savedPage,rows.length);hide('story-forget',!stats.known);
  }
  const viewed=new Set();
  function drawReview(){
    viewed.add(reviewPage);
    const remaining=Math.ceil(items.length/5)-viewed.size;
    const n=selected.filter(Boolean).length;
    for(let i=0;i<5;i++){
      const index=reviewPage*5+i,it=items[index],on=selected[index];
      hide('pick'+i,!it);
      if(!it)continue;
      mark('pick'+i,'aria-pressed',on);$('pick'+i).disabled=it.duplicate;
      set('box'+i,on?'✓':it.duplicate?'–':'');
      set('proposal'+i,format(it));
      set('prior'+i,it.duplicate?'Already saved':it.current?(on?'Replace ':'Currently ')+it.current+' · '+it.source:it.source);
    }
    paging('review',reviewPage,items.length);
    set('story-found',items.length+' found');
    const conflicts=items.some(it=>it.conflict);
    hide('story-conflict',!conflicts);
    set('story-conflict',conflicts?'Different values found. Select a replacement to approve it, or leave it off to keep the current fact.':'');
    set('story-save',remaining>0?'Review '+remaining+' more page'+(remaining===1?'':'s')+' before saving':n?'Save '+n+(n===1?' fact':' facts'):'Select a fact to save');
    $('story-save').disabled=!n||remaining>0;hide('story-save',!items.length||items.every(r=>r.duplicate));
  }
  function closeReview(){
    board.close();input='';viewed.clear();items=[];
    for(let i=0;i<5;i++){set('proposal'+i,'');set('prior'+i,'')}
    set('story-skipped','');selected=[];hide('story-candidates',true);set('story-found','');
  }
  function review(){
    closeReview();
    input=$('story-text').value;
    const data=board.preview(input);
    items=data.items;selected=items.map(r=>!r.duplicate&&!r.conflict);reviewPage=0;
    hide('story-candidates',false);hide('story-skipped',!data.skipped.length);
    set('story-skipped',data.skipped.length?'Skipped '+data.skipped.length+' · '+data.skipped.join(' '):'');
    message(!items.length?'Try “Mira lives in Perth.” Include a name before using a pronoun.':
      items.every(r=>r.duplicate)?'These details are already saved.':'Check the source under each fact. Only selected facts will be saved.');
    drawReview();
  }
  function attention(result){
    const pairs=board.recent().map((r,i)=>[format(r),result.alone.attention[i],result.draft.attention[i]]);
    if(result.supplied)pairs.push(['Saved · '+result.supplied.value,null,result.draft.attention.at(-2)]);
    pairs.push(['Question',result.alone.attention.at(-1),result.draft.attention.at(-1)]);
    const peaks=[Math.max(...result.alone.attention),Math.max(...result.draft.attention)];
    const percent=x=>x===null?'—':x>0&&x<.005?'<1%':Math.round(100*x)+'%';
    for(let i=0;i<14;i++){
      const row=pairs[i];hide('focus-row'+i,!row);
      if(!row)continue;
      set('clue'+i,row[0]);
      for(const [k,id] of ['solo','given'].entries()){
        set(id+i,percent(row[k+1]));mark(id+i,'data-peak',row[k+1]===peaks[k]);
      }
    }
    hide('focus-panel',false);hide('focus-list',false);
    set('focus-note',result.window?'Compare the weight each draft gives the last '+result.window+' chat facts and the supplied record.':'The chat is empty. Only a lookup can supply the missing information.');
  }
  function ready(){
    hide('focus-panel',true);hide('focus-list',true);
    for(let i=0;i<14;i++)set('clue'+i,'');
    highlight=null;
    const n=board.stats().known;
    set('story-badge',n?'Ready to ask':'Ready to learn');
    set('story-answer',n?'Ask about a saved fact.':'Save the facts, then ask.');
    set('story-why','The model reads up to 12 accepted details in this chat. Its cellular memory can keep 64 facts across chats.');
    hide('story-comparison',true);hide('lookup-old',true);
    for(const id of ['story-alone','story-draft','story-source','story-trace','story-copy'])set(id,'');
    set('compare-intro','Ask the same question before and after New chat. Only the saved facts survive.');
    paint();
  }
  function words(){
    hide('trace-body',!details);mark('story-details','aria-expanded',details);
    set('story-details',details?'Hide the model’s words ↑':'See the model’s words ↓');
  }
  async function ask(fault='none'){
    const text=$('story-question').value;
    const result=await reply(board,text,{fault,tick});
    if($('story-question').value!==text)return;
    set('story-answer',result.text);set('story-badge',label[result.kind]);
    set('story-why',result.reason);
    highlight=result.index??null;paint();
    hide('story-comparison',!result.draft);
    hide('focus-panel',!result.draft);
    if(!result.draft)return;
    attention(result);
    set('compare-intro','Two drafts from the same network. Both can be wrong. The answer above checks the second against saved facts.');
    set('story-alone',result.alone.text||'No complete sentence');
    set('story-draft',result.draft.text||'No complete sentence');
    set('story-source',result.supplied?'Writer received '+format(result.supplied)+'.':'No fact supplied to the writer.');
    set('test-note',fault==='missing'?'The writer cannot see the record. The checker can still compare with memory.':
      fault==='old'?'This uses a previous value from the chat. Your saved fact is unchanged.':
      result.previous?'Try Earlier value to see whether the checker catches an old answer.':
      result.current?'Try Hide fact or New chat. Neither action erases the saved fact.':'Teach a matching fact to answer this question.');
    hide('lookup-old',!result.previous);hide('lookup-missing',!result.current);hide('lookup-current',!result.current);
    for(const id of ['current','missing','old'])mark('lookup-'+id,'aria-pressed',(fault==='none'?'current':fault)===id);
    set('story-trace',result.draft.tokens.join(' '));
    set('story-copy','The model generates words and markers for a name (@s) and value (@v). '+(result.current?
      'The grid found the record at cell '+(result.index+1)+' after checking '+result.rank+' candidate'+(result.rank===1?'':'s')+'.':'There was no matching cell.'));
    words();
  }
  async function act(id){
    if(busy)return;
    busy=true;mark('story-lab','aria-busy',true);
    try{
      if(id!=='story-forget')hide('forget-prompt',true);
      if(id==='story-sample'||id==='story-change'||id==='story-long'){
        $('story-text').value=id==='story-change'?correction:id==='story-long'?long:sample;
        $('story-question').value=shortcuts.city;ready();review();
      }else if(id==='story-blank'){
        $('story-text').value='';closeReview();message('Write a passage, then choose Review facts.');
      }else if(id==='story-review')review();
      else if(id.startsWith('pick')){
        const i=reviewPage*5+Number(id.slice(4)),it=items[i];
        if(!it||it.duplicate)return;
        selected[i]=!selected[i];
        if(selected[i])items.forEach((r,k)=>{if(i!==k&&related(it,r))selected[k]=false});
        drawReview();
      }else if(id==='story-save'){
        if(!items.length||$('story-text').value!==input){
          review();message('The passage changed. Check the new selection before saving.');return;
        }
        const chosen=items.map((r,i)=>i).filter(i=>selected[i]);
        if(!chosen.length||viewed.size<Math.ceil(items.length/5))return;
        const first=items[chosen[0]];
        const count=board.commit(chosen);
        closeReview();persist();savedPage=0;
        $('story-question').value=askAbout(first);
        message('Saved '+count+(count===1?' fact':' facts')+(saving?' on this device.':' for this visit only. Try keeping this tab open.')+' Ask a question, then try New chat.');
        ready();
      }else if(id==='story-new'||id==='forget-yes'){
        if(id==='story-new')board.start();
        else{board.clear();persist();$('story-question').value=shortcuts.city}
        $('story-text').value='';closeReview();ready();details=false;
        message(id==='story-new'?'New chat. The model no longer sees the passage. Ask again to test saved memory.':
          saving?'Story memory cleared.':'Cleared this session. Local storage could not be updated.');
      }else if(id==='story-forget')hide('forget-prompt',false);
      else if(id==='story-details'){details=!details;words()}
      else if(id.startsWith('ask-')){
        $('story-question').value=shortcuts[id.slice(4)];await ask();
      }else if(id.startsWith('saved-row')){
        $('story-question').value=askAbout(rows[savedPage*5+Number(id.slice(9))]);await ask();
      }else if(id==='story-ask'||id.startsWith('lookup-'))await ask(id==='lookup-missing'?'missing':id==='lookup-old'?'old':'none');
      else if(id.startsWith('saved-')){savedPage+=id==='saved-prev'?-1:1;paint()}
      else if(id.startsWith('review-')){reviewPage+=id==='review-prev'?-1:1;drawReview()}
    }catch(e){message(e.message||'Try a shorter passage.')}
    finally{busy=false;mark('story-lab','aria-busy',false)}
  }
  for(const id of ['story-sample','story-change','story-long','story-blank','story-review','story-save','story-ask','story-details',
    'lookup-missing','lookup-current','lookup-old','story-new','story-forget','forget-yes','forget-no',
    'saved-next','saved-prev','review-next','review-prev',...Object.keys(shortcuts).map(k=>'ask-'+k),
    ...Array.from({length:5},(_,i)=>'pick'+i),...Array.from({length:5},(_,i)=>'saved-row'+i)])$(id).onclick=()=>act(id);
  $('story-question').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault?.();act('story-ask')}};
  $('story-question').oninput=()=>ready();
  $('story-text').oninput=()=>{closeReview();message('Choose Review facts to check this passage.')};
  set('story-size',Math.floor(params/1000)+'k parameters');
  ready();
  if(!board.stats().known){$('story-text').value=sample;review()}
  else{
    if(!rows.some(r=>r.subject==='Mira'&&r.relation==='city'))$('story-question').value=askAbout(rows.at(-1));
    message('Your saved facts are ready. Start with a new passage or ask about a record.');
  }
  function changed(){
    closeReview();ready();
    $('story-text').value='';
    if(rows.length)$('story-question').value=askAbout(rows[0]);
    message('Chat and Story use the same saved facts. The memory map is up to date.');
  }
  return {board,changed,persist,status,canSave:()=>saving};
}
