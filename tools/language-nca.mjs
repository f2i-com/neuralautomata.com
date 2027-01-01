// Publish a hosted copy without changing the frozen offline experiment.
import {readFileSync} from 'node:fs';

const viewer=new URL('../experiments/language-nca-1.1/viewer/',import.meta.url);
const asset=file=>readFileSync(new URL(file,viewer));
const text=file=>asset(file).toString('utf8').replaceAll('\r\n','\n');
const slug='language-nca-one-one';
const github='https://github.com/f2i-com/neuralautomata.com';

export function buildLanguageNca11(write){
  const scripts=['weights.js','cells.js','engine.js','middle.js','app.js'];
  write(slug+'.js',scripts.map(text).join('\n;\n'));
  write('downloads/'+slug+'.html',asset('Language NCA 1.1.html'));
  write(slug+'.css',text('style.css').replaceAll('url("assets/','url("fonts/')+`
a.brand{color:var(--ink);text-decoration:none}
a.brand:hover{color:var(--blue)}
.resources{display:flex;align-items:center;flex-wrap:wrap;gap:12px 22px;margin-top:25px;font-size:14px;font-weight:525}
.resources a:hover{text-decoration:underline;text-underline-offset:3px}
`);
  const links=`<div class="resources">
    <a href="../../downloads/${slug}.html" download="Language NCA 1.1.html">Save offline lab ↓</a>
    <a href="${github}/blob/main/experiments/language-nca-1.1/README.md">Read the study ↗</a>
    <a href="${github}/tree/main/experiments/language-nca-1.1">Code and results ↗</a>
    <a href="../language-nca-one/index.html">Language NCA 1.0 →</a>
    <a href="../recall-nca-one-eleven/index.html">Recall NCA 1.11 →</a>
  </div>`;
  const path='experiments/'+slug+'/';
  const html=text('index.html')
    .replace('<title>', '<link rel="canonical" href="https://neuralautomata.com/'+path+'">\n  <title>')
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('<!-- resources -->',links)
    .replace(/<!-- scripts -->[\s\S]*?<!-- end scripts -->/,'<script defer src="../../'+slug+'.js"></script>');
  return [path+'index.html',html];
}
