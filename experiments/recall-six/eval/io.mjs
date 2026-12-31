import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = fileURLToPath(new URL('.',import.meta.url));
export const root = resolve(here,'../../..');
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const digest = path => sha(readFileSync(path));
export const dataHash = obj => sha(JSON.stringify(obj));
export const read = path => JSON.parse(readFileSync(path,'utf8'));
export const lines = path => readFileSync(path,'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
export function write(path, data) {
  mkdirSync(dirname(path), {recursive:true});
  writeFileSync(path+'.tmp',data);
  renameSync(path+'.tmp',path);
}
export const json = (path, obj) => write(path,JSON.stringify(obj,null,2)+'\n');
export const jsonl = (path, rows) => write(path,rows.map(x=>JSON.stringify(x)+'\n').join(''));
export function locked(path, obj) {
  if (!existsSync(path)) json(path,obj);
  else if (dataHash(obj)!==dataHash(read(path))) throw Error('Changed inputs or protocol. Choose a new --out directory. See '+path);
}
export function cli() {
  const args=process.argv.slice(2);
  const option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
  if(args.includes('--smoke')===args.includes('--full')) throw Error('Specify exactly one of --smoke or --full.');
  const split=args.includes('--full')?'full':'smoke';
  const backend=option('--backend',split==='full'?'torch':'wasm');
  const out=resolve(option('--out',resolve(root,'checks','recall-six',split)));
  const batch=Number(option('--batch',64)), device=option('--device','cpu');
  if(!['torch','wasm'].includes(backend)||!Number.isInteger(batch)||batch<4||batch%4!==0) throw Error('Check --backend and --batch (multiple of four).');
  return {split,out,backend,device,batch,python:option('--python','python'),args};
}
export const norm = x => String(x).toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function shuffle(source,seed=6301) {
  const a=source.slice();
  for(let i=a.length-1;i>0;i--){
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    const j=Math.floor((i+1)*seed/4294967296);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
