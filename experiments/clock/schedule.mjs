import { readFileSync,writeFileSync } from 'node:fs';

// Draw all masks for the slowest 128-transfer run. Only events that can flip
// at the largest tested rate need to travel in the SoftN application.
function schedule(){
  const records=[];
  for(let exposure=1;exposure<=1024;exposure++){
    const toggles=[];
    for(let trial=0;trial<256;trial++){
      const stride=0x6d2b79f5;
      const offset=Math.imul(32*(exposure-1),stride);
      let s=(((10001+trial)^0x36ae45fb)+offset)>>>0;
      for(let j=0;j<32;j++){
        s=(s+stride)>>>0;
        let z=Math.imul(s^(s>>>15),s|1);
        z^=z+Math.imul(z^(z>>>7),z|61);
        const u=((z^(z>>>14))>>>0)/4294967296;
        if(u>=1/128)continue;
        // Bits 0..12 index a logical bit. Bits 13..14 flag smaller thresholds.
        const group=u<1/2048?2:u<1/512?1:0;
        const index=32*trial+(j&24)+((j-exposure)&7);
        toggles.push(index|(group<<13));
      }
    }
    const bytes=Buffer.alloc(toggles.length*2);
    for(let i=0;i<toggles.length;i++)bytes.writeUInt16LE(toggles[i],2*i);
    records.push(bytes.toString('base64'));
  }
  return '[\n'+records.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n';
}
const path=new URL('./schedule.json',import.meta.url);
const data=schedule();
if(process.argv.includes('--record'))writeFileSync(path,data);
if(readFileSync(path,'utf8').replaceAll('\r\n','\n')!==data)throw new Error('Clock fault schedule changed');
