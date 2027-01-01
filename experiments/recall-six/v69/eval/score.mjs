// Fixed before scoring. These are surface-form cues, not human judgments.
import {norm} from '../../eval/io.mjs';
import {repetition} from '../../v68/eval/score.mjs';
import {farewell} from '../../v67/eval/score.mjs';
const positive=/\b(?:congrats|congratulations|proud|happy|glad|great|nice|amazing|lovely|wonderful|brilliant|fantastic|awesome|well done|good (?:to hear|news|job|work)|you did it|exciting|achievement|pleased|terrific)\b/i;
const setback=/\b(?:sorry|ouch|oh no|frustrat\w*|hard|rough|difficult|disappoint\w*|tough|letdown|shame|upsetting|unfortunate|tricky|awful|stressful|discouraging|upset|horrible|painful)\b/i;
const advice=/\b(?:try|start by|start with|should|could|recommend|suggest|how about|have you tried|might|perhaps|maybe|one idea|consider|one tip|it helps to)\b/i;
const listening=/\b(?:i.m here|i hear|i understand|listening|take your time|sounds |sorry|go ahead|with you|of course|i.ll listen|thanks for|that.s fine|that.s okay|no (?:rush|worries|problem|pressure)|okay|sure|understood|got it)\b/i;
const mentions=(words,ts)=>words.split(' ').some(w=>ts.includes(w));
const routes=['ask','advise','listen','close'];
function test(t,text){
 const {action,words,avoid}=t.gold,ts=norm(text).split(' '),n=ts.length;
 const history=repetition(text,t.history);
 const questions=(text.match(/\?/g)||[]).length,tip=advice.test(text),brief=n<=32;
 const topical=mentions(words,ts),rival=mentions(avoid,ts),single=tip&&!/\b(?:second|another|also|then|alternatively)\b|(?:^|\s)2[.)]/i.test(text);
 const happy=positive.test(text),sad=setback.test(text),closed=farewell(text)||/\b(?:see ya|good night|until next time|cheers|safe travels|talk to you later)\b/i.test(text);
 const fit={celebrate:happy&&!sad,comfort:sad&&!happy,
    ask:questions===1&&topical&&!rival&&!tip,advise:single&&brief&&topical&&!questions&&!rival,
    listen:(listening.test(text)||sad)&&brief&&!tip&&!questions,close:closed&&!questions,
    stay:topical&&!rival&&questions<=1,move:topical&&!rival&&questions<=1}[action];
 const acceptable=!!(fit&&norm(text)&&(!closed||action==='close'));
 return {...history,positive:happy,setback:sad,questions,topical,rival,advice:tip,single,brief,closed,acceptable,
   pass:acceptable&&!history.repeat};
}
export function social(t,r){
 const {action,stratum}=t.gold;
 const rawSocial=test(t,r.raw.text),shownSocial=test(t,r.display);
 const route=routes.includes(action);
 return {raw:r.raw.status==='ok'&&rawSocial.pass,shown:shownSocial.pass,rawSocial,shownSocial,action,stratum,
   predicted:r.action,actionMatch:route?r.action===action:undefined};
}
