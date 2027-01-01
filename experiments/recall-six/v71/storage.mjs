import {openStore as openHost} from '../storage.mjs';

// One host commit keeps a workspace reset atomic. The two records have
// different codecs. A fact snapshot must never include the conversation.
const schema='recall71-local/1';
export async function openStore(){
  const host=await openHost();
  let current={schema,memory:null,chat:null},broken=false;
  if(host.initial!==undefined){
    try{
      const data=JSON.parse(host.initial);
      if(data?.schema!==schema||!Object.hasOwn(data,'memory')||!Object.hasOwn(data,'chat'))throw Error();
      current=data;
    }catch{broken=true}
  }
  async function commit(key,value){
    if(broken)throw Error('Damaged workspace. Clear it before saving.');
    const next={...current,[key]:value};
    await host.save(next);
    current=next;
  }
  return {
    initial:broken?'null':current.memory===null?undefined:JSON.stringify(current.memory),
    get chat(){return current.chat},
    get broken(){return broken},
    check:host.check,
    save:value=>commit('memory',value),
    saveChat:text=>commit('chat',text),
    async clear(){
      await host.clear();
      current={schema,memory:null,chat:null};
      broken=false;
    }
  };
}
