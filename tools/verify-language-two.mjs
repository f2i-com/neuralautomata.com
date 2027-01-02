import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const languageNca20='language-nca-two';
export function verifyLanguage20(){
  const slug=languageNca20;
  const path='experiments/'+slug+'/';
  const source='experiments/language-nca-2.0/viewer/';
  const read=p=>readFileSync('site/'+p,'utf8');
  const rev=p=>createHash('sha256').update(readFileSync('site/'+p)).digest('hex').slice(0,16);
  const lab=read(path+'index.html'),study=read(path+'study.html');
  const archive='downloads/'+slug+'.zip';
  for(const [html,name] of [[lab,''],[study,'study.html']]){
    const url='https://neuralautomata.com/'+path+name;
    assert.ok(read('sitemap.xml').includes(url+'</loc>'));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('../../'+archive+'" download=')&&html.includes('../../downloads/'+slug+'.html" download='));
    assert.ok(html.includes('github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.0'));
    assert.ok(!/<(?:style|script)>| style="/.test(html));
  }
  for(const folder of ['','experiments/','research/']){
    assert.ok(read(folder+'index.html').includes(path+'index.html'));
  }
  for(const result of ['94/332 · 28.3%','128/332 · 38.6%','0/50','12 of 12','79.2%'])assert.ok(study.includes(result),result);
  for(const id of ['passage','read','evidence','question','approve','details'])assert.ok(lab.includes('id="'+id+'"'));
  assert.ok(lab.includes('href="./study.html"')&&study.includes('href="./index.html"'));
  assert.ok(lab.includes(slug+'.js?v=')&&lab.includes(slug+'.css?v=')&&study.includes(slug+'-study.css?v='));
  assert.ok(!read(slug+'.css').includes('url("assets/'));
  assert.ok(read(slug+'.js').includes('./worker.js?v='+rev(path+'worker.js')));
  for(const name of ['kernels.wasm','model.bin']){
    assert.deepEqual(readFileSync('site/'+path+name),readFileSync(source+name));
    assert.ok(read(path+'worker.js').includes(name+'?v='+rev(path+name)));
  }
  for(const font of ['geist.woff2','plex.woff2'])assert.deepEqual(readFileSync('site/fonts/'+font),readFileSync(source+'assets/'+font));
  assert.deepEqual(readFileSync('site/downloads/'+slug+'.html'),readFileSync(source+'Language NCA 2.0.html'));
  const pack=fileURLToPath(new URL('./language-two-zip.py',import.meta.url));
  assert.deepEqual(readFileSync('site/'+archive),execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:32*1024*1024}));
}
