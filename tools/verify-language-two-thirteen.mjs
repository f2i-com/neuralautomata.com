import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {packLabZip} from './study-host.mjs';

export const languageNca213='language-nca-two-thirteen';
export function verifyLanguage213(){
  const slug=languageNca213;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.13/';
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
  const match=script.match(/const SUMMARY = (\{[\s\S]*?\});\n/);
  assert.ok(match,'missing embedded SUMMARY in '+slug+'.js');
  const s=JSON.parse(match[1]);
  assert.equal(s.study1A.checkpoints['1000'].shortlist_213.paraCand,240);
  assert.equal(s.study1A.checkpoints['1000'].shortlist_213.paraCorrect,135);
  assert.equal(s.study1A.checkpoints['1000'].shortlist_213.paraWrongSource,0);
  assert.equal(s.study1A.checkpoints['1000'].shortlist_213.totalFP,18);
  assert.equal(s.study1B.checkpoints['13'].recent_12.paraCand,0);
  assert.equal(s.study1B.checkpoints['13'].shortlist_213.paraCand,240);
  assert.equal(s.study2.locality.scoped213.siblingTotalCollateralDamage,0);
  assert.equal(s.study3.n1000DeleteCheck.ghostShortlistHits,0);
  assert.deepEqual(bytes(archive),packLabZip('2.13'));
}
