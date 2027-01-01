import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const root='experiments/recall-six/',ui=root+'v71/';
const parent='31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4';
const tokenizerHash='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089';
const readerHash='3b0954a946f44babdf4b631e642effb37630d1905f0aa10d277d49c9e7485583';
const slug='recall-seven-one';

export async function buildSevenOne(write,archive){
  const spec=JSON.parse(read(ui+'writer.json'));
  const weights=read(ui+'recall.bin'),wasm=read(root+'v66/recall.wasm');
  const reader=read(root+'v65/parser/reader.json');
  const {parameters}=JSON.parse(reader);
  const arm=spec.selection?.arm;
  if(arm!=='learned'||spec.recipe?.arm!==arm||spec.recipe?.smoke!==false||
     spec.recipe.anneal!==false||!(spec.scales?.changed>0)||!(spec.selection.step>0)||
     spec.recipe?.trainData?.train?.tokens!==400000000||spec.recipe?.tokenizer!==tokenizerHash||spec.recipe?.steps!==spec.selection?.step)
    throw Error('Expected a complete 7.1 ternary training run.');
  if(spec.recipe?.base!==parent||spec.parameters!==249073920||spec.format!=='trit-128'||
     weights.length!==62546944||!spec.experimental||spec.sha256!==hash(weights)||
     spec.sha256===parent||spec.sha256==='875f350b0ed4647d6620e440476f229f3b4693bb6d04b19e567de39cd3f34b86'||
     spec.sha256==='0ed117b195b91195ed745607bab56d1ef7483a6cdc8b9458e60a16b542814537'||
     spec.sha256==='0835edce6fbb1dec743660e3883ba4dd47239b9cfdce5b1e4aa017e914f89dcd'||
     spec.sha256==='22e3b50e9102d4e8b58751a43c892015244287de66e7167799f15507d430522b'||
     spec.sha256==='f1cab0ce47653d33dd2e62a3f17c68024d4cba714e076b60c4b7ce5085ee3572')
    throw Error('Recall 7.1 requires a trained 7.1 ternary export with its own digest.');
  if(spec.wasm!=='0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097'||
     spec.wasm!==hash(wasm)||hash(read('experiments/recall-chat/tokenizer.json'))!==tokenizerHash||
     hash(reader)!==readerHash||parameters!==15171)
    throw Error('Recall 7.1 decoder, tokenizer or reader digest mismatch.');
  const kernel=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  const ram=kernel.memory.buffer.byteLength;
  if(!kernel.prefill||!kernel.tokens_ptr||ram>256*1024**2||
     kernel.weights_ptr()+weights.length>ram||kernel.weights_len()!==weights.length)
    throw Error('Incompatible Recall 7.1 ternary decoder.');
  const {parameters:choiceParameters}=await import('../'+root+'v69/policy.mjs');
  if(!Number.isSafeInteger(choiceParameters)||choiceParameters<1)throw Error('Missing 7.1 action classifier.');
  const {weights:gate}=await import('../'+ui+'gate-weights.mjs');
  const gateValues=[...gate.hidden.flat(),...gate.output];
  if(gate.hidden.length!==8||gate.hidden.some(row=>row.length!==14)||gate.output.length!==9||!gateValues.every(Number.isFinite))
    throw Error('Expected a finite 13-input reminder model.');
  const edition={choiceParameters,choicePolicy:hash(read(root+'v69/policy.mjs')),
    gate:hash(read(ui+'gate-weights.mjs')),gateParameters:gateValues.length,
    label:'Experimental · 249M ternary',arm,steps:spec.selection.step,parent,writer:spec.sha256,reader:readerHash,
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
  if(!inputs.includes(root+'v65/parser/reader.json')||['review','chat','choice','policy','spans'].some(name=>!inputs.includes(root+'v69/'+name+'.mjs'))||
     ['review','chat','context'].some(name=>!inputs.includes(root+'v70/'+name+'.mjs'))||
     ['privacy','review','chat','state','storage','context','gate','gate-weights'].some(name=>!inputs.includes(ui+name+'.mjs'))||
     inputs.some(f=>/recurrent\/weights|\/eval\/|\/selector\/|\/fixtures?|\/reference|\/train|\/test|\.jsonl$|\.pt$|\.npy$/.test(f)))
    throw Error('Unexpected source in the Recall 7.1 player.');
  const styles=[root,...Array.from({length:9},(_,i)=>root+'v6'+(i+1)+'/'),root+'v70/',ui];
  const assets={
    'chat.css':Buffer.concat(styles.map(folder=>read(folder+'chat.css'))),
    'icon.svg':read(ui+'icon.svg'),'recall.bin':weights,'recall.wasm':wasm,
    'geist.woff2':read('public/fonts/geist.woff2'),'geist-LICENSE.txt':read('public/fonts/geist-LICENSE.txt'),
    'zipp-LICENSE.txt':read('zipp/LICENSE'),'zipp-NOTICE.txt':read('zipp/NOTICE'),
    'LICENSE.txt':read('LICENSE'),'NOTICE.txt':read(ui+'NOTICE.txt'),
    'writer-NOTICE.txt':read('experiments/recall-chat/NOTICE.txt')
  };
  const manifest={engine:2,id:'com.neuralautomata.'+slug,name:'Recall 7.1',version:'2.0.0',recall:edition,
    description:'Rename a project, change topics and pick up where you left off. Try two readers with the same local ternary writer.',
    main:'index.html',icon:'icon.svg',themeColor:'#12576a',
    files:{ui:['index.html'],logic:['chat.js'],assets:Object.keys(assets)}};
  const files={'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',
    'index.html':read(ui+'index.html'),'chat.js':outputFiles[0].contents,...assets};
  const limit=64*1024**2;
  if(Object.values(files).reduce((sum,item)=>sum+Buffer.byteLength(item),0)>limit)
    throw Error('Recall 7.1 expanded size exceeds 64 MiB.');
  const bytes=archive(files);
  if(bytes.length>limit)throw Error('Recall 7.1 archive exceeds 64 MiB.');
  write('downloads/'+slug+'.softn',bytes);
  console.log('SoftN Recall 7.1',bytes.length,'bytes',hash(bytes));
}
