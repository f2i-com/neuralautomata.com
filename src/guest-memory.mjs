import '../engine/weights.js';
import '../engine/inference.js';

const $=id=>document.getElementById(id);
const put=(id,text)=>{$(id).textContent=text};

// The guest mirrors canvas commands. Only repaint matrices changed by a write.
function heatmap(canvas,data){
  const ctx=canvas.getContext('2d');
  const w=canvas.width/16,peak=Math.max(.001,...data.map(Math.abs));
  ctx.clearRect(0,0,canvas.width,canvas.height);
  data.forEach((v,i)=>{
    const t=Math.pow(Math.abs(v)/peak,.68);
    const end=v<0?[20,30,63]:[30,95,255];
    ctx.fillStyle='rgb('+end.map((c,j)=>Math.round([229,235,248][j]*(1-t)+c*t)).join(',')+')';
    ctx.fillRect(i%16*w,Math.floor(i/16)*w,w-2,w-2);
  });
}

export function mount(){
  const m=globalThis.NAEngine.memory();
  const keySelect=$('key'),relay=$('relay');
  const selected=()=>m.records[Number(keySelect.value)];
  const bits=Array.from({length:8},(_,i)=>$('bit'+i));
  const draft=[];
  function setBit(i,value){
    draft[i]=value;
    bits[i].textContent=value;
    bits[i].setAttribute('aria-pressed',String(value==='1'));
  }
  function restoreInput(){
    Array.from(selected().bits).forEach((value,i)=>setBit(i,value));
  }
  function render(repaint){
    const {key,cell,bits:stored}=selected(),origin=(cell+4)%8;
    const q=m.query(key,origin,relay.checked);
    let matches=0;
    for(let i=0;i<8;i++){
      if(repaint==='all'||repaint===i)heatmap($('matrix'+i),m.matrix[i]);
      $('cell'+i).className=i===cell?'matrix writer':'matrix';
      put('caption'+i,i===cell?'Writer':i===origin?'Query':'');
      const same=stored[i]===q.answer[i];
      if(same)matches++;
      const digit=$('digit'+i);
      digit.className=same?'':'miss';
      digit.textContent=q.answer[i];
    }
    put('target',stored);
    put('match',matches===8?'Exact match':matches+' of 8 bits match');
    $('match').className=matches===8?'':'miss';
    const cleared=m.matrix[cell].every(v=>v===0);
    const cause=!relay.checked?'The request stayed in cell '+origin+' and missed the writer in cell '+cell+'.'
      :cleared?'Cell '+cell+' is empty. Write the number again to restore it.'
      :matches===8?'All eight digits came back. Try erasing cell '+cell+' or turning the relay off.'
      :'The request visited every cell. The highlighted digits differ from the stored value.';
    put('memory-result','You stored '+parseInt(stored,2)+'. The model recalled '+parseInt(q.answer,2)+'. '+cause);
    put('path',relay.checked?'Query path   '+[origin,...q.path].join(' → '):'Relay off. The query stays at cell '+origin+' for all eight reads.');
  }
  function operation(task){
    return ()=>{
      try{
        $('lab-error').hidden=true;
        const repaint=task();
        render(repaint);
      }catch(error){
        put('lab-error','Could not run the model. '+error.message);
        $('lab-error').hidden=false;
        console.error(error);
      }
    };
  }
  bits.forEach((button,i)=>button.onclick=()=>{
    setBit(i,draft[i]==='0'?'1':'0');
    put('mstatus','Select Write byte to store this value.');
  });
  keySelect.onchange=operation(()=>{restoreInput();put('mstatus','')});
  relay.onchange=operation(()=>put('mstatus',''));
  $('write').onclick=operation(()=>{
    const {key,cell}=selected();
    m.write(key,draft.join(''));
    put('mstatus','Stored a byte in cell '+cell+'.');
    return cell;
  });
  $('erase').onclick=operation(()=>{
    const {cell}=selected();
    m.erase(cell);
    put('mstatus','Cleared cell '+cell+'. Write a byte to restore it.');
    return cell;
  });
  $('memory-reset').onclick=operation(()=>{
    m.reset();
    keySelect.value='0';
    relay.checked=true;
    restoreInput();
    put('mstatus','Original records restored.');
    return 'all';
  });
  operation(()=>{restoreInput();return 'all'})();
}
