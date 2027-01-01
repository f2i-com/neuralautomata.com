import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const root='experiments/recall-six/',ui=root+'v66/';
const parent='f13826c406ac662b47ce9be4aa4d98908aba33d788b62d2b758ad769800c840b';
const tokenizerHash='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089';
const readerHash='3b0954a946f44babdf4b631e642effb37630d1905f0aa10d277d49c9e7485583';
const slug='recall-six-six';

export async function buildSixSix(write,archive){
  const spec=JSON.parse(read(ui+'writer.json'));
  const weights=read(ui+'recall.bin'),wasm=read(ui+'recall.wasm');
  const reader=read(root+'v65/parser/reader.json');
  const {parameters}=JSON.parse(reader);
  const arm=spec.selection?.arm;
  if(!['learned','static'].includes(arm)||spec.recipe?.arm!==arm||spec.recipe?.smoke||
     spec.recipe?.tokenizer!==tokenizerHash||spec.recipe?.steps!==spec.selection?.step)
    throw Error('Expected a complete 6.6 ternary training run.');
  if(spec.recipe?.base!==parent||spec.parameters!==249073920||spec.format!=='trit-128'||
     weights.length!==62546944||!spec.experimental||spec.sha256!==hash(weights)||
     spec.sha256==='f1cab0ce47653d33dd2e62a3f17c68024d4cba714e076b60c4b7ce5085ee3572')
    throw Error('Recall 6.6 requires a trained 6.6 ternary export with its own digest.');
  if(spec.wasm!==hash(wasm)||hash(read('experiments/recall-chat/tokenizer.json'))!==tokenizerHash||
     hash(reader)!==readerHash||parameters!==15171)
    throw Error('Recall 6.6 decoder, tokenizer or reader digest mismatch.');
  const kernel=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  const ram=kernel.memory.buffer.byteLength;
  if(!kernel.prefill||!kernel.tokens_ptr||ram>256*1024**2||
     kernel.weights_ptr()+weights.length>ram||kernel.weights_len()!==weights.length)
    throw Error('Incompatible Recall 6.6 ternary decoder.');
  const edition={label:'Experimental · 249M ternary',arm,steps:spec.selection.step,parent,writer:spec.sha256,reader:readerHash,
    parameters,wasm:spec.wasm,ram,prefill:true,format:spec.format,writerParameters:spec.parameters,
    parts:[['recall.bin',weights.length]]};
  // Only import the shared planner. The recurrent story writer is unused.
  const plannerOnly={name:'planner-only',setup(builder){
    builder.onResolve({filter:/^\.\.\/story\/reply\.mjs$/},args=>({
      path:resolve(args.resolveDir,args.path),sideEffects:false
    }));
  }};
  const {outputFiles,metafile}=await build({entryPoints:[ui+'app.mjs'],write:false,bundle:true,platform:'browser',
    minify:true,target:'es2022',format:'iife',metafile:true,plugins:[plannerOnly],
    define:{__RECALL_EDITION__:JSON.stringify(edition)}});
  const inputs=Object.keys(Object.values(metafile.outputs)[0].inputs);
  if(!inputs.includes(root+'v65/parser/reader.json')||
     inputs.some(f=>/recurrent\/weights|\/eval\/|\/selector\/|\/fixtures?|\/reference|\/train|\/test|\.jsonl$|\.pt$|\.npy$/.test(f)))
    throw Error('Unexpected source in the Recall 6.6 player.');
  const styles=[root,...Array.from({length:6},(_,i)=>root+'v6'+(i+1)+'/')];
  const assets={
    'chat.css':Buffer.concat(styles.map(folder=>read(folder+'chat.css'))),
    'icon.svg':read(ui+'icon.svg'),'recall.bin':weights,'recall.wasm':wasm,
    'geist.woff2':read('public/fonts/geist.woff2'),'geist-LICENSE.txt':read('public/fonts/geist-LICENSE.txt'),
    'zipp-LICENSE.txt':read('zipp/LICENSE'),'zipp-NOTICE.txt':read('zipp/NOTICE'),
    'LICENSE.txt':read('LICENSE'),'NOTICE.txt':read(ui+'NOTICE.txt'),
    'writer-NOTICE.txt':read('experiments/recall-chat/NOTICE.txt')
  };
  const manifest={engine:2,id:'com.neuralautomata.'+slug,name:'Recall 6.6',version:'1.6.0',recall:edition,
    description:'Chat with a local ternary writer. Test a farewell, a city and a corrected address.',
    main:'index.html',icon:'icon.svg',themeColor:'#006657',
    files:{ui:['index.html'],logic:['chat.js'],assets:Object.keys(assets)}};
  const files={'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',
    'index.html':read(ui+'index.html'),'chat.js':outputFiles[0].contents,...assets};
  const limit=64*1024**2;
  if(Object.values(files).reduce((sum,item)=>sum+Buffer.byteLength(item),0)>limit)
    throw Error('Recall 6.6 expanded size exceeds 64 MiB.');
  const bytes=archive(files);
  if(bytes.length>limit)throw Error('Recall 6.6 archive exceeds 64 MiB.');
  write('downloads/'+slug+'.softn',bytes);
  console.log('SoftN Recall 6.6',bytes.length,'bytes',hash(bytes));
}
