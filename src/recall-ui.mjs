import {recall as discourse} from '../experiments/discourse/model.mjs';
import {parse} from '../experiments/discourse/lexicon.mjs';
import {applyTurn,newLexicon} from '../experiments/discourse/turns.mjs';
import {vocab as openVocab} from '../experiments/discourse/weights.mjs';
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
  const models={3:await discourse(runtime)},sessions=new Map();
  let version=3,legacy=false,m=models[3],savedKey='na-recall-71-v3',custom=null;
  let lex=newLexicon();
  const intro='Try “Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?”';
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
    const next=version===3?newLexicon(s.lex):newLexicon();
    m.restore({cells:s.cells,prev:Array(48).fill(0),first:Array(48).fill(0)});
    lex=next;
    tokens=s.tokens;turns=s.turns;round=s.round;mask=new Uint8Array(s.mask);
    return true;
  }
  function save(){
    try{
      if(!turns&&!tokens){
        localStorage.removeItem(savedKey);
        put('saved','Empty memory');
      }else{
        localStorage.setItem(savedKey,JSON.stringify({cells:Array.from(m.cells),mask:Array.from(mask),tokens,turns,round,
          lex:version===3?{names:lex.names,values:lex.values}:undefined}));
        put('saved','Saved on this device');
      }
    }catch{put('saved',turns||tokens?'This visit only':'Storage unavailable')}
  }
  function draw(note){
    const [w,h,data]=picture(m.cells,mask,mark,legacy,version===3?lex:null);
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
    put('version',legacy?'Use Recall 3':'Try Recall '+(version-1));
    put('model-name','Recall '+version);
    $('open-tools').hidden=version!==3;
    put('limits',lex.names.length+'/8 people · '+lex.values.length+'/12 values');
    put('teach-label',version===3?'Teach value':'Teach colour');
    put('guide',version===3?'Use the lists below or type a new name and preference.':'Choose a person and colour. Press Teach, then Ask.');
    put('grid-key',version===3?'Taller bars mean a stronger signal. Colours distinguish values.':'More bars mean a stronger colour signal.');
    put('sample',version===3?'Load a two-person example':'Load eight example facts');
    $('example-next').disabled=false;
    $('send').disabled=legacy;
    $('wording').disabled=false;
  }
  // Add spelling slots as plain text. No associations are stored in the menus.
  function menus(person='Mira',colour='teal'){
    function fill(id,list,selected){
      const el=$(id);
      el.replaceChildren(...[...new Set(list)].map(value=>{
        const option=document.createElement('option');
        option.value=value;option.textContent=value;
        return option;
      }));
      el.value=selected;
    }
    fill('person',[...lex.names,...vocab.slice(12,20)],person);
    fill('colour',[...lex.values,'teal',...vocab.slice(20,32)],colour);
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
    return version===3?text:parseTurn(text,vocab);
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
  async function runOpen(plan,adaptive){
    const {turns:entries}=plan;
    const snapshot=m.snapshot(),oldMask=mask.slice(),start=tokens,count=turns;
    let result;
    try{
      for(const turn of entries){
        result=await applyTurn(m,turn,plan.lex,!turns,mask,adaptive);
        tokens+=result.tokens;
        if(turn.kind==='teach'){turns++;mask.fill(0)}
      }
    }catch(e){
      m.restore(snapshot);mask=oldMask;tokens=start;turns=count;throw e;
    }
    lex=plan.lex;
    if(!lex.focus)m.focus.fill(0);
    const last=entries.at(-1),asking=last.kind==='ask';
    const {bank,power,word,prob,rounds}=result;
    mark=bank;
    menus(last.name,last.value||$('colour').value);
    put('question',last.text);
    put('left',(asking?'Reading':'Writing')+' · '+pct(power));
    const written=turns-count;
    const stored=written?'Stored '+written+(written===1?' fact. ':' facts. '):'';
    const subject=last.ref?'Pronoun · '+last.name:lex.focus?'In focus · '+lex.focus:'Several people · use a name';
    put('focus-words',subject);
    put('input-help',lex.focus?'Try “What do they like?” or update the preference with “They now like mango sorbet.”':'Ask about one person by name before using a pronoun.');
    if(!asking)return stored+(lex.focus?'Ask about '+last.name+' by name or use a pronoun.':'Ask “What does '+entries[0].name+' like?”');
    put('answer',word);put('note0',pct(prob)+' model score');
    const read='For '+last.name+' the model predicted “'+word+'”. ';
    return stored+read+(adaptive?'First guess “'+result.initial+'”. Temporary repair rounds used '+rounds+'. Your stored cells are unchanged.':
      missing()?'Some cells are missing. Try Ask with repair.':
      prob<.5?'This prediction scored below 50%. Try teaching the preference again.':
      'The question left the stored facts untouched. Try asking about another person.');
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
      if(version===3&&['send','sample','teach','ask','think'].includes(key)){
        const text=key==='sample'?'Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?':
          key==='teach'?person+' likes '+colour+'.':
          key==='send'?$('turn').value:makeQuestion(person,$('wording').value);
        try{parsed=parse(text,lex,openVocab)}
        catch(e){put('input-help',e.message);draw(e.message);return}
      }else if(key==='send'){
        try{parsed=parseTurn($('turn').value,vocab)}
        catch(e){put('input-help',e.message);draw(e.message);return}
      }
      if(key!=='think')custom=null;
      mark=-1;
      put('input-help',version===3?intro:'One person and one colour per statement. Ask without the answer.');
      put('focus-words',legacy?'Recall 1 · Two positions back':version===3?'Name someone to set the focus.':'Word weights appear after each turn.');
      put('answer','—');put('note0','Ask a question');put('left','Memory cells');
      if(key==='version'){
        const next=legacy?3:version-1;
        if(!models[next])models[next]=await (next===1?original:recall)(runtime);
        sessions.set(version,{mask,tokens,turns,round,lex,person,colour,saved:$('saved').textContent});
        version=next;legacy=version===1;
        m=models[version];
        savedKey='na-recall-71-v'+version;
        round=1;tokens=turns=0;mask=new Uint8Array(80);lex=newLexicon();
        $('wording').value='plain';
        $('turn').value='';
        put('saved','Empty memory');
        put('question','Recall '+version);
        const remembered=sessions.get(version);
        if(remembered){
          ({mask,tokens,turns,round,lex}=remembered);
          put('saved',remembered.saved);
        }else{
          try{if(load())put('saved','Saved on this device')}catch{put('saved','This visit only')}
        }
        menus(remembered?.person||lex.names[0],remembered?.colour);
        put('focus-words',legacy?'Two positions back':version===2?'Sentence weights':lex.focus?'In focus · '+lex.focus:'Name someone to set the focus.');
        put('input-help',version===3?intro:'One person and one colour per statement. Ask without the answer.');
        note=legacy?'Teach a colour and try “Now” at the end. Recall 1 only knows the first three question forms.':
          version===2?'Recall 2 has separate saved cells. Try typing “Teal is Mira’s favourite colour.”':intro;
        draw(note);return;
      }
      if(version===3&&parsed){
        note=await runOpen(parsed,key==='think');
        if(key==='send'||key==='sample')$('turn').value='';
        save();draw(note);return;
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
        m.clearContext();lex.focus=null;
        if(version===3)put('focus-words','Name someone to set the focus.');
        put('question','New visit');
        note=version===3?'New visit. Names, values and cells remain. Use a name before asking with a pronoun.':'The short context is empty. Only the memory cells carry facts into this visit. Choose a name and press Ask.';
      }
      if(key==='erase'){
        $('turn').value='';m.reset();tokens=turns=0;mask.fill(0);round=1;
        lex=newLexicon();menus();
        put('question','Memory cleared');
        note=version===3?'All cells and both spelling lists for Recall 3 are empty. '+intro:'The saved state is gone. Ask for a prediction with no memory or teach a new preference.';
      }
      if(key==='damage'){
        const n=Number($('loss').value),pattern=$('pattern').value;
        m.clearContext();lex.focus=null;
        if(version===3)put('focus-words','Name someone to set the focus.');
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
  $('example-next').onclick=()=>{
    if(busy)return;
    $('turn').value=!turns?'Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?':
      !lex.focus?'What does '+lex.names[0]+' like?':'They now like mango sorbet. What do they like?';
    $('turn').focus?.();
  };
  $('turn').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!legacy){e.preventDefault?.();run('send')}};
  $('wording').onchange=$('person').onchange=()=>{custom=null};
  if(runtime)put('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  put('focus-words','Name someone to set the focus.');
  let welcome=intro;
  try{
    if(load()){
      put('saved','Saved on this device');put('question','Memory restored');
      welcome='Loaded the previous cells with an empty short context. Ask about someone from an earlier visit.';
    }
  }catch{put('saved','This visit only')}
  if(lex.names.length)menus(lex.names[0]);
  draw(welcome);
}
