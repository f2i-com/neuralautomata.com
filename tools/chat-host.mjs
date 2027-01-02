// Host the exact standalone worker on the same origin, with cache keys for each build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
export const navStyles=[
  '.lab-links{position:relative;z-index:3;margin:0;display:flex;align-items:stretch;gap:19px;box-sizing:border-box;height:44px;padding:0 22px;background:#fff;border-bottom:1px solid #dae3f1;color:#254272;font:550 14px/1.3 Geist,Arial,sans-serif;letter-spacing:-.01em}',
  '.lab-links a,.lab-links summary{font:inherit;color:inherit;text-decoration:none;cursor:pointer}',
  '.lab-links>a{display:flex;align-items:center;border-bottom:2px solid transparent;padding-top:2px}',
  '.lab-links .lab-home{color:#536381}',
  '.lab-links a[aria-current],.lab-links a:hover,.lab-links summary:hover{color:#164ef1;border-bottom-color:currentColor}',
  '.lab-links details{position:relative;display:block;margin:0 0 0 auto;padding:0;background:none;border:0;box-shadow:none}',
  '.lab-links summary{margin:0;padding:0;font:inherit;line-height:43px}',
  '.lab-links details>div{display:grid;position:absolute;top:calc(100% - 1px);right:-4px;min-width:210px;max-height:75dvh;overflow:auto;padding:8px;background:white;border:1px solid #dae3f1;border-radius:12px;box-shadow:0 12px 28px #162e5f20}',
  '.lab-links details a{padding:11px;border-radius:8px}',
  '.lab-links details a:hover{background:#eff4ff}',
  'a.brand,a.logo{color:inherit;text-decoration:none}',
  '@media(max-width:490px){.lab-links{padding:0 10px;font-size:13px;gap:13px}}',
  '@media(max-width:350px){.lab-links{gap:9px;font-size:12px;padding:0 7px}}'
].join('\n');

export function reader(write,edition,{read,text,slug,path,canonical,links}){
  const {page,file,suffix,folder}=edition;
  const offline=read(file);
  write('downloads/'+slug+suffix+'.html',offline);
  const match=offline.toString('utf8').match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);[^\n]*\n([\s\S]*?)<\/script>/);
  assert.ok(match,'Unknown offline worker format '+file);
  const worker=JSON.parse(match[1]);
  const workerName='worker'+suffix+'.js';
  write(path+workerName,worker);
  const start="new Worker('worker.js')";
  assert.ok(match[2].includes(start));
  const script=match[2].replace(start,"new Worker('./"+workerName+"?v="+digest(worker)+"')")
    .replace('../book/Language%20NCA%202.7.html','https://neuralautomata.com/experiments/language-nca-two-seven/book.html')
    .replaceAll('Offline experiment','Local experiment')
    .replace('Reopen the offline file to retry.','Reload the page to retry.');
  write(slug+suffix+'.js',script);
  const css=text(folder+'/style.css').replaceAll('../viewer/assets/','fonts/');
  write(slug+suffix+'.css',css+'\n'+navStyles+'\n'+(folder==='chat'?'#app{height:calc(100vh - 44px);height:calc(100dvh - 44px)}\n':''));
  return [path+page,text(folder+'/index.html')
    .replace('<title>',canonical(page))
    .replace('<body>','<body>\n'+links(page))
    .replaceAll('../viewer/assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+suffix+'.css"')
    .replaceAll('Offline experiment','Local experiment')
    .replace('<script src="app.js">','<script defer src="../../'+slug+suffix+'.js">')];
}
