export const labs=[
  ['sleep','Sleep','Can four quiet steps protect a new preference? Erase the same cells in two copies and see which answer survives.'],
  ['contradiction','Contradiction','Did Ivy change her mind, or do two people disagree? Compare a correction with a conflicting report.'],
  ['forgetting','Forgetting','Two facts start equally strong. Practise one and watch which answer fades first.'],
  ['association','Association','Can one memory lead to another? Follow the links between people, then break a connection.'],
  ['dreaming','Dreaming','Can replay help memory without inventing facts? Watch five copies of the same story diverge.']
];
export const recallApps=labs.map(([part,title,about])=>['recall-'+part,'Recall · '+title,about]);
export const conversation=['recall-conversation','Recall Conversation','Chat with a small language model trained from scratch. Teach expressions, read a story and follow facts across conversations.'];
export const isLab=id=>recallApps.some(([key])=>key===id);
export const isRecallStudy=id=>id===conversation[0]||isLab(id);
export const part=id=>id.slice(7);
export function labLinks(active=''){
  return '<nav class="memory-links" aria-label="Recall experiments">'+
    [['','Recall 4'],['conversation','Conversation'],...labs].map(([name,label])=>'<a '+(name===active?'aria-current="page" ':'')+
    'href="@/experiments/recall'+(name?'-'+name:'')+'/index.html">'+label+'</a>').join('')+'</nav>';
}

const people=['Mira','Theo','Ari','Lena','Jude','Kai','Nora','Leo'].map((s,i)=>[i,s]);
const numbers=(a,unit='')=>a.map(n=>[n,n+unit]);
const erase=[['loss','Cells erased',numbers([50,25,75,100,0],'%')],
  ['pattern','Damage',[['scatter','Scattered'],['banks','Columns']]],
  ['seed','Mask seed',numbers([3,1,8,17,42,71])]];
export const controls={
  sleep:[...erase,['story','Change',[[0,'Mira · plums'],[1,'Niko · plums'],[10,'Ivy · bread']]]],
  contradiction:[],
  forgetting:[['target','Practise',[[0,'Mira'],[1,'Niko']]],
    ['mode','Rule',[['scale','Fade cells'],['threshold','Cutoff only'],['fixed','No decay']]],
    ['half','Half-life',numbers([16,8,32,64],' ticks')],['rate','Practice gain',numbers([.5,.25,.75,1,0])],
    ['threshold','Withhold below',numbers([.2,0,.1,.4,.6])]],
  association:[['cue','Start with',people],['hops','Hops',numbers([2,1,3])],
    ['preset','Network',[['chain','Chains'],['cycle','Cycle'],['hub','Hub']]],
    ['alpha','Restart share',numbers([.35,0,.15,.6,1])],['decay','Keep old links',numbers([1,.8,.5,0])],
    ['seed','Story seed',numbers([1,3,8,17])]],
  dreaming:[...erase,['when','Erase cells',[['after','After replay'],['before','Before replay']]],
    ['budget','Stop after',numbers([4,16,64],' events')]]
};
export const custom={
  contradiction:[['person','Person','Ivy'],['source','Reported by','Sam'],['value','Preference','apple pie'],['time','Story time','2']],
  association:[['a','Person A',people],['b','Person B',people],['inspect','Inspect',people],
    ['status','Memory',[['active','Active'],['missing','Missing'],['expired','Expired'],['disputed','Disputed']]]]
};
export const instructions={
  sleep:['Mira switched from lemons to plums. Sleep copies the change one cell further each step.','Sleep ×4 and compare','Run the match on two identical memories. No training happens during sleep.'],
  contradiction:['Zoe says Ivy likes mint tea. Does a later report of apple pie replace that answer?','Add a conflicting report','The two examples restart Ivy’s story. Or enter fictional claims below. Saved JSON includes those labels. Shared links use examples only.'],
  forgetting:['Advance 16 ticks, practise once, then advance again. Every tick is simulated time.','Advance 16 ticks','Practice restores strength. Quiet steps copy the cells without refreshing them. Changing a setting restarts the clock.'],
  association:['Mira met Theo. Theo met Ari. The suggestions should change when their link disappears.','Cut the Theo–Ari link','Add a meeting to link two people. An inspection leaves the cue and its answer unchanged.'],
  dreaming:['Mira now likes pears. Each replay uses only memories that the model could read at the start.','Replay one event','Synthetic pairings stay inside this experiment. Reset discards every branch.']
};
export const actions={
  sleep:[['sleep','Sleep ×4'],['damage','Damage both'],['restore','Undo damage']],
  contradiction:[['correct','Ivy corrects it'],['replay','Replay old report'],['damage','Erase two cells'],['erase','Erase latest']],
  forgetting:[['rehearse','Practice'],['correct','Change preference'],['sleep','Quiet steps ×4']],
  association:[['inspectLink','Inspect memory'],['statusChange','Apply status'],['add','Add meeting'],['cut','Cut link']],
  dreaming:[]
};
export const metrics={
  sleep:['Awake guess','Sleep guess','Protected answer'],
  contradiction:['Last arrival','Two claims','Fitted decision'],
  forgetting:['Practised','Left alone','Practice count'],
  association:['Direct answer','Related people','Inspected'],
  dreaming:['Exact replay','Recombined','Invented answers']
};
export const limits={sleep:4,contradiction:3,association:3,forgetting:128,dreaming:64};
