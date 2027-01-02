/* Synthetic session-transfer controls. This file never imports the reader. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
process.chdir(__dirname);
const vocabulary=[
 ['dax','Ada','Finn','Lima','Yesterday, '],['norp','Téo','Mae','Cork',''],
 ['plim','Jia','Kian','Kyoto','Last Friday, '],['vezz','Ray','Emi','Perth','At noon, '],
 ['flarn','Noa','Xavi','Rome',''],['brelk','Lin','Alex','Riga','On Tuesday, '],
 ['wug','Otto','Zara','York','Finally, '],['prel','Etta','Pia','Sydney','That evening, '],
 ['zind','Mia','Kit','Prague',''],['tov','Inez','Vik','Brno','Last night, '],
 ['klim','Uma','Finnley','Paris','At sunrise, '],['jorp','Iris','Rafe','Oslo','Later, '],
 ['drem','Ida','Max','Bath',''],['velk','Bo','Jess','Rennes','In the afternoon, '],
 ['sponk','Luna','Omar','Dublin','One day, '],['fesk','Luca','Cora','Leeds','On Sunday, '],
 ['nuv','Kai','Anya','Bergen',''],['dilk','Nora','Otis','Seoul','At midday, '],
 ['friv','Sami','Mila','Lyon','Today, '],['tebb','Ava','Ali','Rabat','At dawn, '],
 ['zolp','Asha','Koa','Milan',''],['drask','Ruth','Tari','London','In the morning, '],
 ['gliv','Elle','Mika','Tokyo','This week, '],['zorp','Hana','Jude','Bern','Last month, ']
];
function question(kind,question,value,n){
 return {kind,question,action:value?'ANSWER':'UNKNOWN',values:value?[value]:[],sentences:value?[n]:[]};
}
const families=vocabulary.map(([base,left,right,city,modifier],i)=>{
 const id='G'+String(i+1).padStart(2,'0'),term=base+'ed',inverse=i%2===1;
 const unknown=vocabulary[(i+11)%24][0]+'ed';
 const definition='A '+term+' B means '+(inverse?'B helped A.':'A helped B.');
 const teaching='Tara '+term+' Leon.',equivalent=inverse?'Leon helped Tara.':'Tara helped Leon.';
 const cases=['direct','swap','offer','untaught'].map((kind,k)=>{
   const [a,b]=kind==='swap'?[right,left]:[left,right];
   const [actor,target]=inverse?[b,a]:[a,b];
   const action=kind==='offer'?a+' offered to '+base+' '+b+'.':kind==='untaught'?a+' '+unknown+' '+b+'.':
     (kind==='direct'?modifier:'')+a+' '+term+' '+b+'.';
   const residence=left+' lives in '+city+'.';
   const actionIndex=(i+k)%2+1;
   const text=actionIndex===1?action+' '+residence:residence+' '+action;
   const turns=[
     question('helper','Who helped '+target+'?',k<2?actor:null,actionIndex),
     question('recipient','Who did '+actor+' help?',k<2?target:null,actionIndex),
     question('reverse','Who helped '+actor+'?',null,actionIndex),
     question('unrelated','Where does '+left+' live?',city,3-actionIndex)
   ];
   return {id:id+'-'+kind,kind,text,actor,target,turns};
 });
 return {id,term,inverse,definition,teaching,equivalent,cases};
});
assert.equal(new Set(families.map(f=>f.term)).size,24);
assert.equal(new Set(families.flatMap(f=>f.cases.map(c=>c.text))).size,96);
for(const f of families)for(const c of f.cases){
 assert(!/\b(Tara|Leon)\b/.test(c.text));
 for(const t of c.turns)if(t.action==='ANSWER')assert(c.text.split('. ')[t.sentences[0]-1].includes(t.values[0]));
}
const data=JSON.stringify(families,null,2)+'\n';
if(process.argv.includes('--verify'))assert.equal(fs.readFileSync('cases.json','utf8'),data);
else fs.writeFileSync('cases.json',data);
console.log('24 synthetic groups, 96 transfer stories, 384 turns.');
