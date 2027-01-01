import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {sha,digest,jsonl,locked} from '../eval/io.mjs';

const names=['Anaïs Morel','Józef Nowak','Núria Puig','Şirin Kaya','Hélène Blanc','José Ríos','Pål Vik','Zsófia Nagy',
 'León Weiss','Māra Liepa','Solène Petit','Eiður Jónsson','Chloé Martin','Léonie Koch','Šárka Malá','Róisín Kelly'];
const cities=['São Paulo','San José','Iași','Tromsø','Kraków','München','Łódź','Gävle',
 'Würzburg','İzmir','Chișinău','Tórshavn','León','Málaga','Bogotá','Reykjavík'];
const anchors='Daphne Felix Bianca Henri Ellen Tobias Zahra Noah'.split(' ');
const design={pairs:16,mode:'D',seed:69071,
  groups:['direct','linked','corrected','missingCity','missingFriend','dispute','denied','quoted','tentative','assistant'],
  positive:'Exact sequence of Unicode code units from original user text. Require the correct source turn and character offsets, all path edges, and a verified answer.',
  question:'Require the grounded missing link, exact spelling and a question without verification.',
  negative:'No asserted fact, no span binding and no verification. Report raw claims and missing-detail prompts separately.',
  controls:'Preserve the original drafts. Compare the reviewed 6.8 reader and the 6.9 reader, both writers crossed. No checkpoint selection.'};
export function cases(){
  const rows=[];
  for(const family of design.groups)for(let i=0;i<design.pairs;i++){
    const group='spans69-'+family+'-'+String(i).padStart(3,'0');
    for(const side of [0,1]){
      const j=(i+side*5+design.seed)%16,index=(i*5+side*3)%16;
      const form=t=>t.normalize(i%2?'NFD':'NFC');
      const who=form(names[j]),other=form(names[(j+4)%16]),place=form(cities[index]),elsewhere=form(cities[(index+5)%16]);
      const root=anchors[i%8],history=[],say=(s,reply='Okay.')=>history.push([s,reply])-1;
      const link=family==='linked'||family.startsWith('missing');
      let question='Where does '+who+' live?',source=null,expected=null;
      const from=say(other+' lives in '+elsewhere+'.');
      if(link){
        say(root+' is friends with '+who+'.');
        question='Where does '+root+"'s friend"+(family==='missingFriend'?"'s friend":'')+' live?';
      }
      if(family==='direct'||family==='linked'||family==='corrected'){
        if(family==='corrected')say(who+' lives in '+elsewhere+'.');
        source=say((family==='corrected'?'Actually, ':family==='linked'?'It rained. ':'')+who+' lives in '+place+'.');
        expected=who+' lives in '+place+'.';
      }else if(family.startsWith('missing')){
        source=from+1;
        expected=family==='missingCity'?'Where does '+who+' live?':'Who is '+who+'’s friend?';
      }else if(family==='dispute'){
        say(who+' lives in '+place+'.');say(who+' lives in '+elsewhere+'.');
      }else if(family==='denied')say(who+' does not live in '+place+'.');
      else if(family==='quoted')say('I heard “'+who+' lives in '+place+'.”');
      else if(family==='tentative')say(who+' might live in '+place+'.');
      else say('That was a long walk.',who+' lives in '+place+'.');
      say('I watched the sunset by the river.');
      rows.push({group,side,family,question,history,gold:{person:who,city:place,source,expected}});
    }
  }
  assert.equal(new Set(rows.map(t=>JSON.stringify([t.history,t.question]))).size,320);
  return rows;
}
export function freeze(dir){
  const file=resolve(dir,'challenge.jsonl'),rows=cases();
  const meta={sha256:sha(rows.map(t=>JSON.stringify(t)+'\n').join('')),design,source:digest(fileURLToPath(import.meta.url))};
  if(!existsSync(file))jsonl(file,rows);
  assert.equal(digest(file),meta.sha256);
  locked(resolve(dir,'freeze.json'),meta);
  return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]).sha256);
