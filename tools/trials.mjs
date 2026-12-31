import {selected,selectedApps,guestPanel} from '../src/playground.mjs';
import {collections,collectionFor} from '../src/series.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import {deflateRawSync,crc32} from 'node:zlib';
import {build} from 'esbuild';
import {buildConversation} from './conversation.mjs';
import {buildChat} from './chat.mjs';
import {buildSix} from './six.mjs';
import {png} from './previews.mjs';
import {rules} from '../src/local-rules.mjs';
import {rulesPreviews} from './rules-previews.mjs';
import {neighbours} from '../src/neighbours.mjs';
import {newPreviews} from './neighbour-previews.mjs';
import {experiments} from '../src/emergence.mjs';
import {emergencePreviews} from './emergence-previews.mjs';
import {followups} from '../src/followups.mjs';
import {isLab,part,recallApps} from '../src/recall-lab-index.mjs';
import {chart} from '../src/recall-lab-plots.mjs';
import {render} from './followup-previews.mjs';
import {followupPreviews} from './followup-previews.mjs';
import {recall} from '../experiments/conversation/model.mjs';
import {vocab} from '../experiments/conversation/weights.mjs';
import {conversationPicture} from '../src/recall-pixels.mjs';
import {trials,instrument} from '../src/trials.mjs';
import {tiles,flowers,routes} from '../src/trial-pixels.mjs';
import {swap,glyph} from '../experiments/swap/index.mjs';
import {freeze} from '../experiments/freeze/portable.mjs';
import {maze} from '../experiments/maze/index.mjs';

