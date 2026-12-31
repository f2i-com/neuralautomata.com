import {labs,part,instructions,metrics,actions,controls,custom,labLinks} from './recall-lab-index.mjs';
import {reports} from './recall-lab-notes.mjs';
const button=(key,label)=>'<button id="'+key+'" type="button">'+label+'</button>';
function field([name,title,options]){
  const defaultValue={a:1,b:2,inspect:1}[name];
  return '<label>'+title+(Array.isArray(options)?
    '<select id="param-'+name+'">'+options.map(([v,label])=>'<option value="'+v+'"'+(v===defaultValue?' selected':'')+'>'+label+'</option>').join('')+'</select>':
    '<input id="param-'+name+'" type="text" autocomplete="off" maxlength="48" value="'+options+'">')+'</label>';
}
export function labPanel(key,portable=false){
  const id=part(key),index=labs.findIndex(([k])=>k===id);
  const [intro,primary,tip]=instructions[id];
  const [,,question]=labs[index],title=labs[index][1];
  const rows=actions[id].map(a=>button(...a)).join('');
  const fields=x=>'<div class="rl-fields">'+x.map(field).join('')+'</div>';
  const more=id==='contradiction'?fields(custom[id])+'<div class="rl-actions">'+
    button('reportClaim','Add report')+button('personal','Direct correction')+button('select','Read person')+'</div>':
    id==='association'?fields(custom[id])+'<div class="rl-actions">'+rows+'</div>':'';
  return '<div class="trial memory-lab" id="trial" aria-busy="true">'+
    '<div class="display"><div class="hud"><span id="left">Recall 4</span><span id="right">Seed 71</span></div>'+
    '<div class="readings"><canvas id="plot" width="1200" height="688" aria-label="'+title+' experiment" aria-describedby="legend evidence finding"></canvas>'+
    '<span id="startup" role="status">Preparing memories…</span></div>'+
    '<div class="key" id="legend"></div><div id="evidence"></div>'+
    '<div class="scrub">'+button('play','Run')+button('step','Step')+button('reset','Reset')+'<span id="counter">Step 0</span></div></div>'+
    '<div class="config"><div class="experiment-tag">Recall 4 &nbsp; / &nbsp; Memory lab 0'+(index+1)+'</div>'+
    '<h2>'+title+'</h2><p>'+question+'</p><div class="rl-setup" id="setup">'+intro+'</div>'+
    button('example',primary)+(rows&&id!=='association'?'<div class="rl-actions">'+rows+'</div>':'')+
    (controls[id].length?fields(controls[id]):'')+
    '<p class="rl-help">'+tip+'</p>'+more+'</div>'+
    '<div class="results">'+metrics[id].map((label,i)=>'<div><span>'+label+'</span><strong id="value'+i+'">–</strong><small id="note'+i+'"></small></div>').join('')+'</div>'+
    '<p class="finding" id="finding" role="status"></p>'+
    '<div class="rl-foot"><span>Isolated example · Saved conversations stay separate</span>'+
    button('report',portable?'Show JSON':'Save JSON')+
    (portable?'':'<button type="button" id="share">Share settings</button>')+
    '<textarea id="output" aria-label="Local results or settings link" rows="4" readonly hidden></textarea></div></div>'+
    (portable?'<p class="portable-note">SoftN · Local Recall 4 model · Seed 71</p>':'');
}
export function labPage(key,icon,header){
  const id=part(key),[method,result,limit,url,title,context]=reports[id];
  return '<div class="wrap patterns">'+header+labLinks(id)+labPanel(key)+
    '<div class="lab-credit"><a href="@/softn/index.html#'+key+'">Run in SoftN '+icon('right',15)+'</a>'+
    '<a download href="@/downloads/'+key+'.softn">Download for SoftN '+icon('download',15)+'</a>'+
    '<a href="https://www.zipp.org/">Powered by ZIPP <span id="processor"></span> '+icon('external',14)+'</a></div>'+
    '<section class="observations"><div class="experiment-text"><h3>How it works</h3><p>'+method+'</p>'+
    '<h3>What we measured</h3><p>'+result+'</p><p>'+limit+'</p>'+
    '<a class="more" href="@/data/'+key+'.csv" download>Download measurements · CSV '+icon('download',16)+'</a>'+
    '<a class="more" href="@/downloads/recall-labs.zip" download>All five projects, model and tests '+icon('download',16)+'</a></div>'+
    '<div class="sources"><div class="eyebrow">Related research</div>'+
    '<a href="@/experiments/recall/index.html#benchmark"><strong>Recall 4</strong><p>The network selects a memory and predicts a value. Each lab adds a separate rule to test what changes.</p></a>'+
    '<a href="'+url+'"><strong>'+title+' '+icon('external',15)+'</strong><p>'+context+'</p></a>'+
    '<a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-labs"><strong>Source and methods '+icon('external',15)+'</strong></a></div></section></div>';
}
