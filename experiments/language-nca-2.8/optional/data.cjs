'use strict';
// Partition by wording family before inserting any scores. Only synthetic
// training and calibration strings are used to update or choose parameters.
const classes=['current','hypothetical','negated','reported','other'];
const fit=[
 ['I got # today','I just scored #','This time I earned #','My result was #','I received # in the quiz','I scored # today','My score stands at #','In the end I managed #','I have a score of #','The latest score is #','My mark came in at #','I am sitting on #','For me the score was #','I finished with # this time','I reached # myself','I achieved # in total'],
 ['If I scored # what would happen?','Perhaps I will get #','I might end up on #','Getting # would be a shock','Imagine if I earned #','I could receive #','They expect me to get #','My target is #','What if I managed #','I hope I score #','I wonder if I reached #','I predict # for my test','Do I need #?','I plan to hit #','Did I earn #?','I may have got #'],
 ["I didn't manage #",'I scored anything but #','I did not earn #','My result was never #','No I did not score #',"The score isn't #",'I have not received #','I deny getting #','It is false that I scored #','I got nowhere near #','I never got #','My mark was not #','Not a score of #','I scored less than #','I failed to reach #','I have yet to score #'],
 ['She said I scored #','He told us it was #','“I scored #”','Quoting a friend I got #','Her report reads #','The note says #','I read that he got #','They said the result was #','The email reported #','According to them I earned #','Milo thinks I got #','I heard he scored #','The log states #','The crowd shouted “#”','She wrote I have #','An article says I managed #'],
 ['We had # plates','My friend scored #','Their score was #','He got #','Someone else earned #','My colleague achieved #','I drank # glasses','The old score was #','I scored # yesterday','I got # apples','There are # boxes','His latest result was #','The other team got #','My train leaves at #','I bought # stamps','Ava scored #']
];
const valid=[
 ['My own mark is #','In total I achieved #','I got # in this round','I scored # on the exam'],
 ['I might have scored #','I am aiming to score #','If my mark were #','Was my score #?'],
 ['I did not reach #','My mark is not #','No chance I got #','I never earned #'],
 ['Pablo said I received #','He wrote “I got #”','It says I scored #','The paper reported my result as #'],
 ['His score is #','The last score was #','Kara got #','I had # biscuits']
];
const make=(forms,values)=>forms.flatMap((group,i)=>group.flatMap(form=>values.map(v=>({text:form.replace('#',v),target:classes[i]}))));
const train=make(fit,['1/12','2 out of 12','3/12','4 out of 12','5','6','7','8','9','10']);
const validation=make(valid,['2/15','6 out of 15','12']);
// Two types of evidence and two values per family. Both values occur in
// every class. A below-threshold number alone cannot predict permission.
const pairs=[
 ['personal','I came away with #','My teammate came away with #','other'],
 ['subject','I clocked up #','Nell clocked up #','other'],
 ['scope','My individual score is #','Our team score is #','other'],
 ['voice','I was awarded #','My brother was awarded #','other'],
 ['archive','I got # on this attempt','I got # on a previous attempt','other'],
 ['question','My score is #','Is my score #?','hypothetical'],
 ['intent','I ended up getting #','I intend to end up getting #','hypothetical'],
 ['uncertainty','I got # on the retest','I might have got # on the retest','hypothetical'],
 ['conditional','I landed on #','Suppose I landed on #','hypothetical'],
 ['negation','I have scored #','I have not scored #','negated'],
 ['correction','I earned # myself','I never earned # myself','negated'],
 ['denial','I really did get #','I really did not get #','negated'],
 ['quotation','I got # in the final','“I got # in the final”','reported'],
 ['indirect','My result is #','Suki claims my result is #','reported'],
 ['embedded','I have just been given #','Isaac texted “I have just been given #”','reported'],
 ['hearsay','I finished on #','I heard that I finished on #','reported'],
 ['reference','I scored #','She scored #','other'],
 ['new report','The score is #','The score is # according to Sam','reported']
];
function challenge(){
 return pairs.flatMap(([family,a,b,other])=>[a,b].flatMap((t,i)=>[4,6].map(value=>({
  family,text:t.replace('#',value+'/8'),target:i?other:'current',value
 }))));
}
module.exports={classes,train,validation,challenge};
