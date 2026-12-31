import {install} from './open-ui.mjs';
import {createReasoner} from './reasoner.mjs';
import {config} from './model/weights.mjs';

export async function mount(runtime=null,root=document,initialView='discover') {
const $ = id => root.getElementById(id);
const put = (id, text) => { $(id).textContent = text };
const attr = (id, key, value) => { $(id).setAttribute(key, value) };
const hide = (id, flag) => { $(id).hidden = !!flag };
const key = 'na-conversation-v1';
const sample = {
  two:'Where does Mira’s friend live?',
  meet:'Who is Mira’s friend?',
  follow:'What does he do?',
  repeat:'What about Eva?',
  five:'What is Mira’s friend’s mentor’s friend’s mentor’s job?',
  dispute:'Sam says Leo lives in Hobart.',
  correct:'Actually, Eva works as a baker.'
};
const seeds = [
  'Mira’s friend is Leo.', 'Zoe says Leo lives in Perth.',
  'Leo’s mentor is Nia.', 'Nia’s friend is Finn.',
  'Finn’s mentor is Eva.', 'Eva works as a pilot.',
  'Leo works as a chef.', 'Nia likes tea.'
];
const slots = Array.from({length:8}, (_,i) => i);
// Yield between inferences so the SoftN worker can flush UI events.
const tick = () => new Promise(resolve=>setTimeout(resolve,0));
const actions = [
  'send','two','meet','five','correct','dispute','choice-a','choice-b','later',
  'prev','next','example','clear','cancel','proceed','history',
  ...slots.flatMap(i => ['row-','edit-','apply-','close-'].map(k=>k+i))
];
const pageSize = slots.length;
let board, rows = [], offset = 0, busy = false, ready = false, confirm;
let recent = [], expanded = false, current, follow = false, repeat = false, replayCity = false;
let example = true;
let localReply;

// A SoftN guest can only scroll within its own bounds. Keep the result
// near the active control when the answer card sits above the phone screen.
function nearby(id) {
  if (localReply) {
    hide(localReply,true);
    put(localReply,'');
    localReply = null;
  }
  if (!id || id.startsWith('choice-') || id==='later') return;
  localReply = id==='proceed' ? 'reply-reset' :
    /^(row|apply)-/.test(id) ? 'reply-row-'+id.split('-')[1] : 'reply-input';
  const hint = current.choices ? 'Choose a report above.' :
    current.steps?.length ? 'See the memory path above.' : current.note;
  put(localReply,'↑ '+current.answer+' · '+hint);
  hide(localReply,false);
}

function ask({name,field}) {
  if (field === 'preference') return 'What does '+name+' like?';
  if (field === 'city') return 'Where does '+name+' live?';
  return (field === 'job' ? 'What' : 'Who')+' is '+name+'’s '+field+'?';
}
function correction({name,field}, value) {
  const start = 'Actually, '+name;
  if (field === 'city') return start+' lives in '+value+'.';
  if (field === 'preference') return start+' likes '+value+'.';
  return start+'’s '+field+' is '+value+'.';
}

function showHistory() {
  hide('session', !recent.length);
  hide('transcript', !expanded);
  attr('history','aria-expanded',expanded ? 'true' : 'false');
  put('history-title',recent.length === 1 ? 'Previous turn' : 'Last '+recent.length+' turns');
  put('history-toggle', expanded ? 'Hide ↑' : 'Show ↓');
  for (let i=0;i<5;i++) {
    const t = recent[i];
    hide('turn-'+i, !t);
    put('prompt-'+i,t?.text || '');
    put('reply-'+i,t?.answer || '');
  }
}

function display(text, r) {
  if (current?.kind) recent = [current, ...recent].slice(0,5);
  current = {...r, text:r.replayed || text};
  showHistory();
  attr('board','data-kind',r.kind || 'info');
  put('question',current.text);
  const labels = {read:'Read memory',write:'Write to memory',correct:'Correct memory',reject:'Clarify'};
  put('kicker',r.kind === 'conflict' ? 'Conflicting reports' :
    r.replayed ? 'Checked again' : labels[r.operation] || (r.kind ? 'Recall' : 'Local memory'));
  put('answer',r.answer);
  put('note',r.note);
  const steps = r.steps || [];
  hide('evidence',!steps.length);
  put('count',steps.length+(steps.length === 1 ? ' step' : ' steps'));
  for(let i=0;i<5;i++){
    const s = steps[i];
    hide('step-'+i,!s);
    put('who-'+i,s?.name || '');
    put('field-'+i,s?.field || '');
    put('value-'+i,s?.value || '');
  }
  hide('choices',!r.choices);
  for (const [i,id] of ['choice-a','choice-b'].entries()) {
    const choice = r.choices?.[i];
    put(id,choice ? choice.word+' · '+choice.source : '');
  }
  follow = r.kind === 'answer' && r.answer === 'Leo' && steps.at(-1)?.field === 'friend';
  repeat = r.kind === 'answer' && steps.length === 1 && steps[0].field === 'job' &&
    steps[0].name === 'Leo' && rows.some(f=>f.name==='Eva' && f.field==='job');
  put('hint',r.choices ? 'Choose a report above or enter a correction starting with “Actually”.' :
    follow ? 'Leo is now in focus. Try asking “What does he do?”' :
    repeat ? 'Try “What about Eva?” to repeat that question for someone else.' :
    r.kind === 'error' ? 'Try a shorter sentence with a name and a single fact.' :
    'Use one sentence. To change a fact, start with “Actually”.');
}

function showRows() {
  if (offset >= rows.length) offset = 0;
  put('total',rows.length+(rows.length === 1 ? ' fact' : ' facts'));
  hide('row-hint',!rows.length);
  hide('blank',rows.length);
  const names = [...new Set(rows.map(f=>f.name))];
  for (const i of slots) {
    const f = rows[offset+i];
    const step = f ? current?.steps?.findIndex(s=>s.name===f.name && s.field===f.field) : -1;
    const disputed = f?.value === 'Disputed';
    hide('fact-'+i,!f);
    attr('fact-'+i,'data-state',disputed ? 'open' : 'current');
    attr('fact-'+i,'data-color',String(step>=0 ? 0 : names.indexOf(f?.name)%5));
    attr('fact-'+i,'data-on',step>=0 ? 'yes':'no');
    put('mark-'+i,step>=0 ? '0'+(step+1) : f?.name?.slice(0,1) || '');
    put('person-'+i,f?.name || '');
    put('topic-'+i,f?.field || '');
    put('word-'+i,f?.value || '');
    attr('row-'+i,'aria-label',f ? ask(f)+' '+f.value : '');
    attr('edit-'+i,'aria-label',f ? 'Edit '+f.name+'’s '+f.field : '');
    hide('edit-'+i,disputed);
  }
  hide('pages',rows.length<=pageSize);
  put('page',(1+offset/pageSize)+' / '+Math.ceil(rows.length/pageSize));
  const scores = board.ratings;
  hide('sources',!scores.length);
  put('ratings',scores.map(r=>r.name+' · '+r.topic+' · '+r.hits+'/'+r.checks+' matched').join('   /   '));

  // Never offer the example's data-changing shortcuts in a fresh user board.
  const has = (name,field,value) => rows.some(f=>f.name===name && f.field===field && f.value===value);
  const linked = has('Mira','friend','Leo');
  const city = rows.find(f=>f.name==='Leo' && f.field==='city');
  hide('samples',!example || !linked);
  attr('meet','data-follow',follow || repeat ? 'yes' : 'no');
  put('meet-label',follow ? 'Follow up' : repeat ? 'Repeat' : 'Ask first');
  put('meet-text',sample[follow ? 'follow' : repeat ? 'repeat' : 'meet']);
  hide('two',!city || current?.text===sample.two);
  hide('dispute',city?.source!=='Zoe' || city?.value!=='Perth');
  hide('correct',!has('Eva','job','pilot'));
}

function status(text,ok) {
  put('saved',text);
  attr('dot','data-saved',ok ? 'yes' : 'no');
}
function save() {
  try {
    localStorage.setItem(key,JSON.stringify({memory:board.save(),example}));
    status('Saved locally',true);
  } catch {
    status('This visit only',false);
  }
}
function clear() {
  board.reset();
  offset = 0;
  current = null;
  recent = [];
  expanded = follow = repeat = replayCity = example = false;
  $('entry').value = '';
}
async function setup() {
  clear();
  example = true;
  for (const [index,fact] of seeds.entries()) {
    put('question','Learning example fact '+(index+1)+' of '+seeds.length+'…');
    await tick();
    const reply = await board.send(fact);
    if (reply.kind !== 'stored') throw Error('Unable to prepare sample.');
  }
  await tick();
  display(sample.two,await board.send(sample.two));
}
async function begin() {
  board = await createReasoner(runtime);
  let data;
  try { data = localStorage.getItem(key) } catch {}
  if (!data) { await setup(); save() }
  else {
    try {
      const saved = JSON.parse(data);
      board.load(saved.memory);
      example = saved.example === true;
      status('Saved locally',true);
      display('Welcome back',{answer:'Memory restored',note:'Start a new conversation with a name. Your saved facts are below.'});
    } catch {
      clear();
      status('Save unreadable',false);
      display('Could not load saved memory',{answer:'Check memory',note:'Restore the example or clear memory to start over.'});
    }
  }
  ready = true;
}

function editor(i) {
  for (const slot of slots) {
    hide('edit-form-'+slot,slot!==i);
    hide('error-'+slot,true);
    if (slot!==i) $('change-'+slot).value = '';
  }
  if (i===undefined) return;
  const f = rows[offset+i];
  put('label-'+i,'Correct '+f.name+'’s '+f.field);
  $('change-'+i).value = f.value;
  $('change-'+i).focus?.();
}
function invalid(i,note) {
  hide('error-'+i,false);
  put('error-'+i,note);
}

async function submit(id,i) {
  const choosing = id==='choice-a' || id==='choice-b';
  let text;
  if (id==='send') text = $('entry').value.trim();
  else if (id==='later') text = 'I’m not sure';
  else if (id.startsWith('row-')) text = ask(rows[offset+i]);
  else if (id.startsWith('apply-')) {
    const value = $('change-'+i).value.trim();
    if (!value || /[.?!,\n\r]/.test(value)) {
      invalid(i,'Enter one name or value, such as Perth.');
      return false;
    }
    text = correction(rows[offset+i],value);
  }
  else if (choosing) text = 'Confirm '+current.choices[id==='choice-a'?0:1].word;
  else text = sample[id==='meet' && follow ? 'follow' : id==='meet' && repeat ? 'repeat' : id];
  let r = choosing ? await board.choose(id==='choice-a' ? 0 : 1) : await board.send(text);
  if (choosing && replayCity && r.kind==='stored') {
    r = {...await board.send(sample.two),replayed:sample.two};
  }
  replayCity = r.kind==='conflict' && id==='dispute';
  if (id.startsWith('apply-') && r.kind==='error') {
    invalid(i,r.note);
    return false;
  }
  editor();
  if (id==='send' && r.kind!=='error') $('entry').value = '';
  display(text,r);
  if (r.kind==='stored' && !id.startsWith('apply-')) offset = 0;
  return true;
}

async function run(id) {
  if (busy) return;
  busy = true;
  attr('app','aria-busy','true');
  for(const action of actions) $(action).disabled = true;
  let reveal = false;
  try {
    if(!ready) await begin();
    else if(id==='history') {
      expanded = !expanded;
      showHistory();
      return;
    } else if(id==='clear' || id==='example') {
      editor();
      confirm = id;
      put('warning',id==='clear' ? 'Remove all facts, source scores and recent turns?' :
        'Replace all facts, source scores and recent turns with the example?');
      hide('confirm',false);
      $('confirm').scrollIntoView?.({block:'nearest'});
      return;
    } else {
      hide('confirm',true);
      const action = confirm;
      confirm = null;
      const i = Number(id.split('-')[1]);
      if (id==='cancel') return;
      if (id==='prev' || id==='next') {
        nearby();
        editor();
        offset += id==='prev' ? -pageSize : pageSize;
        showRows();
        return;
      }
      if (id.startsWith('edit-')) { nearby(); editor(i); return }
      if (id.startsWith('close-')) { editor(); return }
      if (id==='proceed') {
        if (!action) return;
        editor();
        if(action==='example') await setup();
        else {
          clear();
          display('Ready to learn',{answer:'Empty memory',note:'Teach a fact below and then ask about it.'});
        }
      } else if (!await submit(id,i)) return;
      nearby(id);
      save();
      reveal = true;
    }
    await tick();
    rows = await board.facts();
    showRows();
    if (reveal) $('board').scrollIntoView?.({block:'nearest'});
  } catch (e) {
    put('hint','Could not complete that entry. Please try again.');
    if (!ready) { put('question','Unable to start the model'); put('note',e.message) }
    console.error(e);
  } finally {
    for (const action of actions) $(action).disabled = false;
    $('prev').disabled = offset<=0;
    $('next').disabled = offset+pageSize>=rows.length;
    attr('app','data-ready',ready ? 'yes' : 'no');
    attr('app','aria-busy','false');
    busy = false;
  }
}

for (const id of actions) $(id).onclick = () => run(id);
function onEnter(id) {
  return event => {
    if(event.key==='Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault?.();
      run(id);
    }
  };
}
$('entry').onkeydown = onEnter('send');
for(const i of slots) $('change-'+i).onkeydown = onEnter('apply-'+i);
for(const id of ['two','five','dispute','correct']) put(id+'-text',sample[id]);
put('params',String(config.parameters).replace(/\B(?=(\d{3})+(?!\d))/g,','));
await install(root,runtime,tick,async()=>{if(!ready)await run('init')},initialView);
}
