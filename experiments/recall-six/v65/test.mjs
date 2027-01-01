import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sha} from './native.mjs';
const here=p=>fileURLToPath(new URL(p,import.meta.url));
const bytes=p=>read(here(p));
const check=(p,...args)=>{
  const r=spawnSync(process.execPath,[here(p),...args],{stdio:'inherit'});
  assert.equal(r.status,0,p+' failed');
};
check('reader-test.mjs');
check('weekdays.mjs');
const packageFor=slug=>bytes('../../../site/downloads/recall-six-'+slug+'.softn');
assert.equal(sha(packageFor('three')),'08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4');
assert.equal(sha(packageFor('four')),'c4c9831b8b5fa77cc5dea47167ef6edcd824324b7ee14bf7478b1047bd386b28');
const base=sha(bytes('../v63/recall.bin'));
let training;
for (const [dir,slug,format,params,limit] of [
  ['','five','int8',49750400,64],
  ['large/','five-large','q4-128',249073920,128],
  ['ternary/','five-ternary','trit-128',249073920,64]]) {
  const packed=packageFor(slug),entries=new Map();
  const spec=JSON.parse(bytes(dir+'writer.json'));
  assert.equal(spec.parameters,params);
  assert.equal(spec.recipe.base,base);
  assert.equal(spec.experimental,true);
  assert.equal(spec.recipe.data.tiny,false);
  assert.equal(spec.recipe.data.train.sha256,training??=spec.recipe.data.train.sha256);
  for(const [name,hash] of Object.entries(spec.recipe.source))assert.equal(sha(bytes(name)),hash,name);
  let expanded=0;
  for(let i=0;packed.readUInt32LE(i)===0x04034b50;){
    const length=packed.readUInt32LE(i+18);
    const h=i+30+packed.readUInt16LE(i+26);
    const file=packed.toString('utf8',i+30,h);
    assert(!entries.has(file));
    i=h+packed.readUInt16LE(i+28);
    const content=inflateRawSync(packed.subarray(i,i+length));
    assert(content.length<=64*1024**2);
    expanded+=content.length;
    entries.set(file,content);i+=length;
  }
  const manifest=JSON.parse(entries.get('manifest.json')),rec=manifest.recall;
  assert.equal(manifest.id,'com.neuralautomata.recall-six-'+slug);
  assert.equal(manifest.engine,2);
  assert.deepEqual(JSON.parse(entries.get('permission.json')),{permissions:{}});
  assert(expanded<=limit*1024**2&&packed.length<=limit*1024**2);
  assert.equal(rec.format,format);
  assert.equal(rec.writerParameters,params);
  assert.equal(rec.reader,sha(bytes('parser/reader.json')));
  assert.equal(rec.parameters,15171);
  assert.equal(rec.writer,sha(bytes(dir+'recall.bin')));
  assert.equal(rec.writer,spec.sha256);
  assert.equal(rec.wasm,sha(entries.get('recall.wasm')));
  const expected=['manifest.json','permission.json','index.html','chat.js','chat.css','icon.svg','geist.woff2','geist-LICENSE.txt','LICENSE.txt','NOTICE.txt','zipp-LICENSE.txt','zipp-NOTICE.txt','writer-NOTICE.txt','recall.wasm',...rec.parts.map(([name])=>name)];
  assert.deepEqual(new Set(entries.keys()),new Set(expected));
  assert.equal(rec.writer,sha(Buffer.concat(rec.parts.map(([name,size])=>{
    const data=entries.get(name);assert.equal(data.length,size);return data;
  }))));
  if(dir){
    assert.equal(rec.wasm,spec.wasm);
    check('scale-limits.mjs',here(dir));
  }
  console.log(slug,sha(packed),'archive',packed.length,'expanded',expanded);
}
console.log('Verified all three 6.5 archives, model manifests, licences, previous versions and regression checks.');
