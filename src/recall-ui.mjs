import {recall as original} from '../experiments/recall/model.mjs';
import {recall} from '../experiments/phrasing/model.mjs';
import {parseTurn} from '../experiments/phrasing/input.mjs';
import {query,focus} from '../experiments/phrasing/turns.mjs';
import {vocab} from '../experiments/phrasing/weights.mjs';
import {damage,consolidate} from '../experiments/recall/repair.mjs';
import {query as oldQuery} from '../experiments/recall/query.mjs';
import {picture} from './recall-pixels.mjs';

const $=key=>document.getElementById(key);
const put=(id,v)=>{$(id).textContent=String(v)};
const actions=['teach','ask','erase','visit','sample','damage','repair','think','send','version'];
const best=a=>a.indexOf(Math.max(...a));
const tok=s=>vocab.indexOf(s);
const pct=x=>(x*100).toFixed(1)+'%';

export async function mountRecall(runtime=null){
  const models=[await recall(runtime)],sessions=new Map();
  let legacy=false,m=models[0],savedKey='na-recall-71-v2',custom=null;
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  let mask=new Uint8Array(80),tokens=0,turns=0,round=1,busy=false,frame,mark=-1;
  const prompts=()=>[$('person').value,$('colour').value];
  const missing=()=>mask.reduce((x,y)=>x+y,0);
  function load(){
    const text=localStorage.getItem(savedKey);
    if(!text)return false;
    const s=JSON.parse(text);
    if(![s.tokens,s.turns,s.round].every(n=>Number.isSafeInteger(n)&&n>=0)||
        !Array.isArray(s.mask)||s.mask.length!==80||s.mask.some(n=>n!==0&&n!==1))throw Error('Invalid saved run');
    m.restore({cells:s.cells,prev:Array(48).fill(0),first:Array(48).fill(0)});
    tokens=s.tokens;turns=s.turns;round=s.round;mask=new Uint8Array(s.mask);
    return true;
  }
  function save(){
    try{
      if(!turns&&!tokens){
        localStorage.removeItem(savedKey);
        put('saved','Empty memory');
      }else{
        localStorage.setItem(savedKey,JSON.stringify({cells:Array.from(m.cells),mask:Array.from(mask),tokens,turns,round}));
        put('saved','Saved on this device');
      }
    }catch{put('saved',turns||tokens?'This visit only':'Storage unavailable')}
  }
  function draw(note){
    const [w,h,data]=picture(m.cells,mask,mark,legacy);
    if(!frame){
      canvas.width=w;canvas.height=h;
      frame=ctx.createImageData(w,h);
    }
    frame.data.set(data);ctx.putImageData(frame,0,0);
    put('counter','Step '+tokens);
    put('missing',missing());
    put('prediction',$('answer').textContent==='—'?'…':$('answer').textContent);
    put('finding',note);
    put('right',mark<0?'16 banks × 5 cells':'Bank '+(mark+1)+' of 16');
    put('value1',turns);
    put('note1',turns===1?'statement':'statements');
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
    $('startup').hidden=true;
    for(const key of actions)$(key).disabled=false;
    $('think').disabled=$('repair').disabled=!missing();
    $('damage').disabled=!turns||!!missing();
    $('sample').disabled=!!turns;
    $('typing').hidden=legacy;
    $('version').textContent=legacy?'Use Recall 2':'Try Recall 1';
    put('model-name',legacy?'Recall 1':'Recall 2');
    $('send').disabled=legacy;
    $('wording').disabled=false;
  }
  async function feed(ids){
    for(const id of ids){await m.step(id);tokens++}
  }
  function makeQuestion(name,wording){
    const text={
      plain:'What does '+name+' like?',
      after:'What does '+name+' like now?',
      before:'Now what does '+name+' like?',
      favourite:'What’s '+name+'’s favourite colour?',
      polite:'Could you remind me which colour '+name+' likes best?'
    }[wording];
    return parseTurn(text,vocab);
  }
  async function writeFact(name,colour,turn=null){
    const erased=missing();
    let winner,power;
    if(legacy){
      await feed([turns?9:0,tok(name),7,tok(colour)]);
      winner=best(m.writes);power=m.writes[winner];
      await feed([2]);
    }else{
      turn=turn||parseTurn(name+' likes '+colour+'.',vocab);
      await feed([turns?1:0,...turn.ids]);
      winner=best(m.writes);power=m.writes[winner];
      put('focus-words',focus(turn));
    }
    mark=winner;
    mask.fill(0);turns++;
    put('question',turn?.text||name+' likes '+colour+'.');
    put('left','Writing · '+pct(power));
    return (erased?'The new statement restarted the erased cells from zero. ':'')+'The strongest write went to bank '+(mark+1)+'. Ask about '+name+' now, or start a new visit first.';
  }
  async function ask(name,wording='plain',adaptive=false,turn=null){
    if(!legacy)turn=turn||makeQuestion(name,wording);
    const r=legacy?await oldQuery(m,mask,name,wording,adaptive):await query(m,mask,turn,adaptive);
    if(!legacy)put('focus-words',focus(turn));
    mark=r.bank;tokens+=r.tokens;
    put('question',r.question);
    put('left',mark<0?'Local only':'Reading · '+pct(r.power));
    put('answer',r.word);
    put('note0',pct(r.prob)+' model score');
    if(adaptive)return 'First guess “'+r.initial+'”. After '+r.rounds+' temporary repair '+(r.rounds===1?'round':'rounds')+', the answer is “'+r.word+'”. '+
      (r.prob>=.9?'The score reached 90%.':'No more cells could be filled.')+' Your saved cells are unchanged.';
    return 'The top next word is “'+r.word+'”. '+
      (!turns?'No facts have been stored, so this is a guess.':
      legacy&&wording==='after'?'The extra word pushed the name beyond the two local steps. Put “Now” first and ask again.':
      missing()?'Some cells are missing. Try Ask with repair for a second opinion on a temporary copy.':
      !legacy&&r.prob<.5?'The score is low. A colour for this person might be missing.':
      'This question used a temporary copy. Change the colour and teach again to test a replacement.');
  }
  async function run(key){
    if(busy)return;
    busy=true;
    $('trial').setAttribute('aria-busy','true');
    for(const k of actions)$(k).disabled=true;
    const [person,colour]=prompts();
    $('wording').disabled=true;
    let note='';
    try{
      let parsed=null;
      if(key==='send'){
        try{parsed=parseTurn($('turn').value,vocab)}
        catch(e){put('input-help',e.message);draw(e.message);return}
      }
      if(key!=='think')custom=null;
      mark=-1;
      put('input-help','One person and one colour per statement. Ask without the answer.');
      put('focus-words',legacy?'Recall 1 · Two positions back':'Word weights appear after each turn.');
      put('answer','—');put('note0','Ask a question');put('left','Memory cells');
      if(key==='version'){
        sessions.set(legacy,{mask,tokens,turns,round,saved:$('saved').textContent});
        legacy=!legacy;
        if(legacy&&!models[1])models[1]=await original(runtime);
        m=models[legacy?1:0];m.clearContext();
        savedKey=legacy?'na-recall-71-v1':'na-recall-71-v2';
        round=1;tokens=turns=0;mask=new Uint8Array(80);
        $('wording').value='plain';
        $('turn').value='';
        put('saved','Empty memory');
        put('question',legacy?'Original model':'New model');
        put('focus-words',legacy?'Recall 1 · Two positions back':'Recall 2 · Sentence weights');
        const remembered=sessions.get(legacy);
        if(remembered){
          ({mask,tokens,turns,round}=remembered);
          put('saved',remembered.saved);
        }else{
          try{if(load())put('saved','Saved on this device')}catch{put('saved','This visit only')}
        }
        note=legacy?'Recall 1 has its own saved cells. Teach a colour and try “Now” at the end. Two longer questions require Recall 2.':'Recall 2 has its own saved cells. Try typing a statement with the colour first.';
        draw(note);return;
      }
      if(key==='send'){
        $('person').value=parsed.name;
        if(parsed.kind==='teach'){
          $('colour').value=parsed.colour;
          note=await writeFact(parsed.name,parsed.colour,parsed);
        }else{
          custom=parsed;
          note=await ask(parsed.name,'custom',false,parsed);
        }
        $('turn').value='';
      }
      if(key==='teach')note=await writeFact(person,colour);
      if(key==='sample'){
        // Only offered on an empty board.
        for(const [name,c] of [['Mira','teal'],['Theo','gold'],['Ari','red'],['Lena','purple'],['Jude','blue'],['Kai','pink'],['Nora','orange'],['Leo','green']])await writeFact(name,c);
        $('wording').value='plain';$('person').value='Mira';$('colour').value='blue';
        note=await ask('Mira');
        note='Mira likes teal and Theo likes gold. Try teaching Mira a new colour, then ask about both people.';
      }
      if(key==='ask'||key==='think'){
        const wording=$('wording').value;
        if(legacy&&['favourite','polite'].includes(wording)){
          put('question','Outside the original vocabulary');
          note='Recall 1 only knows the first three question forms. Switch to Recall 2 for the longer questions.';
        }else note=await ask(person,wording,key==='think',key==='think'&&person===custom?.name?custom:null);
      }
      if(key==='visit'){
        m.clearContext();
        put('question','New visit');
        note='The short context is empty. Only the memory cells carry facts into this visit. Choose a name and press Ask.';
      }
      if(key==='erase'){
        $('turn').value='';m.reset();tokens=turns=0;mask.fill(0);round=1;
        put('question','Memory cleared');
        note='The saved state is gone. Ask for a prediction with no memory or teach a new preference.';
      }
      if(key==='damage'){
        const n=Number($('loss').value),pattern=$('pattern').value;
        m.clearContext();
        mask=damage(m.cells,n,round++,pattern);
        put('question','Removed '+n+'% of cells');
        note='Pink crosses mark erased cells. Ask before repairing. Then repair and ask again.';
      }
      if(key==='repair'){
        const r=consolidate(m.cells,mask);
        put('question',r.restored+' cells refilled');
        note=r.steps+' rounds of neighbour copying. '+(r.remaining?r.remaining+' cells have no surviving neighbour. Teach a new fact to restart them.':'A surviving copy may be older than the last update. Ask again to see whether the answer survived.');
      }
      save();draw(note);
    }catch(e){
      draw('This turn could not run. Try clearing the memory.');
      console.error(e);
    }finally{busy=false}
  }
  for(const key of actions)$(key).onclick=()=>run(key);
  $('turn').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!legacy){e.preventDefault?.();run('send')}};
  $('wording').onchange=$('person').onchange=()=>{custom=null};
  if(runtime)put('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  let welcome='Try “Teal is Mira’s favourite colour.” Then ask “What does Mira like now?”';
  try{
    if(load()){
      put('saved','Saved on this device');put('question','Memory restored');
      welcome='Loaded the previous cells with an empty short context. Ask about someone from an earlier visit.';
    }
  }catch{put('saved','This visit only')}
  draw(welcome);
}
