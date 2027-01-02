/* Explicit, memory-only, reversible vocabulary. All imported data is re-parsed. */
(function(root){
'use strict';
function create(){
 let stack=[],active=[],history=[],draft=null,serial=0;
 const copy=xs=>xs.map(x=>({...x}));
 function run(m){
  const op=m.op;
  let changed=false,conflict=null;
  if(op==='preview'){
   draft=null;
   const definition=String(m.record?.definition??m.definition??'').trim();
   const hit=definition.match(/^A ([a-z]{3,25}ed) B means (A|B) helped (B|A)\.?$/i);
   if(!hit||hit[2].toUpperCase()===hit[3].toUpperCase())throw Error('Use “A daxed B means A helped B.” or reverse A and B on the right.');
   const term=hit[1].toLowerCase(),base=term.slice(0,-2);
   if(/^(?:help|assist|aid|offer|promis|liv|mov|visit|report|claim|manag|fail|trust|follow|work|ask|want|plan|intend|tri|agre|deni|quot|explain|confirm|support|stat|mention|announc|not|request|volunteer|alleg)$/.test(base))throw Error('Choose an invented term, not a built-in predicate.');
   conflict=active.find(x=>x.term===term);
   const inverse=hit[2].toUpperCase()==='B';
   draft={id:'lesson-'+(++serial),term,base,inverse,relation:'helps',definition,source:m.record?'import':'user',scope:'session',version:serial,
    slots:inverse?['B','A']:['A','B'],confirmed:false,prior:conflict?.id||null,completion:'Requires support outside negation, reporting, modality and proposals.'};
  }else if(!['list','export'].includes(op)){
   if(m.confirmed!==true)throw Error('Explicit confirmation required.');
   if(op==='reset'){stack=[];active=[];history=[]}
   else if(op==='undo'){
    if(!stack.length)throw Error('There is no active change to undo.');
    active=stack.pop();history.push({op,version:++serial,restored:active.map(x=>x.id)});
   }else if(op==='drop'){
    const hit=active.find(r=>r.id===m.lessonId);
    if(!hit)throw Error('Unknown lesson.');
    stack.push(copy(active));active=active.filter(x=>x!==hit);history.push({...hit,op,confirmed:false});
   }else if(op==='confirm'){
    if(!draft||m.lessonId!==draft.id)throw Error('Preview this definition first.');
    if(draft.prior&&!m.replace)throw Error('Confirm replacement of the existing definition.');
    stack.push(copy(active));active=active.filter(x=>x.term!==draft.term);
    const lesson={...draft,confirmed:true};active.push(lesson);history.push({...lesson,op});
   }else throw Error('Unknown lesson operation.');
   draft=null;changed=true;
  }
  return {type:'lessons',lessons:copy(active),history:copy(history),proposal:draft?{...draft}:null,conflict:conflict||null,changed};
 }
 return {run,active:()=>copy(active)};
}
root.Lessons24={create};
})(globalThis);
