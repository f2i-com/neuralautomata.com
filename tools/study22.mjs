// Publish the tested standalone editions with same-origin workers under the site's CSP.
// The hosted app uses the exact Preview worker embedded by the experiment's packer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.2/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const slug='language-nca-two-two';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.2';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+name+'">\n  <title>';
const editions=[
  {name:'Preview',page:'index.html',file:'Language NCA 2.2 Preview.html',suffix:'',description:'Try updated checks for ownership, travel and missing evidence.'},
  {name:'Mini',page:'mini.html',file:'viewer/Language NCA 2.2 Mini.html',suffix:'-mini',description:'Explore the original small graph reader used in the paired study.'},
  {name:'Full lab',page:'full.html',file:'viewer/Language NCA 2.2.html',suffix:'-full',description:'Compare graph, grid, hybrid and single-step retrieval in Settings.'}
];
const resources=({file,suffix})=>`<a href="../../downloads/${slug}${suffix}.html" download="${file.split('/').at(-1)}">Save offline reader ↓</a>
    <a href="../../downloads/${slug}.zip" download="Language-NCA-2.2.zip">Code and results ↓</a>
    <a href="${github}">GitHub ↗</a>
    <a href="../language-nca-two/index.html">Language NCA 2.0 →</a>`;
const nav=selected=>`<nav class="editions wrap" aria-label="Language NCA 2.2">${editions.map(e=>`<a href="./${e.page}"${e===selected?' aria-current="page"':''}>${e.name}</a>`).join('')}<a href="./study.html">Study ↗</a></nav>`;

function hosted(write,edition){
  const {name,page,file,suffix}=edition;
  const offline=read(file);
  write('downloads/'+slug+suffix+'.html',offline);
  // Extract an inert JSON string, never evaluate the offline script at build time.
  const match=offline.toString('utf8').match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);const worker=new Worker\(url\);URL.revokeObjectURL\(url\);return worker;\};\n([\s\S]*?)<\/script>/);
  assert.ok(match,'Unknown offline worker format '+file);
  let worker=JSON.parse(match[1]);
  const workerName='worker'+suffix+'.js';
  if(suffix==='-full'){
    // Strip the inlined binaries and reconnect the ordinary same-origin asset loader.
    const data=worker.match(/^self\.resources20=(\{.+\});\n/);
    assert.ok(data);
    const resources=JSON.parse(data[1]);
    worker=worker.slice(data[0].length);
    for(const key of ['model.bin','kernels.wasm']){
      const bytes=read('viewer/'+key);
      assert.deepEqual(Buffer.from(resources[key],'base64'),bytes);
      write(path+key,bytes);
      const ref="asset('"+key+"',source)";
      assert.ok(worker.includes(ref));
      worker=worker.replace(ref,"asset('"+key+"?v="+digest(bytes)+"',source)");
    }
  }else assert.ok(worker.startsWith('self.mini22=true;'));
  write(path+workerName,worker);
  const script=match[2].replace("new Worker('./worker.js')",`new Worker('./${workerName}?v=${digest(worker)}')`);
  write(slug+suffix+'.js',script);
  return [path+page,text('viewer/index.html')
    .replace('<title>Language NCA 2.2',canonical(suffix?page:'')+'Language NCA 2.2 '+name)
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('</header>','</header>\n'+nav(edition))
    .replace('<script src="app.js">','<script defer src="../../'+slug+suffix+'.js">')
    .replace('</main>',`<nav class="resources" aria-label="Downloads and related work">
    ${resources(edition)}
  </nav>
  <p class="limit">${edition.description} Check the highlighted evidence before saving facts. Approved records can remain in this browser as plain text.</p>
</main>`)];
}

export function language22(write){
  const pack=fileURLToPath(new URL('./language-two-two-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:32*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  write(slug+'.css',text('viewer/style.css').replaceAll('url("assets/','url("fonts/')+`
a.brand{color:var(--ink);text-decoration:none}
.editions,.resources{display:flex;flex-wrap:wrap;align-items:center;margin-top:17px;gap:8px 18px;font-size:14px;font-weight:550}
.editions a,.resources a{color:var(--link);text-decoration:none}
.editions a{padding:6px 0;border-bottom:2px solid transparent}
.editions a[aria-current]{color:var(--ink);border-bottom-color:var(--blue)}
.editions a:last-child{margin-left:auto}
.editions a:hover,.editions a:focus-visible{border-bottom-color:currentColor}
.resources a:hover,.resources a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.limit{margin-top:12px;color:var(--muted);font-size:14px;line-height:1.5;max-width:94ch}
@media(max-width:760px){.editions{margin-top:7px;font-size:13px;gap:5px 12px}.resources{gap:10px 15px}}
`);
  const labs=editions.map(e=>hosted(write,e));
  const study=text('study.html')
    .replace('<title>',canonical('study.html'))
    .replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>{
      write(slug+'-study.css',css.replaceAll('viewer/assets/','fonts/')+'\nfooter .links{margin-top:.9em}\n');
      return '<link rel="stylesheet" href="../../'+slug+'-study.css">';
    })
    .replace(/<script>([\s\S]*?)<\/script>/,(_,js)=>{
      write(slug+'-study.js',js);
      return '<script defer src="../../'+slug+'-study.js"></script>';
    })
    .replace('href="#top"','href="../../index.html"')
    .replace('viewer/assets/mark.svg','../../mark.svg')
    .replaceAll('Language%20NCA%202.2%20Preview.html','./index.html')
    .replace('viewer/Language%20NCA%202.2%20Mini.html','./mini.html')
    .replace('viewer/Language%20NCA%202.2.html','./full.html')
    .replace(/href="([\w/-]+\.(?:md|json))"/g,(_,f)=>'href="'+github.replace('/tree/','/blob/')+'/'+f+'"')
    .replace('</footer>',`<div class="links">${resources(editions[0])}<a href="../../research/index.html">All research →</a></div></footer>`);
  return [...labs,[path+'study.html',study]];
}
