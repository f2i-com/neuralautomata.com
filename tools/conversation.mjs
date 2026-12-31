import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {conversation} from '../src/recall-lab-index.mjs';

const [key,name]=conversation;
const project='experiments/'+key+'/';
const read=path=>readFileSync(project+path);
const source=path=>read(path).toString('utf8');
const font=text=>text.replaceAll('geist.woff2','fonts/geist.woff2');

// The downloadable report is self-contained. Keep its exact data and logic,
// with same-origin styles and scripts for the public site's content policy.
function viewer(write){
  const id=key+'-study';
  let html=source('study.html');
  for(const [tag,ext,include] of [
    ['style','css','<link rel="stylesheet" href="../../'+id+'.css">'],
    ['script','js','<script src="../../'+id+'.js"></script>']
  ]){
    const part=html.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'));
    if(!part)throw Error('Missing '+tag+' in Conversation study');
    write(id+'.'+ext,tag==='style'?font(part[1]):part[1]);
    html=html.replace(part[0],include);
  }
  write('data/'+key+'.csv',read('benchmark/traces.csv'));
  write('data/'+key+'-language.json',read('evaluation/results.json'));
  html=html.replaceAll('"icon.svg"','"../../mark.svg"')
    .replaceAll('"benchmark/traces.csv"','"../../data/'+key+'.csv"')
    .replaceAll('"evaluation/results.json"','"../../data/'+key+'-language.json"')
    .replaceAll('"README.md"','"https://github.com/f2i-com/neuralautomata.com/tree/main/'+project.slice(0,-1)+'"')
    .replaceAll('"dist/'+key+'.softn"','"../../downloads/'+key+'.softn"')
    .replaceAll('"dist/'+key+'-kit.zip"','"../../downloads/'+key+'.zip"')
    .replace('</footer>',' · <a download href="../../downloads/'+key+'.zip">Offline kit</a></footer>');
  return [project+'study.html',html];
}

function sourceKit(archive,javascript,softn){
  const files={'trial.js':javascript,['dist/'+key+'.softn']:softn};
  // Only portable project source and the frozen study data go into the kit.
  function walk(folder){
    const dirents=readdirSync(project+folder,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    for(const item of dirents){
      const file=folder+item.name;
      if(item.isDirectory()){
        if(!['node_modules','.git','dist','__pycache__','.venv'].includes(item.name))walk(file+'/');
      }else if(item.isFile()&&file!=='trial.js'&&item.name!=='cells-local.json'&&
          (/\.(?:mjs|py|md|json|csv|patch|html|css|woff2|txt|svg)$/.test(file)||['.gitignore','LICENSE'].includes(item.name))){
        files[file]=read(file);
      }
    }
  }
  walk('');
  return archive(files);
}

export async function buildConversation(write,archive){
  const common={bundle:true,write:false,platform:'browser',target:'es2022',format:'iife',minify:true};
  const web=await build({...common,entryPoints:['src/conversation-ui.mjs'],
    loader:{'.wasm':'binary'},define:{'import.meta.url':'document.baseURI'}});
  const notice='/*! Includes ZIPP GPU Lab, Apache-2.0. See zipp-NOTICE.txt and zipp-LICENSE.txt. */\n';
  write(key+'.js',Buffer.concat([Buffer.from(notice),web.outputFiles[0].contents]));
  // The app runs inside a narrower column here than in its standalone page.
  // Let the same breakpoints follow the component's available width.
  const css=font(source('trial.css')).replace(/@media\s*(?=\((?:min|max)-width:)/g,'@container ');
  write(key+'.css',css);

  const local=await build({...common,absWorkingDir:resolve(project),entryPoints:['portable.mjs'],outfile:'trial.js'});
  const javascript=local.outputFiles[0].contents;
  const assets=['icon.svg','LICENSE.txt','geist.woff2','geist-LICENSE.txt'];
  const manifest={
    engine:2,id:'com.neuralautomata.'+key,name,version:JSON.parse(source('package.json')).version,
    description:'Chat with a small language model trained from scratch. Teach phrases, review facts and connect clues.',
    main:'index.html',icon:'icon.svg',themeColor:'#174ef6',
    files:{ui:['index.html'],logic:['trial.js'],assets}
  };
  const softn=archive({
    'manifest.json':JSON.stringify(manifest),'permission.json':'{"permissions":{}}',
    'index.html':read('index.html'),'trial.js':javascript,'trial.css':read('trial.css'),
    ...Object.fromEntries(assets.map(path=>[path,read(path)]))
  });
  write('downloads/'+key+'.softn',softn);
  write('downloads/'+key+'.zip',sourceKit(archive,javascript,softn));
  return viewer(write);
}
