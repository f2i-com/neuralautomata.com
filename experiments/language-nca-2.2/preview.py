"""Exploratory Mini build. All primary results use the earlier frozen files."""
from pathlib import Path
import shutil,hashlib,json,pack
ROOT=pack.ROOT
VIEW=ROOT/'runs/preview'
OUT=ROOT/'Language NCA 2.2 Preview.html'

def edit(name,before,after):
    p=VIEW/name
    s=p.read_text('utf8')
    assert s.count(before)==1,(name,before)
    p.write_text(s.replace(before,after),'utf8',newline='\n')
def build():
    VIEW.mkdir(parents=True,exist_ok=True)
    for p in pack.VIEW.iterdir():
        if p.suffix in ('.js','.css','.cjs') or p.name=='index.html':shutil.copyfile(p,VIEW/p.name)
    shutil.copytree(pack.VIEW/'assets',VIEW/'assets',dirs_exist_ok=True)
    edit('index.html','2.2<span>','2.2 Preview<span>')
    edit('app.js','neuralautomata.reading22.approved','neuralautomata.reading22.preview.approved')
    edit('worker.js',"model:'Language NCA 2.2 Mini'","model:'Language NCA 2.2 Mini Preview'")
    edit('semantic.js',"if(denied)for(const f of relevant)reject(f,'scope_denial');",r"""if(denied)for(const f of relevant){
    const exclusion=c.text.search(/\bwithout\b/iu);
    const mainEvent=exclusion>0&&!!f.event&&f.relation!=='moved_with'&&
       f.objectSpan[1]<=c.span[0]+code(c.text.slice(0,exclusion))&&
       !/\b(?:neither|nor|nobody|no one|denies|denied)\b/iu.test(c.text);
    if(!mainEvent)reject(f,'scope_denial');
   }""")
    edit('reader.js','const patterns=[];',r"""const reversePet=new RegExp('^(?<v>'+name+') +is +(?<s>'+name+')[’\\x27]s +(?:(?<colour>'+knownColours+') +)?(?<species>'+animal+')[.! ]*$','du');
const patterns=[];""")
    edit('reader.js',"      if(first) {","""      const owned=t.match(reversePet);
      if(owned){rule={key:'owns',pet:true};match=owned}
      else if(first) {""")
    edit('reader.js','    let rows=lookup(subject,rel,inverse);',r"""    let rows=lookup(subject,rel,inverse);
    if(rel==='lives_in'&&/\b(?:move|moved|relocate|relocated)\b/iu.test(p.question)&&
       !/\b(?:before|currently|lives?|living)\b/iu.test(p.question)){
      rows=rows.filter(f=>f.event||/\b(?:moved|relocated|resettled|shifted|transferred)\b/iu.test(f.wording));
      if(!rows.length&&subject.type!=='pet')return result('UNKNOWN','no_completed_move');
    }""")
    edit('reader.js',"    if(a.reason==='unknown_subject')", """    if(a.reason==='no_completed_move')return 'The passage gives no confirmed destination for '+s+'.';
    if(a.reason==='unknown_subject')""")
    source=pack.VIEW
    try:
        pack.VIEW=VIEW
        data=pack.assemble(mini=True)
    finally:pack.VIEW=source
    OUT.write_bytes(data)
    files={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in VIEW.glob('*.js')}
    report=dict(scope='Repairs after inspecting the main results. No weight changes.',script=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),sources=files,sha=hashlib.sha256(data).hexdigest())
    (ROOT/'results/preview-build.json').write_text(json.dumps(report,indent=2)+'\n','utf8',newline='\n')
    print(OUT.name,len(data),report['sha'])
if __name__=='__main__':build()
