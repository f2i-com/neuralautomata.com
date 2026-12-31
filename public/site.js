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
