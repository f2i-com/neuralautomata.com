import {write} from './writer/write.mjs';
import {example,createNetwork} from './text/network.mjs';

export function writer(root,grid,tick,goOpen){
  const $=id=>root.getElementById(id);
  const set=(id,text)=>{$(id).textContent=text};
  const hide=(id,v)=>{$(id).hidden=!!v};
  const mark=(id,k,v)=>$(id).setAttribute(k,String(v));
  let people=[],facts=[],person='Mira',page=0,part=0,variant=1,details=false;
  let model=null,sample=0,fitting=false,summary='';
  function pager(key,n,k,length){
    hide(key+'-pages',length<=k);
    set(key+'-page',(n+1)+' / '+Math.ceil(length/k));
    $(key+'-prev').disabled=!n;
    $(key+'-next').disabled=(n+1)*k>=length;
  }
  function render(){
    for(let i=0;i<6;i++){
      const name=people[page*6+i];
      hide('author'+i,!name);
      set('author'+i,name||'');mark('author'+i,'aria-pressed',name===person);
    }
    pager('author',page,6,people.length);
    const all=facts.filter(r=>r.subject===person);
    if(part*5>=all.length)part=0;
    pager('source',part,5,all.length);
    const group=all.slice(part*5,part*5+5);
    const lines=group.map(r=>write(r,variant));
    for(let i=0;i<5;i++){
      const r=group[i];
      hide('line'+i,!r);set('attribute'+i,r?.relation||'');set('term'+i,r?.value||'');
    }
    const checked=lines.filter(x=>x.generated).length;
    set('passage',lines.length?lines.map(x=>x.text).join(' '):'Teach a fact in Open memory to write your first sentence.');
    set('guard-note',lines.length?checked+' of '+lines.length+' sentences passed the wording check. '+(checked===lines.length?'Names and values come straight from memory.':'The rest quote the saved field directly.'):'No saved facts yet.');
    set('word-trace',lines.map(x=>x.rawTokens.join(' ')).join('\n'));
    $('write-more').disabled=!checked;$('use-records').disabled=!facts.length;
    hide('explain-words',!lines.length);hide('word-explain',!details||!lines.length);
    set('explain-words',details?'Hide the model’s words ↑':'Show the model’s words ↓');
    mark('explain-words','aria-expanded',details);
  }
  for(let i=0;i<6;i++)$('author'+i).onclick=()=>{person=people[page*6+i];variant=1;part=0;render()};
  for(const dir of ['prev','next']){
    const d=dir==='next'?1:-1;
    $('author-'+dir).onclick=()=>{page+=d;person=people[page*6];part=0;render()};
    $('source-'+dir).onclick=()=>{part+=d;render()};
  }
  $('write-more').onclick=()=>{variant=variant%3+1;render()};
  $('go-open').onclick=goOpen;
  $('explain-words').onclick=()=>{details=!details;render()};
  function progress(n){
    for(let i=0;i<16;i++)mark('epoch'+i,'data-lit',i<n?'yes':'no');
  }
  let quiz=[],index=0;
  function grade(){
    const item=quiz[index];
    const correct=quiz.filter(x=>x.correct).length;
    set('quiz-total',correct+' of '+quiz.length+' endings recalled on the training sentences.');
    set('quiz-case','“'+(item.cue?item.cue+' ':'')+'…” → '+(item.predicted==='.'?'stop':item.predicted)+
      (item.correct?'  ✓':'  ·  Expected “'+item.expected+'”.'));
    set('quiz-note',item.ambiguous?'These same last words had different endings. Earlier words are out of view.':item.correct?'The most likely word matches the training line. A sampled draft can still vary.':'The highest scoring word missed this ending. Try a shorter sentence or repeat this example.');
    set('quiz-number',(index+1)+' / '+quiz.length);
    $('quiz-prev').disabled=index===0;$('quiz-next').disabled=index===quiz.length-1;
    hide('recall-quiz',false);
  }
  $('quiz-prev').onclick=()=>{if(index>0){index--;grade()}};
  $('quiz-next').onclick=()=>{if(index+1<quiz.length){index++;grade()}};
  function clear(message){
    quiz=[];index=0;hide('recall-quiz',true);
    model=null;summary='';sample=0;progress(0);
    hide('draft-area',true);hide('distribution',true);set('draft','');set('next-words','');
    set('model-count','Local training');
    set('training-notice',message||'Use two or more sentences. Training stays on this device and resets on reload.');
  }
  function corpus(text,message){
    if(fitting)return;
    $('training-text').value=text;$('prefix').value='';clear(message);
  }
  $('training-text').value=example;
  $('training-text').oninput=()=>{if(!fitting)clear()};
  $('use-examples').onclick=()=>corpus(example);
  $('erase-draft').onclick=()=>corpus('');
  $('use-short').onclick=()=>corpus([
    'Mira likes pears.', 'Leo likes plums.', 'Nia likes peaches.', 'Finn likes grapes.',
    'Mira usually asks for pears.', 'Leo usually asks for plums.', 'Nia usually asks for peaches.', 'Finn usually asks for grapes.'
  ].join('\n'),'Try “Mira likes” and “Mira usually asks for”. Train once, then change the opening and choose Write again.');
  $('use-records').onclick=()=>{
    const rows=[...facts.filter(r=>r.subject===person),...facts.filter(r=>r.subject!==person)].slice(0,10);
    const text=rows.map((r,i)=>write(r,i%3+1).text).join('\n');
    corpus(text,'Copied '+rows.length+' of '+facts.length+' facts into the training text. You can edit these sentences independently.');
  };
  function draft(){
    if(!model||fitting)return;
    const prefix=$('prefix').value.trim();
    try{
      let result;
      const prior=sample?$('draft').textContent:'';
      for(let i=0;i<6;i++){
        result=model.generate(prefix,++sample);
        if(result.text&&result.text!==prior)break;
      }
      set('draft',result.text||'The model chose to stop. Try another opening.');
      set('copy-status',result.repeated?'Exact repeat':'Unchecked');
      hide('draft-area',false);hide('distribution',false);
      set('prefix-title',prefix?'Next word after “'+prefix+'”':'Likely first words');
      set('next-words',result.chosen[0].options.map(x=>(x.word==='.'?'Stop':x.word)+'  '+(100*x.p).toFixed(1)+'%').join('   ·   '));
      set('training-notice',summary);
    }catch(e){
      set('training-notice',summary+' '+e.message);set('draft','Edit the opening and choose Write again.');
      set('copy-status','');hide('distribution',true);hide('draft-area',false);
    }
  }
  $('new-draft').onclick=draft;
  $('fit').onclick=async()=>{
    if(fitting)return;
    clear('Starting training…');fitting=true;
    const controls=['fit','use-examples','use-records','use-short','erase-draft','training-text','prefix'];
    for(const id of controls)$(id).disabled=true;
    try{
      const n=createNetwork($('training-text').value);
      set('model-count',n.parameters+' parameters');
      const before=n.loss();
      for(let pass=1;pass<=16;pass++){
        set('training-notice','Training · pass '+pass+' of 16');
        for(let j=0;j<n.size;j+=32){
          await tick();
          n.advance(Math.min(32,n.size-j));
        }
        progress(pass);
      }
      summary='16 passes · training loss '+before.toFixed(2)+' → '+n.loss().toFixed(2)+'. Lower means a closer fit to your sentences.';
      await tick();
      quiz=n.endings();grade();model=n;
    }catch(e){clear(e.message)}
    finally{
      fitting=false;
      for(const id of controls)$(id).disabled=false;
      $('use-records').disabled=!facts.length;
    }
    draft();
  };
  return ()=>{
    set('scene-state','On-device writing');
    facts=grid.entries();people=[...new Set(facts.map(r=>r.subject))];
    if(!people.includes(person))person=people[0];
    page=Math.max(0,Math.floor(people.indexOf(person)/6));render();
    $('use-records').disabled=fitting||!facts.length;
  };
}
