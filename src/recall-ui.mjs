import {recall} from '../experiments/recall/model.mjs';
import {vocab} from '../experiments/recall/weights.mjs';
import {damage,consolidate} from '../experiments/recall/repair.mjs';
import {query} from '../experiments/recall/query.mjs';
import {picture} from './recall-pixels.mjs';

const $=key=>document.getElementById(key);
const put=(id,v)=>{$(id).textContent=String(v)};
const actions=['teach','ask','erase','visit','sample','damage','repair','think'];
const savedKey='na-recall-71-v1';
const best=a=>a.indexOf(Math.max(...a));
const tok=s=>vocab.indexOf(s);
const pct=x=>(x*100).toFixed(1)+'%';

export async function mountRecall(runtime=null){
  const m=await recall(runtime),canvas=$('plot'),ctx=canvas.getContext('2d');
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
    const [w,h,data]=picture(m.cells,mask,mark);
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
  }
  async function feed(ids){
    for(const id of ids){await m.step(id);tokens++}
  }
  async function writeFact(name,colour,verb=7){
    const erased=missing();
    await feed([turns?9:0,tok(name),verb,tok(colour)]);
    const winner=best(m.writes),power=m.writes[winner];
    mark=winner;
    await feed([2]);
    mask.fill(0);turns++;
    put('question',name+' '+vocab[verb]+' '+colour+'.');
    put('left','Writing · '+pct(power));
    return (erased?'The new statement restarted the erased cells from zero. ':'')+'The strongest write went to bank '+(mark+1)+'. Ask about '+name+' now, or start a new visit first.';
  }
  async function ask(name,wording='plain',adaptive=false){
    const r=await query(m,mask,name,wording,adaptive);
    mark=r.bank;tokens+=r.tokens;
    put('question',r.question);
    put('left',mark<0?'Local only':'Reading · '+pct(r.power));
    put('answer',r.word);
    put('note0',pct(r.prob)+' model score');
    if(adaptive)return 'First guess “'+r.initial+'”. After '+r.rounds+' temporary repair '+(r.rounds===1?'round':'rounds')+', the answer is “'+r.word+'”. '+
      (r.prob>=.9?'The score reached 90%.':'No more cells could be filled.')+' Your saved cells are unchanged.';
    return 'The top next word is “'+r.word+'”. '+
      (!turns?'No facts have been stored, so this is a guess.':
      wording==='after'?'The extra word pushed the name beyond the two local steps. Put “Now” first and ask again.':
      missing()?'Some cells are missing. Try Ask with repair for a second opinion on a temporary copy.':
      'This question used a temporary copy. Change the colour and teach again to test a replacement.');
  }
  async function run(key){
    if(busy)return;
    busy=true;
    $('trial').setAttribute('aria-busy','true');
    for(const k of actions)$(k).disabled=true;
    const [person,colour]=prompts();
    let note='';
    try{
      mark=-1;
      put('answer','—');put('note0','Ask a question');put('left','Memory cells');
      if(key==='teach')note=await writeFact(person,colour);
      if(key==='sample'){
        // Only offered on an empty board.
        for(const [name,c] of [['Mira','teal'],['Theo','gold'],['Ari','red'],['Lena','purple'],['Jude','blue'],['Kai','pink'],['Nora','orange'],['Leo','green']])await writeFact(name,c);
        $('wording').value='plain';$('person').value='Mira';$('colour').value='blue';
        note=await ask('Mira');
        note='Mira likes teal and Theo likes gold. Try teaching Mira a new colour, then ask about both people.';
      }
      if(key==='ask'||key==='think')note=await ask(person,$('wording').value,key==='think');
      if(key==='visit'){
        m.clearContext();
        put('question','New visit');
        note='The short context is empty. Only the memory cells carry facts into this visit. Choose a name and press Ask.';
      }
      if(key==='erase'){
        m.reset();tokens=turns=0;mask.fill(0);round=1;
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
  if(runtime)put('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  let welcome='Press Teach to store a colour, then Ask. The grid shows the model’s numerical state.';
  try{
    if(load()){
      put('saved','Saved on this device');put('question','Memory restored');
      welcome='Loaded the previous cells with an empty short context. Ask about someone from an earlier visit.';
    }
  }catch{put('saved','This visit only')}
  draw(welcome);
}
