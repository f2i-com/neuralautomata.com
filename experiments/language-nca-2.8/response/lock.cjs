'use strict';
// Pin the experiment before writing or scoring fresh project dialogues.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name));
const sha=name=>crypto.createHash('sha256').update(read(name)).digest('hex');
const inputs=['PROTOCOL.md','train.py','training.json','runtime.cjs','test.cjs','../kit28/learning/writer-review.json',
  '../chat/composer.js','../chat/composer-weights.js','../chat/words.js','../chat/writer.js','../chat/profiles.js'];
const id=Object.fromEntries(inputs.map(f=>[f,sha(f==='../chat/composer.js'?'first-reader.js':f)]));
if(process.argv.includes('--freeze')){
 for(const f of ['writer.js','words.js','profiles.js'])assert.equal(id['../chat/'+f],sha('../../language-nca-2.7/chat/'+f));
 fs.writeFileSync(path.join(__dirname,'lock.json'),JSON.stringify(id,null,2)+'\n',{flag:'wx'});
}
assert.deepEqual(id,JSON.parse(read('lock.json')));
module.exports={read,sha};
