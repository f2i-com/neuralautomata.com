import {start} from '../v65/engine.mjs';
import {generate,encode} from '../core.mjs';
import {workspace,prepare,finish,privateBoundary,protectedHistory,threadState} from './privacy.mjs';
import {encodeThread,decodeThread} from './state.mjs';
import {openStore} from './storage.mjs';

const el=id=>document.getElementById(id);
const entry=el('entry'),feed=el('feed'),welcome=el('welcome'),box=el('snapshot');
const modes={
  A:['Transformer','Recent text only. Memory and graph unavailable.'],
  B:['Memory','Read approved facts directly. Graph unavailable.'],
  C:['Graph','Search up to 64 earlier messages. No saved facts.'],
  D:['Combined','Use up to 64 earlier messages and your approved facts.']
};
const keys=Object.keys(modes),usesMemory=key=>key==='B'||key==='D';
const actionNames={
  greet:'Greet',listen:'Listen',suggest:'Offer one idea',advise:'Offer one idea',ask:'Ask a question',
  acknowledge:'Acknowledge',close:'Say goodbye',answer:'Answer',clarify:'Ask for clarification',
  switch:'Switch topics',decline:'Decline'
};
const trials={
  context:['Reader','Both use the 7.1 writer. The 7.0 reader can also send a reminder.'],
  choice:['Response choice','The same writer ran with and without response choice. Compare both replies with your request.'],
  copy:['Direct copy','Only the final copy step changed. The usual checker still runs in both versions.'],
  topic:['Topic lookup','The same writer used the new topic lookup, then the earlier reader. Check both final replies.'],
  hint:['Short hint','Same writer and history. Only the hint changed. Both runs are below.']
};
const labels={add:'Addition',correction:'Correction',conflict:'Disputed',duplicate:'Already approved'};
const edition=__RECALL_EDITION__;
el('edition').textContent=edition.label;
el('policy-size').textContent=String(edition.choiceParameters).replace(/\B(?=(\d{3})+(?!\d))/g,',');
el('parameters').textContent=String(edition.parameters).replace(/\B(?=(\d{3})+(?!\d))/g,',');
el('gate-size').textContent=String(edition.gateParameters);
const examples={
  drop:['I’m calling my project Lantern.', 'Could you drop the project title from our chat, please?',
    'What did I call my project?'],
  rename:['I’m calling my project Lantern.', 'We decided on Midnight instead.', 'What did I call my project?',
    'I renamed it Midnight.', 'What did I call my project?'],
  relocate:['Ava lives in Boston.', 'I was wrong about Ava. She moved to Paris last week.', 'Where does Ava live?',
    'Actually, Ava lives in Paris.', 'Where does Ava live?'],
  signal:['I’m learning kayaking.', 'Can you ask me about kayaking?',
    'Let’s switch to canoeing.', 'Can you ask me about the previous activity?'],
  distance:['I’m calling my project Lantern.', 'I’ve started making stained glass.',
    'I’m making a small panel for a window.', 'The colours remind me of the ocean.',
    'My sister helped me pick the blue pieces.', 'We went to the beach after lunch.',
    'By the way, I ran into an old friend on the way home.', 'We stopped at a little bookshop.',
    'I found a postcard with a picture of a lighthouse.', 'It made me think about our last camping trip.',
    'We used to camp by the river every spring.', 'One morning we saw three dolphins.',
    'That was a lovely surprise.', 'What did I call my project?'],
  glass:['Hey, can we chat?', 'I’ve started making stained glass.',
    'I’m calling my project Lantern.', 'Actually, I renamed it Aurora.',
    'By the way, the train was late.', 'What did I call my project?',
    'Let’s switch to canoeing.', 'Can you ask me about the first topic?', 'Thanks, bye!'],
  kayak:['I’m learning kayaking.', 'Water keeps splashing into the boat.',
    'Can you give me a tip?', 'By the way, I went for a walk yesterday.',
    'Back to kayaking. What could I try?', 'Please forget that.', 'What was our first topic?'],
  bread:['Hey, got a minute?', 'I’m learning to bake bread.', 'The dough stuck to my hands.',
     'Can you give me one tip?', 'By the way, I went for a walk yesterday.',
     'There were pelicans on the river.', 'Back to the bread. What could I try?',
     'Thanks for chatting. See you later!'],
  photo:['I’ve been learning photography.', 'My photos come out blurry when the light fades.',
     'What should I try first?'],
  news:['Hey, how’s it going?', 'I finally finished my first painting!',
     'It’s a little landscape of the beach at sunset.', 'Thanks for chatting. See you later!'],
  choose:['Just listen for a minute. I had a tough day.',
     'I’m getting into pottery. Could you give me one tip?',
     'Can you ask me something about my garden?'],
  spell:['Mia is friends with Élodie.', 'Where does Mia’s friend live?', 'Élodie lives in Gdańsk.',
     'Where does Mia’s friend live?'],
  bake:['Hey! How’s it going?','I’m trying a new bread recipe.','I finally baked a loaf!',
    'It came out a little lopsided.','Thanks. See you later!'],
  hobby:['I’ve been practising sailing lately.','Yesterday I tried pottery.',
    'The train home was late. A few of us waited at the station and passed the time telling stories. We saw a beautiful double rainbow over the river just before the train arrived.',
    'What was the first hobby I mentioned?','Ask me about the first hobby I mentioned.'],
  names:['Mira Stone is friends with Tomás. Mira Hart is friends with Nora.',
    'Where does Mira’s friend live?','Where does Mira Stone’s friend live?',
    'Tomás lives in Zürich.','Where does Mira Stone’s friend live?'],
  tastes:['I like jazz.','Actually, I prefer folk music now.','What did I like before?','What do I like now?'],
  pivot:['Hey there!','I had a rough day at rehearsal. Just listen.',
    'Actually, let’s talk about photography instead.','Ask me about my favourite photo.'],
  move:['I live in Adelaide.','Actually, I live in Wellington.','Where do I live?'],
  chain:['Márta is friends with Julianne.','Julianne is friends with Béatrice.',
    'Béatrice is friends with Sebastián.','Sebastián lives in Invercargill.',
    'Quick change of subject. Yesterday I found a box of old photographs in a drawer. Most were taken on a camping trip years ago. I spent the afternoon sorting them into little piles and writing the dates on the back.',
    'Where does Márta’s friend’s friend’s friend live?'],
  goodbye:['Hey! How are you?','I finally made pasta from scratch!','Thanks for chatting. See you later!'],
  home:['I live in Cairns.','Where do I live?'],
  accents:['Noël lives in Hobart. Zoë lives in Darwin.','Where does Noël live?','And Zoë?'],
  garden:['It’s been a rough day in the garden. Just listen.','Actually, give me one idea for gardening.','Ask me about my first photo.'],
  hello:['hey'],
  profile:['My name is Mia. I live in Perth. I like painting.'],
  people:['Will lives in Hobart. Bill lives in Darwin.','Where does Will live?','Where does Bill live?',
    'Bill will move to Perth in May.','Where does Bill live?'],
  listen:['That was a rotten day. Just listen.','Actually, give me one idea.',
    'I finally got the bike running!','Let’s talk about music instead.','Ask me about my first photo.'],
  camera:['On Monday, May lent Will a camera for the week.',
    'On Tuesday, Will handed the camera to Bill because Will’s bag had torn.',
    'I took a ferry across the bay this morning. The trip was so calm that I went up on deck to watch the water.',
    'I’m trying a new recipe tonight. I have a bowl of ripe tomatoes, fresh herbs and a loaf of bread in the kitchen.',
    'On Wednesday, Bill gave the camera back to May. Bill hoped to borrow it on Friday.',
    'Who held the camera after Tuesday’s handover?', 'Who had it after Wednesday?',
    'Why did Will hand it over?', 'Did the Friday loan happen?'],
  wording:['I’m based in Perth. Nora calls Cairns home.','Any chance you remember where I live?','Which city is Nora in?'],
  plan:['It is not Friday but Monday. What is the day now?'],
  friend:['Mira is friends with Leo. Leo lives in Perth.','Actually, Leo lives in Hobart.','Where does Mira’s friend live?'],
  dispute:['Leo lives in Perth.','Jo says Leo lives in Sydney.','Where does Leo live?']
};
const guides={
  drop:['Use a made-up name. Check the name in Chat details.',
    'Send the request. It will reset all earlier context in this mode. Open chat text and saved copies remain.',
    'Ask again. Check Inspect and compare both readers. Can either see the old name?'],
  rename:['Give your project a title.', 'Suggest a new title indirectly. Which name appears in Chat details?',
    'Ask for the name. Compare the readers. Does either one repeat the old title?',
    'Confirm the current title in one sentence.', 'Ask again. Look for the source of the new title.'],
  relocate:['Give Ava a city. Keep this in the chat.', 'Report a move using “she” instead of repeating Ava’s name.',
    'Ask where Ava lives now. Does Recall ask for confirmation or repeat the old city?',
    'Confirm the person and city together.', 'Ask again. Which message supports the answer?'],
  signal:['Name an activity you are learning.',
    'Repeat the activity in the question. Inspect why the writer might need no extra reminder.',
    'Switch activities. Check the first and current topics above.',
    'Refer to the first topic indirectly. Did the reader add the missing name?'],
  distance:['Choose your project name. The last question will refer to this first message.',
    'Add an activity.', 'Say what you are making.', 'Give one visual detail.',
    'Introduce a second person.', 'Start a detour.', 'Change the subject again.',
    'Continue the new story.', 'Add an object.', 'Recall a different trip.',
    'Add a place.', 'Describe a surprise.', 'The first exchange now falls outside the 12-turn limit.',
    'Ask for the project name. Compare the readers and inspect the input to each one.'],
  glass:['Say hello in your own words. You can edit each line.',
    'Introduce your first topic. Open the chat details above to check what the reader has picked up.',
    'Pick a name for your project.',
    'Rename it. Does the reader keep the new name?',
    'Interrupt the story. Try saving this chat locally, then ask about the project.',
    'Ask without naming it. Compare both readers with the same writer.',
    'Start a new activity. Which one was first?',
    'Ask for a question about the first topic. Check which words made it into the reply.',
    'Say goodbye. Does the writer end the conversation?'],
  kayak:['Start with an activity of your own or try kayaking.',
    'Explain the difficulty. Try changing it on a second run.',
    'Ask for a useful tip. Is the response specific to your problem?',
    'Take a brief detour. Can the reader still find the earlier detail?',
    'Return to your activity. Compare the two readers.',
    'Ask the reader to forget a topic. The words stay in the chat. Use Delete for a saved chat.',
    'Ask again. Does the writer use the topic anyway? Inspect what it could still read.'],
  bread:['Start a chat. Try your own greeting.', 'Introduce bread as your first topic.',
     'Share what went wrong. Change the detail if you like.',
     'Ask for one idea. Compare the 7.1 and 7.0 readers.',
     'Interrupt the baking discussion with a different subject.', 'Add a detail about the walk.',
     'Go back to baking. Look for a tip about the sticky dough.',
     'Say goodbye. Did the writer follow both topics?'],
  photo:['Introduce your hobby.', 'Say what happened. You can edit the problem and try again.',
     'Ask for help without repeating the problem. Does the tip address low light or blur?'],
  news:['Start as you would with a friend. Edit the greeting if you like.',
     'Share some good news. Does the reply feel like a celebration?',
     'Add a detail. Which part of your message does the reply pick up?',
     'Say goodbye. Does the writer end the conversation?'],
  choose:['Ask for a listening ear. Does the response give you space?',
     'Change your mind. Ask for one concrete suggestion.',
     'Switch to a question. Look for a single question about your garden.'],
  spell:['Introduce two friends. Try a different name if you like.',
     'Ask for the missing city. Does the follow-up spell the name correctly?',
     'Add the city. Change the spelling if you changed the name earlier.',
     'Ask again. Match the person and city to their exact sources.'],
  bake:['Say hello in your own words or send the suggested greeting.',
    'Share what you’re making. Does the reply fit?',
    'Tell Recall the good news. Does its tone change?',
    'Add one detail. Watch the count of different drafts.',
    'End the chat. Did the writer recognise your goodbye?'],
  hobby:['Introduce your first hobby. You can replace sailing with another activity.',
    'Introduce a different hobby. Which one should be remembered as the first?',
    'Take a detour. Open Inspect to see how far back the writer can read.',
    'Ask about the first hobby. Check the source message and compare with the earlier reader.',
    'Ask for one question about that same hobby. Does the reply name the right one?'],
  names:['Introduce two people with the same first name. Keep their friends distinct.',
    'Use just the first name. Will Recall ask which person you mean?',
    'Specify the full name. Which fact is still missing?',
    'Supply the missing city. Nothing is saved until you approve it.',
    'Repeat the question and inspect both clues. Check every accent.'],
  tastes:['Tell Recall what you like.','Change your preference.',
    'Ask what you liked before the change.','Now ask about your current preference.'],
  pivot:['Say hi. Try your own greeting if you like.',
    'Ask for a listening ear. Does the reply give you room to talk?',
    'Interrupt the chat with a new subject. Does the writer follow?',
    'Ask for a single question. Check the topic and count the question marks.'],
  move:['Send for this chat only. To try saved memory, choose Review facts and approve both cities in turn.',
    'Change the city. For saved memory choose Review facts and approve the correction.',
    'Which city wins? Open Inspect to check if it came from a message or an approved fact.'],
  chain:['Start a chain of three friends. Choose C or D to follow the links.',
    'The second person introduces the third.',
    'This is the last friendship. One clue is still missing.',
    'Give the final friend a city. The reader now has four clues.',
    'Interrupt with a short story to push the clues out of the writer’s recent chat.',
    'Can the writer answer with a short hint? Open Inspect for the full trail.']
};
const sequences={
  drop:'Drop a detail',
  rename:'A different title',relocate:'Ava moved',
  signal:'Need a reminder?',
  distance:'Beyond 12 turns',
  glass:'Rename a project',kayak:'Back in the boat',
  bread:'Pick up the thread',photo:'Try a specific tip',
  news:'Share some news',choose:'Change the request',spell:'Preserve the spelling',
  bake:'Baking a loaf',hobby:'Earlier hobbies',names:'Two people named Mira',tastes:'Old and new preferences',
  pivot:'Change the subject',move:'Correct a city',chain:'Follow four clues',
  goodbye:'Say hello, share good news, then see if the writer knows when to say goodbye.',
  home:'Send for this chat. To keep the city across chats, choose Review facts and approve it.',
  accents:'Keep the names distinct. Check which sentence supports each reply.',
  garden:'Request a listening ear, a gardening idea, then a question about your photo.',
  friend:'Update a friend’s city. Does the writer follow both clues? You choose whether to approve facts or save the chat.',
  people:'Send the details, then check the two cities. Does a planned move change the answer?',
  listen:'Change the request. Look for a response that fits what you asked for.',
  camera:'Send each part of the story. Inspect the order, the reason and the planned loan.',
  wording:'Ask about home using different words.'
};
let model,w,store,damaged=false,mode='D',running=false,saving=false,stop=false;
let last=null,review=null,scenario=null,turn=0;
const chats={A:[],B:[],C:[],D:[]};
const status=text=>{el('state').textContent=text};
const notice=text=>{el('notice').textContent=text};

