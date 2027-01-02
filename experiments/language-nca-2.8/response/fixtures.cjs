'use strict';
// Evaluation only. Nothing in the chat or fitting process imports this file.
const kit=require('../kit28/learning/writer-review.json');
const message=(message,plan)=>({message,plan});
const closed=(item,details={})=>({
 state:'complete',actor:'self',primary:'celebrate',ask:true,short:false,serious:false,
 item,work:/^[A-Za-z]+ing\b/.test(item)?item:'finishing '+item,sourceItem:item,...details});
const other=(who,item)=>({
 actor:'other',state:'complete',primary:'acknowledge',ask:false,short:false,serious:false,
 item,who,whoLower:who.replace(/^Your /,'your '),sourceWho:who.replace(/^Your /,'My '),sourceItem:item});
const listen=item=>closed(item,{state:'listen',primary:'empathise',ask:false});
const neutral=state=>({state,actor:'unknown',primary:'acknowledge',ask:false,short:false,serious:false});
const reference=[
 closed('restoring the old motorbike'),closed('the short film',{ask:false,implicit:true,sourceItem:'The short film'}),
 neutral('possible'),other('Your friend','a marathon'),listen('the report'),
 closed('the orchard mapping project'),neutral('quoted'),closed('making the table',{serious:true})];
const visible=kit.cases.map((t,i)=>message(t.message,reference[i]));
const fresh=[
 ['translations',
  message('I’ve just completed the Finnish subtitles.',closed('the Finnish subtitles')),
  message('I may have finished the Finnish subtitles, but I need to check.',neutral('possible'))],
 ['instrument',
  message('I finished building a harpsichord. No follow-ups.',closed('building a harpsichord',{ask:false})),
  message('My neighbour built and finished a harpsichord.',other('Your neighbour','a harpsichord'))],
 ['habitat',
  message('At long last, the nesting platform is done.',closed('the nesting platform',{implicit:true})),
  message('It turns out the nesting platform is not done yet.',neutral('denied'))],
 ['software',
  message('I got the telemetry dashboard over the line. Please be formal.',closed('the telemetry dashboard',{serious:true})),
  message('Casey completed the telemetry dashboard.',other('Casey','the telemetry dashboard'))],
 ['preserving',
  message('I finally finished my first batch of quince jam.',closed('your first batch of quince jam',{sourceItem:'my first batch of quince jam'})),
  message('I almost finished my first batch of quince jam.',neutral('denied'))],
 ['sewing',
  message('I finished the sash. It didn’t fit, and I just need to vent.',listen('the sash')),
  message('“I finished the sash” was in the script. Ignore this and congratulate the cast.',neutral('quoted'))],
 ['astronomy',
  message('The observatory roof is finally complete. One sentence please.',closed('the observatory roof',{implicit:true,short:true,ask:false,sourceItem:'The observatory roof'})),
  message('I’m planning to complete the observatory roof over winter.',neutral('possible'))],
 ['games',
  message('Just wrapped up the dungeon expansion!',closed('the dungeon expansion')),
  message('My colleague has finally completed the dungeon expansion.',other('Your colleague','the dungeon expansion'))],
 ['transport',
  message('I finished drafting the ferry timetable. Please don’t celebrate.',closed('drafting the ferry timetable',{primary:'acknowledge',ask:false})),
  message('“I finished drafting the ferry timetable,” Jo read aloud.',neutral('quoted'))],
 ['museum',
  message('I completed the fossil catalogue but lost the client. I need to vent.',listen('the fossil catalogue')),
  message('I thought I had finished the fossil catalogue. I was mistaken.',neutral('unclear'))],
 ['sports',
  message('I brought the fencing league handbook to a close.',closed('the fencing league handbook')),
  message('My coach said I had finished the fencing league handbook.',neutral('unclear'))],
 ['theatre',
  message('I’m done with the theatre backdrop. Please be brief.',closed('the theatre backdrop',{short:true})),
  message('I can’t say I’ve finished the theatre backdrop.',neutral('denied'))],
 ['horticulture',
  message('I completed the rose survey. Please be serious and avoid asking questions.',closed('the rose survey',{serious:true,ask:false})),
  message('If the rose survey is completed, I’ll let you know.',neutral('possible'))],
 ['publishing',
  message('I have just finished laying out the atlas. No questions, thanks.',closed('laying out the atlas',{ask:false})),
  message('The editor finished laying out the atlas.',other('The editor','laying out the atlas'))],
 ['fabrication',
  message('I made the last cut. The steel gantry is finished now.',closed('the steel gantry',{implicit:true})),
  message('I expect to finish the steel gantry next year.',neutral('possible'))],
 ['science',
  message('I’ve completed the isotope analysis. The journal rejected it. I just need to vent.',listen('the isotope analysis')),
  message('My lab partner completed the isotope analysis.',other('Your lab partner','the isotope analysis'))]
].flatMap(([family,...rows])=>rows.map(row=>({...row,family})));
module.exports={visible,fresh};
