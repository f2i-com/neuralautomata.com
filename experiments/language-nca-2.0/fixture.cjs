const fs=require('fs');require('./viewer/net.js');require('./viewer/reader.js');require('./viewer/logic.js');
const tests=[['Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight moved with her.', ['Where does Sarah live now?','What about her cat?', 'Why did Sarah move?', 'How old is Midnight?', 'Where did Sarah live before?', 'Where does Sarah work?', 'What colour is Midnight?']],['Orla trusts Vera. Vera lives in Sydney.',['Who does Orla trust?','And where does she live?','Which city does the person Orla trusts want to visit?','Where does the person Orla trusts live?','Where does Orla live?']],['Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart.', ['Which city does the person Orla trusts want to visit?', 'Where does the person Orla trusts live?']]];
async function run(path){
 const model=await ReadingNet.load(fs.readFileSync(path).buffer,fs.readFileSync('viewer/kernels.wasm'));
 for(const [s,qs] of tests){
  const doc=Reader20.read(s),state={},n=Logic20.encodeDoc(model,doc);
  console.log(n.rows.filter(x=>!x.keep));
  for(const q of qs){const a=Logic20.decide(doc,state,q,model,n);console.log(a.text,a.neural.relation,a.neural.score.toFixed(3),a.fallback||'ok')}
 }
}
run(process.argv[2]||'viewer/model.bin')
