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
export const writerIds=['recall-chat',...(hasSixThree?['recall-six-three']:[]),...(hasSixTwo?['recall-six-two']:[]),...(hasSixOne?['recall-six-one']:[]),'recall-six'];
