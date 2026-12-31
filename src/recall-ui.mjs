import {newLexicon as fresh} from '../experiments/conversation/turns.mjs';
import {createLedger,copyLedger,dumpLedger,restoreLedger,invalidate,repairCurrent,protectedTurn} from '../experiments/discourse/protect.mjs';
import {createSession,controlText,profile,example,hint} from './conversation.mjs';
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
import {picture,conversationPicture} from './recall-pixels.mjs';

const $=key=>document.getElementById(key);
const put=(id,v)=>{$(id).textContent=String(v)};
const decisionKeys=['choice-a','choice-b','later','review','disagree'];
const actions=[...decisionKeys,'check-pace','forget-trust','new-group','more-sources','teach','ask','erase','visit','sample','damage','repair','think','send','version','profile','adopt'];
const best=a=>a.indexOf(Math.max(...a));
const tok=s=>vocab.indexOf(s);
const pct=x=>(x*100).toFixed(1)+'%';

export async function mountRecall(runtime=null){
  const dialog=await createSession(runtime);
  const models={4:dialog.model},sessions=new Map();
  const sync=()=>{({guard:ledger,lex,mask,turns,tokens,round}=dialog.state)};
  let cursor=0,sourcePage=0,changingGroup=false;
  let version=4,legacy=false,m=models[4],savedKey='na-recall-71-v4-protected',custom=null;
  let ledger=createLedger(64),offer=false;
  const oldKey='na-recall-71-v3';
  let lex=fresh(),lastReply='';
  const chat=()=>version===4;
  const size=()=>chat()?320:80;
  const intro='Try “Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?”';
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  let mask=new Uint8Array(size()),tokens=0,turns=0,round=1,busy=false,frame,mark=-1;
  const prompts=()=>[$('person').value,$('colour').value];
  const missing=()=>mask.reduce((x,y)=>x+y,0);
  sync();
  function load(spellingsOnly=false){
    const text=localStorage.getItem(spellingsOnly?oldKey:savedKey);
    if(!text){
      offer=version===3&&!!localStorage.getItem(oldKey);
      return false;
    }
    const s=JSON.parse(text);
    if(chat()){dialog.load(s);sync();return true}
    if(![s.tokens,s.turns,s.round].every(n=>Number.isSafeInteger(n)&&n>=0)||
        !s.round||s.turns>s.tokens||s.turns>=0xffffffff||
        !Array.isArray(s.mask)||s.mask.length!==size()||s.mask.some(n=>n!==0&&n!==1)||
        !Array.isArray(s.cells)||s.cells.length!==size()*48||
        s.cells.some((v,i)=>!Number.isFinite(v)||!Number.isFinite(Math.fround(v))||
          (!spellingsOnly&&version>=3&&s.mask[Math.floor(i/48)]&&v!==0))||
        (version>=3&&!s.lex))throw Error('Invalid saved run');
    const next=version===3?newLexicon(s.lex):newLexicon();
    if(spellingsOnly){
      // Raw legacy cells cannot prove which copy survived a previous repair.
      m.reset();lex=next;ledger=createLedger(16,true);offer=false;
      return true;
    }
    const holes=Uint8Array.from(s.mask);
    const history=version>=3?restoreLedger(s.history,version,s.turns,holes):null;
    m.restore({cells:s.cells,prev:Array(48).fill(0),first:Array(48).fill(0)});
    lex=next;ledger=history;
    tokens=s.tokens;turns=s.turns;round=s.round;mask=holes;
    return true;
  }
  function save(clearing=false){
    try{
      if(clearing&&version===3)localStorage.removeItem(oldKey);
      if(!turns&&!tokens&&!lex.names.length&&(!chat()||!dialog.state.trust.events.length&&dialog.state.trust.policy==='early')){
        localStorage.removeItem(savedKey);
        put('saved','Empty memory');
      }else{
        localStorage.setItem(savedKey,JSON.stringify(chat()?dialog.save():{cells:Array.from(m.cells),mask:Array.from(mask),tokens,turns,round,
          history:version>=3?dumpLedger(ledger,version):undefined,
          lex:version>=3?{names:lex.names,values:lex.values,topics:lex.topics}:undefined}));
        put('saved','Saved on this device');
      }
    }catch{put('saved',turns||tokens?'This visit only':'Storage unavailable')}
  }
  function drawTrust(current){
    $('trust-panel').hidden=!chat();
    if(!chat())return;
    const rows=dialog.ratings;
    const topic=current?.topic||lex.topic||dialog.state.trust.events.at(-1)?.topic||'preference';
    const priority=r=>Number(r.topic===topic)*(1+Number(!!current?.choices.some(c=>c.source.toLowerCase()===r.name.toLowerCase())));
    rows.sort((a,b)=>priority(b)-priority(a)||(a.topic<b.topic?-1:a.topic>b.topic?1:0)||b.rate-a.rate);
    const pages=Math.ceil(rows.length/2);
    if(sourcePage>=pages)sourcePage=0;
    const shown=rows.slice(sourcePage*2,sourcePage*2+2);
    const shared=shown[0]&&shown.every(r=>r.topic===shown[0].topic);
    $('trust-status').hidden=$('forget-trust').hidden=!rows.length;
    $('more-sources').hidden=pages<=1;
    put('more-sources','More scores · '+(sourcePage+1)+' of '+pages);
    put('trust-title',shared?'Source scores · '+shown[0].topic:rows.length?'Source scores':'Learning from you');
    for(let i=0;i<2;i++){
      const row=shown[i];
      $('trust-card-'+i).hidden=!row;
      put('trust-name-'+i,row?row.name:'');
      put('trust-score-'+i,row?Math.round(100*row.rate)+'/100':'');
      put('trust-count-'+i,row?(shared?'':row.topic+' · ')+row.hits+' of '+row.checks+' matched':'');
    }
    $('new-group').hidden=!rows.length||lex.names.length<8;
    const early=dialog.state.trust.policy==='early';
    put('check-pace',early?'Early checks':'Fewer checks');
    put('check-help',early?'Recheck after one suggestion':'Recheck after two suggestions');
    const change=dialog.change;
    const status=change?.stage==='watch'?change.count+' of 3 for '+change.to+' · Checking '+change.from+'’s lead':
      change?.stage==='switched'?'Lead changed · '+change.to+' replaces '+change.from:
      change?.stage==='cleared'?'Recheck complete · '+change.from+' kept the lead':
      change?.stage==='neither'?'Neither matched · No switch':'';
    const show=status&&shared&&shown[0].topic===change.topic&&sourcePage===0;
    $('change-watch').hidden=!show;
    $('change-watch').setAttribute('data-count',String(change?.count||0));
    put('change-status',show?status:'');
    put('new-group',changingGroup?'Confirm clearing facts and keeping scores':'Next group · keep scores');
    put('trust-detail',changingGroup?'This clears facts and open questions for all eight people. Any other action cancels.':
      !rows.length?'Pick Sam for three disagreements. Then back Zoe three times and watch the lead change.':
      show&&change.stage==='watch'?'Three checks in a row for the other source restart the scores for this topic.':
      show&&change.stage==='switched'?'Scores restarted from your last three checks. Match totals include earlier checks.':
      'Recent checks count more. Match totals show your full record on this topic.');
  }
  function draw(note){
    const [w,h,data]=chat()?conversationPicture(m.cells,mask,mark,lex):picture(m.cells,mask,mark,legacy,version===3?lex:null);
    if(!frame){
      canvas.width=w;canvas.height=h;
      frame=ctx.createImageData(w,h);
    }
    frame.data.set(data);ctx.putImageData(frame,0,0);
    put('counter','Step '+tokens);
    $('protection').hidden=version<3;
    put('maintenance',(ledger?.quiet||0)+' quiet steps');
    $('adopt').hidden=version!==3||!offer||!!turns||!!tokens;
    put('missing',missing());
    put('prediction',$('answer').textContent==='—'?'…':$('answer').textContent);
    put('finding',note);
    put('right',chat()?(mark<0?'64 routes × 5 cells':'Row '+(1+Math.floor(mark/8))+' · Column '+(mark%8+1)):mark<0?'16 banks × 5 cells':'Bank '+(mark+1)+' of 16');
    put('value1',turns);
    put('note1',turns===1?'statement':'statements');
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
    $('startup').hidden=true;
    for(const key of actions)$(key).disabled=false;
    $('think').disabled=$('repair').disabled=!missing();
    $('damage').disabled=!turns||!!missing();
    $('sample').disabled=!!turns;
    const current=chat()?dialog.pending:null;
    const open=chat()?dialog.open:[];
    drawTrust(current);
    $('clarify').hidden=!current;
    $('review').hidden=!open.length||!!current&&open.length===1;
    $('disagree').hidden=!chat()||!!current&&!current.provisional||lex.names.length>=8;
    put('disagree',chat()&&dialog.ratings.length?'Next disagreement':'Try a disagreement');
    put('review','Review open questions ('+open.length+')');
    if(current){
      put('clarify-title',current.provisional?'Tentative · '+current.choices[current.leader].word:
        'Which '+current.topic+' should I keep for '+(current.name==='You'?'you':current.name)+'?');
      $('clarify').setAttribute('data-tentative',current.provisional?'yes':'no');
      put('later',current.provisional?'Leave unconfirmed':'I’m not sure · Ask me later');
      current.choices.forEach(({word,source},i)=>put(i?'choice-b':'choice-a',word+' · '+source));
    }
    if(chat())put('note1',turns===1?'statement':'statements');
    $('typing').hidden=legacy;
    put('version',legacy?'Use Recall 4':'Try Recall '+(version-1));
    put('model-name','Recall '+version);
    $('open-tools').hidden=version<3;
    $('topic-tools').hidden=$('profile').hidden=!chat();
    $('wording-tools').hidden=chat();
    $('turn').placeholder=chat()?'Mira lives in Hobart and works as a nurse.':'Mira likes teal.';
    put('cell-count','of '+size()+' cells');
    put('limits',lex.names.length+'/8 people · '+(chat()?lex.topics.length+'/8 topics · ':'')+lex.values.length+(chat()?'/64 values':'/12 values'));
    $('previous-line').hidden=!chat()||!$('previous-line').textContent;
    $('reply').hidden=!chat()||!lastReply;
    put('reply',lastReply);
    put('teach',chat()?'Confirm':'Teach');
    put('teach-label',version>=3?'Teach value':'Teach colour');
    put('guide',chat()?'Or choose a person, value and topic. Confirm replaces the current answer.':version===3?'Use the lists below or type a new name and preference.':'Choose a person and colour. Press Teach, then Ask.');
    put('grid-key',chat()?'Eight topic rows · Eight person columns · Five cells per tile':version===3?'Taller bars mean a stronger signal. Colours distinguish values.':'More bars mean a stronger colour signal.');
    put('sample',chat()?'Load a conversation about Mira and Niko':version===3?'Load a two-person example':'Load eight example facts');
    $('example-next').disabled=false;
    $('send').disabled=legacy;
    $('wording').disabled=false;
  }
  // Add spelling slots as plain text. No associations are stored in the menus.
  function menus(person='Mira',colour='teal',topic='preference'){
    function fill(id,list,selected){
      const el=$(id);
      el.replaceChildren(...[...new Set(list)].map(value=>{
        const option=document.createElement('option');
        option.value=value;option.textContent=value;
        return option;
      }));
      el.value=selected;
    }
    if(chat())fill('topic',[...lex.topics,'city','job','pet','colour','food','hobby',topic],topic);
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
    const snapshot=m.snapshot(),holes=mask.slice(),draft=copyLedger(ledger),count=turns;
    const finalWrite=entries.filter(t=>t.kind==='teach').at(-1);
    let result,writes=0,spent=0;
    try{
      for(const turn of entries){
        result=await protectedTurn(applyTurn,m,turn,plan.lex,!(turns+writes),holes,adaptive,
          draft,turns+writes+1,turn===finalWrite);
        spent+=result.tokens;
        if(turn.kind==='teach')writes++;
      }
    }catch(e){m.restore(snapshot);throw e}
    ledger=draft;mask=holes;tokens+=spent;turns+=writes;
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
    if(result.unavailable||result.needsRepair){
      put('answer',word);put('note0',result.unverified?'Unverified':result.needsRepair?'Copy found':'No current copy');
      return stored+(result.unverified?'Previous answers are unverified and unavailable. Teach this preference again.':
        result.needsRepair?'A copy survived. Use Ask with repair to read it.':
        'The latest preference is unavailable. No current copy survived. Teach this preference again.');
    }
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
      if(key!=='new-group')changingGroup=false;
      if(key==='check-pace'){
        dialog.togglePace();save();draw($('finding').textContent);return;
      }
      if(key==='more-sources'){sourcePage++;draw($('finding').textContent);return}
      sourcePage=0;
      if(key==='new-group'&&!changingGroup){
        changingGroup=true;draw('Press again to clear the current group and keep source scores.');return;
      }
      if(chat()&&['send','teach','ask','profile','think','sample',...decisionKeys].includes(key)){
        const pending=dialog.pending;
        const review=dialog.open;
        let text;
        if(key==='review'){
          if(!review.length){draw('No questions are waiting.');return}
          const index=review.findIndex(c=>c.name===pending?.name&&c.topic===pending?.topic);
          const next=review[(index>=0?index+1:cursor)%review.length];
          cursor=(review.indexOf(next)+1)%review.length;
          text=controlText(next.name,next.topic);
        }else if(key==='disagree'){
          const who=['Ivy','Lena','Nora','Jude','Luca','Hazel','Bea','Ada','Ellis'].find(n=>!lex.names.some(x=>x.toLowerCase()===n.toLowerCase()));
          text='Zoe says '+who+' likes mint tea. Sam says '+who+' likes apple pie. What does '+who+' like?';
        }else text=key==='choice-a'?'The first one':key==='choice-b'?'The second one':
          key==='later'?'I’m not sure':key==='send'?$('turn').value:key==='sample'?example:key==='profile'?profile(person):
          controlText(person,$('topic').value,key==='teach'?colour:null);
        let r;
        const option=key==='choice-a'?0:key==='choice-b'?1:null;
        try{r=await dialog.send(text,{adaptive:key==='think'||key==='review',confirm:key==='teach',option})}
        catch(e){
          put('input-help',e.message);draw(e.message);return;
        }
        sync();
        if(r.name)menus(r.name,r.value||colour,r.topic||'preference');
        mark=r.bank??-1;
        put('previous-line',lastReply);
        lastReply=r.note;
        put('question',text.trim());put('left',r.left||'Conversation');
        put('answer',r.answer);put('note0',r.score||'Ask a question');
        put('focus-words',r.detail||'No memory change');
        put('input-help',dialog.pending?.provisional?'You can move on without answering. To confirm or correct, pick a report below.':
          dialog.pending?'Choose below, type a value or say “I’m not sure”. For a new answer, start with “Actually”.':
          !turns?hint:lex.focus?'Try “'+profile(lex.focus)+'” or ask about one detail.':'Use a name before asking with a pronoun.');
        if(key==='send'||key==='sample')$('turn').value='';
        if(!r.greeting)save();
        draw(lastReply);return;
      }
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
      lastReply='';put('previous-line','');
      mark=-1;
      put('input-help',chat()?hint:version===3?intro:'One person and one colour per statement. Ask without the answer.');
      put('focus-words',legacy?'Recall 1 · Two positions back':version===3?'Name someone to set the focus.':'Word weights appear after each turn.');
      put('answer','—');put('note0','Ask a question');put('left','Memory cells');
      if(key==='forget-trust'){
        dialog.forgetTrust();
        put('question','Source scores reset');
        note='I kept your facts and open questions. I’ll start learning about sources again.';
      }
      if(key==='new-group'){
        changingGroup=false;cursor=0;$('turn').value='';
        dialog.newGroup();sync();menus();
        put('question','New group');
        note='I cleared the previous facts and kept source scores. Try another disagreement.';
      }
      if(key==='version'){
        if(chat())dialog.dismiss();
        const next=legacy?4:version-1;
        if(!models[next])models[next]=await (next===1?original:next===2?recall:discourse)(runtime);
        sessions.set(version,{ledger,offer,mask,tokens,turns,round,lex,person,colour,topic:$('topic').value,saved:$('saved').textContent});
        version=next;legacy=version===1;
        m=models[version];
        savedKey='na-recall-71-v'+version+(version>=3?'-protected':'');
        ledger=version>=3?createLedger(size()/5):null;offer=false;
        round=1;tokens=turns=0;mask=new Uint8Array(size());lex=chat()?fresh():newLexicon();
        $('wording').value='plain';
        $('turn').value='';
        put('saved','Empty memory');
        put('question','Recall '+version);
        const remembered=sessions.get(version);
        if(remembered){
          ({ledger,offer,mask,tokens,turns,round,lex}=remembered);
          put('saved',remembered.saved);
        }else{
          try{if(load())put('saved','Saved on this device')}catch{put('saved','This visit only')}
        }
        menus(remembered?.person||lex.names[0],remembered?.colour,remembered?.topic);
        put('focus-words',legacy?'Two positions back':version===2?'Sentence weights':lex.focus?'In focus · '+lex.focus:'Name someone to set the focus.');
        put('input-help',chat()?hint:version===3?intro:'One person and one colour per statement. Ask without the answer.');
        note=legacy?'Teach a colour and try “Now” at the end. Recall 1 only knows the first three question forms.':
          version===2?'Recall 2 has separate saved cells. Try typing “Teal is Mira’s favourite colour.”':chat()?hint:intro;
        draw(note);return;
      }
      if(version===3&&key==='adopt'&&offer&&!turns&&!tokens){
        try{
          if(!load(true))throw Error('Missing spellings');
          menus(lex.names[0]);save();
          draw('Original spellings loaded. Old answers are unverified. Teach a preference to use it again.');
        }catch{draw('Could not reuse these spellings. Teach a new preference to start fresh.')}
        return;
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
        if(chat())dialog.visit();
        else{m.clearContext();lex.focus=null}
        if(version>=3)put('focus-words','Name someone to set the focus.');
        put('question','New visit');
        note=version>=3?'New visit. Names, values and cells remain. Use a name before asking with a pronoun.':'The short context is empty. Only the memory cells carry facts into this visit. Choose a name and press Ask.';
      }
      if(key==='erase'){
        $('turn').value='';offer=false;cursor=0;
        if(chat()){dialog.reset();sync()}
        else{
          m.reset();tokens=turns=0;mask.fill(0);round=1;
          ledger=version===3?createLedger(16):null;lex=newLexicon();
        }
        menus();
        put('question','Memory cleared');
        note=chat()?'Recall 4 memory cleared on this device. '+hint:version===3?'All cells and both spelling lists for Recall 3 are empty. '+intro:'The saved state is gone. Ask for a prediction with no memory or teach a new preference.';
      }
      if(key==='damage'){
        const n=Number($('loss').value),pattern=$('pattern').value;
        if(chat()){dialog.damage(n,round,pattern);sync()}
        else{
          m.clearContext();lex.focus=null;
          mask=damage(m.cells,n,round++,pattern);
          if(ledger)invalidate(ledger,mask);
        }
        if(version>=3)put('focus-words','Name someone to set the focus.');
        put('question','Removed '+n+'% of cells');
        note='Pink crosses mark erased cells. Ask before repairing. Then repair and ask again.';
      }
      if(key==='repair'){
        const r=chat()?dialog.repair():ledger?repairCurrent(m.cells,mask,ledger):consolidate(m.cells,mask);
        put('question',r.restored+' cells refilled');
        note=ledger?r.steps+' rounds of copying from current neighbours. '+(r.remaining?'Some topics have no surviving copy. Teach them again.':'Ask again to check the answer.'):
          r.steps+' rounds of neighbour copying. '+(r.remaining?r.remaining+' cells have no surviving neighbour. Teach a new fact to restart them.':'A surviving copy may be older than the last update. Ask again to see whether the answer survived.');
      }
      save(key==='erase');draw(note);
    }catch(e){
      draw('This turn could not run. Try clearing the memory.');
      console.error(e);
    }finally{busy=false}
  }
  for(const key of actions)$(key).onclick=()=>run(key);
  $('example-next').onclick=()=>{
    if(busy)return;
    $('turn').value=chat()?(!turns?example:lex.focus?profile(lex.focus):profile(lex.names[0])):!turns?'Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?':
      !lex.focus?'What does '+lex.names[0]+' like?':'They now like mango sorbet. What do they like?';
    $('turn').focus?.();
  };
  $('turn').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!legacy){e.preventDefault?.();run('send')}};
  $('wording').onchange=$('person').onchange=()=>{custom=null};
  if(runtime)put('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  put('focus-words','Name someone to set the focus.');
  let welcome=hint;
  try{
    if(load()){
      put('saved','Saved on this device');put('question','Memory restored');
      welcome='Loaded the previous cells with an empty short context. Ask about someone from an earlier visit.';
    }
  }catch{put('saved','This visit only')}
  if(lex.names.length)menus(lex.names[0]);
  draw(welcome);
}