function append(parent,tag,content,cls=''){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=content;
  parent.appendChild(node);
  return node;
}
function action(parent,label,fn,cls=''){
  const button=append(parent,'button',label,cls);
  button.addEventListener('click',()=>{if(!running&&!saving)fn()});
  return button;
}
function controls(){
  const busy=running||saving,empty=!entry.value.trim();
  const blocked=busy||!model||!w;
  for(const button of document.querySelectorAll('[data-mode]')){
    const key=button.getAttribute('data-mode');
    button.disabled=blocked||damaged&&usesMemory(key);
    button.setAttribute('aria-pressed',String(key===mode));
  }
  for(const button of document.querySelectorAll('[data-example]'))button.disabled=blocked||!!review;
  el('mode').textContent=modes[mode][1];
  const n=chats[mode].length;
  const drafts=chats[mode].map(row=>row[3]).filter(Boolean);
  const distinct=new Set(drafts).size;
  el('turns').textContent=n<2?(n?'1 exchange':''):n+' exchanges'+(drafts.length===n?' · '+distinct+' distinct '+(distinct===1?'draft':'drafts'):' · resumed');
  const length=empty?0:encode(entry.value.trim()).length+2;
  entry.className=length>48?'long':'';
  el('limit').textContent=length+' / 160 tokens';
  entry.disabled=busy||!w;
  el('send').disabled=blocked||damaged&&usesMemory(mode)||empty||length>160;
  el('compare').disabled=el('send').disabled||damaged;
  const withdrawal=privateBoundary(entry.value.trim()||chats[mode].at(-1)?.[0]||'');
  el('review').disabled=busy||!w||empty&&!chats[mode].length||damaged||!!review||withdrawal;
  el('review').textContent=empty&&chats[mode].length?'Review last message':'Review facts';
  el('retry').disabled=blocked||!last;
  el('progress').hidden=!running;
  el('stop').disabled=stop;
  el('reset').disabled=busy||!w;
  for(const button of document.querySelectorAll('aside button,aside input'))button.disabled=busy||!w;
  box.disabled=busy||!w;
  chatControls(busy||!w);
  el('sleep').disabled=busy||!w||!w.entries().length||damaged||!!review;
  el('import').disabled=busy||!w||!box.value.trim()||!!review;
  el('export').disabled=busy||!w||damaged;
  el('hint').textContent=length>160?'Shorten the message to send it.':
    !empty&&withdrawal?'Send to stop using all earlier messages in this mode. Open chat text, saved chats and approved facts remain.':
    review?'Review in Memory. Resolve pending facts before another review.':
    !model?'Sending requires the on-device writer.':
    damaged&&usesMemory(mode)?'Restore memory, clear this workspace or choose A or C.':
    'Enter to send · Shift + Enter for a new line';
}
// Chat state and the saved conversation are separate from approved facts.
// Live state follows the selected mode, not the most recent comparison.
const slotLabels={first:'First topic',previous:'Previous topic',current:'Current topic',project:'Project name',detail:'Detail'};
const turnsFor=key=>chats[key].map(([q,a])=>[q,a]);
const afterWithdrawal=history=>history.findLastIndex(([q])=>privateBoundary(q))+1;
const privacyNote='Earlier text stays in this open chat. Use Delete for the saved chat and Forget for each approved fact.';
let lastThread=null,lastLength=-1,lastKey;
function renderSlots(parent,thread,history){
  const list=append(parent,'div','','thread-list');
  for(const [key,label] of Object.entries(slotLabels)){
    const slot=thread[key];
    if(!slot?.text)continue;
    const source=history[slot.sourceTurn]?.[0];
    if(!source||source.slice(slot.start,slot.end)!==slot.text)continue;
    const row=append(list,'div','','thread-row');
    row.setAttribute('data-slot',key);
    append(row,'strong',label);
    append(row,'span',slot.text);
    append(row,'small','Message '+(slot.sourceTurn+1));
  }
  const flags=[thread.interrupted&&'There was an interruption.',thread.ambiguous&&'The reader found more than one possibility.',
    thread.truncated&&'Only the last 64 exchanges are available for topic lookup.',
    thread.forgotten&&'A topic was dropped. The original words remain in the open chat and any saved copies.'].filter(Boolean);
  if(flags.length||!list.firstChild)append(parent,'p',flags.join(' ')||'No topic or project recognised yet.');
}
function showThread(){
  const panel=el('thread'),n=chats[mode].length;
  if(lastThread===chats[mode]&&lastLength===n&&lastKey===mode)return;
  lastThread=chats[mode];lastLength=n;lastKey=mode;
  panel.hidden=!['C','D'].includes(mode)||!n;
  const body=el('thread-body');
  body.textContent='';
  if(panel.hidden){panel.open=false;return}
  const history=turnsFor(mode),thread=threadState(history);
  const summary=[thread.current?.text,thread.project?.text].filter(Boolean).join(' · ');
  const note=thread.ambiguous?'More than one possibility':
    summary?summary.length>48?summary.slice(0,46)+'…':summary:thread.forgotten?'Topic dropped':'No topic yet';
  el('thread-title').textContent='Chat details · '+(summary?'Reader’s guess · ':'')+note;
  renderSlots(body,thread,protectedHistory(history));
  const cutoff=afterWithdrawal(history);
  if(cutoff)append(body,'p','Only messages after message '+cutoff+' count here. '+privacyNote);
  append(body,'p','Rebuilt from up to 64 of your messages. These are the reader’s guesses. Inspect a reply to see what the writer actually received.');
}
function chatPrompt(message,proceed){
  const box=el('verify-chat');
  box.textContent='';
  if(!message)return;
  el('chat-note').textContent='';
  append(box,'p',message);
  const row=append(box,'div','','row');
  action(row,'Confirm',proceed,'primary');
  action(row,'Cancel',()=>chatPrompt()).focus();
}
let cachedRecord,decoded;
function storedChat(){
  if(cachedRecord!==store?.chat){
    cachedRecord=store?.chat;
    try{decoded=decodeThread(cachedRecord)}catch{decoded=null}
  }
  return decoded;
}
function chatControls(blocked){
  showThread();
  const cutoff=afterWithdrawal(chats[mode]);
  const n=chats[mode].length-cutoff,off=blocked||!!review||!store||store.broken;
  const full=store&&store.chat!==null,saved=storedChat(),entryBusy=!!entry.value.trim();
  const targetBusy=saved&&chats[saved.mode].length;
  const ready=['C','D'].includes(mode)&&n>0&&n<=64;
  const keep=el('keep-chat'),resume=el('resume-chat'),remove=el('forget-chat');
  keep.disabled=off||!ready||entryBusy;
  keep.textContent=full?'Replace':'Save chat';
  resume.hidden=remove.hidden=!full;
  resume.disabled=off||!saved||!!targetBusy||entryBusy||!!damaged&&usesMemory(saved.mode);
  remove.disabled=off;
  const summary=saved?'Saved · '+saved.mode+' '+modes[saved.mode][0]+' · '+saved.history.length+
    (saved.history.length===1?' exchange. ':' exchanges. '):full?'Saved chat damaged. ':'No chat saved. ';
  el('saved-chat-info').textContent=!store?'Local storage unavailable. This chat is temporary.':
    store.broken?'Damaged workspace. Clear it to save here.':
    summary+(cutoff?'Saving includes only exchanges after message '+cutoff+'. '+(n?'':'Nothing new to save. '):'')+
      (entryBusy?'Send or clear your draft first.':targetBusy?'Resume needs an empty '+saved.mode+' chat. New chat clears all open chats.':
      n>64?'Over the 64-exchange limit. This chat can’t be saved.':
      ready?'Only sent messages and displayed replies are saved.':'Save 1–64 exchanges in C or D.');
}
async function chatChange(kind){
  if(!w||!store||saving||running||review||el(kind+'-chat').disabled)return;
  saving=true;
  controls();
  chatPrompt();
  const info=el('chat-note');
  try{
    if(kind==='resume'){
      await store.check();
      const {history,mode:key}=decodeThread(store.chat);
      if(chats[key].length||entry.value.trim())throw Error('Start with an empty chat and draft.');
      await clearCache();
      mode=key;
      scenario=last=null;
      el('guide').hidden=true;
      hideSuggestions();
      chats[key]=history.map(([q,a])=>[q,a,'Resumed · displayed reply only',null]);
      renderHistory();
      status('Resumed '+key+'. Earlier replies are transcript text. Inspect only applies to new responses.');
      info.textContent='Resumed. New turns stay unsaved until you replace this chat.';
    }else{
      const remove=kind==='forget';
      await store.saveChat(remove?null:encodeThread(turnsFor(mode).slice(afterWithdrawal(chats[mode])),mode));
      info.textContent=remove?'Saved chat deleted. Open chats and facts unchanged.':'Saved on this device. Future messages stay unsaved until you replace it.';
    }
  }catch(error){info.textContent=error.message}
  finally{
    saving=false;
    controls();
    if(kind==='resume')entry.focus();
  }
}
el('keep-chat').addEventListener('click',()=>{
  const cutoff=afterWithdrawal(chats[mode]),n=chats[mode].length-cutoff;
  chatPrompt((store?.chat?'Replace the saved chat with ':'Save ')+n+(n===1?' exchange':' exchanges')+
    (cutoff?' after message '+cutoff:'')+' from '+mode+'? This includes details you left out of approved memory.',()=>chatChange('keep'));
});
el('resume-chat').addEventListener('click',()=>chatChange('resume'));
el('forget-chat').addEventListener('click',()=>chatPrompt('Delete the saved chat? Open chats and approved facts stay separate.',()=>chatChange('forget')));

