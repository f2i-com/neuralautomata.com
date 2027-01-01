"""Build seed 1 with the same grammar as the Python reference implementation."""
from pathlib import Path
import json
from language import PAT,FORMS,TYPED
from dialogue import LIMIT,REASON
from previous.previous.export import convert
import questions as q

ROOT=Path(__file__).resolve().parent
def build():
    def read(k):return (ROOT/k).read_text(encoding='utf8')
    def regex(s):return convert(s).replace("\\'","'")
    js=read('previous/viewer/engine.js')
    cfg=dict(patterns={k:regex(v) for k,v in PAT.items()},forms=[[regex(r),k] for r,k in FORMS],
             typed=TYPED,reason=REASON,limit=LIMIT)
    extra='const config111='+json.dumps(cfg,separators=(',',':'))+';\n'+read('grammar.js')+'\n'
    boundary='  for(const [turn,input] of text.split'
    assert js.count(boundary)==js.count('function run(')==js.count('of run110(input,turn)')==1
    js=js.replace('of run110(input,turn)','of run111(input,turn)').replace(boundary,read('links.js')+'\n'+boundary)
    js=js.replace('function run(',extra+'function run(').replace('const base={answer:', 'const base={pendingLinks:[],answer:')
    js=js.replace('window.Recall110','window.Recall111')
    paths=dict(patterns={k:regex(r) for k,r in q.PAT.items()},words=q.WORDS,
               outer=[[regex(r),a,b] for r,a,b in q.OUTER],nested=[[regex(r),a,b] for r,a,b in q.NEST],
               problem=q.PROBLEM,weights=json.loads(read('controllers/read-1.json'))['weights'])
    js=js.replace('function run(','const pathCfg='+json.dumps(paths,separators=(',',':'))+';\n'+read('questions.js')+'\nfunction run(')
    start=js.index('  base.question=query=interpret(question);')
    stop=js.index('  const snapshot=',start)
    js=js[:start]+read('walk.js')+'''
  const path=decomposeQ(question);
  if(path===false)return bad(pathCfg.problem);
  const raw=k=>fields.get(k)?.[15]||blank();
  const initial=path?walkQ(false):null;
  if(path)Object.assign(base,{path,beforeHops:initial.hops});
  base.question=query=path?{path,person:initial.person,relation:initial.relation,text:question,source:"",value:"",
    act:"ask",error:"",inverse:false,correction:false,direction:"outgoing",reason:"Follow each named field in order."}:interpret(question);
  if(query.error||query.act!=="ask")return bad(query.error||"Please ask a question.");
  const r=relations.indexOf(query.relation),key=()=>idx(people,query.person)*6+r;
'''+js[stop:]
    js=js.replace('base.before=read(raw(key()),people).answer;', 'base.before=initial?initial.answer:read(raw(key()),people).answer;')
    start=js.index('  // A linear projection')
    stop=js.index('  quiet(Math.max',start)
    js=js[:start]+'''  base.immediate=path?walkQ(false).answer:read(projectQ(key(),7),people).answer;
'''+js[stop:]
    js=js.replace('  if(fields.has(key()))fields.get(key()).forEach((x,i)=>{','''  const walked=path?walkQ(true):null;
  if(walked){
    base.hops=walked.hops;
    Object.assign(query,{person:walked.person,relation:walked.relation});
  }
  const finalKey=walked?walked.k:key();
  if(fields.has(finalKey))fields.get(finalKey).forEach((x,i)=>{''')
    js=js.replace('  tick({key:key(),s:0,a:3,v:-1});quiet(6);','  if(!walked){tick({key:key(),s:0,a:3,v:-1});quiet(6);}')
    js=js.replace('  const final=read(row,people);','  const final=walked?{answer:walked.answer,scores:walked.scores}:read(row,people);')
    assert js.count('function walkQ(')==1 and 'if(!walked)' in js and 'answer:walked.answer' in js
    return js.encode('utf8')
if __name__=='__main__':(ROOT/'viewer/engine.js').write_bytes(build())
