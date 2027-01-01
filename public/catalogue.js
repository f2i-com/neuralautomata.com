for(const root of document.querySelectorAll('[data-catalogue]')){
  const find=s=>root.querySelector(s);
  const search=find('input'),select=find('select'),clear=find('[data-clear]');
  const pager=find('.catalogue-pages'),pages=pager.querySelector('span');
  const prev=find('[data-prev]'),next=find('[data-next]');
  // Keep versions together so a search for 6.4 does not match 6.3 and 49.75M.
  const normalize=s=>(s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+(?:\.\d+)*/gu)||[]).join(' ');
  const cards=[...root.querySelectorAll('.pattern-card')].map(link=>({
    link,words:normalize([...link.querySelectorAll('.cardtext>*')].map(e=>e.textContent).join(' ')+' '+link.dataset.id+' '+(link.dataset.keywords||''))
  }));
  const perPage=6;
  let page=1;
  function show(update=true){
    const terms=normalize(search.value).split(' ').filter(Boolean);
    const matches=cards.filter(({link,words})=>
      (!select.value||select.value===link.dataset.category)&&terms.every(t=>
        /^\d+(?:\.\d+)?m$/.test(t)?words.split(' ').includes(t):words.includes(t)));
    const count=Math.ceil(matches.length/perPage);
    page=Math.max(1,Math.min(page,count));
    const start=(page-1)*perPage;
    const current=new Set(matches.slice(start,start+perPage));
    for(const item of cards)item.link.hidden=!current.has(item);
    find('.catalogue-count').textContent=matches.length?
      'Showing '+(start+1)+'–'+(start+current.size)+' of '+matches.length:
      'No matches. Try a shorter search or clear the filters.';
    clear.disabled=!select.value&&!search.value&&page===1;
    pager.hidden=count<2;
    prev.disabled=page===1;next.disabled=page===count;
    pages.replaceChildren();
    for(let n=1;n<=count;n++){
      const button=document.createElement('button');
      button.type='button';
      button.textContent=String(n);
      button.setAttribute('aria-label','Page '+n);
      if(page===n)button.setAttribute('aria-current','page');
      button.onclick=()=>jump(n);
      pages.append(button);
    }
    if(update&&location.protocol!=='file:'){
      const url=new URL(location.href);
      for(const [name,v] of [['q',search.value],['category',select.value],['page',page>1?page:'']]){
        if(v)url.searchParams.set(name,v);else url.searchParams.delete(name);
      }
      history.replaceState(history.state,'',url);
    }
  }
  function restore(){
    const state=new URLSearchParams(location.search);
    search.value=(state.get('q')||'').slice(0,100);
    select.value=state.get('category')||'';
    if(select.selectedIndex<0)select.selectedIndex=0;
    page=Math.floor(Number(state.get('page')))||1;
    show(false);
  }
  function jump(n){
    page=n;show();
    find('.catalogue-count').focus({preventScroll:true});
    root.scrollIntoView({block:'start',behavior:'instant'});
  }
  search.oninput=select.onchange=()=>{page=1;show()};
  clear.onclick=()=>{search.value=select.value='';page=1;show();search.focus()};
  prev.onclick=()=>jump(page-1);
  next.onclick=()=>jump(page+1);
  find('.catalogue-count').tabIndex=-1;
  find('.catalogue-tools').hidden=false;
  restore();
  window.addEventListener('pageshow',restore);
}
