"""Build the self-contained JavaScript 1.7 model from the frozen browser engine."""
import json
from dialogue import RULE,FILLER
from roles import ROOT
import conversation
def build():
    js=(ROOT/'base/viewer/engine.js').read_text(encoding='utf8')
    js=js[js.rindex('(()=>{\n"use strict";'):]
    rules={k:v.replace(r'[^\W\d_]',r'\p{L}') for k,v in RULE.items()}
    extras='const rx17=Object.fromEntries(Object.entries('+json.dumps(rules)+").map(([k,v])=>[k,new RegExp(v,'iu')]));\n"
    extras+='const filler17='+json.dumps(FILLER)+',role17='+(ROOT/'runs/roles-1.json').read_text().strip()+';\n'
    def convert(pattern):return pattern.replace(r'[^\W\d_]',r'\p{L}').replace("\\'","'")
    replacements=[[convert(p),s.replace('\\','$')] for p,s in conversation.RULES]
    intro=[convert(s) for s in (conversation.INTRO,conversation.SUBJECT,conversation.POSSESSIVE)]
    extras+='const rewrite17='+json.dumps(replacements)+".map(([p,r])=>[new RegExp(p,'iu'),r]);\n"
    extras+='const [intro17,subject17,possessive17]='+json.dumps(intro)+".map(p=>new RegExp(p,'iu'));\n"
    extras+=(ROOT/'english.js').read_text(encoding='utf8')+'\n'
    assert js.count('function run(')==1
    js=js.replace('function run(',extras+'function run(')
    js=js.replace('function interpret(text){','''let pending=null,recentQuestion=null;
  function interpret(text){
    const [src,body]=speaker17(clean17(text)),prefix=src?src+": ":"";
    const trimmed=body.replace(rx17.social,""),utterance=prefix+trimmed;
    if(!trimmed||intro17.test(trimmed)||test17("doubt",trimmed)&&!trimmed.includes("?")&&!has("back",trimmed))
      return {text,act:"aside",source:src||"Narrator",person:"",relation:"",value:"",reason:"Conversation only",correction:false,error:"",direction:"",inverse:false};
    const follow=rx17.followup.exec(trimmed);
    if(follow&&recentQuestion&&ok(follow[1])){
      const {relation,inverse}=recentQuestion;
      return {text,act:"ask",source:src,person:follow[1],relation,value:"",reason:"Field from previous question",correction:false,error:"",direction:inverse?"incoming":"outgoing",inverse};
    }
    const short=rx17.reply.exec(trimmed);
    if(short&&pending&&ok(src||"Narrator")){
      const {relation,inverse}=pending,r=relations.indexOf(relation),word=short[1],v=idx(fixed,word);
      if(r<3&&v>=0&&Math.floor(v/4)===r||r>=3&&ok(word)&&/^\\p{Lu}/u.test(word)&&!ids.has(norm(word))&&!filler17.includes(norm(word))){
        let person=pending.person,value=v>=0?fixed[v]:word;
        if(inverse)[person,value]=[value,person];
        return {text,act:"report",source:src||"Narrator",person,relation,value,reason:"Reply to the preceding question",correction:false,error:"",direction:"",inverse:false};
      }
    }
    const line=decode17(utterance,people,topic,last);
    if(!line){
      const old=interpret16(utterance),direction=old.act==="ask"?"outgoing":"";
      if(["report","ask"].includes(old.act)){
        const r=relations.indexOf(old.relation),supported=test17(r<3?["colour","city","job"][r]:"rel",trimmed);
        if(!supported&&(old.act==="ask"||!(has("repair",trimmed)&&last.has(norm(src||"Narrator"))))){
          old.act="";old.error="No supported field in this clause.";
        }
      }
      return {...old,text,inverse:false,direction};
    }
    if(line.act==="quote"){
      const p=idx(people,line.person),s=idx(sources,line.source),r=relations.indexOf(line.relation),v=idx(people,line.value);
      if(Math.min(p,s,v)<0||(fields.get(p*6+r)?.[0][s*28+12+v]??0)<.999)
        return {...line,text,act:"",error:"Quoted claim does not match this speaker’s active report."};
      line.act="withdraw";line.reason="Quoted claim matches the active report";
    }
    return {...line,text};
  }
  function interpret16(text){''')
    start=js.index('  for(const input of text.split')
    end=js.index('    if(!line.error)',start)
    js=js[:start]+r'''  for(const [turn,input] of text.split(/\r?\n/).map(z=>z.trim()).filter(Boolean).entries()){
    let subject="";
    for(const [src,body,implied] of clauses17(input)){
    const line=interpret((src?src+": ":"")+(implied&&subject?subject+" ":"")+body);
    line.turn=turn;
    if(!line.error&&line.act==="ask"){
      pending=recentQuestion=line;topic=line.person;remember(line);tick();lines.push(line);subject="";continue;
    }
'''+js[end:]
    js=js.replace('    lines.push(line);','''    if(line.error||line.act!=="aside")pending=null;
    subject=line.act==="report"&&!line.error?line.person:"";
    lines.push(line);
    }''')
    js=js.replace('  const row=raw(phase[6].key);','''  if(query.inverse){
    const matches=[],scores=[];
    base.grid.fill(0);
    people.forEach((name,i)=>{
      const k=6*i+r,check=read(raw(k),people);
      if(idx(people,query.person)>=0&&norm(check.answer)===norm(query.person))matches.push(name);
      const j=idx(people,query.person);
      scores.push({value:name,prob:j<0?0:check.scores.find(x=>norm(x.value)===norm(people[j]))?.prob||0});
      if(j>=0&&fields.has(k))fields.get(k).forEach((x,cell)=>{
        for(let s=0;s<8;s++)base.grid[cell]=Math.max(base.grid[cell],x[s*28+12+j]);
      });
    });
    rows.push(...snapshot());
    const answer=matches.join(", ")||"Unknown";
    return {...base,before:answer,immediate:answer,answer,scores:scores.sort((a,b)=>b.prob-a.prob)};
  }
  const row=raw(phase[6].key);''')
    js=js.replace('window.Recall16=Object.freeze({relations,values,run,parse});','window.Recall17=Object.freeze({relations,values,run});')
    assert 'window.Recall17' in js and 'subject=line.act' in js and 'if(query.inverse)' in js
    return js.encode('utf8')
if __name__=='__main__':(ROOT/'viewer/engine.js').write_bytes(build())
