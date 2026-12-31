// The learner accepts observed names, two objects and one action per visit.
// It never receives the generator's contexts, organisers, rules or schedule.
const WIDTH=128, ROWS=36;
const fold=s=>s.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
const eq=(a,b)=>fold(a)===fold(b);
const count=(map,key)=>map.set(key,1+(map.get(key)||0));
const byCount=map=>Array.from(map).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0));

export async function createScorer(runtime){
  if(!runtime)return null;
  const graph=await runtime.prepare({version:4,nodes:[
    {id:0,op:'input',shape:[1,WIDTH]},
    {id:1,op:'input',shape:[ROWS,WIDTH]},
    {id:2,op:'matmul',a:0,b:1,transposed:true}
  ],outputs:[{name:'similarity',id:2}]});
  return {
    async score(index,concepts){
      const query=new Float32Array(WIDTH),weights=new Float32Array(ROWS*WIDTH);
      query[index]=1;
      concepts.forEach((c,i)=>weights.set(c.vector,i*WIDTH));
      const r=await graph.run({inputs:{0:query,1:weights}});
      return Array.from(r.outputs.similarity.data).slice(0,concepts.length);
    },
    dispose(){graph.dispose?.()}
  };
}

function describe(c){
  const action=byCount(c.actions)[0];
  return {id:c.id,support:c.support,features:[...byCount(c.objects).slice(0,2).map(([v])=>v),action[0]],
    actionSupport:action[1],evidence:c.ids.slice()};
}

// The last three relevant encounters supply the counts. Two consecutive
// observations of the same partner are needed to publish a hypothesis.
function association(history,lifetime=false){
  const window=lifetime?history:history.slice(-3);
  const votes=new Map();
  for(const e of window)count(votes,fold(e.partner));
  const ranked=byCount(votes),support=ranked[0]?.[1]||0;
  const agree=lifetime ? support>(ranked[1]?.[1]||0) :
    window.length>=2&&eq(window.at(-1).partner,window.at(-2).partner);
  const active=agree&&support>=2;
  const matches=window.filter(e=>fold(e.partner)===ranked[0][0]);
  return {active,partner:active?matches.at(-1).partner:null,support,total:window.length,
    evidence:(active?matches:window).map(e=>e.id)};
}

export function learner(){
  const lex=new Map(),cs=[],events=[];
  function observe({id,person,partner,features}){
    const items=features.map(fold);
    // Only objects enter the competitive map. The action is an outcome,
    // never a label or a feature used to place a visit.
    const ids=items.slice(0,2).map(v=>{
      if(!lex.has(v)){
        if(lex.size>=WIDTH)throw Error('Too many distinct observations.');
        lex.set(v,lex.size);
      }
      return lex.get(v);
    });
    // Unit-normalised bag of features competes against the current
    // prototypes. Two different objects get the same initial weight.
    let best,peak=.2;
    for(const c of cs){
      const score=(c.vector[ids[0]]+c.vector[ids[1]])/Math.sqrt(2);
      if(score>peak){peak=score;best=c}
    }
    if(!best){
      if(cs.length>=ROWS)throw Error('Too many distinct concepts.');
      best={id:cs.length+1,vector:new Float32Array(WIDTH),counts:new Map(),objects:new Map(),
        actions:new Map(),ids:[],support:0};
      cs.push(best);
    }
    best.ids.push(id);best.support++;
    for(const j of ids)count(best.counts,j);
    let sum=0;
    for(const n of best.counts.values())sum+=n*n;
    const inv=1/Math.sqrt(sum);
    for(const [j,n] of best.counts)best.vector[j]=n*inv;
    count(best.objects,items[0]);count(best.objects,items[1]);count(best.actions,items[2]);
    events.push({id,person,partner,features:features.slice(),concept:best.id});
    return best.id;
  }
  function links(){
    const out=[];
    const people=new Map(events.map(e=>[fold(e.person),e.person]));
    for(const person of people.values()){
      for(const c of cs){
        const a=association(events.filter(e=>eq(person,e.person)&&e.concept===c.id));
        if(a.active)out.push({person,concept:c.id,...a});
      }
    }
    return out;
  }
  function decide(person,cue,policy='learned',scores=null){
    const index=lex.get(fold(cue));
    const guess={person,cue,concept:null,partner:null,action:null,support:0,total:0,evidence:[]};
    const hold=reason=>({...guess,reason});
    if(index===undefined)return hold('I have not seen this object before.');
    const ranked=cs.map((c,i)=>({c,score:scores?scores[i]:c.vector[index]}))
      .sort((a,b)=>b.score-a.score||a.c.id-b.c.id);
    const {c,score}=ranked[0];
    if(score<.18||score-(ranked[1]?.score||0)<.08)return hold('This object does not pick out one clear pattern.');
    guess.concept=c.id;
    const concept=describe(c);
    const history=events.filter(e=>eq(person,e.person)&&(
      policy==='person'||(policy==='object'?e.features.slice(0,2).some(v=>eq(v,cue)):e.concept===c.id)));
    const a=association(history,policy==='lifetime');
    guess.support=a.support;guess.total=a.total;guess.evidence=a.evidence;
    if(c.support<2||concept.actionSupport<.6*c.support)
      return hold('The activity needs more consistent examples.');
    if(!a.active)return hold(a.total<2?'I need two meetings in this setting.':
      'The latest meetings disagree. I will wait for another visit.');
    return {...guess,partner:a.partner,action:concept.features[2],reason:'The last two meetings in this setting agree.'};
  }
  async function predict(person,cue,scorer=null){
    const index=lex.get(fold(cue));
    const scores=scorer&&index!==undefined?await scorer.score(index,cs):null;
    return decide(person,cue,'learned',scores);
  }
  return {observe,decide,predict,view:()=>({events:events.map(e=>({...e,features:e.features.slice()})),
    links:links(),concepts:cs.map(describe)})};
}
export function check(prediction,event){
  const status=!prediction.partner?'abstained':
    eq(prediction.partner,event.partner)&&eq(prediction.action,event.features[2])?'confirmed':'refuted';
  return {status,prediction,event};
}
