import {readFileSync} from 'node:fs';
import {words,features,width} from './features.mjs';
const lines=readFileSync(new URL('./dialogues.txt',import.meta.url),'utf8').split(/\r?\n/);
const examples={}, replies={}, lex=new Set();
let name;
for(const line of lines){
  if(line.startsWith('[')){name=line.slice(1,-1);replies[name]=[]}
  else if(line.startsWith('> '))replies[name].push(line.slice(2).trim());
  else if(line.trim()){
    for(const raw of line.split('|')){
      const t=words(raw);const k=t.join(' ');
      if(examples[k]&&examples[k]!==name)throw Error(k);
      examples[k]=name;t.forEach(w=>lex.add(w));
    }
  }
}
const classes=[...new Set(Object.values(examples))], rows=[];
for(const [text,key] of Object.entries(examples)){
  const phrases=[text];
  if(text.includes(' ')&&key!=='hello'){
    phrases.push('hey '+text,text+' please',text+' today');
  }
  for(const s of phrases)rows.push([classes.indexOf(key),features(words(s))]);
}
export const training={classes,rows,replies,width,lex:[...lex],base:Object.keys(examples).length};
export const prompts=new Set();
for(const [text,key] of Object.entries(examples)){
  prompts.add(text);
  if(text.includes(' ')&&key!=='hello'){
    for(const s of ['hey '+text,text+' please',text+' today'])prompts.add(words(s).join(' '));
  }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(training));
