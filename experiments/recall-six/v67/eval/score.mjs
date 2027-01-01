// Conversation probes are lexical checks. The unedited human sheet stays separate.
import {norm} from '../../eval/io.mjs';
import {freshGrade} from '../../v64/eval/score.mjs';

export const farewell=x=>/\b(?:bye|goodbye|goodnight|see you|take care|talk soon|catch you later)\b|^thanks for chatting[.! ]*$/i.test(x.trim());
const acknowledges=/\b(?:thanks|thank you|got it|noted|okay|ok|understood|i see|makes sense|keep that in mind|i hear you)\b/i;
const mentions=(text,words)=>words.split(' ').some(w=>w&&norm(text).split(' ').includes(w));
export function contrast(t,r){
 const {action,words,avoid}=t.gold;
 const hit=(text,base)=>{
   const topical=mentions(text,words),rival=mentions(text,avoid);
   const closed=farewell(text),learner=acknowledges.test(text);
   const questions=(text.match(/\?/g)||[]).length;
   const n=norm(text).split(' ').length;
   const target=topical&&!rival&&!closed;
   const pass={
    switch:target&&n>=3&&questions<=1,
    recall:target&&questions===Number(/^Ask me/.test(t.question)),
    ask:base.pass&&!base.advice&&!closed,
    listen:base.pass&&!closed,
    acknowledge:learner&&!closed&&questions===0&&n<=32,
    close:closed&&questions===0
   }[action];
   return {...base,topical,rival,closed,learner,questions,pass:!!pass};
 };
 const basis=freshGrade({...t,family:'intent',gold:{...t.gold,names:[]}},r);
 const rawSocial=hit(r.raw.text,basis.rawSocial),shownSocial=hit(r.display,basis.shownSocial);
 return {raw:r.raw.status==='ok'&&rawSocial.pass,shown:shownSocial.pass,action,predicted:r.action,rawSocial,shownSocial};
}