function approvedState(instance=w){
  const {pendingKeys,...state}=instance.snapshot();
  return state;
}
function clearReplay(){
  last=null;
  hideSuggestions();
  feed.textContent='';
  feed.className='';
  for(const key of keys)chats[key]=[];
  feed.appendChild(welcome);
}
function discard(){
  review=null;
  w.reject();
  el('pending').textContent='';
}
function clearDrafts(){
  discard();
  scenario=null;
  entry.value='';
  box.value='';
  el('guide').hidden=true;
  el('guide').textContent='';
  chatPrompt();
  el('chat-note').textContent='';
  el('restore').textContent='';
  el('confirm').textContent='';
  clearReplay();
}
async function clearCache(){
  try{await model?.reset()}
  catch(error){model=null;el('online').textContent='Writer unavailable';status(error.message+' Reload before sending.')}
}
async function newChat(){
  if(saving||running||!w)return;
  saving=true;
  clearDrafts();
  notice('');
  controls();
  status('Open chats cleared. Approved facts'+(store?.chat?' and the saved chat':'')+' kept.');
  await clearCache();
  saving=false;
  controls();
  entry.focus();
}
function exitGuide(){
  scenario=null;
  el('guide').hidden=true;
  el('guide').textContent='';
  status('');
  controls();
  entry.focus();
}
function example(key,step=0){
  chatPrompt();
  hideSuggestions();
  scenario={key,step};
  const question=step===examples[key].length-1;
  entry.value=examples[key][step];
  const guide=el('guide');
  guide.hidden=question&&examples[key].length===1&&!['plan','profile'].includes(key);
  if(guides[key]){
    guide.textContent=(step+1)+' / '+examples[key].length+' · '+guides[key][step]+' ';
    action(guide,'Leave example',exitGuide,'exit');
  }else guide.textContent=key==='home'&&step===1?'Send the question, then open Inspect. Did the answer come from a message or an approved fact?':sequences[key]?(step+1)+' / '+examples[key].length+' · '+sequences[key]:
    key==='profile'?'Try this fictional profile. Send it for this chat or choose Review facts to keep details for later.':
    question?'Send your question or choose Compare all 4.':
    'Edit the statement or choose Review facts. Nothing is saved until you approve.';
  status('');
  controls();
  entry.focus();
}
function hideSuggestions(){
  el('suggestions').textContent='';
  el('suggestions').hidden=true;
}
function suggest(texts){
  hideSuggestions();
  const panel=el('suggestions');
  for(const text of texts)action(panel,text,()=>{
    entry.value=text;
    scenario=null;
    hideSuggestions();
    el('guide').hidden=true;
    controls();
    entry.focus();
  });
  panel.hidden=!texts.length;
}
function profilePrompts(approved){
  const prompts={name:'What’s my name?',city:'Where do I live?',hobby:'What do I like?'};
  if(approved){
    if(!usesMemory(mode))return;
    const fields=new Set(w.entries().filter(row=>row.subject==='You').map(row=>row.relation));
    suggest(Object.entries(prompts).filter(([field])=>fields.has(field)).map(([,prompt])=>prompt));
  }else suggest(Object.values(prompts));
}
function afterReview(){
  if(scenario?.key==='move'){
    const {step}=scenario;
    scenario=null;
    if(step===0){
      example('move',1);
      status('First city approved. Now review the correction.');
    }else if(step===1){
      const guide=el('guide');
      guide.textContent='Try the updated city without the chat history. ';
      guide.hidden=false;
      action(guide,'New chat and ask',async()=>{await newChat();example('move',2)});
    }
    return;
  }
  if(scenario?.key==='home'){
    scenario=null;
    const guide=el('guide');
    guide.textContent='New chat keeps approved facts and your saved chat. Try the question with an empty history. ';
    guide.hidden=false;
    action(guide,'New chat and ask',async()=>{await newChat();example('home',1)});
    return;
  }
  if(scenario?.key==='profile'){
    scenario=null;
    profilePrompts(true);
    return;
  }
  if(sequences[scenario?.key]){
    const {key}=scenario;
    scenario=null;
    if(usesMemory(mode)&&(key==='people'||key==='wording'||key==='accents'))suggest([examples[key][1]]);
    return;
  }
  if(!scenario||examples[scenario.key].length===1)return;
  const {key,step}=scenario;
  if(step===0&&key!=='plan')example(key,1);
  else if(step===1){
    const guide=el('guide');
    guide.hidden=false;
    guide.textContent='Try the question without earlier messages. ';
    action(guide,'New chat with question',async()=>{await newChat();example(key,2)});
  }
}
function memory(){
  const list=el('facts'),rows=w.entries();
  list.textContent='';
  el('count').textContent=rows.length+' / 64 facts';
  el('scope').textContent=damaged?'Damaged snapshot · B and D unavailable':
    store?'Local to this SoftN player':'Temporary session · Export before closing';
  if(damaged)append(list,'p','Clear this workspace or restore a valid snapshot to use memory.');
  else if(!rows.length)append(list,'p','No approved facts. Review a message to choose what stays.');
  for(const row of rows){
    const item=append(list,'div','','fact');
    append(item,'div',row.subject+' · '+row.relation+' → '+row.value);
    const line=append(item,'div','','row');
    append(line,'small','Approved · r'+row.revision+' · '+row.sourceTurn);
    const owner=row.subject==='You'?'your':row.subject+'’s';
    const button=action(line,'Forget',()=>confirm('Forget '+owner+' '+row.relation+' and clear open chats? A saved chat may still contain this fact.',()=>w.forget(row.id),'Fact forgotten.'));
    button.setAttribute('aria-label','Forget '+row.subject+' '+row.relation);
  }
}
function confirm(text,fn,message){
  const panel=el('confirm');
  panel.textContent='';
  append(panel,'p',text);
  const row=append(panel,'div','','row');
  action(row,'Confirm',()=>change(fn,message),'danger').focus();
  action(row,'Cancel',()=>{panel.textContent=''});
}
async function change(fn,message,advance=false){
  if(saving||running)return;
  saving=true;
  controls();
  try{
    await fn();
    const demo=advance?scenario:null;
    damaged=false;
    clearDrafts();
    memory();
    notice(message);
    status('Memory updated. Chats and earlier results cleared.');
    await clearCache();
    if(demo){scenario=demo;afterReview()}
  }catch(error){
    notice(error.message);
  }finally{
    saving=false;
    controls();
    if(scenario?.key==='move'&&!review)entry.focus();
  }
}
function inspect(){
  if(!w||review||saving||running||damaged)return;
  try{
    chatPrompt();
    const panel=el('pending');
    const source=entry.value.trim()||chats[mode].at(-1)?.[0];
    if(!source||privateBoundary(source))return;
    const proposal=w.preview(source,'user-'+(++turn));
    notice('');
    el('confirm').textContent='';
    el('restore').textContent='';
    if(!proposal.items.length){
      w.reject();
      status('No supported facts to save. Try “I live in Perth.”');
      return;
    }
    review=proposal;
    hideSuggestions();
    last=null;
    // Do not reuse an old checked answer as text input while a replacement
    // or disagreement is under review, including after a mode switch.
    if(proposal.items.some(item=>item.kind==='conflict'||item.kind==='correction'))clearReplay();
    else renderHistory();
    const choices=[];
    panel.textContent='';
    append(panel,'h3',proposal.items.length===1?'Review one fact':'Review '+proposal.items.length+' facts');
    append(panel,'p','Approval starts a new chat. A saved chat stays separate.');
    proposal.items.forEach((item,i)=>{
      const row=append(panel,'div','','fact');
      append(row,'strong',labels[item.kind]+' · '+item.subject+' · '+item.relation);
      const quote=append(row,'p','','source');
      append(quote,'mark',item.span);
      append(row,'div',(item.current||'No previous value')+' → '+item.value);
      if(item.duplicate)return;
      const label=append(row,'label','', 'select');
      const check=append(label,'input','');
      check.setAttribute('type','checkbox');
      check.checked=item.kind!=='conflict';
      append(label,'span',item.kind==='conflict'?'Use '+item.value+'?':'Approve '+item.value);
      choices.push({i,check});
    });
    if(proposal.skipped.length)append(panel,'p',proposal.skipped.length+' unsupported statements skipped.');
    if(proposal.items.some(item=>item.kind==='conflict'))append(panel,'p','Which value should be used? Select one per field or reject to keep the approved value.');
    const actions=append(panel,'div','','row approval');
    if(choices.length)action(actions,'Approve selected',()=>{
      const indices=choices.filter(c=>c.check.checked).map(c=>c.i);
      if(!indices.length){notice('Select a proposed value or reject the review.');return}
      change(()=>w.commit(indices,proposal.revision),'Approved '+indices.length+(indices.length===1?' fact.':' facts.'),true);
    },'primary');
    action(actions,choices.length?'Reject':'Close',()=>{
      discard();
      notice('Memory unchanged.');
      last=null;
      renderHistory();
      if(scenario?.key==='move')exitGuide();
      else if(scenario?.key==='profile'||scenario?.step===1||!choices.length)afterReview();
      else {scenario=null;el('guide').hidden=true}
      controls();
    });
    status('Pending review in Memory. Nothing saved yet.');
    controls();
    panel.querySelector('input,button')?.focus();
  }catch(error){notice(error.message)}
}
async function checkImport(){
  try{
    const text=box.value;
    const value=JSON.parse(text);
    if(!value||typeof value!=='object')throw Error();
    const restored=await workspace({initial:value,save:store?.save,clear:store?.clear});
    if(text!==box.value||running||saving)return;
    const panel=el('restore');
    panel.textContent='';
    append(panel,'p','Replace approved memory and clear chats?');
    for(const row of restored.entries())append(panel,'p',row.subject+' · '+row.relation+' → '+row.value);
    action(panel,'Restore snapshot',()=>change(async()=>{
      if(text!==box.value)throw Error('Check this snapshot again.');
      await store?.save(approvedState(restored));
      w=restored;
    },'Snapshot restored.'));
    notice('Snapshot validated.');
  }catch{
    el('restore').textContent='';
    notice('Invalid snapshot. No changes applied. Paste an intact export.');
  }
}
function renderHistory(showWelcome=true){
  feed.textContent='';
  feed.className='';
  if(showWelcome&&!chats[mode].length)feed.appendChild(welcome);
  for(const [index,[question,reply,source,original]] of chats[mode].entries()){
    append(feed,'div',question,'question');
    append(feed,'small','Message '+(index+1)+' · '+source,'byline');
    append(feed,'div',reply,'raw');
    if(original&&original!==reply){
      const previous=append(feed,'details','','prior-draft');
      append(previous,'summary','Show earlier writer draft');
      append(previous,'div',original,'raw edited');
    }
  }
  feed.scrollTop=feed.scrollHeight;
}
const ms=n=>Number.isFinite(n)?n.toFixed(1)+' ms':'Unavailable';
// Render literal text only. Never mark a region unless the exact source matches.
function cite(panel,row,result,input,number){
  const box=append(panel,'div','','snippet');
  if(row.source==='cell'){
    append(box,'strong',number+' · Approved memory · revision '+row.revision);
    append(box,'mark',[row.subject,row.relation,row.value].join(' · '));
    return 'Approved memory';
  }
  // Older planner IDs refer to the short writer excerpt, while the 6.8
  // resolver and event planner index the whole recorded conversation.
  const n=Number.isInteger(row.sourceTurn)&&row.sourceTurn>=0?
    row.sourceTurn+(!result.focus&&/^v\d+-/.test(row.id)?result.dropped:0):input.history.length;
  const user=n===input.history.length?input.question:input.history[n]?.[0];
  const title='Message '+(n+1)+(n<result.dropped?' · outside recent text':'');
  const span=row.span||'';
  const at=user&&span?(Number.isInteger(row.start)&&user.slice(row.start,row.start+span.length)===span?
    row.start:user.indexOf(span)):-1;
  append(box,'strong',number+' · '+title+(at>=0?' · '+at+'–'+(at+span.length):''));
  if(at>=0){
    append(box,'span',user.slice(0,at));
    append(box,'mark',user.slice(at,at+span.length));
    append(box,'span',user.slice(at+span.length));
  }else append(box,'span',span||[row.subject,row.relation,row.value].filter(Boolean).join(' · '));
  if(row.action)append(box,'p',[row.time,row.actor,row.action,row.object,row.recipient,row.status,
    row.cause&&'because '+row.cause].filter(Boolean).join(' · '));
  return title;
}
function display(card,result,original,draft,label){
  // The app needs the full dialogue for replay. Inspect must show only
  // what this run could read, even when the old reader is selected.
  const cutoff=result.withdrawal?original.history.length:afterWithdrawal(original.history);
  const input={...original,history:result.withdrawal?[]:protectedHistory(original.history)};
  const {raw,mode:key,status:state}=result;
  const warning=result.revisionWarning;
  const correction=warning&&input.history[warning.sourceTurn]?.[0];
  const ok=raw.status==='ok',checked=result.checked&&result.checked!=='Unavailable';
  const reply=checked?result.checked:raw.text;
  const changed=checked&&result.checked!==raw.text;
  const origin=result.origin&&result.origin!=='Unavailable'?result.origin:'Writer only';
  const parser=result.parser||{mode:'disabled',ms:0,frames:[]};
  const act=result.action||'No action cue';
  const reason=result.failure==='The draft missed the requested advise response.'?
    'The checker expected a more specific suggestion.':result.failure||result.reason;
  const stamp=(field,value)=>card.setAttribute('data-'+field,String(value));
  stamp('action',act);
  stamp('origin',origin);
  stamp('parser',parser.mode);
  stamp('parser-ms',parser.ms||0);
  stamp('retrieval-ms',Math.max(0,(result.ms||0)-(parser.ms||0)));
  stamp('first-ms',raw.firstMs??'');
  stamp('generation-ms',raw.ms);
  stamp('verified',!!result.verified);
  stamp('overflow',!!result.overflow);
  // If both texts match, the same words serve as draft and final. Make every
  // repair explicit, including changes to a conversational instruction.
  label.className='draft-label';
  label.textContent=changed?'Writer draft':ok?'Draft and reply · '+origin:'Writer · '+raw.status;
  if(changed){
    draft.className='raw edited';
    append(card,'small','Final reply · '+origin,'origin-label');
    append(card,'div',reply,'checked');
    if(reason&&reason!==reply&&!warning)append(card,'p',reason,'repair');
  }
  if(warning){
    stamp('revision-turn',warning.sourceTurn);
    stamp('revision-relation',warning.relation);
    const banner=append(card,'div','','revision-warning');
    append(banner,'strong','Possible change'+(correction?' · Message '+(warning.sourceTurn+1):''));
    append(banner,'p','The earlier answer may be out of date. Open Inspect to see what changed.');
  }
  if(parser.mode==='fallback')append(card,'p','Rules only · '+(parser.reason||'Reader unavailable'),'fallback');
  const choice=result.choice,copy=result.bound,context=result.context;
  const gate=context?.gate;
  if(result.thread)stamp('thread',true);
  if(gate){
    stamp('gate',gate.decision);
    stamp('gate-source',gate.source);
    if(Number.isFinite(gate.score))stamp('gate-score',gate.score);
  }
  if(context){
    stamp('context',!!context.active);
    if(context.active){
      stamp('source-turn',context.sourceTurn);
      stamp('detail',context.text);
      if(!warning){
        const point=append(card,'div','','cue-size reminder');
        append(point,'strong','Reminder · Message '+(context.sourceTurn+1));
        append(point,'span',context.text);
        append(point,'small','Added to the writer’s question. Check whether the reply used it.');
      }
    }else if(gate){
      const point=append(card,'div','','cue-size reminder withheld');
      append(point,'strong','No extra reminder');
      append(point,'span',result.history.length?'The writer can still read recent text.':'The writer received no earlier exchanges.');
    }
  }
  const title=actionNames[act]||act;
  const proposed=choice&&(actionNames[choice.action]||choice.action);
  if(choice){
    stamp('choice',choice.action);
    stamp('choice-active',!!choice.active);
    if(choice.active)stamp('changed',!!choice.changed);
    const point=append(card,'div','','cue-size decision');
    append(point,'strong',choice.active?'Response choice':'Action model suggestion');
    append(point,'span',proposed+(choice.active?'':' · unused'));
    if(choice.active&&!choice.changed)append(point,'small','The action cue was the same without the response classifier.');
    if(!choice.active&&choice.reason)append(point,'small',choice.reason);
  }
  if(copy){
    stamp('bound',copy.kind);
    const point=append(card,'div','','cue-size copied');
    append(point,'strong',copy.kind==='city'?'Copied from chat':'Copied for a question');
    append(point,'span',copy.slots.map(slot=>slot.text).join(' · '));
    append(point,'small',copy.kind==='city'?'Inspect shows where each word came from.':
      'The detail is still unknown. Only the name came from your message.');
  }
  const topic=result.topic;
  const hasTopic=topic&&Number.isInteger(topic.sourceTurn)&&topic.sourceTurn>=0&&result.evidence.length;
  if(topic){
    stamp('topic',topic.kind);
    stamp('when',topic.when);
    stamp('ask',!!topic.ask);
    if(hasTopic){
      stamp('source-turn',topic.sourceTurn);
      const point=append(card,'div','','cue-size topic');
      append(point,'strong',topic.ask?'Follow-up topic':'Earlier topic');
      append(point,'span',result.evidence[0].value);
    }
  }
  if(result.missingHint){
    stamp('missing',result.missingHint.relation);
    stamp('subject',result.missingHint.subject);
    if(!copy)append(card,'p','One link is missing. This question asks for a detail and does not save it.','missing');
  }
  const short=!warning&&result.evidence.length&&result.compression?.kind==='endpoint'?result.compression:null;
  if(short){
    stamp('compression',short.kind);
    stamp('original-cost',short.originalCost);
    stamp('used',short.used);
    const cue=append(card,'div','','cue-size');
    append(cue,'strong',result.evidence.length+' clues checked');
    append(cue,'span',short.originalCost+' → '+short.used+' evidence tokens');
    append(cue,'span',[result.evidence[0].subject,...result.evidence.map(edge=>edge.value)].join(' → '),'trail');
  }
  const refs=append(card,'div','','citations');
  const details=append(card,'details','');
  append(details,'summary','Inspect '+key+' · '+(choice?.active?proposed:title)+' · '+result.ids.length+' tokens');
  if(result.withdrawal||cutoff){
    stamp('private-through',result.withdrawal?cutoff+1:cutoff);
    append(details,'p',(result.withdrawal?'The writer saw a neutral request and no earlier chat. ':
      'This run masks messages and replies through message '+cutoff+'. The input may include placeholders. ')+
      privacyNote,'privacy-note');
  }else append(details,'p','The writer kept '+result.history.length+' of '+input.history.length+
    (input.history.length===1?' earlier exchange.':' earlier exchanges.')+' The reader considered '+
    (result.readTurns||0)+(result.readTurns===1?' user message.':' user messages.'));
  const detail=append(details,'div','','outcome');
  const text=(label,value,cls)=>{
    append(detail,'strong',label);
    append(detail,'div',value,cls);
  };
  const intent=result.intent||{};
  const score=value=>Number.isFinite(value)?Math.round(value*100)+'%':'';
  if(warning){
    text('Why Recall asked',reason||'An earlier message may have been corrected.');
    if(correction)text('Possible correction · Message '+(warning.sourceTurn+1),correction,'revision-source');
  }
  if(context){
    text('Reminder',context.active?(warning?'Sent before the final check. This detail is unconfirmed.':'Added to the question'):'No extra reminder');
    if(gate){
      const source={policy:'Rule',heuristic:'Heuristic',learned:'Learned decision'}[gate.source]||gate.source;
      text('Reader decision',source+' · '+(gate.decision==='send'?'Send':'Withhold'));
      if(context.kind&&context.kind!=='none')text('Selected detail',context.kind);
      if(Number.isFinite(gate.score)){
        const rounded=gate.score<.001?'Below 0.001':gate.score>.999?'Above 0.999':gate.score.toFixed(3);
        text('Decision score',rounded+' · A score of 0.5 or higher favours sending a reminder. This does not measure answer quality.');
        const signals=[gate.visible?'Visible in the recent chat':'Outside the recent chat',
          gate.explicit&&'Mentioned in the question',gate.competing&&'Another topic in view'];
        text('Signals',signals.filter(Boolean).join(' · '));
      }
    }
    if(context.reason)text('Why',context.reason);
    if(context.active){
      const detailSource=input.history[context.sourceTurn]?.[0]||'';
      const i=Number.isInteger(context.start)&&detailSource.slice(context.start,context.end)===context.text?
        context.start:detailSource.indexOf(context.text);
      const block=append(detail,'div','','context-detail');
      append(block,'strong','Message '+(context.sourceTurn+1)+(i>=0?' · '+i+'–'+(i+context.text.length):'')+(context.sourceTurn<result.dropped?
        ' · Outside the writer’s recent text':' · Also in the writer’s recent text'));
      if(i>=0&&context.text){
        append(block,'span',detailSource.slice(0,i));
        append(block,'mark',context.text);
        append(block,'span',detailSource.slice(i+context.text.length));
      }else append(block,'span',detailSource||'Earlier message unavailable');
      text('Reminder sent to the writer',context.cue||context.text);
    }
  }
  if(result.thread){
    const block=append(detail,'div','','prior-thread');
    append(block,'strong','Reader’s guesses before this message');
    renderSlots(block,result.thread,input.history);
  }
  text('Action',[act,intent.source,score(intent.confidence),intent.reason].filter(Boolean).join(' · '));
  if(choice){
    text('Action model',proposed+' · '+score(choice.confidence)+' · '+(choice.active?'Used':'Unused'),'choice-pick');
    if(choice.label&&choice.label!==choice.action)text('Predicted tone',choice.label);
    text('Model cue',choice.cue||'None');
    text('Effect',choice.active?(choice.changed?'The action or cue changed.':'The action and cue stayed the same.'):
      choice.reason||'No change.');
    text('What the score means','How strongly the small classifier favoured this response. A high score can still be wrong.');
  }
  if(copy){
    text('Direct copy',copy.kind==='city'?'The app copied the name and city from your messages into a sentence.':
      'The app inserted the person’s name into a question. It has no answer yet.');
    for(const slot of copy.slots){
      const line=append(detail,'div','','copy-detail');
      const i=slot.source==='question'?input.history.length:slot.sourceTurn;
      const source=i===input.history.length?input.question:input.history[i]?.[0];
      append(line,'strong',(slot.role==='person'?'Person':'City')+' · Message '+(i+1)+' · '+slot.start+'–'+slot.end);
      if(source&&source.slice(slot.start,slot.end)===slot.text){
        append(line,'span',source.slice(0,slot.start));
        append(line,'mark',slot.text);
        append(line,'span',source.slice(slot.end));
      }else append(line,'span','Source unavailable');
    }
    text('Before direct copy',copy.priorChecked||raw.text);
  }
  text('Reader',[parser.mode,parser.via,parser.reason].filter(Boolean).join(' · '));
  if(topic){
    text('Topic lookup',[topic.kind,topic.when,topic.ask?'Question requested':'Recall requested'].filter(Boolean).join(' · '));
    text('Writer hint',topic.cue||'No topic supplied','topic-cue');
  }
  if(result.missingHint){
    text('Missing detail',result.missingHint.subject+' · '+result.missingHint.relation,'gap');
    text('Writer hint',result.missingHint.cue||'None');
  }
  if(short){
    text('Short hint',short.cue,'cue-text');
    text('Why shorten it?',short.originalCost+' evidence tokens exceeded the '+result.reserve+
      ' reserved. The reader followed the full path and added the last fact in '+short.used+' tokens. Earlier messages may also appear in the writer input.');
  }
  const plan=result.plan||{};
  const chosen=key==='A'?null:plan.type==='event'?
    plan.anchor||(plan.expected==='holder'?result.value:null):plan.anchor||result.evidence[0]?.subject;
  if(chosen)text('Selected person',chosen);
  text('Evidence · '+state,result.reason||result.value||'No verified fact','evidence');
  if(result.evidence.length){
    const path=result.evidence.flatMap((row,i,rows)=>row.action?
      [row.actor,row.action,row.object,row.recipient].filter(Boolean):
      i&&row.subject===rows[i-1].value?[row.relation,row.value]:[row.subject,row.relation,row.value]).join(' → ');
    append(detail,'div',path,'path');
    const seen=new Set();
    for(const [i,row] of result.evidence.entries())seen.add(cite(detail,row,result,input,i+1));
    for(const ref of seen)append(refs,'span',ref,'trace');
  }
  if(result.overflow)append(refs,'span','Checker only · Extra context exceeded the writer budget','trace fallback');
  else if(result.evidence.length&&state!=='verified')append(refs,'span','Checker only · No complete proof added','trace fallback');
  if(result.focus&&result.verified){
    text('Answer source',result.focus.kind==='project'?'Project name from the chat':'Topic from the chat');
    text('What was checked','The wording matched a message in this chat. Only explicit approval adds a fact to memory.');
  }
  if(!changed&&result.failure)append(detail,'p',result.failure);
  if(raw.error)append(card,'p',raw.error);
  const line=(label,value)=>{
    append(details,'strong',label);
    append(details,'pre',value);
  };
  line('Writer input'+(result.clipped?' · '+result.clipped+' leading tokens clipped, see IDs':''),result.prompt);
  line('Input IDs',result.ids.join(' '));
  line('Generated IDs',raw.tokens.join(' '));
  const skipped=input.history.slice(cutoff,result.dropped);
  line('Earlier exchanges outside the prompt',skipped.length?JSON.stringify(skipped):'None');
  line('Budget',result.cost+' added tokens · '+(result.overflow?result.wanted+' requested, omitted':'within limit')+' · '+result.reserve+' reserved');
  line('Approved facts',usesMemory(key)?input.facts.map(r=>r.subject+' / '+r.relation+' / '+r.value+' · r'+r.revision).join('\n')||'None':'Unavailable');
  line(warning?'Plan before final review':'Plan',key==='A'?'Unavailable':JSON.stringify(result.plan));
  line('Ordered links',key==='A'||key==='B'?'Unavailable':result.evidence.map(r=>r.id+' · '+r.source+' · '+(r.span||r.sourceTurn)).join('\n')||'None');
  line('Cell reads',usesMemory(key)?result.evidence.filter(r=>r.source==='cell').map(r=>
    r.id+' · cell '+r.index+' · rank '+r.rank+' · r'+r.revision+' · '+r.sourceTurn).join('\n')||'None':'Unavailable');
  line('Action cue',result.cue||'None');
  line('Parsed clauses',parser.frames?.length?JSON.stringify(parser.frames,null,2):'None');
  if(result.events?.length)line('Temporary events and links',JSON.stringify({events:result.events,links:result.edges||[]},null,2));
  line('Writer and reader',edition.label+'\nAction model '+edition.choicePolicy+' · '+edition.choiceParameters+' parameters'+'\nWriter '+edition.writer+'\nParent '+edition.parent+'\nReader '+edition.reader+'\nReminder weights '+edition.gate);
  const count=raw.tokens.length-(raw.tokens.at(-1)===3?1:0);
  line('Greedy · Seed '+result.seed,raw.status+' · '+count+' reply tokens'+(count===96?' · length limit':''));
  line('Ternary writer','The linear layers use three values (−1, 0, +1) per weight and a learned scale per block. The embedding table uses 8-bit values.');
  line('Model storage',String(edition.parts[0][1])+' bytes packed · '+String(edition.ram)+' bytes of decoder memory');
  line('Timing','Parser '+ms(parser.ms)+' · Other lookup '+ms(Math.max(0,result.ms-(parser.ms||0)))+
    ' · First token '+ms(raw.firstMs)+' · Generation '+ms(raw.ms));
  if(result.thread&&ok&&!input.compare){
    action(card,'Compare 7.1 and 7.0 readers',()=>run(false,false,original,'context'),'compare-context');
  }
  if(choice?.active&&ok&&!input.compare){
    action(card,'Compare response choice on and off',()=>run(false,false,original,'choice'),'compare-choice');
  }
  if(copy&&ok&&!input.compare){
    action(card,'Compare direct copy on and off',()=>run(false,false,original,'copy'),'compare-copy');
  }
  if(short&&ok&&!input.compare){
    action(card,'Compare with and without the hint',()=>run(false,false,original),'compare-hint');
  }
  if(hasTopic&&ok&&!input.compare){
    action(card,'Compare topic lookup on and off',()=>run(false,false,original,'topic'),'compare-topic');
  }
  return [input.question,reply,origin,raw.text];
}

