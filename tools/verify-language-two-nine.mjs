import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const languageNca29='language-nca-two-nine';
export function verifyLanguage29(){
  const slug=languageNca29;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.9/';
  const bytes=p=>readFileSync('site/'+p);
  const read=p=>bytes(p).toString('utf8');
  const rev=p=>createHash('sha256').update(bytes(p)).digest('hex').slice(0,16);
  const archive='downloads/'+slug+'.zip';
  const pages=[
    ['index.html','','chat/Language NCA 2.9 Chat.html'],
    ['study.html','-study','study.html']
  ];
  for(const folder of ['','research/','experiments/']){
    const index=read(folder+'index.html');
    for(const [page] of pages)assert.ok(index.includes(path+page));
  }
  for(const [page,suffix,file] of pages){
    const html=read(path+page);
    const url='https://neuralautomata.com/'+path+(suffix?page:'');
    assert.ok(read('sitemap.xml').includes(url+'</loc>'));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('../../'+archive+'" download='));
    assert.ok(!/<(?:style|script)>| style="|<meta http-equiv="Content-Security-Policy"/.test(html));
    for(const [target] of pages)assert.ok(html.includes('href="./'+target+'"'),page+' missing '+target);
    assert.ok(html.includes('href="./'+page+'" aria-current="page"'));
    const script=slug+suffix+'.js',css=slug+suffix+'.css';
    for(const asset of [script,css])assert.ok(html.includes('../../'+asset+'?v='+rev(asset)));
    assert.ok(!read(css).includes('assets/')&&!read(css).includes('data:font/'));
    assert.ok(!html.includes('%20NCA%')&&!read(script).includes('%20NCA%'));
    if(suffix.endsWith('-study')){
      assert.ok(!read(script).includes('style="width:'));
      const study=readFileSync(source+file,'utf8');
      const payload=study.match(/<script [^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/)[1];
      assert.ok(read(script).includes('JSON.parse('+JSON.stringify(payload)+');'));
      const data=JSON.parse(payload);
      assert.equal(data.sets.blind.length,200);
      assert.equal(data.sets.legacy.length,36);
      assert.equal(data.sets.blind.filter(t=>t.used&&t.expected).length,16);
      assert.equal(data.sets.blind.filter(t=>t.used&&!t.expected).length,2);
      assert.ok(html.includes('href="./protocol.txt"'));
      assert.deepEqual(bytes(path+'protocol.txt'),readFileSync(source+'PROTOCOL.md'));
      assert.ok(read(path+'licenses.txt').includes('Apache License'));
      assert.ok(read(script).includes('el.style.width=el.dataset.width'));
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
  for(const font of ['geist.woff2','plex.woff2'])assert.deepEqual(bytes('fonts/'+font),readFileSync(source+'viewer/assets/'+font));
  const pack=fileURLToPath(new URL('./language-two-nine-zip.py',import.meta.url));
  assert.deepEqual(bytes(archive),execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:96*1024*1024}));
}
