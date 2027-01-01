// Lay out clause reports as a small directed forest. When two edges point to
// the same person, or the graph cycles, use separate rows to avoid false links.
(()=>{
"use strict";
const norm=s=>s.normalize("NFC").replace(/’/g,"'").toLowerCase();
const svgNS="http://www.w3.org/2000/svg";
function node(tag,cls,text){
  const n=document.createElement(tag);
  n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}
function forest(edges){
  const names=new Map();
  function entity(k,label,person){
    if(!names.has(k))names.set(k,{label,person,children:[]});
    return names.get(k);
  }
  const hasParent=new Set();
  for(const edge of edges){
    const {person,value}=edge.line;
    const source=entity(norm(person),person,true);
    const destination=entity(edge.social?norm(value):"#"+edge.index,value,edge.social);
    if(hasParent.has(destination))return null;
    hasParent.add(destination);
    source.children.push({edge,destination});
  }
  let count=0,depth=0;
  const roots=[...names.values()].filter(n=>!hasParent.has(n));
  function visit(n,d){
    count++;depth=Math.max(depth,d);
    return d<=2&&n.children.every(c=>visit(c.destination,d+1));
  }
  if(!roots.every(n=>visit(n,0))||count!==names.size)return null;
  return {roots,depth};
}
function separate(edges){
  return {depth:1,roots:edges.map(edge=>({
    label:edge.line.person,person:true,children:[{edge,destination:{label:edge.line.value,person:edge.social,children:[]}}]
  }))};
}
function makeFlow(container,select){
  let state=[],current=-1,empty="",tree=null,lastWidth=-1;
  function layout(force=false){
    const width=container.clientWidth;
    if(!width||(!force&&width===lastWidth))return;
    lastWidth=width;
    container.replaceChildren();
    if(!state.length){
      container.append(node("p","noLinks",empty));
      return;
    }
    const graph=tree&&(tree.depth===1||width>=506)?tree:separate(state);
    const area=node("div","flow depth"+graph.depth);
    const svg=document.createElementNS(svgNS,"svg");
    svg.setAttribute("aria-hidden","true");area.append(svg);
    let row=1;
    const arcs=[];
    function lay(name,depth,edgeIn){
      const start=row;
      const n=node("span","entity "+(name.person?"person":"literal"),name.label);
      if(edgeIn){
        n.classList.add("target");
        if(edgeIn.index===current)n.classList.add("active");
        n.onclick=()=>select(edgeIn.index);
        n.title=edgeIn.question;
      }
      if(name.children.some(c=>c.edge.index===current))n.classList.add("active");
      n.style.gridColumn=String(2*depth+1);area.append(n);
      for(const {edge,destination} of name.children){
        const startChild=row;
        const active=edge.index===current;
        const button=node("button","edge");
        button.dataset.index=edge.index;
        button.type="button";button.title=edge.question;
        button.setAttribute("aria-label","Clause "+(edge.index+1)+". "+edge.question);
        button.setAttribute("aria-pressed",String(active));
        button.onclick=()=>select(edge.index);
        button.append(node("b","number",edge.index+1),node("span","label",edge.verb));
        button.style.gridColumn=String(2*depth+2);
        area.append(button);
        const target=lay(destination,depth+1,edge);
        button.style.gridRow=startChild+" / "+row;
        arcs.push({n,target,active});
      }
      if(!name.children.length)row++;
      n.style.gridRow=start+" / "+row;
      return n;
    }
    for(const root of graph.roots)lay(root,0);
    container.append(area);
    const bounds=area.getBoundingClientRect();
    for(const {n,target,active} of arcs.sort((a,b)=>a.active-b.active)){
      const a=n.getBoundingClientRect(),b=target.getBoundingClientRect();
      const x=a.right-bounds.left,y=a.top+a.height/2-bounds.top;
      const end=b.left-bounds.left-3,h=b.top+b.height/2-bounds.top;
      const corner=Math.min((end-x)*.18,22);
      const path=document.createElementNS(svgNS,"path");
      path.setAttribute("d","M"+x+" "+y+" C"+(x+corner)+" "+y+" "+x+" "+h+" "+(x+corner+3)+" "+h+
        " H"+end+" m-5 -4 5 4 -5 4");
      path.setAttribute("class",active?"active":"");svg.append(path);
    }
  }
  new ResizeObserver(()=>layout()).observe(container);
  document.fonts.ready.then(()=>layout(true));
  return (edges,choice,message)=>{
    state=edges;current=choice;empty=message;tree=forest(state);
    layout(true);
  };
}
window.makeFlow=makeFlow;
})();
