// Host offline interactive study HTML files under strict same-origin CSP.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {navStyles} from './chat-host.mjs';

const fontFaces=[
  '@font-face{font-family:Geist;src:url("fonts/geist.woff2") format("woff2");font-weight:100 900;font-display:swap}',
  '@font-face{font-family:Plex;src:url("fonts/plex.woff2") format("woff2");font-weight:500;font-display:swap}'
].join('\n');

const sharedStudyCss=[
  '.note{color:var(--muted);margin-top:0}',
  '.count{color:var(--muted);font:12.5px var(--mono)}'
].join('\n');

export function packLabZip(version){
  const pack=fileURLToPath(new URL('./language-lab-zip.py',import.meta.url));
  return execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack,version],{maxBuffer:128*1024*1024});
}

export function hostStudy(write,{slug,path,page,record,suffix,text,canonical,links,extraCss='',transformHtml=null,transformJs=null}){
  const key=slug+suffix;
  let html=text(record);
  const styleMatch=html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch,'Missing <style> block in '+record);
  const scriptMatch=html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch,'Missing <script> block in '+record);

  const css=[fontFaces,styleMatch[1].trim(),sharedStudyCss,extraCss.trim(),navStyles].filter(Boolean).join('\n')+'\n';
  write(key+'.css',css);

  let js=scriptMatch[1];
  if(transformJs)js=transformJs(js);
  write(key+'.js',js);

  html=html
    .replace('<title>',canonical(page))
    .replace('<body>','<body>\n'+links(page))
    .replace(/<style>[\s\S]*?<\/style>/,()=>'<link rel="icon" href="../../mark.svg" type="image/svg+xml">\n<link rel="stylesheet" href="../../'+key+'.css">')
    .replace(/<script>[\s\S]*?<\/script>/,()=>'<script defer src="../../'+key+'.js"></script>')
    .replaceAll(' style="color:var(--muted);margin-top:0"',' class="note"')
    .replaceAll(' style="color:var(--muted);font:12.5px var(--mono)"',' class="count"');
  if(transformHtml)html=transformHtml(html);

  assert.ok(!/<(?:style|script)>| style="|<meta http-equiv="Content-Security-Policy"/.test(html),
    'CSP violation remaining in hosted '+path+page);
  return [path+page,html];
}
