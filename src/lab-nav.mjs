import {collections,series} from './series.mjs';
// Keep a direct link to each experiment, even if the scripts are disabled.
const groups=[
  ['Growth & patterns',['copy','snow','ink','bloom','pile','freeze']],
  ['Memory & order',['sort','vote','swap','afterimage','clock','influence']],
  ['Signals & motion',['chase','sync','jam','maze','traffic','pulse']]
];
export function labNav(items,current,app=false){
  const directory=new Map(items.map(([key,title,link,image])=>[key,{title,link,image}]));
  const selected=directory.get(current);
  const portable=[
    ['Growth & patterns',['copy','snow','ink','pile','freeze','pulse']],
    ['Memory & order',['sort','vote','swap','clock','reach','influence']],
    ['Signals & motion',['chase','sync','jam','maze','traffic','relay']]
  ];
  const seriesGroups=collections.map(([,title,items])=>[title,items.map(s=>s.id)]);
  seriesGroups[0][1].push('recall');
  const options=[...seriesGroups,...(app?portable:groups)].map(([title,entries],i)=>{
    return `<div data-shelf="${i<seriesGroups.length?0:1}"><h2>${title}</h2>${entries.map(key=>{
      const {title,link,image}=directory.get(key);
      return `<a href="${link}" data-key="${key}"${app||['bloom','afterimage','pulse'].includes(key)?' data-demo="'+key+'"':''}${key===current?' aria-current="page"':''}>${image?'<img alt="" src="'+image+'">':''}${title}</a>`;
    }).join('')}</div>`;
  }).join('');
  return `<div class="lab-nav" role="navigation" aria-label="Choose ${app?'a SoftN project':'an experiment'}" data-selected="${current}">
    <details>
      <summary><svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z"/></svg><span class="current-name">${selected.title}</span><span class="browse-label">Browse all ${items.length}</span><span class="chevron" aria-hidden="true"></span></summary>
      <div class="lab-list ${app?'app-menu':'switcher'}"><div class="shelves" hidden><button type="button" data-show="0">New studies · ${series.length+1}</button><button type="button" data-show="1">Original lab · ${items.length-series.length-1}</button></div>${options}</div>
    </details>
    <div class="paging" hidden>
      <a class="previous" aria-label="Previous"><span aria-hidden="true">←</span> <b>Previous</b></a>
      <span class="position"></span>
      <a class="next-lab" aria-label="Next"><b>Next</b> <span aria-hidden="true">→</span></a>
    </div>
  </div>`;
}
