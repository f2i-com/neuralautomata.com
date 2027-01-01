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
  const ternarySlugs=['recall-six-five-ternary','recall-six-six','recall-six-seven','recall-six-eight','recall-six-nine','recall-seven','recall-seven-one'];
  const ternaryVersion=slug=>((65+ternarySlugs.indexOf(slug))/10).toFixed(1);
  const index=ternarySlugs.indexOf(current.dataset.app);
  const ternary=index>=0;
  const seriesFive=current.dataset.app.startsWith('recall-six-five');
  const large=current.dataset.app==='recall-six-five-large';
  const writer=ternary||seriesFive||['recall-chat','recall-six','recall-six-one','recall-six-two','recall-six-three','recall-six-four'].includes(current.dataset.app);
  if(writer){
    const title=current.querySelector('h2').textContent;
    const size=large?'132 MB':ternary?'62.5 MB':'50 MB';
    loading.textContent='Opening '+title+' in SoftN. The download includes the '+size+' model…';
    const paper=current.querySelector('.app-links a').cloneNode(true);
    const head=document.querySelector('.player .sectionhead');
    head.classList.add('chat-head');
    head.querySelector('h1').textContent=title;
    head.querySelector('a').replaceWith(paper);
    head.append(back,paper);
    function nextTernary(id,version){
      if(!options.some(el=>el.dataset.app===id))return;
      const links=document.createElement('div');
      links.className='ternary-back';
      const latest=document.createElement('a');
      latest.className='more';
      latest.href='#'+id;
      latest.textContent='Try '+version+' Ternary →';
      latest.title='Recall '+version+' opens in a separate workspace';
      back.replaceWith(links);
      links.append(back,latest);
    }
    if(index>0){
      const previous=options.find(el=>el.dataset.app===ternarySlugs[index-1]);
      if(previous){
        const nav=document.createElement('nav');
        nav.className='writer-choices ternary-choices';
        nav.setAttribute('aria-label','Ternary writer. Each edition has its own chat and memory.');
        for(const option of [previous,current]){
          const link=document.createElement('a');
          link.href='#'+option.dataset.app;
          const version=ternaryVersion(option.dataset.app);
          link.textContent=version+' Ternary';
          link.title='Open '+link.textContent+' in its own workspace';
          if(option===current)link.setAttribute('aria-current','page');
          nav.append(link);
        }
        paper.replaceWith(nav);
      }
      if(index+1<ternarySlugs.length)nextTernary(ternarySlugs[index+1],ternaryVersion(ternarySlugs[index+1]));
    }else if(seriesFive){
      const choices=options.filter(option=>option.dataset.app.startsWith('recall-six-five'));
      if(choices.length>1){
        const menu=document.createElement('nav');
        menu.className='writer-choices';
        menu.setAttribute('aria-label','Recall 6.5 writer. Each app keeps its own memory.');
        for(const option of choices){
          const id=option.dataset.app;
          const link=document.createElement('a');
          link.href='#'+id;
          link.textContent=id.endsWith('-large')?'249M Q4':id.endsWith('-ternary')?'249M Ternary':'49.75M';
          link.title=option.querySelector('h2').textContent+' · Opens a separate workspace';
          if(option===current)link.setAttribute('aria-current','page');
          menu.append(link);
        }
        paper.replaceWith(menu);
        if(ternary)nextTernary('recall-six-six','6.6');
      }
    }
    document.querySelector('.player').classList.add('chat-player');
  }
  async function openProject(){
    if(location.protocol==='file:'){
      loading.textContent='Download the file below for the SoftN player, or use the hosted page to run it here.';
      return;
    }
    // Keep workers, dynamic imports and the engine on the same cached release.
    const runtimeUrl=new URL('runtime/0.0.71/',location.href).href;
    const {mountSoftNContainer}=await import(runtimeUrl+'softn.js');
    const host=document.getElementById('guest');
    const source=current.querySelector('[download]').href;
    const app=await mountSoftNContainer(host,{source,...(large?{limits:{maxBundleBytes:128*1024**2}}:{}),...(writer?{appId:'com.neuralautomata.'+current.dataset.app}:
      current.dataset.app==='recall'?{appId:'com.neuralautomata.recall'}:
      current.dataset.app==='recall-conversation'?{appId:'com.neuralautomata.recall-conversation'}:{}),runtimeUrl});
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
        const height=Math.ceil(bottom-top+(note?26:2))+'px';
        if(bottom>top&&height!==host.style.height)host.style.height=height;
      };
      // Resizing the host inside the observer can trigger another delivery
      // in the same layout pass on WebKit. Coalesce changes before painting.
      let pending=false;
      const observer=new ResizeObserver(()=>{
        if(pending)return;
        pending=true;
        requestAnimationFrame(()=>{pending=false;fit();});
      });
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
