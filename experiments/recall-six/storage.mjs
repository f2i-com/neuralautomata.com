// SoftN acknowledges IndexedDB commits after its host keeps the writes.
// A read back from guest localStorage alone would not confirm that.
export async function openStore(){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('com.neuralautomata.recall-six.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('memory');
    req.onerror=req.onblocked=()=>reject(Error('Local storage unavailable.'));
    req.onsuccess=()=>resolve(req.result);
  });
  db.onversionchange=()=>db.close();
  let saved;
  function access(next,initial=false){
    const write=next!==undefined;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('memory',write?'readwrite':'readonly');
      const store=tx.objectStore('memory'),request=store.get('approved');
      let conflict=false;
      request.onsuccess=()=>{
        if(!initial&&request.result!==saved){conflict=true;tx.abort();return}
        if(write){
          if(next===null)store.delete('approved');
          else store.put(next,'approved');
        }
      };
      tx.onabort=tx.onerror=()=>reject(Error(conflict?
        'Another session changed memory. Reload before continuing.':
        'Storage failed. Free space or reopen the player and try again. No changes applied.'));
      tx.oncomplete=()=>{
        saved=write?next??undefined:request.result;
        resolve(saved);
      };
    });
  }
  return {
    initial:await access(undefined,true),
    check:()=>access(),
    save:obj=>access(JSON.stringify(obj)),
    clear:()=>access(null)
  };
}
