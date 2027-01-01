function p(e){try{let t=typeof navigator<"u"?navigator.serviceWorker?.controller:null;return t?!e.startsWith(new URL("./",t.scriptURL).href):!1}catch{return  false}}var a=6e4;function h(e,t={}){let o={...t,type:"module"},r;try{r=new URL(e,typeof location<"u"?location.href:void 0);}catch{return new Worker(e,o)}let n=r.href,i=r.protocol==="https:"||r.protocol==="http:";if(globalThis.origin==="null"&&i&&typeof URL.createObjectURL=="function"){let l=`
      const pending = [];
      const hold = event => pending.push(event.data);
      self.addEventListener('message', hold);
      import(${JSON.stringify(n)}).then(() => {
        self.removeEventListener('message', hold);
        for (const data of pending) self.dispatchEvent(new MessageEvent('message', { data }));
      }).catch(error => setTimeout(() => { throw error; }, 0));
    `,c=URL.createObjectURL(new Blob([l],{type:"text/javascript"}));try{return new Worker(c,{...t,type:"classic"})}finally{setTimeout(()=>URL.revokeObjectURL(c),a);}}if(!(i&&typeof globalThis.origin=="string"&&globalThis.origin!=="null"&&r.origin===globalThis.origin)||!p(n)||typeof URL.createObjectURL!="function")return new Worker(e,o);let s=URL.createObjectURL(new Blob([`import ${JSON.stringify(n)};`],{type:"text/javascript"}));try{return new Worker(s,o)}finally{setTimeout(()=>URL.revokeObjectURL(s),a);}}export{h as a};//# sourceMappingURL=chunk-TYMHCZV2.js.map
//# sourceMappingURL=chunk-TYMHCZV2.js.map