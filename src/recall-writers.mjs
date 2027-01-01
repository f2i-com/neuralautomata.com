import {existsSync} from 'node:fs';

// Never substitute another writer if an exported model is missing.
function installed(folder,version){
  const present=file=>existsSync(new URL('../experiments/recall-six/'+folder+'/'+file,import.meta.url));
  const model=present('recall.bin');
  if(model!==present('writer.json'))throw Error('Recall '+version+' needs both recall.bin and writer.json from the same export.');
  return model;
}
export const hasSixOne=installed('v61','6.1');
export const hasSixTwo=installed('v62','6.2');
export const hasSixThree=installed('v63','6.3');
export const hasSixFour=installed('v64','6.4');
export const hasSevenOne=installed('v71','7.1');
export const hasSeven=installed('v70','7.0');
export const hasSixNine=installed('v69','6.9');
export const hasSixEight=installed('v68','6.8');
export const hasSixSeven=installed('v67','6.7');
export const hasSixSix=installed('v66','6.6');
// The three 6.5 archives have independent app identities. A small writer
// should still build on a machine that has only the compact export.
export const fiveEditions=[
  {folder:'v65',slug:'recall-six-five',title:'Recall 6.5',flavour:'compact',colour:'#006479'},
  {folder:'v65/large',slug:'recall-six-five-large',title:'Recall 6.5 Q4',flavour:'large',colour:'#824126'},
  {folder:'v65/ternary',slug:'recall-six-five-ternary',title:'Recall 6.5 Ternary',flavour:'ternary',colour:'#4255a2'}
].filter(row=>installed(row.folder,row.title));
export const writerIds=['recall-chat',...(hasSixThree?['recall-six-three']:[]),...(hasSevenOne?['recall-seven-one']:[]),...(hasSeven?['recall-seven']:[]),...(hasSixNine?['recall-six-nine']:[]),...(hasSixEight?['recall-six-eight']:[]),...(hasSixSeven?['recall-six-seven']:[]),...(hasSixSix?['recall-six-six']:[]),...fiveEditions.map(row=>row.slug),...(hasSixFour?['recall-six-four']:[]),...(hasSixTwo?['recall-six-two']:[]),...(hasSixOne?['recall-six-one']:[]),'recall-six'];
