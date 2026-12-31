import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import '../experiments/recall-chat/native/check.mjs';

const root='experiments/recall-chat/';
const source=name=>readFileSync(root+name);
const {outputFiles}=await build({entryPoints:[root+'decode.mjs'],write:false,bundle:true,format:'esm'});
const {encode,prompt}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
for(const {text,ids} of JSON.parse(source('reference.json'))){
  assert.deepEqual([1,...encode(text),2],ids);
}
assert.ok(encode('<assistant><user><end>').every(token=>token>=5));
assert.throws(()=>prompt('🐱'.repeat(200),[]),/shorten/);
assert.equal(prompt('Short question?', [['Previously '.repeat(90),'Okay.']]).tokens.length,160);

const zip=readFileSync('site/downloads/recall-chat.softn');
const members=new Map();
for(let off=0;zip.readUInt32LE(off)===0x04034b50;){
  assert.equal(zip.readUInt16LE(off+8),8);
  const size=zip.readUInt32LE(off+18);
  const nameLen=zip.readUInt16LE(off+26);
  const start=off+30+nameLen+zip.readUInt16LE(off+28);
  const name=zip.toString('utf8',off+30,off+30+nameLen);
  assert.ok(!members.has(name));
  members.set(name,inflateRawSync(zip.subarray(start,start+size)));
  off=start+size;
}
assert.deepEqual(JSON.parse(members.get('permission.json')),{permissions:{}});
assert.equal(JSON.parse(members.get('manifest.json')).id,'com.neuralautomata.recall-chat');
assert.ok(members.get('recall.wasm').equals(source('native/recall.wasm')));
assert.ok(members.get('recall.bin').equals(source('recall.bin')));
const stats=JSON.parse(readFileSync('site/data/recall-chat.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(stats.quantized.packed,sha(members.get('recall.bin')));
assert.equal(stats.quantized.source,stats.models['full-individual'].model);
console.log('Recall tokenizer, model, permissions and archive passed',sha(zip));
