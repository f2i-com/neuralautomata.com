import {selectedApps} from './playground.mjs';
import {collections,series} from './series.mjs';
import {topics} from './catalogue.mjs';
// Keep a direct link to each experiment, even if scripts are disabled.
export function labNav(items,current,app=false){
  const directory=new Map(items.map(([key,title,link,image])=>[key,{title,link,image}]));
  const selected=directory.get(current);
  const options=topics(app).map(([title,entries],i)=>{
    return `<div data-shelf="${i<collections.length?0:i===collections.length+3?2:1}"><h2>${title}</h2>${entries.map(key=>{
      const {title,link,image}=directory.get(key);
      return `<a href="${link}" data-key="${key}"${app||['bloom','afterimage','pulse'].includes(key)?' data-demo="'+key+'"':''}${key===current?' aria-current="page"':''}>${image?'<img alt="" src="'+image+'">':''}${title}</a>`;
    }).join('')}</div>`;
  }).join('');
  return `<div class="lab-nav" role="navigation" aria-label="Choose ${app?'a SoftN project':'an experiment'}" data-selected="${current}">
    <details>
      <summary><svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z"/></svg><span class="current-name">${selected.title}</span><span class="browse-label">Browse all ${items.length}</span><span class="chevron" aria-hidden="true"></span></summary>
      <div class="lab-list ${app?'app-menu':'switcher'}"><input type="search" aria-label="Search all titles" class="quick-search" placeholder="Search all titles" maxlength="80" hidden><div class="shelves" hidden><button type="button" data-show="0">Studies · ${series.length+1}</button><button type="button" data-show="1">Original lab · ${items.length-series.length-1-(app?selectedApps.length:0)}</button>${app?'<button type="button" data-show="2">Research · '+selectedApps.length+'</button>':''}</div>${options}<p class="no-quick" hidden>No matching titles. Try another search.</p></div>
    </details>
    <div class="paging" hidden>
      <a class="previous" aria-label="Previous"><span aria-hidden="true">←</span> <b>Previous</b></a>
      <span class="position"></span>
      <a class="next-lab" aria-label="Next"><b>Next</b> <span aria-hidden="true">→</span></a>
    </div>
  </div>`;
}
