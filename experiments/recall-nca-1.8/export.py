"""Rebuild the 1.8 JS from the same lexical tables, seed 1 parameters and frozen 1.7 engine."""
import json
from grammar import ROOT,L
import language as lex
import expansion as chain
from baseline.base.first_pass import NAME

def build():
    js=(ROOT/'baseline/viewer/engine.js').read_text(encoding='utf8')
    def convert(s):
        return s.replace(r'[^\W\d_]',r'\p{L}')
    model=json.loads((ROOT/'runs/pointer-1.json').read_text())
    params=dict(model=model,L=L,marks=lex.MARK,stop=sorted(lex.STOP),singular=lex.SINGULAR,
                expand=[[convert(p),r.replace(r'\n','\n').replace('\\','$')] for p,r in chain.RULES],
                lex=lex.LEXICON,actions=lex.ACTIONS,fix=lex.FIX,
                gloss=[[convert(p),r.replace('\\','$')] for p,r in lex.GLOSS],
                rules={k:convert(getattr(lex,k)) for k in ('PROTECTED','START','REFUSE','PAIR','EACH','TOKEN','PREFACE','REMOTE','SAID','MENTION')})
    params['rules'].update({k:convert(getattr(chain,k)) for k in ('BACK','BACKPAIR','CUT','SCOPE')})
    extra='const config18='+json.dumps(params,separators=(',',':'))+';\n'+(ROOT/'link.js').read_text(encoding='utf8')+'\n'
    js=js.replace('function run(',extra+'function run(')
    js=js.replace('for(const [src,body,implied] of clauses17(input)){','for(const [src,body,implied,split,pointer] of units18(input,()=>topic)){')
    js=js.replace('+(implied&&subject?subject+" ":"")+body);','+(implied&&subject?subject+" ":"")+(body||""));')
    js=js.replace('    line.turn=turn;','''    if(body===null)Object.assign(line,{text:input,act:"aside",error:"",reason:split});
    Object.assign(line,{turn,original:input,split,pointer});''')
    js=js.replace('window.Recall17','window.Recall18')
    assert js.count('const config18=')==1 and 'of units18(input' in js and 'original:input' in js and 'window.Recall18' in js
    return js.encode('utf8')

if __name__=='__main__':
    (ROOT/'viewer').mkdir(exist_ok=True)
    (ROOT/'viewer/engine.js').write_bytes(build())
