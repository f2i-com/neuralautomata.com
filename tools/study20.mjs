// Keep the published viewer separate from the checksum-locked offline edition.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.0/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const revision=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const slug='language-nca-two';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.0';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+name+'">\n  <title>';
const downloads=`<a href="../../downloads/${slug}.html" download="Language NCA 2.0.html">Save offline lab ↓</a>
    <a href="../../downloads/${slug}.zip" download="Language-NCA-2.0.zip">Code and results ↓</a>
    <a href="${github}">GitHub ↗</a>`;

export function language20(write,previousSlug='language-nca-one-twenty-three',previous='1.23'){
  const pack=fileURLToPath(new URL('./language-two-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:32*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  write('downloads/'+slug+'.html',read('viewer/Language NCA 2.0.html'));

  // Keep weights and the SIMD kernel as same-origin bytes. A new digest propagates
  // from either binary into the worker, app and page even on a caching proxy.
  const scripts=['net.js','reader.js','logic.js','saved.js','presentation.js','worker.js'];
  let worker=scripts.map(name=>text('viewer/'+name)).join('\n;\n');
  for(const name of ['model.bin','kernels.wasm']){
    const bytes=read('viewer/'+name);
    write(path+name,bytes);
    worker=worker.replace(`asset('${name}')`,`asset('${name}?v=${revision(bytes)}')`);
  }
  write(path+'worker.js',worker);
  write(slug+'.js',text('viewer/app.js').replace("new Worker('./worker.js')",`new Worker('./worker.js?v=${revision(worker)}')`));
  write(slug+'.css',text('viewer/style.css').replaceAll('url("assets/','url("fonts/')+`
a.brand{color:var(--ink);text-decoration:none}
.resources{display:flex;flex-wrap:wrap;gap:12px 22px;margin-top:24px;font-size:14px;font-weight:525}
.resources a{color:var(--link);text-decoration:none}
.resources a:hover,.resources a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.limit{margin-top:14px;color:var(--muted);font-size:14px;line-height:1.5;max-width:82ch}
`);
  const lab=text('viewer/index.html')
    .replace('<title>',canonical(''))
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('<script src="app.js">','<script defer src="../../'+slug+'.js">')
    .replace('</main>',`<nav class="resources" aria-label="Study and downloads">
    <a href="./study.html">Read the study →</a>
    ${downloads}
    <a href="../${previousSlug}/index.html">Language NCA ${previous} →</a>
  </nav>
  <p class="limit">This research reader uses a small model and language rules. On 50 independent fictional stories it answered 94 of 332 turns correctly. The rules alone passed 128. Check the highlighted evidence before saving a fact.</p>
</main>`);

  // Lead with the audited scores while keeping the original evaluation visible.
  const strict=JSON.parse(text('results/strict.json')).independent;
  const fraction=({correct,turns})=>`${correct}/${turns} · ${(100*correct/turns).toFixed(1)}%`;
  const study=text('study.html').replace('<title>',canonical('study.html'))
    .replace(/<style>([\s\S]+?)<\/style>/,(_,styles)=>{
      write(slug+'-study.css',styles+'\nheader strong a{color:inherit}.sources{border-top:1px solid #dbe4ef;margin:0;padding:20px 0}\n');
      return '<link rel="stylesheet" href="../../'+slug+'-study.css">';
    })
    .replace('<strong>Neural Automata</strong>','<strong><a href="../../index.html">Neural Automata</a></strong>')
    .replace('href="viewer/Language%20NCA%202.0.html">Open the offline lab','href="./index.html">Open the reading lab')
    .replace('<b>98/332 · 29.5%</b>',`<b>${fraction(strict.worker)}</b>`)
    .replace('<b>129/332 · 38.9%</b>',`<b>${fraction(strict.rules)}</b>`)
    .replace('On these stories, both systems passed 98 turns.', 'The original scoring pass credited both systems on 98 turns.')
    .replace('A stricter check of the same saved turns', 'The stricter check shown above')
    .replace('A separate set of independently written fictional stories proved much harder.', 'A separate model wrote 50 new fictional stories. The stricter results below show how much harder these were.')
    .replace('</main>',`<nav class="sources" aria-label="Downloads and related work">${downloads}
      <a href="../../research/index.html">All research →</a>
    </nav></main>`);
  return [[path+'index.html',lab],[path+'study.html',study]];
}
