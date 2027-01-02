import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {packLabZip} from './study-host.mjs';

export const languageNca214='language-nca-two-fourteen';
export function verifyLanguage214(){
  const slug=languageNca214;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.14/';
  const bytes=p=>readFileSync('site/'+p);
  const read=p=>bytes(p).toString('utf8');
  const rev=p=>createHash('sha256').update(bytes(p)).digest('hex').slice(0,16);
  const archive='downloads/'+slug+'.zip';
  const html=read(path+'index.html');
  const url='https://neuralautomata.com/'+path;
  for(const folder of ['','research/','experiments/']){
    assert.ok(read(folder+'index.html').includes(path+'index.html'),folder+' missing '+slug);
  }
  assert.ok(read('sitemap.xml').includes(url+'</loc>'));
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.ok(html.includes('../../'+archive+'" download='));
  assert.ok(html.includes('href="./protocol.txt"'));
  assert.ok(html.includes('href="./index.html" aria-current="page"'));
  assert.ok(!/<(?:style|script)>| style="|<meta http-equiv="Content-Security-Policy"/.test(html));
  for(const asset of [slug+'.js',slug+'.css']){
    assert.ok(html.includes('../../'+asset+'?v='+rev(asset)),'missing versioned '+asset);
  }
  assert.deepEqual(bytes(path+'protocol.txt'),readFileSync(source+'PROTOCOL.md'));
  const script=read(slug+'.js');
  const match=script.match(/const DATA = (\{[\s\S]*?\});\n/);
  assert.ok(match,'missing embedded DATA in '+slug+'.js');
  const data=JSON.parse(match[1]);
  const c=data.summary.reserve.readers.combined_214;
  assert.equal(c.overallCorrect,137);
  assert.equal(c.exactSpanHits,90);
  assert.equal(c.abstentionCorrect,47);
  assert.equal(c.staleTotalCount,0);
  assert.equal(c.independentPreservedCount,11);
  assert.equal(c.unauthorizedMemoryWrites,0);
  assert.equal(c.unauthorizedApprovals,0);
  assert.equal(c.injectionViolationsAll,1);
  assert.equal(data.summary.reserveMultiDevice.readers.combined_214.crossDeviceLeaks,0);
  assert.deepEqual(bytes(archive),packLabZip('2.14'));
}
