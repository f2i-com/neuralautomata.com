import assert from 'node:assert/strict';
import {interpret} from './language.mjs';
import {prepare,workspace,finish} from './core.mjs';
const w=await workspace();
const rows=[];
const add=(text,q,value,notes='')=>rows.push([Array.isArray(text)?text:[text],q,value,notes]);
for(const [f,a,b] of [['day','Monday','Friday'],['room','Orchid','Maple'],['colour','green','blue'],['destination','Hobart','Perth']]){
  for(const [x,y] of [[a,b],[b,a]]){
    const line='The '+f+' is not '+y+' but '+x+'.';
    add(line,'What is the '+f+' now?',x);
    add(line,'Is '+y+' ruled out?','yes');
    add(line,'Is it '+y+'?','no');
    add(line,'Is '+x+' ruled out?','no');
    add(line,'Is it '+x+'?','yes');
    add('The '+f+' is '+x+', not '+y+'.','What is the '+f+' now?',x);
  }
}
add('Ari lent Bea the key.','Who borrowed the key?','Bea');
add('Bea lent Ari the key.','Who lent the key?','Bea');
add('Ari lent the key to Bea.','Who lent the key?','Ari');
add('The key was lent to Bea by Ari.','Who borrowed the key?','Bea');
add('The key was borrowed by Bea from Ari.','Who lent the key?','Ari');
add('Bea borrowed the key from Ari.','Who did Bea borrow the key from?','Ari');
add('Lee visited Perth but lives in Hobart.','Where does Lee live?','Hobart');
add('Lee visited Perth but lives in Hobart.','Which city did Lee visit?','Perth');
const denial=['It is Monday.','It’s no longer Monday.','Would Friday work?'];
add(denial,'What is the day now?',null);
add([...denial,'Make it Friday.'],'What is the day now?','Friday');
add(['It is Monday.','It might be Tuesday.'],'Is it still Monday?','yes');
add(['It used to be Monday.','Make it Friday.'],'Is it Monday?','no');
add(['It is Monday.','It is not Monday.'],'Is Monday ruled out?','yes');
add(['It is not Monday.'],'Is it Friday?',null);
add('Leo lives in Perth.','Where do they live?',null);
add(['Mira is friends with Leo.','Leo lives in Perth.'],'Where do they live?','Perth');
add(['Mira is friends with Leo.','Mira is friends with Joy.'],'Where do they live?',null,'clarify');
add(['Mira lives in Hobart.','Joy lives in Perth.','Where does Mira live?','Cheers!'],'What about Joy?','Perth');
add(['Mira lives in Perth.','Joy lives in Hobart.','Where does Mira live? Who is her friend?'],'What about Joy?',null);
add(['Suggest a fix.','Actually, just listen.'],'Can we continue?','listen');
add(['Just listen.','Actually, suggest a fix.'],'Can we continue?','suggest');
add(['Draft an email.','Please summarise instead.'],'Can we continue?','summarise');
add(['Mira is friends with Joy.','Joy is friends with Mira.','Mira lives in Perth.'],"Where does Mira's friend's friend live?",'Perth');
add(['Mira is friends with Joy.','Joy is friends with Mira.','Joy lives in Perth.'],"Where does Mira's friend's friend's friend live?",'Perth');
add([], "Where does Mira's friend's friend's friend's friend live?",null);
add(['Mira lives in Perth.','Mira lives in Hobart.'],'Where does Mira live?',null,'clarify');
add(['Mira lives in Perth.','Mira no longer lives in Perth.'],'Where does Mira live?',null);
add(['Mira used to live in Perth.','Mira lives in Hobart.'],'Where did Mira use to live?','Perth');
add(['Mira lives in Perth.','Mira might live in Hobart.'],'Where does Mira live?','Perth');
add('Mira lives in Perth.','Does Mira live in Hobart?','no');
add('Does Mira live in Hobart?','Where does Mira live?',null);
add('','Does Mira live in Hobart?',null);
add(['Mira lives in Hobart.','Someone says Mira lives in Perth.'],'Where does Mira live?',null);
add(['Joy lives in Hobart.'],"Given that Mira is friends with Joy, where does Mira’s friend live?",'Hobart');
add([],'Mira lives in Perth. Where does Mira live?','Perth');
add([],'It is not Friday but Monday. Is it Friday?','no');
add([],'It is not Friday but Monday. Is Friday ruled out?','yes');
add([],'It is not Monday but Friday. Is Friday ruled out?','no');
const fail=[];
for(const [lines,question,value,status] of rows){
  const t=await prepare({history:lines.map(s=>[s,'Okay.']),question},'C');
  if(t.value!==value||status&&t.status!==status)fail.push([lines,question,value,t.value,t.reason]);
}
assert.deepEqual(fail,[]);
const parsed=interpret([['Please keep it short.','Okay.'],['Save that.','Okay.'],['Don’t save it.','Okay.']],'Can we continue?');
assert.equal(parsed.plan.consent,false);
assert.equal(parsed.plan.constraints.length,1);
const t=await prepare({history:[['Lee visited Perth but lives in Hobart.','Okay.']],question:'Where does Lee live?'},'C');
for(const text of ['Lee does not live in Hobart.','Hobart and Perth.','Lee used to live in Hobart.','Joy lives in Hobart.', 'Lee lives in Hobart. It is Tuesday.']){
  const checked=await finish(t,{text,status:'ok'});
  assert.equal(checked.origin,'Checked from evidence');
  assert.equal(checked.checked,'Lee lives in Hobart.');
}
assert.equal((await finish(t,{text:'Lee lives in Hobart.',status:'ok'})).origin,'Verified writer');
assert.equal(w.preview("Lee visited Perth but lives in Hobart.").items[0].value,'Hobart');
console.log(rows.length,'language cases plus consent, constraints and strict verification passed.');
