"""Package both engines, using the frozen JS transport and reader from 1.5."""
import json
from dialogue import ROOT,PAT,REF,ME,BLOCK,ANCHORS,RULES,GROUP
from corpus import VOC,VAL,REL,ACTS


def build():
    base=(ROOT/'frozen/viewer/engine.js').read_text(encoding='utf8')
    old=json.loads((ROOT/'frozen/runs/seed-1.json').read_text())
    w=json.loads((ROOT/'runs/seed-1.json').read_text())
    patterns={k:v.replace(r'[^\W\d_]',r'\p{L}') for k,v in {**PAT,**RULES}.items()}
    data=dict(vocab=VOC,relations=REL,values=VAL,acts=ACTS,text=w['weights'],memory=old['memory'],
              gates=old['gates'],patterns=patterns,refs=REF,selfWords=ME,blocklist=BLOCK,anchors=ANCHORS,groups=GROUP)
    header='const {vocab,relations,values,acts,text:T,memory:M,gates,patterns,refs,selfWords,blocklist,anchors,groups}='
    js=base[:base.index('const {vocab')]+header+json.dumps(data,separators=(',',':'))+';\n'
    js+=base[base.index('const norm='):base.index('function parse(')]
    js+=(ROOT/'english.js').read_text(encoding='utf8')+'\n'
    js+=base[base.index('function read('):]
    js=js.replace('let query=parse(question);','let topic="",query=null; const last=new Map();')
    js=js.replace('  function send(line){',(ROOT/'context.js').read_text(encoding='utf8')+'\n  function send(line){')
    js=js.replace('const line=parse(input,people);','const line=interpret(input);')
    js=js.replace('if(!line.error)send(line);','''if(!line.error){
      if(line.act==="aside")tick();
      else{
        send(line);
        if(!line.error){
          topic=line.person;remember(line);
          const k=norm(line.source),r=relations.indexOf(line.relation),previous=last.get(k);
          if(line.act==="report")last.set(k,[topic,r]);
          if(line.act==="withdraw"&&previous&&norm(previous[0])===norm(topic)&&previous[1]===r)last.delete(k);
        }
      }
    }''')
    js=js.replace('query=parse(question,people);','query=interpret(question);')
    js=js.replace('window.Recall15','window.Recall16')
    assert 'query=interpret(question)' in js and 'last.set(' in js
    return (base+'\n'+js).encode('utf8')


if __name__=='__main__':
    (ROOT/'viewer').mkdir(exist_ok=True)
    (ROOT/'viewer/engine.js').write_bytes(build())
