import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {hasSixOne,hasSixTwo,hasSixThree} from '../src/recall-writers.mjs';

const dir='experiments/recall-six/';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function buildSix(write,archive){
  await buildPlayer(write,archive,0);
  if(hasSixOne)await buildPlayer(write,archive,1);
  if(hasSixTwo)await buildPlayer(write,archive,2);
  if(hasSixThree)await buildPlayer(write,archive,3);
}

async function buildPlayer(write,archive,minor){
  const trained=minor!==0;
  const root=trained?dir+'v6'+minor+'/':dir;
  const name=trained?'Recall 6.'+minor:'Recall 6';
  const slug=['recall-six','recall-six-one','recall-six-two','recall-six-three'][minor];
  const writer=path=>readFileSync('experiments/recall-chat/'+path);
  const expected=JSON.parse(readFileSync('public/data/recall-chat.json')).quantized.packed;
  const packed=trained?readFileSync(root+'recall.bin'):writer('recall.bin'),wasm=writer('native/recall.wasm');
  if(trained){
    const record=JSON.parse(readFileSync(root+'writer.json'));
    if(packed.length!==50050848||digest(packed)!==record.sha256||record.sha256===expected)
      throw Error(name+' blocked. Check the trained writer digest and export.');
    for(const [previous,present] of [[1,hasSixOne],[2,hasSixTwo]]){
      if(previous<minor&&present&&record.sha256===JSON.parse(readFileSync(dir+'v6'+previous+'/writer.json')).sha256)
        throw Error(name+' requires its own trained writer.');
    }
  }else if(digest(packed)!==expected)throw Error('Recall 6 blocked. The packed writer differs from the release.');
  if(digest(wasm)!=='2536aed19e2cf76c2ac99ca4434fccefd562cd9c9b34a215cb73b2ffb408f7dd'||
     digest(writer('tokenizer.json'))!=='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089')
    throw Error('Recall 6 blocked. Check the released decoder and tokenizer.');
  // Only the pure English planner is used from chains/reason. Its unused
  // reply() dependency otherwise initialises a second set of model weights.
  const plannerOnly={name:'planner-only',setup(builder){
    builder.onResolve({filter:/^\.\.\/story\/reply\.mjs$/},args=>({
      path:resolve(args.resolveDir,args.path),sideEffects:false
    }));
  }};
  const {outputFiles,metafile}=await build({entryPoints:[root+'app.mjs'],write:false,bundle:true,
    platform:'browser',minify:true,target:'es2022',format:'iife',metafile:true,plugins:[plannerOnly]});
  const inputs=Object.keys(Object.values(metafile.outputs)[0].inputs);
  if(inputs.some(file=>/recurrent\/weights|\/eval\/|\/selector\//.test(file)))
    throw Error('Unexpected model or benchmark data in the player.');
  const styles=[dir,...Array.from({length:minor},(_,i)=>dir+'v6'+(i+1)+'/')];
  const assets={
    'chat.css':Buffer.concat(styles.map(folder=>readFileSync(folder+'chat.css'))),
    'icon.svg':readFileSync(root+'icon.svg'),
    'recall.bin':packed,'recall.wasm':wasm,
    'geist.woff2':readFileSync('public/fonts/geist.woff2'),
    'geist-LICENSE.txt':readFileSync('public/fonts/geist-LICENSE.txt'),
    'zipp-LICENSE.txt':readFileSync('zipp/LICENSE'),'zipp-NOTICE.txt':readFileSync('zipp/NOTICE'),
    'LICENSE.txt':readFileSync('LICENSE'),'NOTICE.txt':readFileSync(root+'NOTICE.txt'),
    'writer-NOTICE.txt':writer('NOTICE.txt')
  };
  const manifest={engine:2,id:'com.neuralautomata.'+slug,name,version:'1.'+minor+'.0',
    description:minor===3?'Change the subject and return to an earlier detail in a longer chat.':
      minor===2?'Switch between people, ask follow-up questions and choose which details Recall remembers.':
      trained?'Chat with a local writer trained to answer from evidence.':'Compare a frozen writer with cellular memory, graph reasoning or both.',
    main:'index.html',icon:'icon.svg',themeColor:minor===3?'#006b60':'#174ef6',
    files:{ui:['index.html'],logic:['chat.js'],assets:Object.keys(assets)}};
  const bytes=archive({'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',
    'index.html':readFileSync(root+'index.html'),'chat.js':outputFiles[0].contents,...assets});
  if(bytes.length>64*1024**2)throw Error(name+' exceeds the 64 MiB package budget.');
  write('downloads/'+slug+'.softn',bytes);
  console.log('SoftN '+name,bytes.length,'bytes',digest(bytes));
}
