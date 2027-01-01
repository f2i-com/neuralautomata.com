import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {fiveEditions} from '../src/recall-writers.mjs';

const dir='experiments/recall-six/';
const ui=dir+'v65/';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const parent='867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2';
const tokenHash='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089';
const decoderHash='2536aed19e2cf76c2ac99ca4434fccefd562cd9c9b34a215cb73b2ffb408f7dd';
const readerHash='3b0954a946f44babdf4b631e642effb37630d1905f0aa10d277d49c9e7485583';
const MiB=1024**2;
const variants={
  compact:{parameters:49750400,bytes:50050848,format:'int8'},
  large:{parameters:249073920,bytes:132449280,format:'q4-128'},
  ternary:{parameters:249073920,bytes:62546944,format:'trit-128'}
};

export async function buildFive(write,archive){
  for(const row of fiveEditions)await packageFive(row,write,archive);
}

async function packageFive({slug,title,folder,colour,flavour},write,archive){
  const root=dir+folder+'/';
  const compact=flavour==='compact',large=flavour==='large';
  const target=variants[flavour];
  const model=readFileSync(root+'recall.bin');
  const wasm=readFileSync(compact?'experiments/recall-chat/native/recall.wasm':root+'recall.wasm');
  const spec=JSON.parse(readFileSync(root+'writer.json'));
  const reader=readFileSync(ui+'parser/reader.json');
  const {parameters}=JSON.parse(reader);
  const {arm,alpha}=spec.selection||{};
  const frozen=arm==='frozen';
  if(spec.recipe?.base!==parent||spec.parameters!==target.parameters||spec.sha256!==digest(model)||
     !spec.experimental||!['distilled','frozen'].includes(arm)||frozen!==(parent===spec.sha256)||
     (frozen&&!compact)||!(Number.isFinite(alpha)&&alpha>=0&&alpha<=1)||frozen!==(alpha===0)||
     (target.bytes&&model.length!==target.bytes)||(!compact&&spec.format!==target.format))
    throw Error(title+' requires the selected packed writer and its matching manifest.');
  if((compact&&digest(wasm)!==decoderHash)||(!compact&&(!spec.wasm||spec.wasm!==digest(wasm)))||
     digest(readFileSync('experiments/recall-chat/tokenizer.json'))!==tokenHash||digest(reader)!==readerHash)
    throw Error(title+' decoder, tokenizer or reader digest mismatch.');
  const kernel=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  if(kernel.memory.buffer.byteLength>256*MiB||kernel.weights_ptr()+model.length>kernel.memory.buffer.byteLength)
    throw Error(title+' needs room for one packed writer inside a 256 MiB decoder.');
  // The SoftN host accepts transfers of at most 64 MiB. Send two contiguous
  // slices for the larger Q4 edition, reassembling at the exported address.
  const chunks=large?{'part-a.bin':model.subarray(0,model.length/2),'part-b.bin':model.subarray(model.length/2)}:{'recall.bin':model};
  if(Object.values(chunks).some(c=>!c.length||c.length>64*MiB))throw Error(title+' invalid writer chunk.');
  const smoke=Boolean(spec.smoke||spec.recipe.smoke);
  const label=(smoke?'Smoke test':'Experimental')+' · '+(frozen?'Frozen 6.3 writer':compact?'49.75M distilled':large?'249M · 4-bit':'249M · Ternary');
  const prefill=!!(kernel.prefill&&kernel.tokens_ptr);
  const edition={label,arm,alpha,smoke,parent,writer:spec.sha256,reader:digest(reader),parameters,wasm:digest(wasm),prefill,
    format:target.format,writerParameters:spec.parameters,parts:Object.entries(chunks).map(([name,v])=>[name,v.length])};
  const plannerOnly={name:'planner-only',setup(builder){
    builder.onResolve({filter:/^\.\.\/story\/reply\.mjs$/},args=>({
      path:resolve(args.resolveDir,args.path),sideEffects:false
    }));
  }};
  const {outputFiles,metafile}=await build({entryPoints:[ui+'app.mjs'],write:false,bundle:true,platform:'browser',
    minify:true,target:'es2022',format:'iife',metafile:true,plugins:[plannerOnly],
    define:{__RECALL_EDITION__:JSON.stringify(edition)}});
  const inputs=Object.keys(Object.values(metafile.outputs)[0].inputs);
  if(!inputs.includes(ui+'parser/reader.json')||inputs.some(f=>/recurrent\/weights|\/eval\/|\/selector\/|\/fixtures?|\/reference|\/train|\/test|\.jsonl$|\.pt$|\.npy$/.test(f)))
    throw Error(title+' requires only runtime sources and one compact parser.');
  const style=[dir,...Array.from({length:5},(_,i)=>dir+'v6'+(i+1)+'/')];
  const override=Buffer.from('\nbody{--accent:'+colour+'}\n');
  const data=readFileSync(ui+'index.html','utf8').replaceAll('Recall 6.5',title)
    .replace('49,750,400',spec.parameters.toLocaleString('en-US'));
  const notice=readFileSync(ui+'NOTICE.txt','utf8').replace('Recall 6.5',title)
    .replace('49,750,400',spec.parameters.toLocaleString('en-US'))
    .replace('For sources, terms',compact?'For sources, terms':large?'Linear weights use 4-bit groups of 128.\nFor sources, terms':
      'The inner linear layers use ternary weights. Embeddings use int8.\nFor sources, terms');
  const assets={
    'chat.css':Buffer.concat([...style.map(folder=>readFileSync(folder+'chat.css')),override]),
    'icon.svg':readFileSync(ui+'icon.svg','utf8').replaceAll('#006479',colour),
    ...chunks,'recall.wasm':wasm,'geist.woff2':readFileSync('public/fonts/geist.woff2'),
    'geist-LICENSE.txt':readFileSync('public/fonts/geist-LICENSE.txt'),
    'zipp-LICENSE.txt':readFileSync('zipp/LICENSE'),'zipp-NOTICE.txt':readFileSync('zipp/NOTICE'),
    'LICENSE.txt':readFileSync('LICENSE'),'NOTICE.txt':notice,
    'writer-NOTICE.txt':readFileSync('experiments/recall-chat/NOTICE.txt')
  };
  const manifest={engine:2,id:'com.neuralautomata.'+slug,name:title,version:'1.5.0',recall:edition,
    description:label+'. Follow clues, requests and names with accents. Compare drafts with checked replies.',
    main:'index.html',icon:'icon.svg',themeColor:colour,files:{ui:['index.html'],logic:['chat.js'],assets:Object.keys(assets)}};
  const files={'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',
    'index.html':data,'chat.js':outputFiles[0].contents,...assets};
  const limit=(large?128:64)*MiB;
  if(Object.values(files).reduce((bytes,v)=>bytes+Buffer.byteLength(v),0)>limit)throw Error(title+' expanded size exceeds budget.');
  const bytes=archive(files);
  if(bytes.length>limit)throw Error(title+' archive exceeds budget.');
  write('downloads/'+slug+'.softn',bytes);
  console.log('SoftN '+title,bytes.length,'bytes',digest(bytes));
}