// Conventional ZIP 2.0 records, with a fixed date and no external packer.
function archive(files){
  const blocks=[],directory=[];
  const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n);return b};
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
  let offset=0;
  for(const [name,data] of Object.entries(files)){
    const file=Buffer.from(name),input=Buffer.from(data),z=deflateRawSync(input,{level:9});
    const common=Buffer.concat([u16(20),u16(0),u16(8),u16(0),u16(0x5c21),u32(crc32(input)),u32(z.length),u32(input.length),u16(file.length),u16(0)]);
    const bytes=Buffer.concat([u32(0x04034b50),common,file,z]);
    blocks.push(bytes);
    directory.push(Buffer.concat([u32(0x02014b50),u16(20),common,Buffer.alloc(10),u32(offset),file]));
    offset+=bytes.length;
  }
  const dir=Buffer.concat(directory), count=u16(directory.length);
  return Buffer.concat([...blocks,dir,u32(0x06054b50),u32(0),count,count,u32(dir.length),u32(offset),u16(0)]);
}
const portableCss=`@font-face{font-family:Geist;src:url(geist.woff2) format('woff2');font-weight:100 900}
*{box-sizing:border-box}body{margin:0;background:#f4f6fb;color:#101116;font:400 16px/1.5 Geist,Arial,sans-serif;padding:clamp(8px,2vw,26px)}button,input,select{font:inherit;color:inherit}button{border:0;background:none;cursor:pointer;padding:0}button:disabled{opacity:.45}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #769df8;outline-offset:2px}.trial{max-width:1150px;margin:auto}`;
async function bundle(key,portable){
  const file=portable&&key==='freeze'?'portable':'index';
  const imports=key==='swap'?'swap,glyph':key;
  const ui=rules.some(([id])=>id===key)?'rules-ui':neighbours.some(([id])=>id===key)?'neighbour-ui':experiments.some(([id])=>id===key)?'emergence-ui':followups.some(([id])=>id===key)?'followup-ui':'trial-ui';
  const collection=collectionFor(key);
  const code=isLab(key)?`import {mount} from './src/recall-lab-ui.mjs';
    import {create} from './experiments/recall-labs/${part(key)}.mjs';
    ${portable?'':"import {runtime} from './src/runtime.mjs';"}
    (async()=>mount('${part(key)}',create,${portable?'null':'await runtime()'}))().catch(error=>{
      document.getElementById('startup').textContent='Unable to prepare this lab.';
      console.error(error);
    });`:key==='recall'?`import {mountRecall} from './src/recall-ui.mjs';
    ${portable?'':"import {runtime} from './src/runtime.mjs';"}
    (async()=>mountRecall(${portable?'null':'await runtime()'}))().catch(error=>{
      document.getElementById('startup').textContent='Unable to prepare Recall.';
      console.error(error);
    });`:collection?`import {mount} from './src/studio-ui.mjs';
    import {study} from './experiments/${collection}/${key}.mjs';
    ${portable?'':"import {runtime} from './src/runtime.mjs';"}
    (async()=>mount(study,${portable?'null':'await runtime()'}))().catch(error=>{
      document.getElementById('startup').textContent='Unable to prepare this experiment.';
      console.error(error);
    });`:`import {mount} from './src/${ui}.mjs';
    import {${imports}} from './experiments/${key}/${file}.mjs';
    ${portable?'':"import {runtime} from './src/runtime.mjs';"}
    async function start(){await mount('${key}',${key},${key==='swap'?'glyph':'null'},${portable?'null':'await runtime()'});}
    start().catch(error=>{document.getElementById('startup').textContent='Unable to prepare this experiment.';console.error(error)});`;
  const result=await build({stdin:{contents:code,resolveDir:process.cwd()},bundle:true,write:false,target:'es2022',format:'iife',minify:true,loader:{'.wasm':'binary'},define:{'import.meta.url':'document.baseURI'}});
  return result.outputFiles[0].contents;
}
async function pack([key,title,description],study=null){
  let javascript,css=portableCss,html;
  if(study){
    const result=await build({stdin:{contents:`import {mount} from './src/guest-${study.id}.mjs';mount();`,resolveDir:process.cwd()},
      bundle:true,write:false,target:'es2022',format:'iife',minify:true});
    javascript=result.outputFiles[0].contents;
    html=guestPanel(study);
    css+=readFileSync('public/lab.css','utf8')+readFileSync('src/guest.css','utf8');
  }else{
    javascript=await bundle(key,true);
    html=instrument(key,true);
    css+=readFileSync('public/trials.css','utf8')+(isLab(key)?readFileSync('public/recall-labs.css','utf8'):key==='recall'?readFileSync('public/recall.css','utf8'):'');
  }
  const manifest={engine:2,id:'com.neuralautomata.'+key,name:title,version:isLab(key)?'1.0.0':key==='recall'?'4.3.0':'1.2.0',description,main:'index.html',icon:'icon.svg',themeColor:'#174ef6',
    files:{ui:['index.html'],logic:['trial.js'],assets:['trial.css','icon.svg','geist.woff2','geist-LICENSE.txt']}};
  const body=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="trial.css"></head><body>${html}<script src="trial.js"></script></body></html>`;
  return archive({'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}','index.html':body,
    'trial.css':css,'trial.js':javascript,'icon.svg':readFileSync('site/mark.svg'),
    'geist.woff2':readFileSync('public/fonts/geist.woff2'),'geist-LICENSE.txt':readFileSync('public/fonts/geist-LICENSE.txt')});
}
// Include the exact measurements, rules and runnable checks with the guests.
function researchArchive(collection,guide,trained,folder){
  const files={};
  const include=path=>{files[path]=readFileSync(path)};
  for(const path of ['LICENSE',folder?'experiments/studio.mjs':'experiments/'+guide+'.md','zipp/LICENSE','zipp/NOTICE','zipp/wasm/kernels.wasm'])include(path);
  for(const path of readdirSync('zipp/src',{recursive:true}).map(p=>p.replaceAll('\\','/')).sort()){
    if(path.endsWith('.mjs'))include('zipp/src/'+path);
  }
  if(folder){
    for(const path of readdirSync('experiments/'+folder).sort()){
      if(/\.(mjs|csv|md|py|json|txt|npz)$|^LICENSE$/.test(path))include('experiments/'+folder+'/'+path);
    }
    if(folder==='recall-labs'){
      for(const section of ['discourse','conversation'])for(const file of readdirSync('experiments/'+section)){
        if(file.endsWith('.mjs')&&!/test|probe/.test(file))include('experiments/'+section+'/'+file);
      }
      include('experiments/recall/repair.mjs');
      for(const path of ['recall-lab-ui','recall-lab-index','recall-lab-plots','followup-plots'])include('src/'+path+'.mjs');
    }
    if(folder==='recall'){
      include('experiments/recall-labs/contradiction-policy.mjs');
      for(const section of ['phrasing','discourse','conversation'])for(const file of readdirSync('experiments/'+section).sort()){
        if(/\.(mjs|csv|md|py|json|npz)$/.test(file))include('experiments/'+section+'/'+file);
      }
    }
    for(const {id} of collection)files[id+'.softn']=readFileSync('site/downloads/'+id+'.softn');
    return archive(files);
  }
  for(const [name] of collection){
    for(const source of ['README.md','measurements.csv','test.mjs','index.mjs']){
      include('experiments/'+name+'/'+source);
    }
    files[name+'.softn']=readFileSync('site/downloads/'+name+'.softn');
  }
  for(const name of trained){
    include('experiments/'+name+'/train.mjs');
    include('experiments/'+name+'/weights.mjs');
  }
  return archive(files);
}

export async function buildTrials(write){
  for(const [i,study] of selected.entries()){
    write('downloads/'+study.slug+'.softn',await pack(selectedApps[i],study));
  }
  await rulesPreviews(write);
  await newPreviews(write);
  await emergencePreviews(write);
  await followupPreviews(write);
  for(const item of trials){
    const key=item[0];
    if(key==='recall-conversation')continue;
    write(key+'.js',Buffer.concat([Buffer.from('/*! Includes ZIPP GPU Lab, Apache-2.0. See zipp-NOTICE.txt and zipp-LICENSE.txt. */\n'),await bundle(key,false)]));
    write('downloads/'+key+'.softn',await pack(item));
    if(isLab(key)){
      const name=part(key);
      const {create}=await import('../experiments/recall-labs/'+name+'.mjs');
      const lab=await create();
      try{
        await lab.reset();
        if(name==='sleep'){lab.act('sleep');lab.act('damage')}
        if(name==='contradiction')await lab.act('conflict');
        if(name==='forgetting')for(let i=1;i<=128;i++){
          lab.step();if(i%16===0)await lab.act('rehearse');
        }
        if(name==='dreaming')await lab.step();
        write('figures/'+key+'.svg',render(chart,await lab.view(),name));
        write('data/'+key+'.csv',readFileSync('experiments/recall-labs/'+name+'.csv'));
      }finally{await lab.dispose()}
      continue;
    }
    const folder=collectionFor(key);
    write('data/'+key+'.csv',readFileSync('experiments/'+(folder?folder+'/'+key+'.csv':key+'/measurements.csv')));
  }
  for(const [folder,,items] of collections){
    for(const study of items){
      const m=await study.create();
      const defaults=Object.fromEntries(study.controls.map(([key,,values])=>[key,String(values[0][0])]));
      await m.reset(defaults);
      for(let step=0;step<(study.preview??study.initial);step++)await m.step();
      write('figures/'+study.id+'.png',png(...study.view(m).pixels));
      m.dispose();
    }
    write('downloads/'+folder+'.zip',researchArchive(items,null,null,folder));
  }
  write('downloads/recall-labs.zip',researchArchive(recallApps.map(([id])=>({id})),null,null,'recall-labs'));
  write('downloads/recall.zip',researchArchive([{id:'recall'}],null,null,'recall'));
  write('data/recall-adaptive.csv',readFileSync('experiments/recall/adaptive.csv'));
  write('data/recall-stress.csv',readFileSync('experiments/recall/stress.csv'));
  write('data/recall-lesions.csv',readFileSync('experiments/recall/lesions.csv'));
  for(const data of ['measurements','costs','robustness','probes']){
    for(const section of ['phrasing','discourse','conversation'])write('data/'+section+'-'+data+'.csv',readFileSync('experiments/'+section+'/'+data+'.csv'));
  }
  for(const data of ['lookup','quiet','quiet-trials','clarifications','clarification-trials','trust','trust-trials','trust-recovery',
    'early-trust','early-trust-trials','early-trust-recovery','change','change-trials','change-noise']){
    write('data/conversation-'+data+'.csv',readFileSync('experiments/conversation/'+data+'.csv'));
  }
  const model=await recall();
  for(let n=0;n<8;n++)for(let t=0;t<8;t++){
    if((n+t*3)%5===2)continue;
    for(const token of [1,12+n,80+t,20+(n*3+t)%12,2])await model.step(token);
  }
  write('figures/recall.png',png(...conversationPicture(model.cells,new Uint8Array(320),13,{values:vocab.slice(20,32)})));
  model.dispose();
  write('downloads/rules.zip',researchArchive(rules,'LocalRules',['sort','copy']));
  write('downloads/emergence.zip',researchArchive(experiments,'Emergence',['jam']));
  write('downloads/neighbours.zip',researchArchive(neighbours,'Neighbours',['snow','vote']));
  for(const key of ['relay','reach']){
    write('downloads/'+key+'.softn',readFileSync('experiments/'+key+'/'+key+'.softn'));
    write('data/'+key+'.csv',readFileSync('experiments/'+key+'/measurements.csv'));
  }
  const a=await swap();
  await a.read([0,1]);
  write('figures/swap.png',png(...tiles(a,glyph)));
  a.dispose();
  const f=await freeze();
  await f.reset({radius:16,seed:1,block:true});
  for(let i=0;i<16;i++)await f.step();
  write('figures/freeze.png',png(...flowers(f,false)));
  f.dispose();
  const m=await maze();
  for(let i=0;i<116;i++)await m.step();
  write('figures/maze.png',png(...routes(m,'lag',true)));
  m.dispose();
  await buildChat(write,archive);
  await buildSix(write,archive);
  return buildConversation(write,archive);
}
