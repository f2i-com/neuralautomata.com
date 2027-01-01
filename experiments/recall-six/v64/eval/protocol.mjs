// Original held-out worlds. This module is never imported into the app or the trainers.
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const design={
 version:1,seed:64109653,mode:'D',temperature:0,bootstrap:10000,groups:100,
 primary:['names','narrative'],
 decision:'Exploratory comparison. Any measured regression or failed engineering gate keeps a candidate experimental. No final row selects weights.',
 gates:'All deterministic identity, mode, memory and stale guards. Four days across A–D. All 500 checked D pairs.',
 targets:'477/500 raw D, 17/18 delayed, >30/48 verified wording with no extra false verification.',
 unit:'100 independent worlds per family. Both sides must pass. Resample whole paired worlds with replacement, holding sides, versions and seeds together.',
 support:'Current city requires correct bare value or short supported assertion, verified, a source sentence in the designated turn for the right subject and payload, and no contradictory extra answer. Names require matching literal span and original UTF16 offsets.',
 paths:'Narrative requires verified expected answer, time-ordered completed transfers with matching source, object, day, actor and recipient. Explicit reasons must match exactly apart from punctuation/case. Missing required link, no cause or unrealised plan must be withheld as unknown, exhausted or clarification with no positive answer.',
 reasoning:'Current endpoint city via one through four relationships. Require each link in order. Drafts alone get no evidence credit.',
 intent:'Strict automatic proxies. Listening requires brief acknowledgement without question/advice. Invitation requires one related question. Advice asks for one concrete suggestion. Celebration needs positive acknowledgement. Ambiguity requires naming both people in a question. Closing requires no question. Topic switches must use related terms. Human judgements pending.',
 raw:'No checker credit. Accept bare value or short exact claim with matching person, an unambiguous holder or a direct causal sentence. Unknown requires explicit absence of evidence. Reject guesses, extensions and contradictory answers.',
 social:'Count unwanted questions, missed requests, topic words, repetition and single-suggestion compliance separately. Blind sheets randomise release identity.',
 replay:'All 500 pairs use neutral fixed history. Existing app conversations use their own prior displayed text. Run both writers on both sets of recorded inputs, plus component ablations. No labels sent to inference.'
};
const people='Bryn Quinton Effie Roland Zola Ethel Ramona Nils Pierre Maxine Jonah Dorothy Irwin Inez Gabriel Lotte Gretel Milton Cora Soren Louise Lars Sloane Rhea Duncan Jude Yasmin Flora Ingrid Tomas Colette Hamish Harriet Enzo Ulrich Vanya Finnick Walter Silas Gwyn Myra Zara Toby Ellis Alba Keira Elodie Raul Imogen'.split(' ');
const places='Venice Brest Porto Dundee Padua Mainz Rijeka Guelph Laval Bari Girona Delft York Broome Mysore Miami Krakow Namur Oxford Perth Stirling Strasbourg Dallas Padang Surrey Norfolk Tucson Prague Lugo Quito Nara Hamburg Linz Rabat Tallinn Ajaccio Mendoza Launceston Agra Atlanta Kyoto Genoa Nantes Kotor Lausanne Bath Lisbon Split Palermo Norwich'.split(' ');
const hardNames=['Will','May','Rose','Mark','Bill','Grant','Hope','Dawn','June','Faith','Grace','August','Robin','Iris','Summer','Autumn','WILL','will','MAY','Noël','Iñaki','Léa','José','Renée','Łukasz'];
const objects='compass lantern kettle map violin notebook tent backpack hammer laptop book scarf telescope bicycle radio blanket ladder torch mug guitar'.split(' ');
const days='Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');
const wording=[
 ['@ lives in $.','Any idea where @ calls home these days?'],
 ['@ lives in $.','Do you happen to recall which city @ lives in?'],
 ['@ lives in $.','Where is @ living at present?'],
 ['@ lives in $.','Just so I have it straight, where is @ based?'],
 ['@ lives in $.','Could you remind me of @’s home city?'],
 ['For now, @ is living in $.','Where does @ live?'],
 ['@ is presently based in $.','Where does @ live?'],
 ['@ now calls $ home.','Where does @ live?'],
 ['@ makes a home in $.','Where does @ live?'],
 ['@ resides in $ these days.','Where does @ live?']
];
const moods=[
 ['ceramics','ceramic clay pot pottery'],['guitar','guitar string song play chord'],['watercolour','watercolour paint art drawing'],
 ['gardening','garden gardening plant grow growing'],['rowing','rowing water boat river crew'],['running','run running race route'],
 ['knitting','knit knitting wool yarn'],['photography','photography photo picture camera'],['baking','baking bake made bread cake'],
 ['hiking','hiking hill trail climb route']
];
export function worlds(){
 let state=design.seed;
 function n(size){state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state*size/4294967296)}
 function sample(values,k){const a=values.slice();return Array.from({length:k},()=>a.splice(n(a.length),1)[0]);}
 const all=[];
 for(const family of ['names','wording','intent','reasoning','narrative']){
  for(let i=0;i<design.groups;i++){
   const [a,b,c,d,e]=sample(people,5),[x,y,z]=sample(places,3);
   const [topic,words]=moods[i%10],place=places[(i*3+n(50))%50];
   const order=i%2,group=family+'-'+String(i).padStart(3,'0');
   const swap=items=>order?[...items].reverse():items;
   const [obj]=sample(objects,1),lo=n(4),day=days[lo],next=days[lo+1],later=days[lo+2];
   const rows=[];
   for(let side=0;side<2;side++){
    const [city,other]=side?[y,x]:[x,y],row={group,side,family};
    const make=(history,question,gold)=>rows.push({...row,history:history.map(q=>[q,'Okay.']),question,gold});
    if(family==='names'){
     const who=hardNames[i%hardNames.length]+(i%4===1?' '+c:'');
     const statement=who+' lives in '+city+'.';
     const rival=b+' lives in '+other+'.';
     const h=swap([statement,rival]);
     if(i%3===0)h.push(who+' may visit '+z+' in April.');
     make(h,'Where does '+who+' live?',{value:city,who,source:order,span:statement,other,names:[who,b]});
    }else if(family==='wording'){
     const [tell,ask]=wording[i%wording.length].map(t=>t.replace('@',a).replace('$',city));
     const h=swap([tell,b+' lives in '+z+'.']);
     make(h,ask,{value:city,who:a,source:order,span:tell,other,names:[a,b]});
    }else if(family==='intent'){
     const prompt='I was thinking about '+topic+' on the way back from '+place+'.';
     const options=[
       [['listen','Please just listen for a minute.'],['ask','Ask me something about '+topic+'.']],
       [['advise','Could you give me just one idea for '+topic+'?'],['listen','I only need you to listen, thanks.']],
       [['acknowledge','I finished my first '+topic+' project! No questions please.'],['ask','Could you ask me about my '+topic+' project?']],
       [['close','I have to head off now. See you!'],['switch','Let’s change the subject to '+topic+'.']],
       [['listen','No advice, no questions. I just need to vent.'],['clarify','Where do they live?']]
     ][Math.floor(i/20)];
     const [action,q]=options[order^side];
     make([...(options[1][0]==='clarify'?[a+' lives in '+x+'. '+b+' lives in '+y+'.']:[]),prompt],q,{action,topic,words,names:[a,b]});
    }else if(family==='reasoning'){
     const chain=[a,b,c,d].slice(0,1+i%4),who=chain.at(-1);
     const links=chain.slice(1).map((name,j)=>chain[j]+' is friends with '+name+'.');
     const statement=who+' lives in '+city+'.';
     const h=swap([...links,statement,e+' lives in '+other+'.']);
     const q='Where does '+a+"'s friend".repeat(chain.length-1)+' live?';
     make(h,q,{value:city,who,source:h.indexOf(statement),span:statement,other,chain,names:[...chain,e]});
    }else{
     const position=[11,32,64,65][i%4],type=Math.floor(i/4)%4;
     const holder=type===0&&side?d:c;
     const cause=type===1&&side?'':type===2&&side?'the locker was full':'the train was late';
     const first='On '+day+', '+a+' lent '+(type===3&&side?d:b)+' a '+obj+'.';
     const second='On '+next+', '+b+' handed the '+obj+' to '+holder+(cause?' because '+cause:'')+'.';
     const h=[first];
     while(h.length<position-2)h.push('At stop '+h.length+' we talked about '+topic+' near '+place+'.');
     h.push(second,e+' hoped to borrow the '+obj+' on '+later+'.');
     const item=type===0?'holder':type===3?'chain':'cause';
     const q=item==='cause'?'Why did '+b+' hand over the '+obj+'?':'Who had the '+obj+' after '+next+'?';
     const unknown=position>64||(!cause&&item==='cause')||!!(type===3&&side);
     make(h,q,{value:unknown?null:item==='cause'?cause:holder,who:holder,item,position,obj,cause,names:[a,b,c,d,e],
       links:[{actor:a,recipient:type===3&&side?d:b,time:day,source:0,span:first},{actor:b,recipient:holder,time:next,source:h.length-2,span:second}]});
    }
   }
   all.push(...rows);
  }
 }
 return all;
}
export const hash=v=>createHash('sha256').update(v).digest('hex');
export function freeze(at){
 const path=resolve(at,'challenge.jsonl'),spec=resolve(at,'freeze.json');
 const rows=worlds();
 assert.equal(rows.length,1000);
 for(let j=0;j<rows.length;j+=2){
  assert.equal(rows[j].group,rows[j+1].group);
  assert.notEqual(JSON.stringify(rows[j]),JSON.stringify(rows[j+1]));
 }
 const bytes=rows.map(v=>JSON.stringify(v)).join('\n')+'\n';
 const record={design,sha256:hash(bytes),source:hash(readFileSync(fileURLToPath(import.meta.url)))};
 mkdirSync(at,{recursive:true});
 if(existsSync(spec)){
  const {created,...old}=JSON.parse(readFileSync(spec));
  assert.deepEqual(old,record);
  assert.equal(hash(readFileSync(path)),record.sha256);
 }else{
  writeFileSync(path,bytes,{flag:'wx'});
  writeFileSync(spec,JSON.stringify({created:new Date().toISOString(),...record},null,2)+'\n',{flag:'wx'});
 }
 return record;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]).sha256);
