"""Bundle seed 1 using the same regex tables and learned parameters as Python."""
import json
from . import ellipsis as lang
from .scope import ROOT

def convert(pattern):
    return pattern.replace(r'[^\W\d_]',r'\p{L}').replace(r'\w',r'\p{L}0-9_')
def build():
    js=(ROOT/'previous/viewer/engine.js').read_text(encoding='utf8')
    data=dict(params=json.loads((ROOT/'runs/scope-1.json').read_text())['weights'],
              patterns={k:convert(v) for k,v in lang.PAT.items()},
              forms=[[convert(p),*args] for p,*args in lang.FORMS],
              fields=lang.FIELDS,sing=lang.SING,
              rewrite=[[convert(p),s.replace('\\','$')] for p,s in lang.REWRITE])
    additions='const data19='+json.dumps(data,separators=(',',':'))+';\n'+(ROOT/'shared.js').read_text(encoding='utf8')+'\n'
    js=js.replace('function run(',additions+'function run(')
    boundary='  for(const [turn,input] of text.split'
    js=js.replace(boundary,(ROOT/'memory.js').read_text(encoding='utf8')+'\n'+boundary)
    js=js.replace('for(const [src,body,implied,split,pointer] of units18(input,()=>topic)){',
                  'for(const [src,body,implied,split,pointer,meta] of run19(input,turn)){')
    js=js.replace('    Object.assign(line,{turn,original:input,split,pointer});','''    Object.assign(line,{turn,original:input,split,pointer,inherited:"",fromTurn:null,scopeScore:null},meta);
    if(meta?.refused){
      Object.assign(line,{act:"aside",text:input,error:"",person:"",source:src||"Narrator",relation:"",value:"",reason:meta.refused,correction:false,inverse:false,direction:""});
    }''')
    js=js.replace('window.Recall18','window.Recall19')
    assert js.count('const data19=')==1 and 'of run19(input' in js and 'meta?.refused' in js and 'window.Recall19' in js
    return js.encode('utf8')
if __name__=='__main__':
    (ROOT/'viewer').mkdir(exist_ok=True)
    (ROOT/'viewer/engine.js').write_bytes(build())
