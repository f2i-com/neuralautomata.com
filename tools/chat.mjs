import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const folder='experiments/recall-chat/';
export async function buildChat(write,archive){
  const read=name=>readFileSync(folder+name);
  const model=read('recall.bin');
  const expected='5fb0e1eb2b8bdd6d4a503fdc8ca72d39365792e17a65ce2db2a556afa475c691';
  if(createHash('sha256').update(model).digest('hex')!==expected)throw Error('Unexpected Recall Chat weights');
  const js=await build({entryPoints:[folder+'app.mjs'],write:false,bundle:true,minify:true,target:'es2022',format:'iife'});
  const files={
    'index.html':read('index.html'),'chat.css':read('chat.css'),'chat.js':js.outputFiles[0].contents,
    'recall.wasm':read('native/recall.wasm'),'recall.bin':model,
    'geist.woff2':readFileSync('public/fonts/geist.woff2'),'geist-LICENSE.txt':readFileSync('public/fonts/geist-LICENSE.txt'),
    'zipp-LICENSE.txt':readFileSync('zipp/LICENSE'),'zipp-NOTICE.txt':readFileSync('zipp/NOTICE'),
    'NOTICE.txt':read('NOTICE.txt'),'icon.svg':read('icon.svg')
  };
  const manifest={engine:2,id:'com.neuralautomata.recall-chat',name:'Recall Chat',version:'1.0.0',
    description:'Test conversational context with a scratch-trained 49.75M parameter writer. Runs on ZIPP.',
    main:'index.html',icon:'icon.svg',themeColor:'#174ef6',
    files:{ui:['index.html'],logic:['chat.js'],assets:Object.keys(files).slice(3).concat('chat.css')}};
  const project=archive({'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',...files});
  write('downloads/recall-chat.softn',project);
  console.log('SoftN Recall Chat',project.length,'bytes',createHash('sha256').update(project).digest('hex'));
}
