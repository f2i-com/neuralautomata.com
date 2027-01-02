import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const languageNca25='language-nca-two-five';
export function verifyLanguage25(){
  const slug=languageNca25;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.5/';
  const bytes=p=>readFileSync('site/'+p);
  const read=p=>bytes(p).toString('utf8');
  const rev=p=>createHash('sha256').update(bytes(p)).digest('hex').slice(0,16);
  const archive='downloads/'+slug+'.zip';
  for(const folder of ['','research/','experiments/'])assert.ok(read(folder+'index.html').includes(path+'index.html'));
  assert.ok(read('index.html').includes(path+'book.html'));
  const all=['index.html','book.html','book-study.html','original.html','paths.html','study.html','paths-study.html'];
  for(const [page,suffix,offline] of [
    ['index.html','','Language NCA 2.5.html'],
    ['book.html','-book','book/Language NCA 2.5 Book Mode.html'],
    ['book-study.html','-book-study',null],
    ['original.html','-original','viewer/Language NCA 2.5.html'],
    ['paths.html','-paths','paths/Language NCA 2.5 Paths.html'],
    ['study.html','-study',null],
    ['paths-study.html','-paths-study',null]
  ]){
    const html=read(path+page);
    const url='https://neuralautomata.com/'+path+(suffix?page:'');
    assert.ok(read('sitemap.xml').includes(url+'</loc>'));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('../../'+archive+'" download='));
    assert.ok(html.includes('github.com/f2i-com/neuralautomata.com/tree/main/'+source.slice(0,-1)));
    assert.ok(!/<(?:style|script)>| style="/.test(html));
    for(const target of all)if(page!==target)assert.ok(html.includes('href="./'+target+'"'),page+' missing '+target);
    const script=slug+suffix+'.js',css=slug+(offline&&suffix!=='-book'?'':suffix)+'.css';
    for(const asset of [script,css])assert.ok(html.includes('../../'+asset+'?v='+rev(asset)));
    assert.ok(!read(css).includes('assets/'));
    if(!offline){
      assert.ok(html.includes('id="count"'));
      assert.ok(!read(css).includes('data:font/'));
      assert.ok(!html.includes('%20NCA%'));
      assert.ok(!read(script).includes('style="width:'));
      const study=readFileSync(source+(page==='study.html'?'study.html':page==='book-study.html'?'book/study.html':'paths/study.html'),'utf8');
      const payload=study.match(/<script [^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/)[1];
      assert.ok(read(script).includes('JSON.parse('+JSON.stringify(payload)+');'));
      if(page==='book-study.html'){
        const {groups}=JSON.parse(payload);
        assert.deepEqual(Object.values(groups).map(v=>v.length),[60,10,18,16,3]);
      }else assert.equal(JSON.parse(payload).rows.length,page==='study.html'?512:192);
      continue;
    }
    const download='downloads/'+slug+suffix+'.html';
    assert.ok(html.includes('../../'+download+'" download='));
    assert.deepEqual(bytes(download),readFileSync(source+offline));
    assert.ok(html.includes('href="./'+page+'" aria-current="page"'));
    const worker='worker'+suffix+'.js';
    assert.ok(read(script).includes('./'+worker+'?v='+rev(path+worker)));
    const embedded=read(download).match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}/);
    assert.ok(embedded);
    assert.equal(read(path+worker),JSON.parse(embedded[1]));
  }
  for(const font of ['geist.woff2','plex.woff2'])assert.deepEqual(bytes('fonts/'+font),readFileSync(source+'viewer/assets/'+font));
  const pack=fileURLToPath(new URL('./language-two-five-zip.py',import.meta.url));
  assert.deepEqual(bytes(archive),execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:8*1024*1024}));
}