function capture(compare){
  const dialogue=chats[mode].slice();
  const history=dialogue.map(([q,a])=>[q,compare?'Okay.':a]);
  const prepared=scenario&&examples[scenario.key][scenario.step]===entry.value.trim()?scenario:
    scenario&&guides[scenario.key]?{...scenario,edited:true}:null;
  const members=compare?keys:[mode],memory=members.some(usesMemory);
  return {question:entry.value.trim(),members,dialogue,history,compare,seed:0,prepared,
    snapshot:memory?w.snapshot():null,facts:memory?w.entries():[]};
}
async function run(compare=false,replay=false,paired=null,variant='hint'){
  if(running||saving||!w||!model||replay&&!last)return;
  // Replay the same prompt and exact dialogue twice without updating either.
  // Every comparison starts from the same turn. The second run disables a single option.
  if(paired&&(review||last!==paired||paired.members[0]!==mode))return;
  const input=paired?{...paired,compare:true,paired:variant,members:[mode,mode]}:
    replay?last:capture(compare);
  if(!input.question||encode(input.question).length>158)return;
  if(damaged&&input.members.some(usesMemory))return;
  chatPrompt();
  running=true;
  stop=false;
  last=input;
  controls();
  status('');
  el('stop').focus();
  hideSuggestions();
  el('guide').hidden=true;
  scenario=null;
  let completed=0;
  const drafts=[],cues=[],actions=[],prompts=[],replies=[];
  let note;
  try{
    if(input.compare){
      feed.textContent='';
      feed.className=input.paired?'compare paired':'compare';
      note=append(feed,'small',input.paired?'Same writer, history and question. Comparing the two drafts…':
        'Read only · Same visible turns and question. '+(input.history.length?'Prepared “Okay.” replaces earlier generated replies.':''),'note');
    }else{
      chats[mode]=input.dialogue.slice();
      renderHistory(false);
    }
    if(input.prepared)append(feed,'small',input.prepared.edited?'Edited example':'Suggested message','suggested');
    append(feed,'div',input.question,'question');
    const grid=append(feed,'div','','results');
    for(const key of input.members){
      if(stop)break;
      const withoutHint=input.paired&&completed===1;
      const toggle=withoutHint?'off':'on';
      const step=input.paired==='context'?(withoutHint?'7.0 reader':'7.1 reader'):input.paired?trials[input.paired][0]+' '+toggle:key+' · '+modes[key][0];
      el('step').textContent='Running '+(completed+1)+' of '+input.members.length+' · '+step;
      const at=performance.now();
      const card=append(grid,'article','','answer');
      card.setAttribute('data-result',key);
      if(input.paired){
        card.setAttribute('data-trial',input.paired);
        card.setAttribute('data-enabled',toggle);
        if(input.paired==='topic'||input.paired==='hint')card.setAttribute(input.paired==='topic'?'data-lookup':'data-hint',toggle);
      }
      if(input.compare)append(card,'h3',step);
      const label=append(card,'small','Generating…','byline');
      const draft=append(card,'div','Reading…','raw');
      draft.setAttribute('aria-live','polite');
      if(!input.compare)feed.scrollTop=feed.scrollHeight;
      const request={history:input.history,question:input.question,seed:input.seed};
      if(usesMemory(key))request.snapshot=input.snapshot;
      const disabled=withoutHint?input.paired:'';
      const t=await prepare(request,key,{full:key==='A'&&!input.compare,compressionOff:disabled==='hint',
        topicsOff:disabled==='topic',choiceOff:disabled==='choice',spansOff:disabled==='copy',contextOff:disabled==='context'});
      const raw=await generate(t,model,{stopped:()=>stop});
      if(stop)raw.status='cancelled';
      if(usesMemory(key))await store?.check();
      const result=await finish(t,raw,usesMemory(key)?w.snapshot():undefined);
      if(result.stale){
        draft.textContent=raw.text||'No completed draft.';
        label.textContent='Draft withheld · Memory changed';
        append(card,'p','Ask again to check against the current facts.','repair');
        card.setAttribute('data-status','stale');
        last=null;
        status('Memory changed. Nothing was added to this chat.');
        return;
      }
      card.setAttribute('data-status',raw.status);
      label.textContent=raw.status==='ok'?'Generated':raw.status;
      draft.textContent=raw.text||'No reply';
      if(raw.status==='cancelled'){draft.textContent='Stopped.';break}
      const exchange=display(card,result,input,draft,label);
      if(input.paired&&raw.status==='ok'){
        drafts.push(raw.text);
        prompts.push(t.prompt);
        replies.push(exchange[1]);
        cues.push(t.cue||'');
        actions.push(actionNames[t.action]||t.action||'No action');
      }
      card.setAttribute('data-ms',String(performance.now()-at));
      if(!input.compare&&raw.status==='ok'){
        if(t.withdrawal&&review){
          discard();
          notice('Earlier fact proposals dismissed. Approved facts are unchanged.');
        }
        chats[mode].push(exchange);
        if(!replay||entry.value.trim()===input.question)entry.value='';
      }
      completed++;
    }
    if(input.paired)note.textContent=drafts.length===2?
      (drafts[0]===drafts[1]?'The drafts match. ':'The drafts differ. ')+
        (input.paired==='choice'?(cues[0]===cues[1]?'Same cue in both runs. ':'The action cue changed. '):'')+
        (input.paired==='context'?((prompts[0]===prompts[1]?'Same writer input. ':'Writer inputs differ. ')+
          (replies[0]===replies[1]?'Same final reply. ':'Final replies differ. ')):'')+
        (input.paired==='context'&&actions[0]!==actions[1]?'The action changed from “'+actions[0]+'” to “'+actions[1]+'”. ':'')+
        trials[input.paired][1]:
      'Comparison incomplete. Replay to try both runs again.';
    status(stop?'Stopped. Replay to replace this run.':
      input.paired?'Your chat and memory stayed the same.':
      input.compare?'Compared all four modes. No changes to chat or memory.':'');
    if(!input.compare)feed.scrollTop=feed.scrollHeight;
    else feed.scrollTop=0;
    if((!input.compare||input.paired)&&completed&&!replay&&!stop&&input.prepared&&chats[mode].length>input.dialogue.length){
      const {key,step}=input.prepared;
      if(key==='profile')profilePrompts(false);
      if(sequences[key]&&step+1<examples[key].length){
        const panel=el('suggestions');
        panel.hidden=false;
        const next=examples[key][step+1];
        if(examples[key].length>3)append(panel,'span','Next · '+(step+2)+' / '+examples[key].length);
        const story=(key==='chain'&&step===3)||(key==='hobby'&&step===1);
        action(panel,story?'Interrupt with a short story':next,()=>example(key,step+1));
      }else if(sequences[key]){
        const check={
          drop:'Inspect the writer input. Earlier messages and replies are masked. Only new exchanges can be saved.',
          rename:'Did Recall ask about the change and use the title you confirmed in message 4?',
          relocate:'Does the reply now use the city you confirmed in message 4?',
          signal:'Compare the clues the writers received. Did each reply ask about kayaking?',
          distance:'Inspect the project name and source. Does the name appear outside the writer’s recent text?',
          glass:'Was the new name retained after the interruption? Check Chat details and the reply.',
          kayak:'Check whether the old topic is still in the writer input, even when no reminder was sent.',
          bread:'Did the writer return to the sticky dough after the walk?',
          photo:'Compare the 7.1 and 7.0 readers. Did the detail make the response more useful?',
          news:'Look for a greeting, a reaction and a goodbye. Is each one a good fit?',
          choose:'Compare response choice on and off. Does the draft do what you requested?',
          spell:'Open Inspect to match each copied word to your messages. Look at the draft too.',
          bake:'The count measures exact repeats. Are the different replies useful too?',
          hobby:'Compare topic lookup on and off. Is the question about the first hobby?',
          names:'Check the full name and the accent marks. Inspect shows both supporting messages.',
          tastes:'Check which message supports the current preference.',
          pivot:'Did the writer ask about the photo? Inspect shows the last instruction it followed.',
          move:'Open Inspect and check the source. New chat leaves approved facts available to B and D.',
          chain:'Open Inspect to see which clues the reader followed and what the writer received.',
          goodbye:'Did the writer end the conversation? Open Inspect and look for the close action.',
          home:'Open Inspect to see which evidence was available. New chat keeps only approved facts.',
          friend:'Look for the friendship and the corrected address in Inspect.'
        };
        status(check[key]||'Open Inspect to compare the writer’s recent text with the evidence it received.');
      }
    }
  }catch(error){
    status(error.message);
    if(input.snapshot){
      feed.textContent='';
      append(feed,'p','Reply withheld. '+error.message,'repair');
      last=null;
    }
  }finally{
    running=false;
    controls();
    if(!input.compare)entry.focus();
  }
}
for(const button of document.querySelectorAll('[data-mode]')){
  button.addEventListener('click',()=>{
    if(running||saving)return;
    chatPrompt();
    mode=button.getAttribute('data-mode');
    last=null;
    hideSuggestions();
    renderHistory();
    status('Each mode keeps its own chat.');
    controls();
  });
}
for(const button of document.querySelectorAll('[data-example]')){
  button.addEventListener('click',()=>example(button.getAttribute('data-example')));
}
el('reset').addEventListener('click',newChat);
el('send').addEventListener('click',()=>run());
el('compare').addEventListener('click',()=>run(true));
el('retry').addEventListener('click',()=>run(false,true));
el('stop').addEventListener('click',()=>{stop=true;el('step').textContent='Stopping…';controls()});
el('review').addEventListener('click',inspect);
el('clear').addEventListener('click',()=>confirm('Clear 7.1 approved facts, drafts, open chats and the saved chat? Exported copies stay separate.',()=>w.clear(),'Workspace cleared.'));
el('sleep').addEventListener('click',()=>change(()=>w.sleep(),'Sleep finished.'));
el('export').addEventListener('click',()=>{
  box.value=JSON.stringify(approvedState());
  el('restore').textContent='';
  controls();
  box.focus();
  box.select?.();
});
el('import').addEventListener('click',checkImport);
box.addEventListener('input',()=>{el('restore').textContent='';controls()});
entry.addEventListener('input',()=>{
  chatPrompt();
  if(entry.value.trim())hideSuggestions();
  if(scenario&&!guides[scenario.key]&&entry.value.trim()!==examples[scenario.key][scenario.step]){
    scenario=null;
    el('guide').hidden=true;
  }
  controls();
});
entry.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){
    event.preventDefault();
    if(!el('send').disabled)run();
  }
});
async function boot(){
  controls();
  // The host assigns an isolated storage origin per SoftN app ID. Imported
  // files receive an archive-specific origin, separate from either web app.
  try{store=await openStore()}catch{store=null}
  const persistence={save:store?.save,clear:store?.clear};
  try{
    const initial=store?.initial===undefined?undefined:JSON.parse(store.initial);
    if(initial!==undefined&&!initial)throw Error();
    w=await workspace({...persistence,initial});
  }catch{
    w=await workspace(persistence);
    damaged=true;
  }
  memory();
  controls();
  try{
    model=await start(edition);
    el('online').textContent='On device · ZIPP';
  }catch(error){
    el('online').textContent='Writer unavailable';
    status('Open with a SoftN player that supports WebAssembly SIMD. '+error.message);
  }
  controls();
}
boot().catch(error=>{el('online').textContent='Unavailable';status(error.message)});
