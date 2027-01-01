import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {build} from 'esbuild';
import {pages,mark} from '../src/pages.mjs';
import {buildTrials} from './trials.mjs';
import {buildLanguageLabs} from './language-nca.mjs';
import {buildLanguageNca} from '../experiments/language-nca-1.0/viewer/build.mjs';
import {buildRecallNca,buildRecallReplay,buildRecallBinding,buildRecallCorrections,buildRecallRelationships,buildRecallLanguage,buildRecallContext,buildRecallDirection,buildRecallLinked,buildRecallShared,buildRecallComparison,buildRecallSymmetry} from './recall-nca.mjs';
import {previews} from './previews.mjs';
import {art} from '../src/illustrations.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const write=(path,data)=>{
  mkdirSync(dirname('site/'+path),{recursive:true});
  writeFileSync('site/'+path,data);
};
cpSync('public','site',{recursive:true});
for(const f of ['LICENSE','NOTICE'])cpSync('zipp/'+f,'site/zipp-'+f+'.txt');
write('mark.svg',mark);
write('app-groups.css',readFileSync('src/app-groups.css','utf8').replaceAll('\r\n','\n'));
for(const [name,svg] of Object.entries(art))write('figures/'+name+'.svg',svg);
await previews(write);
const conversationStudy=await buildTrials(write);
write('downloads/pulse-garden.softn',readFileSync('experiments/pulse/pulse-garden.softn'));
for(const demo of ['afterimage','pulse','bloom'])write(`data/${demo}.csv`,readFileSync(`experiments/${demo}/measurements.csv`));
for(const name of ['automaton','playground','patterns']){
  await build({entryPoints:['src/'+(name==='automaton'?name:name+'-ui')+'.mjs'],outfile:'site/'+name+'.js',bundle:true,minify:true,format:'iife',loader:{'.wasm':'binary'},target:'es2022',banner:{js:'/*! Includes ZIPP GPU Lab (Apache-2.0). See zipp-NOTICE.txt and zipp-LICENSE.txt. */'},define:{'import.meta.url':'document.baseURI'}});
}
// A fresh page can outlive a cached stylesheet or script on a CDN. Tie
// every link to the actual asset bytes, including generated bundles.
const revisions=new Map();
function versioned(html){
  return html.replace(/(href|src)="((?:\.\.\/|\.\/)*)([\w-]+\.(?:css|js)|downloads\/recall(?:-[a-z]+)*\.(?:softn|zip)|figures\/recall(?:-[a-z]+)*\.(?:png|svg))"/g,(_,attr,base,file)=>{
    if(!revisions.has(file)){
      revisions.set(file,createHash('sha256').update(readFileSync('site/'+file)).digest('hex').slice(0,16));
    }
    return attr+'="'+base+file+'?v='+revisions.get(file)+'"';
  });
}
const docs=[...pages(),conversationStudy,await buildRecallNca(write),buildRecallReplay(write),buildRecallBinding(write),buildRecallCorrections(write),buildRecallRelationships(write),buildRecallLanguage(write),buildRecallContext(write),buildRecallDirection(write),buildRecallLinked(write),buildRecallShared(write),buildRecallComparison(write),buildRecallSymmetry(write),buildLanguageNca(write),...buildLanguageLabs(write)];
for(const [path,html] of docs){
  write(path,versioned(path==='404.html'?html.replace('<head>','<head><base href="/"><meta name="robots" content="noindex">'):html));
}
const aliases={
  'research/results/':'research/',
  'research/methodology/':'about/', 'learn/neural-cellular-automata/':'about/'
};
for(const [from,to] of Object.entries(aliases)){
  const url='../'.repeat(from.split('/').length-1)+to+'index.html';
  write(from+'index.html',`<!doctype html><html lang="en"><meta charset="utf-8"><title>Neural Automata</title><link rel="canonical" href="https://neuralautomata.com/${to}"><meta http-equiv="refresh" content="0; url=${url}"><a href="${url}">Continue to Neural Automata</a></html>`);
}
write('robots.txt','User-agent: *\nAllow: /\nSitemap: https://neuralautomata.com/sitemap.xml\n');
write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+docs.filter(([path])=>path!=='404.html').map(([path])=>`  <url><loc>https://neuralautomata.com/${path.replace('index.html','')}</loc></url>`).join('\n')+'\n</urlset>\n');
console.log('Built '+docs.length+' pages in site/.');
