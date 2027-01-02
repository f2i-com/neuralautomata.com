import {createServer} from 'node:http';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {statSync,readFileSync} from 'node:fs';

const root=fileURLToPath(new URL('../site/',import.meta.url));
const port=Number(process.argv[2]||4190);
const policy=readFileSync(root+'.htaccess','utf8').match(/Content-Security-Policy "([^"]+)"/)[1];
const softn=readFileSync(root+'softn/.htaccess','utf8').match(/Content-Security-Policy "([^"]+)"/)[1];
const types={'.bin':'application/octet-stream','.wasm':'application/wasm','.html':'text/html; charset=UTF-8','.js':'text/javascript','.woff2':'font/woff2','.css':'text/css','.svg':'image/svg+xml','.txt':'text/plain','.json':'application/json','.md':'text/markdown','.csv':'text/csv','.xml':'application/xml','.jpg':'image/jpeg','.png':'image/png','.softn':'application/octet-stream','.zip':'application/zip'};
createServer((req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    let path=resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!(path+sep).startsWith(root))throw Error('Outside site');
    if(statSync(path).isDirectory()){
      if(!url.pathname.endsWith('/')){
        res.writeHead(301,{location:url.pathname.replace(/^\/+/, '/')+'/'+url.search});
        return res.end();
      }
      path=resolve(path,'index.html');
    }
    const type=types[extname(path)];
    if(!type)throw Error('Unsupported type');
    const data=readFileSync(path);
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','Content-Security-Policy':url.pathname.startsWith('/softn/')?softn:policy});
    res.end(data);
  }catch{
    res.writeHead(404,{'Content-Type':'text/html; charset=UTF-8'});
    res.end(readFileSync(root+'404.html'));
  }
}).listen(port,'127.0.0.1',()=>console.log('Neural Automata preview at http://127.0.0.1:'+port+'/'));
