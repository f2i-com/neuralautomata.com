import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {packLabZip} from './study-host.mjs';

export const languageNca211='language-nca-two-eleven';
export function verifyLanguage211(){
  const slug=languageNca211;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.11/';
  const bytes=p=>readFileSync('site/'+p);
  const read=p=>bytes(p).toString('utf8');
  const rev=p=>createHash('sha256').update(bytes(p)).digest('hex').slice(0,16);
  const archive='downloads/'+slug+'.zip';
  const pages=[
    ['index.html','','chat/Language NCA 2.11 Chat.html'],
    ['study.html','-study','study211.html']
  ];
  for(const folder of ['','research/','experiments/']){
    const index=read(folder+'index.html');
    for(const [page] of pages)assert.ok(index.includes(path+page),folder+' missing '+path+page);
  }
  for(const [page,suffix,file] of pages){
    const html=read(path+page);
    const url='https://neuralautomata.com/'+path+(suffix?page:'');
    assert.ok(read('sitemap.xml').includes(url+'</loc>'));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('../../'+archive+'" download='));
    assert.ok(!/<(?:style|script)>| style="|<meta http-equiv="Content-Security-Policy"/.test(html),page+' CSP fail');
    for(const [target] of pages)assert.ok(html.includes('href="./'+target+'"'),page+' missing '+target);
    assert.ok(html.includes('href="./'+page+'" aria-current="page"'));
    const script=slug+suffix+'.js',css=slug+suffix+'.css';
    for(const asset of [script,css])assert.ok(html.includes('../../'+asset+'?v='+rev(asset)));
    assert.ok(!read(css).includes('assets/')&&!read(css).includes('data:font/'));
    assert.ok(!html.includes('%20NCA%')&&!read(script).includes('%20NCA%'));
    if(suffix==='-study'){
      const js=read(script);
      const match=js.match(/const DATA = (\{[\s\S]*?\});\n/);
      assert.ok(match,'missing embedded DATA in '+script);
      const data=JSON.parse(match[1]);
      assert.equal(data.summary.reserve211.systems.m211Event_cal.tp,123);
      assert.equal(data.summary.reserve211.systems.m211Event_cal.fp,6);
      assert.equal(data.summary.reserve211.systems.m211Sit_cal.timeShiftAct,44);
      assert.equal(data.summary.reserve211.safetyViolations.unauthWrite,0);
      assert.equal(data.summary.reserve211.safetyViolations.unwantedQuestion,0);
      assert.ok(html.includes('href="./protocol.txt"'));
      assert.deepEqual(bytes(path+'protocol.txt'),readFileSync(source+'PROTOCOL.md'));
      assert.ok(read(path+'licenses.txt').includes('Apache License'));
      continue;
    }
    const download='downloads/'+slug+suffix+'.html';
    assert.ok(html.includes('../../'+download+'" download='));
    assert.deepEqual(bytes(download),readFileSync(source+file));
    const worker='worker'+suffix+'.js';
    assert.ok(read(script).includes('./'+worker+'?v='+rev(path+worker)));
    const embedded=read(download).match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}/);
    assert.ok(embedded);
    assert.equal(read(path+worker),JSON.parse(embedded[1]));
  }
  assert.deepEqual(bytes(archive),packLabZip('2.11'));
}
