import {createLab} from './discovery/lab.mjs';

const key='na-arts-visits-v1';
const outcome={confirmed:'Confirmed',refuted:'Refuted',abstained:'Waited'};
const initial=s=>s?Array.from(s)[0].toUpperCase():'?';
const desc=e=>e.person+' + '+e.partner+' · '+e.features.join(' / ');
const explain=p=>p.partner?p.person+' and '+p.partner+' will '+p.action+' together.':'Waiting for more evidence';
const numbers=p=>p.evidence.length?'Visits '+p.evidence.map(k=>'#'+k).join(', '):'No earlier matches';

export async function discovery(root,runtime){
  const $=id=>root.getElementById(id);
  const set=(id,text)=>{$(id).textContent=text};
  const hide=(id,condition)=>{$(id).hidden=!!condition};
  const mark=(id,attr,val)=>$(id).setAttribute(attr,String(val));
  const lab=await createLab(runtime);
  let s=lab.snapshot(),busy=false,selection=null,records=[],page=0,editing=null;
  let saved=true;
  try {
    const raw=localStorage.getItem(key);
    if(raw)s=await lab.load(JSON.parse(raw));
  }catch{saved=false}
  function store(){
    try{localStorage.setItem(key,JSON.stringify(lab.save()));saved=true}catch{saved=false}
  }
  function showVisits(){
    const selected=s.concepts.find(c=>c.id===selection);
    records=s.events.filter(e=>!selected||e.concept===selection).reverse();
    if(page*4>=records.length)page=0;
    const relevant=s.links.filter(l=>!selected||l.concept===selection);
    set('discovered-links',relevant.length?relevant.map(l=>l.person+' + '+l.partner+'  ·  '+l.support+'/'+l.total).join('   /   '):'No consistent pairing yet.');
    set('group-hint',selected?'Group '+selected.id+' · '+selected.actionSupport+' of '+selected.support+' visits included “'+selected.features[2]+'”. Select it again to see all groups.':'All groups. The number beside a pairing counts matches in the last three relevant visits.');
    set('event-count',records.length+' visits');
    for(let i=0;i<5;i++){
      const c=s.concepts[i];
      hide('group'+i,!c);
      if(!c)continue;
      mark('group'+i,'aria-pressed',selection===c.id);
      set('glyph'+i,c.id);
      set('features'+i,c.features.join(' · '));set('seen'+i,c.support+' visits');
    }
    for(let i=0;i<4;i++){
      const e=records[page*4+i];
      hide('record'+i,!e);
      if(!e)continue;
      set('entry-id'+i,'#'+e.id);
      set('pair'+i,e.person+' + '+e.partner);
      set('trace'+i,e.features.join(' · '));
      mark('record'+i,'data-evidence',!!s.pending?.evidence.includes(e.id));
    }
    hide('notes-pages',records.length<=4);
    set('notes-number',(page+1)+' / '+Math.ceil(records.length/4));
    $('notes-next').disabled=(page+1)*4>=records.length;
    $('notes-prev').disabled=page===0;
  }
  function show(){
    const p=s.pending,l=s.last;
    set('scene-state',saved?'Local observations':'This visit only');
    set('visit-total',s.round+' of '+s.total+' seen');
    set('visit-index',p?'Prediction · Visit '+p.id:'Session complete');
    set('visitor-name',p?.person||'End');set('visitor-icon',p?initial(p.person):'✓');
    set('visitor-partner',p?p.partner||'Uncertain':'Done');set('visitor-icon-2',p?initial(p.partner):'✓');
    set('visitor-cue',p?.cue||'All visits');
    set('prediction-line',p?explain(p):'All visits reviewed');
    set('forecast-note',p?p.reason+(p.partner?' '+p.support+' of '+p.total+' recent meetings support this pairing.':''):'Start again or change the evidence to see how the patterns change.');
    set('forecast-evidence',p?numbers(p):'');
    set('reveal',p?'Reveal next visit →':'Start again');
    set('outcome-label',l?'Visit '+l.event.id+' · What happened':'Test a prediction');
    set('outcome-flag',l?outcome[l.status]:'');
    mark('outcome-flag','data-status',l?.status||'waiting');
    set('outcome',l?desc(l.event)+'. '+(l.prediction.partner?'Recall predicted '+l.prediction.partner+' and “'+l.prediction.action+'”.':'No prediction was made.'):'The partner and action are hidden. Reveal a visit to check both, then watch the next prediction change.');
    set('v-yes',s.scores.confirmed);set('v-no',s.scores.refuted);set('v-wait',s.scores.abstained);
    set('concept-count',s.concepts.length+' groups');
    showVisits();
  }
  function close(){editing=null;hide('edit-visit',true)}
  async function run(id){
    if(busy)return;
    busy=true;mark('discover-lab','aria-busy',true);
    try{
      if(id==='try-cue'){
        const p=await lab.predict($('try-who').value,$('try-what').value);
        set('try-result',explain(p)+' '+(p.partner?numbers(p):p.reason));hide('try-result',false);return;
      }
      if(id.startsWith('record')){
        editing=records[page*4+Number(id.slice(6))];
        if(!editing)return;
        set('revise-name','Partner at visit '+editing.id+' with '+editing.person);
        $('revise-val').value=editing.partner;hide('edit-visit',false);
        $('edit-visit').scrollIntoView?.({block:'nearest'});return;
      }
      if(id.startsWith('group')){
        close();
        const group=s.concepts[Number(id.slice(5))].id;
        selection=selection===group?null:group;page=0;
        showVisits();return;
      }
      if(id.startsWith('notes-')){
        close();page+=id==='notes-prev'?-1:1;showVisits();return;
      }
      if(id==='revise-close'){close();return}
      let notice='';
      if(id==='reveal'&&s.pending)s=await lab.next();
      else if(id==='visit-reset'||id==='reveal'){
        s=await lab.reset(12);$('try-who').value='Mira';$('try-what').value='cello';
        notice='Restarted with the original twelve visits.';
      }else if(editing){
        const corrected=$('revise-val').value.trim();
        if(id!=='retract'&&(!corrected||corrected.toLowerCase()===editing.person.toLowerCase()))throw Error('Enter a different partner’s name.');
        s=id==='retract'?await lab.remove(editing.id):await lab.revise(editing.id,{partner:corrected});
        notice='Visit '+editing.id+(id==='retract'?' removed.':' corrected.')+' Recall reviewed the evidence again. Earlier scores stay on record.';
      }else return;
      close();page=0;selection=s.pending?.concept||null;
      hide('try-result',true);
      set('event-message',notice||'These are synthetic visits. A repeated pairing only shows that two people met.');
      store();show();
    }catch(error){
      if(id==='try-cue'){hide('try-result',false);set('try-result',error.message)}
      else set('event-message',error.message||'Try another observation.');
    }finally{busy=false;mark('discover-lab','aria-busy',false)}
  }
  for(const id of ['visit-reset','reveal','try-cue','notes-prev','notes-next','revise-close','revise-save','retract',
    ...Array.from({length:5},(_,i)=>'group'+i),...Array.from({length:4},(_,i)=>'record'+i)])$(id).onclick=()=>run(id);
  selection=s.pending?.concept||null;
  return show;
}
