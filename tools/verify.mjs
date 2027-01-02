import {languageNca214,verifyLanguage214} from './verify-language-two-fourteen.mjs';
import {languageNca213,verifyLanguage213} from './verify-language-two-thirteen.mjs';
import {languageNca212,verifyLanguage212} from './verify-language-two-twelve.mjs';
import {languageNca211,verifyLanguage211} from './verify-language-two-eleven.mjs';
import {languageNca210,verifyLanguage210} from './verify-language-two-ten.mjs';
import {languageNca29,verifyLanguage29} from './verify-language-two-nine.mjs';
import {languageNca28,verifyLanguage28} from './verify-language-two-eight.mjs';
import {languageNca26,verifyLanguage26} from './verify-language-two-six.mjs';
import {languageNca25,verifyLanguage25} from './verify-language-two-five.mjs';
import {languageNca24,verifyLanguage24} from './verify-language-two-four.mjs';
import {languageNca23,verifyLanguage23} from './verify-language-two-three.mjs';
import {languageNca22,verifyLanguage22} from './verify-language-two-two.mjs';
import {languageNca20,verifyLanguage20} from './verify-language-two.mjs';
import {writerIds} from '../src/recall-writers.mjs';
import {recallApps} from '../src/recall-lab-index.mjs';
import {collections,studies as newStudies} from '../src/series.mjs';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, statSync, existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {studies} from '../src/content.mjs';
import {selected} from '../src/playground.mjs';
import {apps} from '../src/softn.mjs';
import {standalone as languageStandalone,bundle as languageBundle} from '../experiments/language-nca-1.0/viewer/build.mjs';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const root=resolve('site');
const read=path=>readFileSync(path,'utf8');
const html=readdirSync(root,{recursive:true}).filter(name=>name.endsWith('.html'));
const replay='recall-nca-one-one';
const offline=resolve(root,'downloads/'+replay+'.html');
const binding='recall-nca-one-two';
const bindingOffline=resolve(root,'downloads/'+binding+'.html');
const corrections='recall-nca-one-three';
const correctionsOffline=resolve(root,'downloads/'+corrections+'.html');
const relationships='recall-nca-one-four';
const relationshipsOffline=resolve(root,'downloads/'+relationships+'.html');
const relationshipsSource='experiments/recall-nca-1.4';
const languageLab='recall-nca-one-five';
const languageOffline=resolve(root,'downloads/'+languageLab+'.html');
const languageSource='experiments/recall-nca-1.5';
const contextLab='recall-nca-one-six';
const contextOffline=resolve(root,'downloads/'+contextLab+'.html');
const contextSource='experiments/recall-nca-1.6';
const directionLab='recall-nca-one-seven';
const directionOffline=resolve(root,'downloads/'+directionLab+'.html');
const directionSource='experiments/recall-nca-1.7';
const linkedLab='recall-nca-one-eight';
const linkedOffline=resolve(root,'downloads/'+linkedLab+'.html');
const linkedSource='experiments/recall-nca-1.8';
const sharedLab='recall-nca-one-nine';
const sharedOffline=resolve(root,'downloads/'+sharedLab+'.html');
const sharedSource='experiments/recall-nca-1.9';
const comparisonLab='recall-nca-one-ten';
const comparisonOffline=resolve(root,'downloads/'+comparisonLab+'.html');
const comparisonSource='experiments/recall-nca-1.10';
const symmetryLab='recall-nca-one-eleven';
const symmetryOffline=resolve(root,'downloads/'+symmetryLab+'.html');
const symmetrySource='experiments/recall-nca-1.11';
const languageNca117='language-nca-one-seventeen';
const languageNca116='language-nca-one-sixteen';
const languageNca115='language-nca-one-fifteen';
const languageNca113='language-nca-one-thirteen';
const languageNca112='language-nca-one-twelve';
const languageDownload117=resolve(root,'downloads/'+languageNca117+'.html');
const languageDownload116=resolve(root,'downloads/'+languageNca116+'.html');
const languageDownload115=resolve(root,'downloads/'+languageNca115+'.html');
const languageDownload113=resolve(root,'downloads/'+languageNca113+'.html');
const languageDownload112=resolve(root,'downloads/'+languageNca112+'.html');
const languageNca111='language-nca-one-eleven';
const languageDownload111=resolve(root,'downloads/'+languageNca111+'.html');
const languageNca110='language-nca-one-ten';
const languageDownload110=resolve(root,'downloads/'+languageNca110+'.html');
const languageNca19='language-nca-one-nine';
const languageDownload19=resolve(root,'downloads/'+languageNca19+'.html');
const languageNca17='language-nca-one-seven';
const languageDownload17=resolve(root,'downloads/'+languageNca17+'.html');
const languageNca16='language-nca-one-six';
const languageDownload16=resolve(root,'downloads/'+languageNca16+'.html');
const languageNca15='language-nca-one-five';
const languageDownload15=resolve(root,'downloads/'+languageNca15+'.html');
const languageNca14='language-nca-one-four';
const languageDownload14=resolve(root,'downloads/'+languageNca14+'.html');
const languageNca13='language-nca-one-three';
const languageDownload13=resolve(root,'downloads/'+languageNca13+'.html');
const languageNca12='language-nca-one-two';
const languageDownload12=resolve(root,'downloads/'+languageNca12+'.html');
const languageNca11='language-nca-one-one';
const languageDownload11=resolve(root,'downloads/'+languageNca11+'.html');
const languageNca='language-nca-one';
const languageDownload=resolve(root,'downloads/'+languageNca+'.html');
verifyLanguage20();
verifyLanguage22();
verifyLanguage23();
verifyLanguage24();
verifyLanguage25();
verifyLanguage26();
verifyLanguage214();
verifyLanguage213();
verifyLanguage212();
verifyLanguage211();
verifyLanguage210();
verifyLanguage29();
verifyLanguage28();
const languageDownloads=[resolve(root,'downloads/'+languageNca211+'.html'),resolve(root,'downloads/'+languageNca29+'.html'),resolve(root,'downloads/'+languageNca28+'.html'),...['','-book'].map(s=>resolve(root,'downloads/'+languageNca26+s+'.html')),...['','-book','-original','-paths'].map(s=>resolve(root,'downloads/'+languageNca25+s+'.html')),...['','-original','-precision'].map(s=>resolve(root,'downloads/'+languageNca24+s+'.html')),...['','-original'].map(s=>resolve(root,'downloads/'+languageNca23+s+'.html')),...['','-mini','-full'].map(s=>resolve(root,'downloads/'+languageNca22+s+'.html')),resolve(root,'downloads/'+languageNca20+'.html'),languageDownload,languageDownload11,languageDownload12,languageDownload13,languageDownload14,languageDownload15,languageDownload16,languageDownload17,languageDownload19,languageDownload110,languageDownload111,languageDownload112,languageDownload113,languageDownload115,languageDownload116,languageDownload117];
const embeddedApps=new Map([
  [symmetryOffline,['app.js','flow.js','sharing.js','comparison.js','symmetric.js','hops.js'].map(file=>read(symmetrySource+'/viewer/'+file).replaceAll('\r\n','\n'))],
  [comparisonOffline,['app.js','flow.js','sharing.js','comparison.js'].map(file=>read(comparisonSource+'/viewer/'+file).replaceAll('\r\n','\n'))],
  [sharedOffline,['app.js','flow.js','sharing.js'].map(file=>read(sharedSource+'/viewer/'+file).replaceAll('\r\n','\n'))],
  [linkedOffline,['app.js','flow.js'].map(file=>read(linkedSource+'/viewer/'+file).replaceAll('\r\n','\n'))],
  [directionOffline,['app.js','pool.js'].map(file=>read(directionSource+'/viewer/'+file).replaceAll('\r\n','\n'))],
  [contextOffline,read(contextSource+'/viewer/app.js').replaceAll('\r\n','\n')],
  [languageOffline,read(languageSource+'/viewer/app.js').replaceAll('\r\n','\n')],
  [correctionsOffline,read('experiments/recall-nca-1.3/viewer/app.js')],
  [relationshipsOffline,read(relationshipsSource+'/viewer/app.js').replaceAll('\r\n','\n')]
]);
assert.ok(html.length>=11,'Run npm run build first.');
let links=0;
for (const page of html) {
  const document=read(resolve(root,page));
  // Binary weights and tokenizer literals in the self-contained model are data.
  const text=languageDownloads.includes(resolve(root,page))
    ?document.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi,'$1</script>'):document;
  const ids=[...text.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'Duplicate ID on '+page);
  // The offline lab embeds the JS source, where undefined is a valid value.
  // Exclude only that exact source from the unresolved-template check.
  const embedded=embeddedApps.get(resolve(root,page))||[];
  const markup=[embedded].flat().reduce((page,script)=>page.replace(script,''),text);
  assert.ok(!text.includes('@/')&&!markup.includes('undefined')&&!text.includes('localhost:'),page);
  // Inline JavaScript in the standalone labs also assigns variables like src="Narrator".
  // Keep opening tags for real script URLs and skip only JavaScript bodies.
  const tags=text.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi,'$1</script>');
  for(const [,link] of tags.matchAll(/\s(?:href|src)="([^"]+)"/g)){
    if(link.startsWith('https:'))continue;
    if([offline,bindingOffline,correctionsOffline,relationshipsOffline,languageOffline,contextOffline,directionOffline,linkedOffline,sharedOffline,comparisonOffline,symmetryOffline,...languageDownloads].includes(resolve(root,page))&&link.startsWith('data:image/svg+xml;base64,'))continue;
    const [asset,hash]=link.split('#');
    const [url,query]=asset.split('?');
    const target=url==='/'?resolve(root,'index.html'):resolve(root,url?dirname(page):'',url||page);
    assert.ok(target.startsWith(root+sep)&&existsSync(target)&&statSync(target).isFile(),page+' missing '+link);
    if(/\.(?:css|js)$/.test(url)){
      const digest=createHash('sha256').update(readFileSync(target)).digest('hex').slice(0,16);
      assert.equal(query,'v='+digest,page+' stale asset '+link);
    }
    if(hash){
      const dest=read(target);
      assert.ok(dest.includes('id="'+hash+'"')||dest.includes('data-demo="'+hash+'"'),link);
    }
    links++;
  }
}
const sitemap=read('site/sitemap.xml');
const nca='recall-nca-one';
const ncaSource='experiments/recall-nca-1.0';
const ncaPage=read(`site/experiments/${nca}/index.html`);
assert.ok(sitemap.includes('https://neuralautomata.com/experiments/'+nca+'/</loc>'));
for(const path of ['research/','experiments/','softn/']){
  assert.ok(read('site/'+path+'index.html').includes('experiments/'+nca+'/index.html'));
}
assert.ok(ncaPage.includes('softn/index.html#'+nca)&&ncaPage.includes('downloads/'+nca+'.softn?v='));
assert.ok(ncaPage.includes('recall-nca-1.0/STUDY.md')&&ncaPage.includes('id="slow"'));
assert.ok(read('site/'+nca+'.js').includes('ZIPP GPU Lab'));
assert.deepEqual(readFileSync('site/downloads/'+nca+'.softn'),readFileSync(ncaSource+'/web/recall-nca-1.0.softn'));
assert.deepEqual(readFileSync('site/experiments/'+nca+'/zipp/kernels.wasm'),readFileSync(ncaSource+'/web/zipp/kernels.wasm'));
assert.equal(read('site/data/'+nca+'.csv'),read(ncaSource+'/benchmarks.csv'));
const replaySource='experiments/recall-nca-1.1';
const replayPage=read(`site/experiments/${replay}/index.html`);
for(const slug of [replay,binding,corrections,relationships,languageLab,contextLab,directionLab,linkedLab,sharedLab,comparisonLab,symmetryLab,languageNca,languageNca11,languageNca12,languageNca13,languageNca14,languageNca15,languageNca16,languageNca17,languageNca19,languageNca110,languageNca111,languageNca112,languageNca113,languageNca115,languageNca116,languageNca117]){
  assert.ok(sitemap.includes('https://neuralautomata.com/experiments/'+slug+'/</loc>'));
  for(const path of ['research/','experiments/']){
    assert.ok(read('site/'+path+'index.html').includes('experiments/'+slug+'/index.html'));
  }
}
const home=read('site/index.html');
assert.ok(home.includes('href="experiments/index.html#app-versions"'));
assert.ok(!home.includes('href="experiments/recall/index.html"'));
assert.deepEqual([...home.matchAll(/href="experiments\/((?:language|recall)-nca-[\w-]+)\/index.html"/g)].map(m=>m[1]),[languageNca211,languageNca214,languageNca213,languageNca212,languageNca210,symmetryLab]);
for(const path of ['','research/','experiments/']){
  const html=read('site/'+path+'index.html');
  assert.ok(html.includes('app-groups.css?v=')&&html.includes('id="app-versions"'));
  const section=html.split('id="app-versions"')[1].split('</section>')[0];
  assert.deepEqual([...section.matchAll(/data-family="([\w-]+)"/g)].map(m=>m[1]),['language-nca','recall-nca','recall']);
  assert.equal((section.match(/<details>/g)||[]).length,path?3:0);
  const exposed=section.replace(/<details>[\s\S]*?<\/details>/g,'');
  assert.equal((exposed.match(/class="app-launch"/g)||[]).length,3);
  assert.ok(exposed.includes('experiments/'+languageNca211+'/study.html'));
  assert.ok(exposed.includes('experiments/'+languageNca214+'/index.html'));
  assert.ok(exposed.includes('experiments/'+languageNca213+'/index.html'));
  assert.ok(exposed.includes('experiments/'+languageNca212+'/index.html'));
  assert.ok(exposed.includes('experiments/'+languageNca210+'/index.html'));
  assert.ok(!exposed.includes('Language NCA 1.9')&&!exposed.includes('Language NCA 1.10')&&!exposed.includes('Language NCA 1.11')&&!exposed.includes('Language NCA 1.12')&&!exposed.includes('Language NCA 1.13')&&!exposed.includes('Language NCA 1.15')&&!exposed.includes('Language NCA 1.16'));
  assert.ok(!exposed.includes('Language NCA 1.17')&&!exposed.includes('Language NCA 2.0')&&!exposed.includes('Language NCA 2.2')&&!exposed.includes('Language NCA 2.3')&&!exposed.includes('Language NCA 2.4')&&!exposed.includes('Language NCA 2.5')&&!exposed.includes('Language NCA 2.6')&&!exposed.includes('Language NCA 2.7')&&exposed.includes('Language NCA 2.11')&&!exposed.includes('Language NCA 2.9')&&!exposed.includes('Language NCA 2.8')&&exposed.includes('language-nca-two-seven/book.html')&&exposed.includes('Recall NCA 1.11'));
  if(existsSync('experiments/recall-six/v71/recall.bin'))assert.ok(exposed.includes('softn/index.html#recall-seven-one'));
  if(path){
    assert.ok(section.includes('experiments/recall/index.html'));
    const history=section.split('class="app-history">')[1].split('</div>')[0];
    assert.equal([...history.matchAll(/<a href=/g)].length,29);
    assert.ok(history.includes('experiments/'+languageNca214+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca213+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca212+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca210+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca29+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca28+'/index.html'));
    assert.ok(history.includes('https://neuralautomata.com/experiments/language-nca-two-seven/index.html'));
    assert.ok(history.includes('experiments/'+languageNca26+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca25+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca24+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca23+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca22+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca20+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca117+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca116+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca115+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca113+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca112+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca111+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca110+'/index.html'));
    assert.ok(history.includes('experiments/'+languageNca19+'/index.html'));
    for(const id of writerIds)assert.ok(section.includes('softn/index.html#'+id+'"'));
  }else assert.equal((home.match(/softn\/index.html#recall-/g)||[]).length,1);
}
const languageHosted=read('site/experiments/'+languageNca+'/index.html');
assert.ok(languageHosted.includes('blob/main/experiments/language-nca-1.0/README.md')&&languageHosted.includes('tree/main/experiments/language-nca-1.0'));
assert.ok(languageHosted.includes('downloads/'+languageNca+'.html" download='));
assert.ok(languageHosted.includes('id="question"')&&languageHosted.includes('id="change"'));
assert.ok(!/<(?:style|script)>| style="/.test(languageHosted));
assert.equal(read(languageDownload),languageStandalone());
assert.equal(read('site/'+languageNca+'.js'),languageBundle());
for(const [version,slug,download,previous,files] of [
  ['1.1',languageNca11,languageDownload11,languageNca,['weights.js','cells.js','engine.js','middle.js','app.js']],
  ['1.2',languageNca12,languageDownload12,languageNca11,['weights.js','expanded.js','cells.js','browser.js','routes.js','direction.js','app.js']],
  ['1.3',languageNca13,languageDownload13,languageNca12,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','app.js']],
  ['1.4',languageNca14,languageDownload14,languageNca13,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','app.js']],
  ['1.5',languageNca15,languageDownload15,languageNca14,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','app.js']],
  ['1.6',languageNca16,languageDownload16,languageNca15,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','app.js']],
  ['1.7',languageNca17,languageDownload17,languageNca16,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','history.js','app.js']],
  ['1.9',languageNca19,languageDownload19,languageNca17,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','xdb18.js','app.js']],
  ['1.10',languageNca110,languageDownload110,languageNca19,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','xdb18.js','app.js']],
  ['1.11',languageNca111,languageDownload111,languageNca110,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','xdb18.js','app.js']],
  ['1.12',languageNca112,languageDownload112,languageNca111,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','automatic/heads112.js','writer112.js','xdb18.js','app.js']],
  ['1.13',languageNca113,languageDownload113,languageNca112,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','automatic/heads112.js','writer112.js','heads113.js','writer113.js','xdb18.js','safety/review113.js','app.js']],
  ['1.15',languageNca115,languageDownload115,languageNca113,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','automatic/heads112.js','writer112.js','heads113.js','writer113.js','heads114.js','writer114.js','xdb18.js','safety/review113.js','checks/review114.js','context/heads115.js','context/writer115.js','approval/rules.js','approval/review.js','app.js']],
  ['1.16',languageNca116,languageDownload116,languageNca115,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','automatic/heads112.js','writer112.js','heads113.js','writer113.js','heads114.js','writer114.js','xdb18.js','safety/review113.js','checks/review114.js','context/heads115.js','context/writer115.js','approval/rules.js','approval/review.js','heads116.js','writer116.js','decision/weights.js','decision/refine.js','commitment/review.js','app.js']],
  ['1.17',languageNca117,languageDownload117,languageNca116,['weights.js','expanded.js','cells.js','browser.js','syntax.js','reason.js','learned.js','policy.js','heads15.js','reader15.js','heads16.js','reader16.js','heads17.js','reader17.js','heads18.js','writer18.js','heads19.js','writer19.js','review/heads.js','review/detail.js','heads110.js','writer110.js','heads111.js','writer111.js','automatic/heads112.js','writer112.js','heads113.js','writer113.js','heads114.js','writer114.js','xdb18.js','safety/review113.js','checks/review114.js','context/heads115.js','context/writer115.js','approval/rules.js','approval/review.js','heads116.js','writer116.js','decision/weights.js','decision/refine.js','commitment/review.js','stance/weights.js','stance/decision.js','app.js']]
]){
  const hosted=read('site/experiments/'+slug+'/index.html');
  const source='experiments/language-nca-'+version;
  const viewer=source+'/viewer/';
  assert.ok(hosted.includes('rel="canonical" href="https://neuralautomata.com/experiments/'+slug+'/"'));
  if(['1.7','1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version)){
    const studyPath='experiments/'+slug+'/study.html';
    const study=read('site/'+studyPath);
    const archive='downloads/'+slug+'.zip';
    assert.ok(sitemap.includes('https://neuralautomata.com/'+studyPath+'</loc>'));
    assert.ok(hosted.includes('href="./study.html"')&&hosted.includes('href="../../'+archive+'" download='));
    if(['1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version)){
      for(const html of [study,hosted])assert.ok(html.includes('github.com/f2i-com/neuralautomata.com/tree/main/'+source));
      const results=version==='1.9'?['576/1,136','80/1,136','424/1,136','16/1,136','56/176','0/352']
        :version==='1.17'?['766/1,152','1,028/1,152','104/144','70/72','28/72','472/704','584/704','138/192','156/192','12/32','52/64']
        :version==='1.16'?['391/864','684/864','788/864','212/288','120/144','92/144','185/210','18/30','13/180','9/30','1/180','36/36']
        :version==='1.15'?['16/144','124/144','109/144','104/144','84/144','60/432','165/432','297/432','280/432','289/420','709/864','322/432','2,592','9/16']
        :version==='1.13'?['140/192','178/192','79/192','136/192','48/192','130/192','581/960','545/900','160/192','76/192','96/192','628/768','2,880']
        :version==='1.12'?['660/768','408/768','748/768','164/192','118/128','95/105','2,744']
        :version==='1.11'?['576/768','144/768','664/768','116/192','384/384','2,816']
        :['616/768','377/960','57/192','120/120','0/120','2,943'];
      for(const result of results)assert.ok(study.includes(result),result);
    }else assert.ok(!hosted.includes('github.com')&&!study.includes('/main/'+source));
    assert.ok(study.includes('rel="canonical" href="https://neuralautomata.com/'+studyPath+'"'));
    assert.ok(study.includes('Language NCA '+version)&&study.includes('../../'+archive));
    assert.deepEqual(readFileSync('site/'+archive),readFileSync(source+'/Language-NCA-'+version+'.zip'));
  }else assert.ok(hosted.includes('blob/main/'+source+'/README.md')&&hosted.includes('tree/main/'+source));
  assert.ok(hosted.includes('downloads/'+slug+'.html" download=')&&hosted.includes('../'+previous+'/index.html'));
  assert.ok(hosted.includes('id="cells"'));
  if(!['1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version))assert.ok(hosted.includes('data-depth="6"'));
  if(['1.9','1.10','1.11','1.12','1.13','1.15','1.16','1.17'].includes(version)){
    const ids=version==='1.9'?['scope','evidence','detailDecision']:['claims','clarify','resolved','reviewList'];
    for(const id of ['review','approve','answer',...ids])assert.ok(hosted.includes('id="'+id+'"'));
    if(version==='1.12'||version==='1.13'||version==='1.15'||version==='1.16'||version==='1.17'){
      for(const id of ['turns','compose','newChat','send','report','routeScores'])assert.ok(hosted.includes('id="'+id+'"'));
    }
    if(version==='1.11'){
      for(const id of ['turns','addTurn','reverse','report'])assert.ok(hosted.includes('id="'+id+'"'));
    }
    const presets=version==='1.9'?['aside','qualified']:version==='1.17'?['objection','goAhead','withdraw']:version==='1.16'?['suggestion','whatIf','rethink']:version==='1.15'?['quoted','mixed','direction']:version==='1.13'?['correction','check','unrelated']:version==='1.12'?['person','field','roles']:version==='1.11'?['field','person','position']:['first','second','both'];
    for(const preset of presets)assert.ok(hosted.includes('data-preset="'+preset+'"'));
    assert.equal([...hosted.matchAll(/<script\b/g)].length,1);
    assert.ok(hosted.includes('<script defer src="../../'+slug+'.js?v='));
    assert.ok(!read('site/'+slug+'.css').includes('url("assets/'));
  }else if(version==='1.7'){
    assert.ok(hosted.includes('data-form="ticket"')&&hosted.includes('data-wording="3"')&&hosted.includes('id="paired"'));
    assert.ok(hosted.includes('id="years"')&&hosted.includes('id="numberScores"')&&hosted.includes('id="history"'));
    assert.ok(hosted.includes('id="order"')&&hosted.includes('id="supportScore"')&&hosted.includes('data-reader="literal"'));
  }else if(['1.3','1.4','1.5','1.6'].includes(version)){
    assert.ok(hosted.includes('data-reader="literal"'));
    if(version==='1.6')assert.ok(hosted.includes('data-form="date"')&&hosted.includes('data-form="phrasing"')&&hosted.includes('data-wording="2"'));
    else assert.ok(hosted.includes('data-form="sequential"'));
    if(version==='1.5'||version==='1.6')assert.ok(hosted.includes('data-form="mixed"')&&hosted.includes('data-wording="1"')&&hosted.includes('id="paired"'));
    else assert.ok(hosted.includes('data-form="nested"'));
  }else assert.ok(hosted.includes('id="middle"'));
  if(['1.4','1.5','1.6'].includes(version)){
    assert.ok(hosted.includes('id="order"')&&hosted.includes('id="supportScore"')&&hosted.includes('data-form="past"'));
    if(version!=='1.6')assert.ok(hosted.includes('data-form="why"'));
  }
  if(version==='1.2')assert.ok(hosted.includes('id="direction"')&&hosted.includes('data-form="home"'));
  assert.ok(!/<(?:style|script)>| style="/.test(hosted));
  assert.ok(hosted.includes(slug+'.js?v=')&&hosted.includes(slug+'.css?v='));
  assert.deepEqual(readFileSync(download),readFileSync(viewer+'Language NCA '+version+'.html'));
  const scripts=files.map(file=>read(viewer+file).replaceAll('\r\n','\n'));
  assert.equal(read('site/'+slug+'.js'),scripts.join('\n;\n'));
  for(const font of ['geist.woff2','plex.woff2']){
    assert.deepEqual(readFileSync('site/fonts/'+font),readFileSync(viewer+'assets/'+font));
  }
}
assert.ok(replayPage.includes('downloads/'+replay+'.html" download='));
assert.ok(replayPage.includes(replaySource+'/README.md')&&replayPage.includes('id="memoryScores"'));
assert.ok(!/<(?:style|script)>/.test(replayPage));
assert.equal(read('site/data/'+replay+'.csv'),read(replaySource+'/summary.csv'));
assert.deepEqual(readFileSync(offline),readFileSync(replaySource+'/viewer/Recall NCA 1.1.html'));
const replayBundle=read('site/'+replay+'.js');
for(const script of ['traces.js','app.js']){
  assert.ok(replayBundle.includes(read(replaySource+'/viewer/'+script)));
}
const bindingSource='experiments/recall-nca-1.2';
const bindingPage=read(`site/experiments/${binding}/index.html`);
assert.ok(bindingPage.includes('downloads/'+binding+'.html" download='));
assert.ok(bindingPage.includes(bindingSource+'/README.md')&&bindingPage.includes('id="challenge"'));
assert.ok(!/<(?:style|script)>/.test(bindingPage));
assert.deepEqual(readFileSync('site/data/'+binding+'.csv'),readFileSync(bindingSource+'/verified.csv'));
assert.deepEqual(readFileSync(bindingOffline),readFileSync(bindingSource+'/viewer/Recall NCA 1.2.html'));
const bindingBundle=read('site/'+binding+'.js');
assert.ok(bindingBundle.startsWith(read(bindingSource+'/viewer/engine.js')));
assert.ok(!bindingBundle.includes('style="')&&bindingBundle.includes("el.style.setProperty('--dot',dots[i])"));
const correctionsSource='experiments/recall-nca-1.3';
const correctionsPage=read('site/experiments/'+corrections+'/index.html');
assert.ok(correctionsPage.includes('downloads/'+corrections+'.html" download='));
assert.ok(correctionsPage.includes(correctionsSource+'/README.md')&&correctionsPage.includes('id="everyone"'));
assert.ok(!/<(?:style|script)>| style="/.test(correctionsPage));
assert.deepEqual(readFileSync('site/data/'+corrections+'.csv'),readFileSync(correctionsSource+'/challenge.csv'));
assert.deepEqual(readFileSync(correctionsOffline),readFileSync(correctionsSource+'/viewer/Recall NCA 1.3.html'));
const correctionsBundle=read('site/'+corrections+'.js');
assert.equal(correctionsBundle,read(correctionsSource+'/viewer/engine.js')+'\n;\n'+read(correctionsSource+'/viewer/app.js'));
const relationshipsPage=read('site/experiments/'+relationships+'/index.html');
assert.ok(relationshipsPage.includes('downloads/'+relationships+'.html" download='));
assert.ok(relationshipsPage.includes(relationshipsSource+'/README.md')&&relationshipsPage.includes('id="check"'));
assert.ok(relationshipsPage.includes('../'+corrections+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(relationshipsPage));
assert.deepEqual(readFileSync('site/data/'+relationships+'.csv'),readFileSync(relationshipsSource+'/challenge.csv'));
assert.deepEqual(readFileSync(relationshipsOffline),readFileSync(relationshipsSource+'/viewer/Recall NCA 1.4.html'));
assert.equal(read('site/'+relationships+'.js'),read(relationshipsSource+'/viewer/engine.js')+'\n;\n'+read(relationshipsSource+'/viewer/app.js'));
const languagePage=read('site/experiments/'+languageLab+'/index.html');
assert.ok(languagePage.includes('downloads/'+languageLab+'.html" download='));
assert.ok(languagePage.includes(languageSource+'/README.md')&&languagePage.includes('id="askForm"'));
assert.ok(languagePage.includes('../'+relationships+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(languagePage));
assert.deepEqual(readFileSync('site/data/'+languageLab+'.csv'),readFileSync(languageSource+'/fresh/summary.csv'));
assert.deepEqual(readFileSync(languageOffline),readFileSync(languageSource+'/viewer/Recall NCA 1.5.html'));
assert.equal(read('site/'+languageLab+'.js'),read(languageSource+'/viewer/engine.js')+'\n;\n'+read(languageSource+'/viewer/app.js'));
const contextPage=read('site/experiments/'+contextLab+'/index.html');
assert.ok(contextPage.includes('downloads/'+contextLab+'.html" download='));
assert.ok(contextPage.includes(contextSource+'/README.md')&&contextPage.includes('id="askForm"'));
assert.ok(contextPage.includes('../'+languageLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(contextPage));
assert.deepEqual(readFileSync('site/data/'+contextLab+'.csv'),readFileSync(contextSource+'/results/final.csv'));
assert.deepEqual(readFileSync(contextOffline),readFileSync(contextSource+'/viewer/Recall NCA 1.6.html'));
assert.equal(read('site/'+contextLab+'.js'),read(contextSource+'/viewer/engine.js')+'\n;\n'+read(contextSource+'/transition/engine.js')+'\n;\n'+read(contextSource+'/viewer/app.js'));
const directionPage=read('site/experiments/'+directionLab+'/index.html');
assert.ok(directionPage.includes('downloads/'+directionLab+'.html" download='));
assert.ok(directionPage.includes(directionSource+'/README.md')&&directionPage.includes('id="askForm"'));
assert.ok(directionPage.includes('../'+contextLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(directionPage));
assert.deepEqual(readFileSync('site/data/'+directionLab+'.csv'),readFileSync(directionSource+'/results/questions.csv'));
assert.deepEqual(readFileSync(directionOffline),readFileSync(directionSource+'/viewer/Recall NCA 1.7.html'));
const directionScripts=['base/viewer/engine.js','viewer/engine.js','readers/engine.js','viewer/app.js','viewer/pool.js'];
assert.equal(read('site/'+directionLab+'.js'),directionScripts.map(file=>read(directionSource+'/'+file)).join('\n;\n'));
const linkedPage=read('site/experiments/'+linkedLab+'/index.html');
assert.ok(linkedPage.includes('downloads/'+linkedLab+'.html" download='));
assert.ok(linkedPage.includes(linkedSource+'/README.md')&&linkedPage.includes('id="askForm"'));
assert.ok(linkedPage.includes('../'+directionLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(linkedPage));
assert.deepEqual(readFileSync('site/data/'+linkedLab+'.csv'),readFileSync(linkedSource+'/results/answers.csv'));
assert.deepEqual(readFileSync(linkedOffline),readFileSync(linkedSource+'/viewer/Recall NCA 1.8.html'));
const linkedScripts=['baseline/viewer/engine.js','viewer/engine.js','viewer/flow.js','viewer/app.js'];
const linkedBundle=linkedScripts.map(file=>read(linkedSource+'/'+file)).join('\n;\n');
assert.equal(read('site/'+linkedLab+'.js'),linkedBundle.replace('new ResizeObserver(()=>layout()).observe(container)',
  'window.addEventListener("resize",()=>requestAnimationFrame(()=>layout()))'));
const sharedPage=read('site/experiments/'+sharedLab+'/index.html');
assert.ok(sharedPage.includes('downloads/'+sharedLab+'.html" download='));
assert.ok(sharedPage.includes(sharedSource+'/README.md')&&sharedPage.includes('id="askForm"'));
assert.ok(sharedPage.includes('../'+linkedLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(sharedPage));
assert.deepEqual(readFileSync('site/data/'+sharedLab+'.csv'),readFileSync(sharedSource+'/results/answers.csv'));
assert.deepEqual(readFileSync(sharedOffline),readFileSync(sharedSource+'/viewer/Recall NCA 1.9.html'));
const sharedScripts=['previous/viewer/engine.js','viewer/engine.js','viewer/flow.js','viewer/sharing.js','viewer/app.js'];
const sharedBundle=sharedScripts.map(file=>read(sharedSource+'/'+file)).join('\n;\n');
assert.equal(read('site/'+sharedLab+'.js'),sharedBundle.replace('new ResizeObserver(()=>layout()).observe(container)',
  'window.addEventListener("resize",()=>requestAnimationFrame(()=>layout()))'));
const comparisonPage=read('site/experiments/'+comparisonLab+'/index.html');
assert.ok(comparisonPage.includes('downloads/'+comparisonLab+'.html" download='));
assert.ok(comparisonPage.includes(comparisonSource+'/README.md')&&comparisonPage.includes('id="askForm"'));
assert.ok(comparisonPage.includes('../'+sharedLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(comparisonPage));
assert.deepEqual(readFileSync('site/data/'+comparisonLab+'.csv'),readFileSync(comparisonSource+'/results/answers.csv'));
assert.deepEqual(readFileSync(comparisonOffline),readFileSync(comparisonSource+'/viewer/Recall NCA 1.10.html'));
const comparisonScripts=['previous/viewer/engine.js','viewer/engine.js','viewer/flow.js','viewer/sharing.js','viewer/comparison.js','viewer/app.js'];
const comparisonBundle=comparisonScripts.map(file=>read(comparisonSource+'/'+file)).join('\n;\n');
assert.equal(read('site/'+comparisonLab+'.js'),comparisonBundle.replace('new ResizeObserver(()=>layout()).observe(container)',
  'window.addEventListener("resize",()=>requestAnimationFrame(()=>layout()))'));
const symmetryPage=read('site/experiments/'+symmetryLab+'/index.html');
assert.ok(symmetryPage.includes('downloads/'+symmetryLab+'.html" download='));
assert.ok(symmetryPage.includes(symmetrySource+'/README.md')&&symmetryPage.includes('id="askForm"'));
assert.ok(symmetryPage.includes('../'+comparisonLab+'/index.html'));
assert.ok(!/<(?:style|script)>| style="/.test(symmetryPage));
assert.deepEqual(readFileSync('site/data/'+symmetryLab+'.csv'),readFileSync(symmetrySource+'/results/answers.csv'));
assert.deepEqual(readFileSync(symmetryOffline),readFileSync(symmetrySource+'/viewer/Recall NCA 1.11.html'));
const symmetryScripts=['previous/viewer/engine.js','viewer/engine.js','viewer/flow.js','viewer/sharing.js','viewer/comparison.js','viewer/symmetric.js','viewer/hops.js','viewer/app.js'];
const symmetryBundle=symmetryScripts.map(file=>read(symmetrySource+'/'+file)).join('\n;\n');
assert.equal(read('site/'+symmetryLab+'.js'),symmetryBundle.replace('new ResizeObserver(()=>layout()).observe(container)',
  'window.addEventListener("resize",()=>requestAnimationFrame(()=>layout()))'));
assert.ok(symmetryPage.includes('id="hopList"')&&symmetryPage.includes(symmetrySource+'/MULTIHOP.md'));
assert.ok(symmetryPage.includes('data/'+symmetryLab+'-hops.csv" download'));
assert.deepEqual(readFileSync('site/data/'+symmetryLab+'-hops.csv'),readFileSync(symmetrySource+'/results/replication.csv'));
const conversation=read('site/experiments/recall-conversation/index.html');
const viewer=read('site/experiments/recall-conversation/study.html');
for(const path of ['','study.html'])assert.ok(sitemap.includes('https://neuralautomata.com/experiments/recall-conversation/'+path+'</loc>'));
assert.ok(conversation.includes('id="conversation-host"')&&conversation.includes('softn/index.html#recall-conversation'));
assert.ok(conversation.includes('recall-conversation.zip?v=')&&conversation.includes('recall-conversation.softn?v='));
assert.ok(read('site/recall-conversation.js').includes('ZIPP GPU Lab'));
assert.ok(read('site/experiments/recall/index.html').includes('experiments/recall-conversation/index.html'));
assert.ok(viewer.includes('recall-conversation-study.js?v=')&&viewer.includes('recall-conversation-study.css?v='));
assert.ok(!/<(?:style|script)>/.test(viewer));
for(const [built,source] of [['recall-conversation.csv','benchmark/traces.csv'],['recall-conversation-language.json','evaluation/results.json']]){
  assert.equal(read('site/data/'+built),read('experiments/recall-conversation/'+source));
}
const player=read('site/softn/index.html');
const runtimePath='runtime/0.0.71/';
const playerScript=read('site/player.js');
assert.ok(playerScript.includes("new URL('"+runtimePath+"',location.href)"));
assert.ok(playerScript.includes("import(runtimeUrl+'softn.js')"));
assert.ok(read('site/softn/'+runtimePath+'softn.js').includes('0.0.71'));
for(const [path,sha] of Object.entries(JSON.parse(read('tools/softn-0.0.71.json')))){
  const bytes=readFileSync('site/softn/'+runtimePath+path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,path);
}

const playground=read('site/playground/index.html');
assert.equal(new Set(apps.map(([id])=>id)).size,apps.length);
for(const [key] of apps){
  assert.ok(player.includes('data-app="'+key+'"')&&player.includes('data-id="'+key+'"'));
  const name=key==='pulse'?'pulse-garden':key;
  assert.ok(statSync(resolve(root,'downloads',name+'.softn')).size);
}
for(const study of selected){
  assert.ok(playground.includes('downloads/'+study.slug+'.softn')&&playground.includes('data-tab="'+study.id+'"'));
  for(const html of [playground,read('site/research/'+study.slug+'/index.html')]){
    assert.ok(html.includes('softn/index.html#'+study.slug));
  }
}
for(const [id] of recallApps){
  assert.ok(sitemap.includes('https://neuralautomata.com/experiments/'+id+'/'));
  assert.ok(read('site/'+id+'.js').includes('ZIPP GPU Lab'));
  assert.ok(statSync('site/data/'+id+'.csv').size>100);
}
for(const s of studies){
  assert.ok(sitemap.includes('https://neuralautomata.com/research/'+s.slug+'/'));
  assert.ok(s.files.length);
}
for(const file of ['share.jpg','fonts/plex.woff2','fonts/geist.woff2','.htaccess','zipp-NOTICE.txt','zipp-LICENSE.txt']){
  assert.ok(statSync(resolve(root,file)).size);
}
for(const name of [...newStudies.map(s=>s.id+'.js'),'recall.js','automaton.js','playground.js','patterns.js','swap.js','freeze.js','maze.js','influence.js','traffic.js','clock.js','ink.js','jam.js','pile.js','snow.js','sync.js','vote.js','copy.js','sort.js','chase.js']){
  assert.ok(read(resolve(root,name)).includes('ZIPP GPU Lab'));
}
console.log('Checked '+html.length+' HTML files and '+links+' local links.');
if(process.argv.includes('--site-only'))process.exit(0);
const conversationTests=['free/check','adapting/fresh','adapting/test','reading/check','reading/guard-check','chains/test','chains/benchmark','social/check','adapting/benchmark','recurrent/check','prose/test','story/test','story/benchmark','discovery/test','discovery/benchmark','writer/check','text/check','model/evaluate','tools/verify','tools/open-check','evaluation/run','association/check','association/followup','memory/test','memory/benchmark']
  .map(name=>'experiments/recall-conversation/'+name+'.mjs');
for(const file of [...conversationTests,...collections.map(([folder])=>'experiments/'+folder+'/test.mjs'),'experiments/recall/test.mjs','experiments/recall/repair-test.mjs','experiments/phrasing/test.mjs','experiments/phrasing/input-test.mjs','experiments/phrasing/probe.mjs','experiments/discourse/test.mjs','experiments/discourse/lexicon-test.mjs','experiments/discourse/probe.mjs','experiments/discourse/protect-test.mjs','experiments/conversation/test.mjs','experiments/conversation/lexicon-test.mjs','experiments/conversation/probe.mjs','experiments/conversation/probe.mjs --protected','experiments/conversation/attribution-test.mjs','experiments/conversation/clarification-test.mjs','experiments/conversation/clarify-probe.mjs','experiments/conversation/trust-test.mjs','experiments/conversation/trust-probe.mjs','experiments/conversation/trust-recovery.mjs','experiments/conversation/change-test.mjs','experiments/conversation/trust-probe.mjs --early','experiments/conversation/trust-recovery.mjs --early','experiments/conversation/change-probe.mjs','experiments/conversation/change-noise.mjs',...['pair-test','contradiction-test','contradiction-fit','association-test','association-measure','dreaming-test','dreaming-measure'].map(name=>'experiments/recall-labs/'+name+'.mjs'),'engine/tools/test.mjs','engine/tools/test-zipp.mjs','texture/tools/verify.mjs','texture/tools/verify-zipp.mjs','experiments/bloom/verify.mjs','experiments/afterimage/test.mjs','experiments/pulse/test-zipp.mjs','experiments/pulse/measure.mjs','experiments/swap/test.mjs','experiments/freeze/verify.mjs','experiments/maze/test.mjs','experiments/reach/test.mjs','experiments/relay/test.mjs','experiments/influence/test.mjs','experiments/traffic/test.mjs','experiments/clock/test.mjs','experiments/ink/test.mjs','experiments/jam/test.mjs','experiments/pile/test.mjs','experiments/snow/test.mjs','experiments/sync/test.mjs','experiments/vote/test.mjs','experiments/copy/test.mjs','experiments/sort/test.mjs','experiments/chase/test.mjs']){
  const result=spawnSync(process.execPath,file.endsWith('/measure.mjs')?[file,'--check']:file.split(' '),{stdio:'inherit'});
  assert.equal(result.status,0,file+' failed');
}
