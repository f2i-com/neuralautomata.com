import assert from 'node:assert/strict';
import {workspace,prepare,generate,finish} from './core.mjs';
import {directCapability} from './resolve.mjs';
import {native} from './native.mjs';

export async function isolate(model=undefined){
  model??=await native();
  const question='Where does Mira’s friend live?';
  const forbidden=()=>{throw Error('Attempted read of disabled provider')};
  const logs=[];
  for(const city of ['Perth','Hobart']){
    const banks={};
    for(const m of ['B','D']){
      const w=await workspace();
      const p=w.preview('Mira is friends with Leo. Leo lives in '+city+'.');
      await w.commit([0,1],p.revision);
      banks[m]=w.snapshot();
    }
    const run=async order=>{
      const rows={};
      for(const mode of order){
        const input={question,history:[],seed:0,get snapshot(){return banks[mode]||forbidden()}};
        const t=await prepare(input,mode);
        const raw=await generate(t,model);
        assert.equal(raw.status,'ok');
        const r=await finish(t,raw,banks[mode]);
        assert.equal(r.value,mode==='D'?city:null);
        rows[mode]={ids:r.ids,text:raw.text,tokens:raw.tokens,evidence:r.evidence,
          checked:r.checked,status:r.status,fingerprint:r.fingerprint};
      }
      return rows;
    };
    const normal=await run('ABCD');
    assert.deepEqual(normal,await run('DCBA'));
    assert.deepEqual(normal.A.ids,normal.C.ids);
    assert.deepEqual(normal.B.ids,normal.A.ids);
    assert.equal(normal.D.evidence.map(r=>r.value).join('/'),'Leo/'+city);
    const b=await prepare({question:'Where does Leo live?',history:[],snapshot:banks.B},'B');
    assert.equal(b.value,city);
    const guarded=await directCapability(banks.B,{anchor:'Mira',relations:['friend'],time:'current'});
    const first=await guarded('Mira','friend');
    await assert.rejects(guarded(first.value,'city'),/already spent/);
    const denied=await directCapability(banks.B,{anchor:'Mira',relations:['friend'],time:'current'});
    await assert.rejects(denied('Leo','city'),/Unlicensed/);
    logs.push(normal);
  }
  for(const mode of 'AC')assert.deepEqual(logs[0][mode],logs[1][mode]);
  console.log('Passed ordered and reverse generation, blind city swap, disabled providers and single-read checks.');
  return logs;
}
if(process.argv[1]?.endsWith('isolation.mjs'))await isolate();
