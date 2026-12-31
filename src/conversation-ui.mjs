import {runtime} from './runtime.mjs';
import {mount} from '../experiments/recall-conversation/app.mjs';

async function start(){
  const host=document.getElementById('conversation-host');
  if(!host.shadowRoot){
    const panel=host.querySelector('template').content;
    host.attachShadow({mode:'open'}).append(panel.cloneNode(true));
  }
  const engine=await runtime();
  document.getElementById('processor').textContent=engine.backend==='wasm'?'· WebAssembly':'· JavaScript';
  const mode=new URLSearchParams(location.search).get('mode');
  const view=mode==='write'?'write':mode==='open'?'lab':mode==='guided'?'classic':mode==='discover'?'discover':mode==='story'?'story':'talk';
  await mount(engine,host.shadowRoot,view);
  const ready=host.shadowRoot.getElementById('app').getAttribute('data-ready');
  if(ready!=='yes')throw Error('Recall Conversation failed to start');
  host.dataset.ready='yes';
}
start().catch(error=>{
  const note=document.getElementById('conversation-error');
  note.textContent='The model could not start. Reload this page or download the offline demo.';
  note.hidden=false;
  console.error(error);
});
