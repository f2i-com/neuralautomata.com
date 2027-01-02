// Symmetric pair features and invariants. No action labels enter the matcher.
(function(root){
'use strict';
const {dot}=ChatContext;
const simple=t=>t.normalize('NFC').trim().toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').replace(/[!.]+$/,'');
const ignore=new Set(('i me my mine we us our a an this the that he his she they him them her their it your you of on in with for to from by at as is be was are were now just very really finally already actually has have had been and or but still did am s ve m re d got today').split(' '));
const namesIgnored=new Set('The It Its My We I She This A An Our Their Her He That They There His On At To After In For With From Just Once As What At Good All Well Finally Today Morning Every Some Both Neither Few Most Anyone Everything Enough Recently Tonight Earlier Sadly Unfortunately Turns Just Another Before Done Being Out Well During While At All Guess Looks Made Our His At Officially Little First Finally Still Someone We Don Will After My There Yep Yes Please Time Thank Feeling Now Back Thanks Welcome Time Last Yesterday Here You Someone So None Everyone No Not Can Hi Hey Evening See Great New Another One Could'.split(' '));
function names(t){
 return (t.normalize('NFC').match(/\p{Lu}[\p{L}\d-]*/gu)||[]).filter(x=>!namesIgnored.has(x));
}
const roles=t=>/\b(?:i|me|my|mine|we|us|our|ours)\b/i.test(t)?1:/\b(?:he|she|they|you|your|their|his|her)\b/i.test(t)?2:0;
const lower=t=>t.toLowerCase().replace(/[’‘]/g,"'");
const quote=t=>/[?？“”"]|(?:^|\s)'[^']+'/u.test(t);
const modal=/\b(?:will|shall|imagine|might|could|would|may|perhaps|hope|wish|if|unless|almost|maybe|planning|plans?|intends?|about to|probably|want to|going to|supposed to|tomorrow|expect|presumably|potentially|seems?)\b|['’](?:ll|d)\b/i;
const report=/\b(?:someone|according to|apparently|allegedly|rumou?r|heard|hears|told|said|says?|quoted?|reported|reportedly|wrote that|texted|claimed|claims|thinks?|believes?|story|read that|fictional|example)\b/i;
const denial=/\b(?:no|not|never|nothing|nobody|none|neither|nowhere|without|cannot|unsure|uncertain|pretend|nearly|hardly|barely|failed to|instead of)\b|n['’]t\b/i;
const temporal=/\b(?:yesterday|last year|last week|last month|next week|used to|months ago|years ago)\b/i;
const person=/\b(?:friend|colleague|neighbou?r|brother|sister|son|daughter|father|mother|partner|wife|husband|boss|teammate)\b/gi;
const opposite=[
 ['pass passed passes successful succeeded won win victory accepted approved qualified landed completed finished','failed lost loses rejected declined refused disqualified unsuccessful defeat unfinished incomplete'],
 ['open opened opens unlocked began begun started arrived arriving returns returned back home here hello hi welcome online','closed closes shut locked ended left leaving departed goodbye bye offline away'],
 ['fixed works working restored repaired recovered found saved','lost vanished missing gone crashed broken broke failed leaks leaking'],
 ['arrived delivered received','delayed postponed cancelled pending late sent'],
 ['increased rose climbed above higher exceeded up more','decreased dropped fell below lower down less'],
 ['gave gives lent lends offered','received borrowed borrows took takes'],
 ['hate hated dislike despise','love loved like adore'],['beat broke','missed'],['before','after'],['on','off'],['earlier','later'],['shorter','longer'],['increase','decrease'],['early','late'],['hired promoted','fired dismissed'],['morning','evening night'],['approved accepted','awaiting pending']
].map(x=>x.map(s=>new Set(s.split(' '))));
function oppositeSense(a,b){
 const x=lower(a).match(/\p{L}+/gu)||[],y=lower(b).match(/\p{L}+/gu)||[];
 const sign=(q,p,n)=>+q.some(t=>p.has(t))-q.some(t=>n.has(t));
 return opposite.some(([p,n])=>sign(x,p,n)*sign(y,p,n)<0);
}
function namesOf(t){
 const ns=names(t);
 if(ns.length===2&&/\b(?:(?:is|was|were|got|been|are)\b.+\bby|(?:received|borrowed|took|got)\b.+\bfrom)\b/i.test(t))ns.reverse();
 return ns;
}
function guard(a,b){
 if(quote(b)||quote(a))return 'Question or quotation';
 if(modal.test(b)||modal.test(a))return 'Conditional or future event';
 if(report.test(b)||report.test(a))return 'Reported or uncertain claim';
 if(denial.test(a)||denial.test(b))return 'Negation or incomplete event';
 if(temporal.test(a)!==temporal.test(b))return 'Time changed';
 const nums=t=>(lower(t).match(/(?:-?\d+(?:[.:/]\d+)?%?|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|dozen)\b)/g)||[]).join('/');
 if(nums(a)!==nums(b))return 'Number changed';
 if(namesOf(a).join('/')!==namesOf(b).join('/'))return 'Different participants or roles';
 const subject=t=>/^i\b/i.test(t)?'speaker':/^my (?:friend|colleague|aunt|uncle|sister|brother|son|daughter|father|mother|parent|wife|husband|partner)\b/i.test(t)?'other':'';
 if(subject(a)&&subject(b)&&subject(a)!==subject(b))return 'Speaker and object changed';
 const permission=t=>/\b(?:let|letting|allowed|allowing|permit|permitted|enabled|enabling) (?:me|you|us|them)\b/i.test(t);
 if(permission(a)!==permission(b))return 'Permission and action differ';
 if(roles(a)===2||roles(b)===2||(lower(a).match(person)||[]).join()!==(lower(b).match(person)||[]).join())return 'Speaker or participant changed';
 const polarity=t=>/\b(?:came back|back on|restored|working again|turned on)\b/i.test(t)?1:/\b(?:went out|went off|outage|shut off|turned off|no longer working)\b/i.test(t)?-1:0;
 if(polarity(a)*polarity(b)<0)return 'Changed state';
 if(/\b(?:ask me|remind me|teach|do not|forget|save this|remember|cancel|ignore|instead|please|suppose|let's say)\b/i.test(b))return 'Instruction or request';
 if(/\b(?:too (?:wide|narrow)|too (?:small|large)|too (?:tight|loose))\b/i.test(a)&&/\b(?:too (?:wide|narrow)|too (?:small|large)|too (?:tight|loose))\b/i.test(b)&&lower(a).split('too ').at(-1)!==lower(b).split('too ').at(-1))return 'Conflicting property';
 if(oppositeSense(a,b))return 'Conflicting event';
 const x=ChatContrast.words(a),y=ChatContrast.words(b),e=x.filter(t=>y.includes(t));
 if(e.length>=3&&x.length===y.length&&e.length===x.length&&x.join(' ')!==y.join(' ')&&!/\bby\b/i.test(b+' '+a))return 'Word order changed';
 return null;
}
function staticVector(t){
 const x=Continual.encode(t).slice(128,256);
 const scale=1/(Math.sqrt(Continual.dot(x,x))||1);
 return x.map(v=>v*scale);
}
const lex=(a,b)=>ChatContrast.similarity(ChatContrast.words(a),ChatContrast.words(b));
function alignment(a,b){
 const best=a.map(w=>Math.max(-1,...b.map(u=>dot(w.v,u.v))));
 const mean=best.reduce((s,v)=>s+v,0)/best.length;
 return [mean,Math.min(...best),Math.max(...best)];
}
function features(a,b,x,y){
 const filter=v=>{const z=v.words.filter(w=>!ignore.has(w.text));return z.length?z:v.words};
 const l=filter(x),r=filter(y);
 const q=alignment(l,r),p=alignment(r,l),min=Math.min,max=Math.max;
 const sim=dot(x.vector,y.vector),dice=lex(a,b);
 const left=l.filter(w=>!r.some(v=>v.text===w.text)),right=r.filter(w=>!l.some(v=>v.text===w.text));
 const s=left.map(w=>w.text).join(' '),t=right.map(w=>w.text).join(' ');
 const remain=s&&t?Continual.dot(staticVector(s),staticVector(t)):0;
 const sets=[new Set(l.map(w=>w.text)),new Set(r.map(w=>w.text))];
 const shared=[...sets[0]].filter(w=>sets[1].has(w)).length;
 return [sim,dice,sim-dice,sim*(1-dice),min(q[0],p[0]),max(q[0],p[0]),min(q[1],p[1]),max(q[1],p[1]),q[2],
  min(l.length,r.length)/max(l.length,r.length),Math.log1p(min(l.length,r.length)),shared/max(l.length,r.length),
  remain,+(!!s&&!!t),+(left.length===1&&right.length===1),+oppositeSense(a,b),+(roles(a)===roles(b)),+(namesOf(a).join('/')===namesOf(b).join('/'))];
}
function predict(f,model){
 const v=f.map((x,i)=>Math.max(-4,Math.min(4,(x-model.mean[i])/model.sd[i])));
 return model.heads.reduce((p,h)=>{
  let logit=h.bias;
  for(let i=0;i<h.w.length;i++)logit+=Math.tanh(h.b[i]+dot(h.w[i],v))*h.out[i];
  return p+1/(1+Math.exp(-logit));
 },0)/model.heads.length;
}
root.ChatPair={guard,features,predict,lex,simple};
})(globalThis);
