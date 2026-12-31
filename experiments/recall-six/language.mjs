// Closed, read-only interpretation of visible user statements. A generated sentence
// may condition the writer but can never become a premise or persistent record.
import {question} from '../recall-conversation/prose/read.mjs';
import {plan as chain} from '../recall-conversation/chains/reason.mjs';
import {key,readProposals} from './memory.mjs';
import {same,fields} from '../recall-conversation/story/board.mjs';

const clean=s=>s.trim().normalize('NFC').replace(/[‘’]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
const simple=s=>clean(s).replace(/^(?:the |a |an )/i,'');
const correction=/\b(?:actually|correction|instead|changed|change|rather|switch|make (?:it|that)|after all|now|on second thought|scratch that|i meant|sorry)\b/i;
const hypothetical=/\b(?:if|suppose|perhaps|maybe|might|would|could|should|may|rumou?r|imagine|possibly|probably)\b/i;
const direct=(anchor,...relations)=>({anchor,relations,type:'fact',polarity:'positive',time:'current'});
const ambiguous=reason=>({...direct(''),type:'clarify',reason});
const DAY=/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const COLOUR=/\b(?:red|orange|yellow|green|blue|purple|pink|black|white|grey|gray|tan|brown|teal|gold|silver|indigo|cyan|navy|violet|lime|beige|coral|maroon|lilac|olive)\b/i;
function field(text,fallback='plan'){
  if(/\b(?:destination|going to|heading to|headed to|travelling to|travel to|off to|meet in)\b/i.test(text))return 'destination';
  if(/\bcolou?r\b/i.test(text))return 'colour';
  if(/\bday\b/i.test(text)||DAY.test(text))return 'day';
  if(/\broom\b/i.test(text)&&!COLOUR.test(text))return 'room';
  if(COLOUR.test(text))return 'colour';
  return fallback;
}
const owner=r=>r==='colour'?'room':'user';
function task(s){
  if(/\b(?:don'?t (?:suggest|give|offer)|no (?:advice|tips|suggestions)|just listen|only listen|hear me out|let me vent|listen to me|someone to listen|ear rather than|no solutions)\b/i.test(s))return 'listen';
  if(/\b(?:summari[sz]e|summary|sum (?:it|this) up|recap)\b/i.test(s))return 'summarise';
  if(/\b(?:draft|compose|write)\b/i.test(s))return 'draft';
  if(/\b(?:suggest|advice|solution|give me (?:an? |one )?(?:idea|tip)|help me fix|practical (?:step|tip)|what should I do)\b/i.test(s))return 'suggest';
  if(/\b(?:listen|vent)\b/i.test(s))return 'listen';
  return null;
}
function loan(s){
  const patterns=[
    [/^(.+?) (?:lent|loaned) (?:the |a |an )?(.+?) to (.+)$/i,1,3,2],
    [/^(.+?) (?:lent|loaned) (\S+) (?:the |a |an )?(.+)$/i,1,2,3],
    [/^(.+?) borrowed (?:the |a |an )?(.+?) from (.+)$/i,3,1,2],
    [/^(?:the |a |an )?(.+?) was (?:lent|loaned) to (.+?) by (.+)$/i,3,2,1],
    [/^(?:the |a |an )?(.+?) was (?:lent|loaned) by (.+?) to (.+)$/i,2,3,1],
    [/^(?:the |a |an )?(.+?) was borrowed by (.+?) from (.+)$/i,3,2,1],
    [/^(.+?) was lent (?:the |a |an )?(.+?) by (.+)$/i,3,1,2]
  ];
  for(const [re,l,b,o] of patterns){
    const m=s.match(re);
    if(m&&[m[l],m[b]].every(x=>/^\p{Lu}[\p{L}'-]*$/u.test(x)))return {lender:m[l],borrower:m[b],object:simple(m[o])};
  }
}
export function interpret(history,questionText){
  const visible=new Map(),facts=[],intent=[],constraints=new Set(),focus=new Set();
  let lastField='plan',prior=null,consent=null;
  function put(subject,relation,value,turn,span,options={}){
    const id=key(subject,relation);
    if(!visible.has(id))visible.set(id,{current:null,rejected:[],old:[],disputes:[]});
    const group=visible.get(id);
    const row={id:'v'+turn+'-'+facts.length,subject,relation,value,source:'visible',sourceTurn:turn,span,
      polarity:options.negative?'negative':'positive',time:options.past?'past':'current',...options};
    facts.push(row);
    if(options.past){group.old.push(row);return}
    if(options.reporter){group.disputes.push(row);return}
    if(options.negative){
      group.rejected.push(row);
      if(group.current&&same(group.current.value,value)){
        group.old.push({...group.current,time:'past'});group.current=null;
      }
      return;
    }
    if(group.current&&!same(group.current.value,value)){
      if(!options.replace){group.disputes.push(row);return}
      group.old.push({...group.current,time:'past'});
    }
    if(options.replace)group.disputes=[];
    group.rejected=group.rejected.filter(r=>!same(r.value,value));
    group.current=row;
  }
  function statement(span,turn){
    const s=clean(span);
    if(!s||/["“”]|^'/.test(s))return;
    if(/\b(?:do not|don't|never|stop) (?:save|saving|store|remember)|withdraw .*consent|forget that/i.test(s))consent=false;
    else if(/\b(?:save|remember|store) (?:that|this|it)\b/i.test(s))consent=true;
    if(/\b(?:one sentence|under \d+ words|keep it short|no bullet points|no jokes)\b/i.test(s))constraints.add(s);
    if(/\b(?:drop|remove|forget|ignore) (?:the |that )?(?:limit|constraint|word limit)|as long as you like/i.test(s))constraints.clear();
    const act=task(s);
    if(act&&!/^(?:if|maybe|suppose|imagine)\b/i.test(s)){
      intent.push({value:act,sourceTurn:turn,span});put('user','intent',act,turn,span,{replace:true});
    }
    if(hypothetical.test(s))return;
    const event=loan(s);
    if(event){
      for(const role of ['lender','borrower'])put(event.object,role,event[role],turn,span,{event});
      return;
    }
    const visit=s.match(/^(\S+) (?:has )?visited (.+?)(?: (?:but|and) lives in (.+))?$/i);
    if(visit)put(visit[1],'visit',visit[2],turn,span);
    const neg=s.match(/^(\S+) (used to live|no longer lives|does not live|doesn't live|never lived) in (.+)$/i);
    if(neg){
      const past=neg[2].startsWith('used');
      put(neg[1],'city',neg[3],turn,span,{past,negative:!past});return;
    }
    const {proposals}=readProposals(span);
    if(proposals.length){
      for(const p of proposals){
        put(p.subject,p.relation,p.value,turn,span,{replace:p.correction,reporter:p.reporter});
        if(p.relation==='friend'&&!p.reporter)focus.add(p.value);
      }
      return;
    }
    if(visit)return;
    let x=s.replace(/^(?:(?:actually|correction|sorry|wait|no|instead|on second thought|scratch that)[,:]?\s+)+/i,'')
      .replace(/^it's\b/i,'it is').replace(/\bisn't\b/i,'is not').replace(/\s+instead$/i,'');
    const m=x.match(/^(?:(?:the |our |my )?(?:meeting |chosen |new |final )?(?:day|plan|room(?: colou?r)?|colou?r|destination|meeting|choice|location|it|that|this) (?:is |was |will be |used to be |should be |has changed to )?(?:now |still |on )?|make (?:it|that) |let's (?:meet |go )?(?:on |to |with )?|(?:change|switch|move) (?:the )?(?:day |colour |room |destination |it )?to |(?:we(?:'re| are)|i(?:'m| am)) (?:going|heading|off|travelling) to |(?:we|i) (?:picked|chose|prefer|decided on) |(?:we|i) (?:will |can )?meet (?:on |in )?|use |i meant )(.+)$/i);
    if(!m)return;
    const f=field(x,lastField);
    const save=(v,extra={})=>{
      v=simple(v.replace(/^(?:on|in|to) /i,'').replace(/,$/,''));
      if(!v||v.length>56||!/^[\p{L}\p{N}' -]+$/u.test(v)||/\b(?:would|might|maybe|and|or|but|not|never|no longer|unknown|unsure)\b/i.test(v))return;
      lastField=f;
      put(owner(f),f,v,turn,span,{replace:correction.test(s),...extra});
    };
    const value=m[1].trim();
    const contrast=value.match(/^(?:not|no longer) (.+?)[, ]+(?:but |it is |it's |rather )?([^, ]+(?: [^, ]+)?)$/i);
    const reverse=value.match(/^(.+?)(?:,? (?:not|rather than|instead of) )(.+)$/i);
    if(/^(not|no longer) /i.test(value)){
      if(contrast&&/[,]| but | rather /.test(value)){save(contrast[1],{negative:true});save(contrast[2],{replace:true})}
      else save(value.replace(/^(not|no longer) /i,''),{negative:true});
    }else if(reverse){save(reverse[2],{negative:true});save(reverse[1],{replace:true})}
    else save(value,{past:/\b(?:used to be|was)\b/.test(x)});
  }
  function query(text){
    const s=clean(text).replace(/^(?:please |can you tell me |could you tell me )/i,'');
    const follow=s.match(/^(?:and |what about |how about )(\p{Lu}[\p{L}'-]*)$/iu);
    if(follow)return prior?.relations.length&&!prior.target?{...prior,anchor:follow[1]}:ambiguous('Which detail do you mean?');
    if(/\b(?:everyone|anyone|whoever|all (?:the )?friends|until|indefinitely|reachable|ancestors?)\b/i.test(s)
       ||(s.match(/\bfriend\b/ig)||[]).length>4)return ambiguous('Please specify a path of at most four reads.');
    const pron=s.match(/^where (?:do|does) (they|he|she) live(?: now)?$/i);
    if(pron){
      if(prior?.relations.at(-1)==='friend'){
        const last=visible.get(key(prior.anchor,'friend'));
        if(last?.current&&!last.disputes.length)return {...direct(last.current.value,'city'),reference:last.current.id};
      }
      if(focus.size===1)return direct([...focus][0],'city');
      return ambiguous('Which person do you mean?');
    }
    const askVisit=s.match(/^(?:where|(?:which|what) city) did (.+?) visit$/i);
    if(askVisit)return direct(askVisit[1],'visit');
    const where=s.match(/^(?:what|which) (?:is )?(.+?)'s (home|visited) city$/i);
    if(where)return direct(where[1],where[2].toLowerCase()==='home'?'city':'visit');
    const reverse=s.match(/^who did (\S+) (borrow|lend) (.+?) (from|to)$/i);
    if(reverse){
      const borrowing=reverse[2].toLowerCase()==='borrow';
      if(borrowing!==(reverse[4].toLowerCase()==='from'))return ambiguous('Who gave the item to whom?');
      return {...direct(simple(reverse[3]),borrowing?'lender':'borrower'),counterparty:reverse[1]};
    }
    const who=s.match(/^who (borrowed|lent|loaned|received|got|was lent|was loaned|handed over) (.+?)(?: (from|to) (\S+))?$/i);
    if(who){
      const lender=/^(?:lent|loaned|handed over)$/i.test(who[1]);
      if(who[3]&&lender!==(who[3].toLowerCase()==='to'))return ambiguous('Which role are you asking about?');
      return {...direct(simple(who[2]),lender?'lender':'borrower'),counterparty:who[4]};
    }
    const passive=s.match(/^who was (.+?) (lent|borrowed) (by|to)$/i);
    if(passive)return direct(simple(passive[1]),passive[2]==='lent'&&passive[3]==='by'?'lender':'borrower');
    const city=s.match(/^does (.+?) (still |not )?live in (.+)$/i);
    if(city)return {...direct(city[1],'city'),target:city[3],polarity:city[2]==='not '?'negative':'positive',type:'boolean'};
    const old=s.match(/^where did (.+?) (?:use to |previously )?live$/i);
    if(old)return {...direct(old[1],'city'),time:'past'};
    const phrase=s.replace(/ still live/i,' live').replace(/(?: call home| reside)$/i,' live');
    const p=chain(phrase),q=question(phrase);
    if(p)return p.relations.length>4?ambiguous('Please limit the question to four reads.'):direct(p.subject,...p.relations);
    if(q)return direct(q.subject,q.relation);
    if(/\b(?:friend|friendship)\b/i.test(s))return ambiguous('Which person and which link do you mean?');
    const yes=s.match(/^(?:is|was) (?:(?:it|that|the (?:day|plan|colou?r|room|destination)) )?(?:still )?(.+?)( ruled out| excluded| rejected)?$/i);
    if(yes){
      const f=field(s,lastField);
      return {...direct(owner(f),f),target:simple(yes[1].replace(/^not /i,'')),type:'boolean',
        polarity:yes[2]||/^not /i.test(yes[1])?'negative':'positive',time:/^was /i.test(s)?'past':'current'};
    }
    if(/\b(day|room|colou?r|destination|plan|choice)\b|where are we (?:going|headed)|what did (?:we|i) (?:choose|pick)/i.test(s)){
      const f=field(s,lastField);
      return direct(owner(f),f);
    }
    if(intent.length&&/continue|go ahead|listen|say|respond|help|ready|do that|advice|suggest|draft|summari[sz]e|proceed|over to you|^okay/i.test(s))
      return {...direct('user','intent'),type:'action'};
    if(/\b(where|who|when|whose|which|what|how many|remember|did i|do i|does|has|have)\b/i.test(s))return {...direct(''),type:'unsupported'};
    return {...direct(''),type:'creative'};
  }
  for(const [i,[user]] of history.entries()){
    const asks=[];
    for(const span of user.match(/[^.!?\n]+[.!?]*/g)||[]){
      if(span.trim().endsWith('?'))asks.push(query(span));
      else statement(span.trim(),i);
    }
    if(asks.length)prior=asks.length===1?asks[0]:null;
  }
  const parts=questionText.match(/[^.!?\n]+[.!?]*/g)||[questionText];
  const request=parts.pop().trim();
  for(const span of parts)if(!span.includes('?'))statement(span.trim(),history.length);
  let ask=request;
  // An explicit premise may contribute a different edge. Never add the target from a question.
  const premise=request.match(/^(?:given (?:that )?|assuming )?(.+?),\s*((?:where|what|which|who)\b.+\?)$/i);
  if(premise&&!hypothetical.test(premise[1])){
    const trial=query(premise[2]);
    if(trial.relations.length>1){
      const props=readProposals(premise[1]).proposals;
      for(const p of props)if(p.relation==='friend'&&same(p.subject,trial.anchor))statement(premise[1],history.length);
    }
    ask=premise[2];
  }
  if(task(request)&&!request.endsWith('?'))statement(request,history.length);
  if(/(?:don't|do not|never|stop) (?:save|saving|store|remember)/i.test(request))consent=false;
  const plan=query(ask);
  return {plan:{...plan,expected:plan.type==='boolean'?'boolean':plan.relations.at(-1)||plan.type,
    words:ask,consent,constraints:[...constraints],intent:intent.at(-1)?.value||null},visible,facts};
}
export function render(r){
  const {subject:s,relation:f,value:v}=r;
  if(r.time==='past')return f==='city'?s+' used to live in '+v+'.':'The previous '+f+' was '+v+'.';
  if(f==='city'&&r.polarity==='negative')return s+' does not live in '+v+'.';
  if(r.polarity==='negative')return 'The '+f+' is not '+v+'.';
  const text={city:s+' lives in '+v,visit:s+' visited '+v,friend:s+' is friends with '+v,
    instrument:s+' plays the '+v,job:s+' works as '+(/^[aeiou]/i.test(v)?'an ':'a ')+v,
    pet:s+' has a '+v,hobby:s+' enjoys '+v,borrower:v+' borrowed the '+s,lender:v+' lent the '+s,
    intent:'The user wants the assistant to '+v};
  return (text[f]||'The '+f+' is '+v)+'.';
}
export function durable(plan){
  return plan.relations.length===1&&fields.includes(plan.relations[0])&&plan.time==='current';
}
