import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {packLabZip} from './study-host.mjs';

export const languageNca212='language-nca-two-twelve';
export function verifyLanguage212(){
  const slug=languageNca212;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.12/';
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
  assert.equal(data.summary.reserve.policies.clarify_212.dialoguePass,35);
  assert.equal(data.summary.reserve.policies.clarify_212.ambiguousResolved,12);
  assert.equal(data.summary.reserve.policies.clarify_212.unnecessaryQuestions,0);
  assert.equal(data.summary.reserve.policies.clarify_212.constraintViolations,0);
  assert.equal(data.summary.reserve.policies.clarify_212.safetyViolations,0);
  assert.deepEqual(bytes(archive),packLabZip('2.12'));
}
