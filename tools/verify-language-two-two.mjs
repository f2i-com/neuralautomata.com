import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const languageNca22='language-nca-two-two';
export function verifyLanguage22(){
  const slug=languageNca22;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.2/';
  const bytes=p=>readFileSync('site/'+p);
  const read=p=>bytes(p).toString('utf8');
  const rev=p=>createHash('sha256').update(bytes(p)).digest('hex').slice(0,16);
  const archive='downloads/'+slug+'.zip';
  for(const folder of ['','research/','experiments/'])assert.ok(read(folder+'index.html').includes(path+'index.html'));
  for(const [page,suffix,offline] of [
    ['index.html','','Language NCA 2.2 Preview.html'],
    ['mini.html','-mini','viewer/Language NCA 2.2 Mini.html'],
    ['full.html','-full','viewer/Language NCA 2.2.html'],
    ['study.html','-study',null]
  ]){
    const html=read(path+page);
    const url='https://neuralautomata.com/'+path+(suffix?page:'');
    assert.ok(read('sitemap.xml').includes(url+'</loc>'));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('../../'+archive+'" download='));
    assert.ok(html.includes('github.com/f2i-com/neuralautomata.com/tree/main/'+source.slice(0,-1)));
    assert.ok(!/<(?:style|script)>| style="/.test(html));
    for(const target of ['index.html','mini.html','full.html'])assert.ok(html.includes('href="./'+target+'"'));
    const script=slug+suffix+'.js',css=slug+(offline?'':suffix)+'.css';
    for(const asset of [script,css])assert.ok(html.includes('../../'+asset+'?v='+rev(asset)));
    assert.ok(!read(css).includes('assets/'));
    if(!offline){
      assert.ok(html.includes('id="count"')&&html.includes('id="panel"'));
      for(const [,file] of html.matchAll(/\/blob\/main\/experiments\/language-nca-2\.2\/([^"]+)"/g))assert.ok(readFileSync(source+file).length);
      continue;
    }
    const download='downloads/'+slug+suffix+'.html';
    assert.ok(html.includes('../../'+download+'" download='));
    assert.deepEqual(bytes(download),readFileSync(source+offline));
    assert.ok(html.includes('href="./study.html"')&&html.includes('href="./'+page+'" aria-current="page"'));
    const worker='worker'+suffix+'.js';
    assert.ok(read(script).includes('./'+worker+'?v='+rev(path+worker)));
    const code=read(path+worker);
    assert.equal(code.startsWith('self.mini22=true;'),suffix!=='-full');
    for(const name of ['kernels.wasm','model.bin']){
      assert.deepEqual(bytes(path+name),readFileSync(source+'viewer/'+name));
      assert.equal(code.includes(name+'?v='+rev(path+name)),suffix==='-full');
    }
  }
  for(const font of ['geist.woff2','plex.woff2'])assert.deepEqual(bytes('fonts/'+font),readFileSync(source+'viewer/assets/'+font));
  const pack=fileURLToPath(new URL('./language-two-two-zip.py',import.meta.url));
  assert.deepEqual(bytes(archive),execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:32*1024*1024}));
}
