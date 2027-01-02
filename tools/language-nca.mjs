import {language214} from './study214.mjs';
import {language213} from './study213.mjs';
import {language212} from './study212.mjs';
import {language211} from './study211.mjs';
import {language210} from './study210.mjs';
import {language29} from './study29.mjs';
import {language28} from './study28.mjs';
import {language26} from './study26.mjs';
import {language25} from './study25.mjs';
import {language24} from './study24.mjs';
import {language23} from './study23.mjs';
// Publish a hosted copy without changing the frozen offline experiment.
import {readFileSync} from 'node:fs';
import {study17} from './study17.mjs';
import {language22} from './study22.mjs';
import {language20} from './study20.mjs';
import {study117} from './study117.mjs';
import {study116} from './study116.mjs';
import {study115} from './study115.mjs';
import {study113} from './study113.mjs';
import {study112} from './study112.mjs';
import {study111} from './study111.mjs';
import {study110} from './study110.mjs';
import {study19} from './study19.mjs';

const github='https://github.com/f2i-com/neuralautomata.com';

export function buildLanguageLabs(write){
  return [
    hosted(write,'1.1','language-nca-one-one','1.0','language-nca-one'),
    hosted(write,'1.2','language-nca-one-two','1.1','language-nca-one-one'),
    hosted(write,'1.3','language-nca-one-three','1.2','language-nca-one-two'),
    hosted(write,'1.4','language-nca-one-four','1.3','language-nca-one-three'),
    hosted(write,'1.5','language-nca-one-five','1.4','language-nca-one-four'),
    hosted(write,'1.6','language-nca-one-six','1.5','language-nca-one-five'),
    hosted(write,'1.7','language-nca-one-seven','1.6','language-nca-one-six'),
    study17(write),
    hosted(write,'1.9','language-nca-one-nine','1.7','language-nca-one-seven'),
    study19(write),
    hosted(write,'1.10','language-nca-one-ten','1.9','language-nca-one-nine'),
    study110(write),
    hosted(write,'1.11','language-nca-one-eleven','1.10','language-nca-one-ten'),
    study111(write),
    hosted(write,'1.12','language-nca-one-twelve','1.11','language-nca-one-eleven'),
    study112(write),
    hosted(write,'1.13','language-nca-one-thirteen','1.12','language-nca-one-twelve'),
    study113(write),
    hosted(write,'1.15','language-nca-one-fifteen','1.13','language-nca-one-thirteen'),
    study115(write),
    hosted(write,'1.16','language-nca-one-sixteen','1.15','language-nca-one-fifteen'),
    study116(write),
    hosted(write,'1.17','language-nca-one-seventeen','1.16','language-nca-one-sixteen'),
    study117(write),
    ...language20(write,'language-nca-one-seventeen','1.17'),
    ...language22(write),
    ...language23(write),
    ...language24(write),
    ...language25(write),
    ...language26(write),
    ...language28(write),
    ...language29(write),
    ...language210(write),
    ...language211(write),
    ...language212(write),
    ...language213(write),
    ...language214(write)
  ];
}

function hosted(write,version,slug,previous,previousSlug){
  const viewer=new URL(`../experiments/language-nca-${version}/viewer/`,import.meta.url);
  const asset=file=>readFileSync(new URL(file,viewer));
  const text=file=>asset(file).toString('utf8').replaceAll('\r\n','\n');
  const source=text('index.html');
  const scripts=[...source.matchAll(/<script src="((?:[\w-]+\/)*[\w-]+\.js)"><\/script>/g)].map(m=>m[1]);
  write(slug+'.js',scripts.map(text).join('\n;\n'));
  write('downloads/'+slug+'.html',asset('Language NCA '+version+'.html'));
  write(slug+'.css',text('style.css').replaceAll('url("assets/','url("fonts/')+`
a.brand{color:var(--ink);text-decoration:none}
a.brand:hover{color:var(--blue)}
.resources{display:flex;align-items:center;flex-wrap:wrap;gap:12px 22px;margin-top:25px;font-size:14px;font-weight:525}
.resources a:hover{text-decoration:underline;text-underline-offset:3px}
`);
  const studyLinks=['1.7','1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version)
    ? `<a href="./study.html">Read the study →</a>
    <a href="../../downloads/${slug}.zip" download="Language-NCA-${version}.zip">Code and results ↓</a>`
    : `<a href="${github}/blob/main/experiments/language-nca-${version}/README.md">Read the study ↗</a>
    <a href="${github}/tree/main/experiments/language-nca-${version}">Code and results ↗</a>`;
  const links=`<div class="resources">
    <a href="../../downloads/${slug}.html" download="Language NCA ${version}.html">Save offline lab ↓</a>
    ${studyLinks}${['1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version)?`
    <a href="${github}/tree/main/experiments/language-nca-${version}">GitHub ↗</a>`:''}
    <a href="../${previousSlug}/index.html">Language NCA ${previous} →</a>
    <a href="../recall-nca-one-eleven/index.html">Recall NCA 1.11 →</a>
  </div>`;
  const path='experiments/'+slug+'/';
  const html=source
    .replace('<title>', '<link rel="canonical" href="https://neuralautomata.com/'+path+'">\n  <title>')
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('<!-- resources -->',links)
    .replace(/<!-- scripts -->[\s\S]*?<!-- end scripts -->/,'<script defer src="../../'+slug+'.js"></script>');
  return [path+'index.html',html];
}
