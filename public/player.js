// The source comes only from the build-time download links.
const options=Array.from(document.querySelectorAll('[data-app]'));
const current=options.find(el=>el.dataset.app===location.hash.slice(1));
window.addEventListener('hashchange',()=>location.reload());
if(current){
  const back=document.querySelector('.back-apps');
  back.search=location.search;
  document.querySelector('[data-catalogue]').hidden=true;
  document.querySelector('#active-project').hidden=false;
  document.title=current.querySelector('h2').textContent+' · SoftN · Neural Automata';
  current.hidden=false;
  document.querySelector('[data-demo="'+current.dataset.app+'"]').setAttribute('aria-current','page');
  const loading=document.getElementById('loading');
  const writer=['recall-chat','recall-six','recall-six-one','recall-six-two','recall-six-three'].includes(current.dataset.app);
  if(writer){
    const title=current.querySelector('h2').textContent;
    loading.textContent='Opening '+title+' in SoftN. The download includes the 50 MB model…';
    const paper=current.querySelector('.app-links a').cloneNode(true);
    const head=document.querySelector('.player .sectionhead');
    head.classList.add('chat-head');
    head.querySelector('h1').textContent=title;
    head.querySelector('a').replaceWith(paper);
    head.append(back,paper);
    document.querySelector('.player').classList.add('chat-player');
  }
  async function openProject(){
    if(location.protocol==='file:'){
      loading.textContent='Download the file below for the SoftN player, or use the hosted page to run it here.';
      return;
    }
    const {mountSoftNContainer}=await import('./softn/runtime/softn.js');
    const host=document.getElementById('guest');
    const source=current.querySelector('[download]').href;
    const app=await mountSoftNContainer(host,{source,...(writer?{appId:'com.neuralautomata.'+current.dataset.app}:
      current.dataset.app==='recall'?{appId:'com.neuralautomata.recall'}:
      current.dataset.app==='recall-conversation'?{appId:'com.neuralautomata.recall-conversation'}:{}),runtimeUrl:new URL('runtime/',location.href).href});
    // Use the guest content's measured height so the page has one scrollbar.
    const root=app.shadowRoot;
    if(current.dataset.app.startsWith('recall-')&&current.dataset.app!=='recall-conversation'){
      document.addEventListener('visibilitychange',()=>{
        const play=root.querySelector('#play');
        if(document.hidden&&play?.textContent==='Pause')play.click();
      });
    }
    const content=root.querySelector('main, .trial');
    if(content){
      const note=root.querySelector('.portable-note');
      const fit=()=>{
        const top=host.getBoundingClientRect().top;
        const bottom=(note||content).getBoundingClientRect().bottom;
        if(bottom>top)host.style.height=Math.ceil(bottom-top+(note?26:2))+'px';
      };
      const observer=new ResizeObserver(fit);
      observer.observe(content);
      if(note)observer.observe(note);
      fit();
    }
    loading.hidden=true;
    host.setAttribute('data-running',current.dataset.app);
    host.setAttribute('data-tier',app.engineTier);
  }
  openProject().catch(error=>{
    console.error(error);
    loading.textContent='The container could not start. Download the project below to use it in the SoftN player.';
  });
}
