const toggle = document.getElementById('navtoggle');
function menu(expanded) {
  toggle.setAttribute('aria-expanded',String(expanded));
  document.getElementById('nav').classList.toggle('open',expanded);
}
toggle.onclick=()=>menu(toggle.getAttribute('aria-expanded')!=='true');
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){menu(false);toggle.focus()}
});
document.addEventListener('click',e=>{if(!e.target.closest('header'))menu(false)});
const explain=document.querySelector('#explain');
if(explain){
  const dialog=document.getElementById('explanation');
  explain.onclick=()=>dialog.showModal();
  dialog.onclick=e=>{if(e.target===dialog&& !dialog.matches(':hover'))dialog.close()};
}
// Clean directory URLs on web hosts, explicit filenames for offline copies.
if(location.protocol.startsWith('http')){
  for(const a of document.links){
    if(!a.getAttribute('href').startsWith('#') && a.origin===location.origin && a.pathname.endsWith('/index.html'))a.pathname=a.pathname.slice(0,-10);
  }
}

const chooser=document.querySelector('.lab-nav');
if(chooser){
  const details=chooser.querySelector('details');
  const summary=details.querySelector('summary');
  const items=Array.from(details.querySelectorAll('[data-key]'));
  const shelves=details.querySelector('.shelves');
  const list=details.querySelector('.lab-list');
  function fit(){
    if(details.open&&list.getBoundingClientRect().bottom>innerHeight-8)
      chooser.scrollIntoView({block:'start',behavior:'instant'});
  }
  const quick=details.querySelector('.quick-search');
  const empty=details.querySelector('.no-quick');
  quick.hidden=false;
  // Keep versions together so a search for 6.4 does not match 6.3 and 49.75M.
  const normalize=t=>(t.toLowerCase().match(/[a-z0-9]+(?:\.\d+)*/g)||[]).join(' ');
  quick.oninput=()=>{
    const terms=normalize(quick.value).split(' ').filter(Boolean);
    if(!terms.length){activeShelf();return}
    shelves.hidden=true;
    for(const a of items){
      const title=normalize(a.textContent+' '+a.dataset.key);
      a.hidden=!terms.every(term=>title.includes(term));
    }
    for(const group of list.querySelectorAll('[data-shelf]'))group.hidden=!group.querySelector('a:not([hidden])');
    empty.hidden=items.some(a=>!a.hidden);
    list.scrollTop=0;
    fit();
  };
  quick.onkeydown=e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      list.querySelector('[data-shelf]:not([hidden]) a:not([hidden])')?.click();
    }
  };
  function showShelf(which){
    if(!shelves)return;
    quick.value="";empty.hidden=true;
    for(const a of items)a.hidden=false;
    shelves.hidden=false;
    for(const section of list.querySelectorAll('[data-shelf]'))section.hidden=section.dataset.shelf!==which;
    for(const button of shelves.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.show===which));
    fit();
  }
  for(const b of shelves?.querySelectorAll('button')||[])b.onclick=()=>showShelf(b.dataset.show);
  function activeShelf(){
    showShelf(details.querySelector('a[aria-current]')?.closest('[data-shelf]')?.dataset.shelf||'0');
  }
  function updateChoice(){
    const hash=location.hash.slice(1);
    const index=items.findIndex(a=>a.dataset.demo===hash&&a.pathname===location.pathname);
    const n=index<0?items.findIndex(a=>a.dataset.key===chooser.dataset.selected):index;
    const here=items[n];
    for(const a of items){
      if(a===here)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    chooser.querySelector('.current-name').textContent=here.textContent;
    chooser.querySelector('.position').textContent=(n+1)+' / '+items.length;
    for(const [cls,offset,name] of [['.previous',-1,'Previous'],['.next-lab',1,'Next']]){
      const dest=items[(n+items.length+offset)%items.length];
      const a=chooser.querySelector(cls);
      a.href=dest.href;
      a.title=name+' · '+dest.textContent;
      a.setAttribute('aria-label',name+' experiment, '+dest.textContent);
    }
    chooser.querySelector('.paging').hidden=false;
    activeShelf();
  }
  summary.addEventListener('click',()=>{if(!details.open)activeShelf()});
  details.addEventListener('toggle',()=>{
    if(!details.open)return;
    fit();
  });
  updateChoice();
  window.addEventListener('hashchange',updateChoice);
  document.addEventListener('click',e=>{
    if(!details.open)return;
    if(details.contains(e.target)&&e.target.closest('a')){
      details.open=false;
      summary.focus({preventScroll:true});
    }else if(!details.contains(e.target))details.open=false;
  });
  document.addEventListener('keydown',e=>{
    if(details.open&&e.key==='Escape'){
      details.open=false;
      summary.focus();
    }
  });
  details.addEventListener('focusout',e=>{
    if(e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false;
  });
}
