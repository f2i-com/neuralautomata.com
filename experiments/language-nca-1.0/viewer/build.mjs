// Bundle only the exported inference model and lab. No training data or ledger.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';

const here=dirname(fileURLToPath(import.meta.url));
const slug='language-nca-one';
const page='experiments/'+slug+'/index.html';
const asset=file=>readFileSync(resolve(here,file));
const text=file=>asset(file).toString('utf8').replace(/\r\n/g,'\n');
const fileURL='https://neuralautomata.com/experiments/'+slug+'/';
const image=(name,type)=>'data:'+type+';base64,'+asset('assets/'+name).toString('base64');
const model=['weights.js','engine.js'];

export function bundle(){
  return [...model,'app.js'].map(text).join('\n;\n');
}

function template(){
  return text('index.html').replace(/<!-- scripts -->[\s\S]*?<!-- end scripts -->/,'<!-- payload -->');
}

export function standalone(){
  const css=text('style.css').replaceAll('assets/geist.woff2',image('geist.woff2','font/woff2'))
    .replaceAll('assets/plex.woff2',image('plex.woff2','font/woff2'));
  const js=bundle().replace(/<\/script/gi,'<\\/script');
  const licences=['LICENSE.txt','geist-LICENSE.txt','plex-LICENSE.txt'].map(file=>text('assets/'+file)).join('\n');
  return template().replaceAll('assets/mark.svg',image('mark.svg','image/svg+xml'))
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
    .replace('<!-- payload -->',()=>'<script>'+js+'</script>\n<script type="text/plain" id="licences">'+licences+'</script>');
}

export function buildLanguageNca(write){
  write('downloads/'+slug+'.html',standalone());
  write(slug+'.js',bundle());
  write(slug+'.css',text('style.css').replaceAll('url("assets/','url("fonts/'));
  const html=template()
    .replace('<title>', '<link rel="canonical" href="'+fileURL+'">\n  <title>')
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('<!-- resources -->','<div class="resources"><a href="../../downloads/'+slug+'.html" download="Language NCA 1.0.html">Save offline lab ↓</a><a href="https://github.com/f2i-com/neuralautomata.com/blob/main/experiments/language-nca-1.0/README.md">Read the study ↗</a><a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.0">Code and results ↗</a><a href="../recall-nca-one-eleven/index.html">Recall NCA 1.11 →</a></div>')
    .replace('<!-- payload -->','<script defer src="../../'+slug+'.js"></script>');
  return [page,html];
}

// Update a preview after exporting weights without rebuilding unrelated experiments.
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const offline=standalone();
  writeFileSync(resolve(here,'Language NCA 1.0.html'),offline);
  console.log('Language NCA 1.0.html',Buffer.byteLength(offline),'bytes');
  const preview=resolve(here,'../../../site');
  if(existsSync(resolve(preview,'sitemap.xml'))){
    const store=(path,contents)=>{
      const file=resolve(preview,path);
      mkdirSync(dirname(file),{recursive:true});
      writeFileSync(file,contents);
    };
    const [path,html]=buildLanguageNca(store);
    store(path,html.replace(/language-nca-one\.(css|js)"/g,(_,ext)=>{
      const file=slug+'.'+ext;
      const revision=createHash('sha256').update(readFileSync(resolve(preview,file))).digest('hex').slice(0,16);
      return file+'?v='+revision+'"';
    }));
  }
}
