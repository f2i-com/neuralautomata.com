export const followups=[
  ['influence','Cue trace','Change one symbol far back in a sequence. Does the model change its final prediction?'],
  ['traffic','Pulse traffic','Route two signals through a shared junction. Find out when a longer path saves a delivery.'],
  ['clock','Memory clock','Slow down a memory ring. Does it keep more information when the noise follows the clock?']
];
export const labels={
  influence:['04','Learned influence','Two rows differ by just one letter. Can the last cell tell which letter changed? Turn long links off and see if it still knows.'],
  traffic:['05','Relay recovery','Two signals share a shortcut. If both reach a junction at once, they collide. Pick a route for each to help both arrive.'],
  clock:['06','Noisy memory','Two rings pass the same 1,024 numbers around. Each handoff can flip a bit. Does slowing one ring help it remember more?']
};
export const headlines={
  influence:['Input pair','Output 64'],traffic:['Pulse A','Pulse B'],clock:['Fast ring','Slow ring']
};
export const metrics={
  influence:['First guess','Second guess','Prediction change'],
  traffic:['Pulse A','Pulse B','Delivered'],
  clock:['Fast recall','Slow recall','Slow ring lead']
};
export function instruments(dropdown,buttons){
  const range=(id,label,min,max,value)=>`<div class="slider"><label for="${id}">${label} <output id="${id}-value" for="${id}">${value}</output></label><input type="range" min="${min}" max="${max}" id="${id}" value="${value}"></div>`;
  const dirs=['Direct','Outer','Both'];
  const jump=(n,values)=>buttons('Jump to step',values.map(i=>[n+i,i]));
  return {
    influence:`${dropdown('links','Communication',[['full','Full prefix'],['off','Local only'],['topk','Top four']])}
      ${range('distance','Distance to output',21,63,63)}
      <span class="trial-label">Inspect step</span>${jump('i',[2,3,6,10])}
      <div class="trial-actions"><button id="pair" type="button">New cue pair</button><button id="original" type="button">First pair</button></div>`,
    traffic:`<div class="pair-grid" role="group" aria-label="Choose both routes. Rows for A and columns for B. Numbers show successful deliveries out of two.">
      <span>A ↓ B →</span>${dirs.map(t=>'<span>'+t+'</span>').join('')}
      ${dirs.map((a,i)=>'<span>'+a+'</span>'+dirs.map((b,j)=>`<button type="button" id="route${3*i+j}" title="A ${a} · B ${b}">–</button>`).join('')).join('')}
    </div><p class="small-help">A picks a row, B a column. Each number predicts how many arrive out of two.</p>
    ${range('delay','Delay pulse B',0,12,0)}${range('recovery','Recovery time',0,8,3)}`,
    clock:`${dropdown('noise','Errors occur',[['transfer','On each move'],['time','On each tick']])}
      ${dropdown('match','Compare at',[['time','Equal elapsed time'],['transfer','Equal transfers']])}
      ${dropdown('period','Slow ring',[4,2,8].map(n=>[n,'Every '+n+' ticks']))}
      ${dropdown('denominator','Bit error rate',[[512,'1 in 512'],[128,'1 in 128'],[2048,'1 in 2,048'],[0,'No noise']])}
      <span class="trial-label" id="axis">Jump to elapsed tick</span>${jump('c',[8,32,64,128])}`
  };
}
