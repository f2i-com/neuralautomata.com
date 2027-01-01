/* Recall 1.7. Frozen 1.5 memory heads. Rebuild with python -m readers.verify. */
(function(root) {
"use strict";
const seeds = __WEIGHTS__;
const model = __DIAGNOSTIC__;
const modes = ["sum","max","scaled"];
const names = ["Maya","Bill","Unknown","Conflict"];
function detector(now, past, upstream) {
    const mass=now.map(x=>x.reduce((a,b)=>a+b,0));
    const active=Math.max(1,mass.filter(a=>a>0).length);
    const norm=now.map((x,i)=>x.map(a=>a/(mass[i]||1)));
    const ref=now[0].map((_,j)=>norm.reduce((a,x)=>a+x[j],0)/active);
    function layer(k,x) {
        return model[k+".weight"].map((w,i)=>w.reduce((a,v,j)=>a+v*x[j],model[k+".bias"][i]));
    }
    const z=now.map((row,i)=>{
        const distance=x=>Math.max(...row.map((v,j)=>Math.abs(v-x[i][j])));
        const diff=norm[i].reduce((a,v,j)=>a+Math.abs(v-ref[j]),0)/2;
        const x=[mass[i],Math.sqrt(mass[i]),Number(mass[i]>0),mass[i]?diff:0,
                 mass[i]?1-Math.max(...norm[i]):0,distance(past),distance(upstream)];
        return layer("encoder",x).map(Math.tanh);
    });
    const h=z[0].map((_,j)=>z.reduce((a,row)=>a+row[j],0)/z.length)
              .concat(z[0].map((_,j)=>Math.max(...z.map(row=>row[j]))));
    const e=layer("evidence",h);
    return {evidence:["Unknown","Confirmed","Conflict"][e.indexOf(Math.max(...e))],
            moving:layer("motion",h)[0]>0};
}
function score(x, seed=1, mode="sum", valid=null) {
    const m = seeds[seed];
    if (!m || !modes.includes(mode) || !x.length || !x[0].length ||
        (valid && valid.length !== x.length)) throw Error("Bad reader parameters");
    const u = Array(x[0].length).fill(0);
    let total=0, top=0;
    x.forEach((row,i) => {
        if (row.length !== u.length) throw Error("Inconsistent row width");
        let mass=0;
        row.forEach((v,j) => {
            if (!Number.isFinite(v) || v < 0) throw Error("Bad evidence");
            if (valid && !valid[i]) return;
            mass += v;
            u[j] = mode==="sum" ? u[j]+v : Math.max(u[j],v);
        });
        total+=mass;
        top=Math.max(top,mass);
    });
    const gain = top ? Math.max(1,Math.min(1,total)/top) : 1;
    const pooled=u.map(v=>Math.min(1,v*(mode==="scaled"?gain:1)));
    const sum=pooled.reduce((a,b)=>a+b,0);
    const h=m["status.0.bias"].map((b,i)=>Math.tanh(b+sum*m["status.0.weight"][i][0]));
    const logits=pooled.map(v=>v*m["candidate.weight"][0][0]+m["candidate.bias"][0]);
    m["status.2.weight"].forEach((w,i) => logits.push(w.reduce((a,v,j)=>a+v*h[j],m["status.2.bias"][i])));
    const mx=Math.max(...logits), exp=logits.map(v=>Math.exp(v-mx)), denom=exp.reduce((a,b)=>a+b,0);
    return {gain,pooled,logits,p:exp.map(v=>v/denom)};
}
function tick(grid) {
    return grid.map((cell,i) => {
        const north = grid[i>=4 ? i-4 : Math.max(i-1,0)];
        const west = grid[i%4 ? i-1 : Math.max(i-4,0)];
        return cell.map((row,s)=>row.map((v,j)=>.8*v+.1*(north[s][j]+west[s][j])));
    });
}
function run({seed=1, mode="shared", speakers=8, k=Math.min(7,speakers-1),
              cells, strength=1, clamp=false}={}) {
    const edit=mode==="shared"||mode==="clone", damage=mode==="partial"||mode==="full";
    if (!edit && !damage && !["withdraw","agreement","dissent"].includes(mode)) throw Error("Bad mode");
    if (!Number.isInteger(speakers)||speakers<1||speakers>8||!Number.isInteger(k)||k<0||k>speakers||
        !(strength>=0 && strength<=1)) throw Error("Bad experiment parameters");
    const mask=new Set(cells || (edit ? [0] : Array.from({length:15},(_,i)=>i+1)));
    if ([...mask].some(i=>!Number.isInteger(i)||i<0||i>15)) throw Error("Bad cell");
    // After the final report drains, all cells agree within each source row.
    const affected=(i,s)=>mask.has(i) && (edit||mode==="full"||(mode==="partial"&&s>=speakers-k));
    const initial=Array.from({length:16},(_,i)=>Array.from({length:8},(_,s)=>{
        const last=s>=speakers-k;
        if (s>=speakers || (mode==="withdraw" && last)) return [0,0];
        if (edit && affected(i,s)) return [1-strength,strength];
        const a = damage && affected(i,s) ? 1-strength : 1;
        return last && (damage || mode==="dissent") ? [0,a] : [a,0];
    }));
    let g=initial;
    function step() {
        g=tick(g);
        if (clamp) g.forEach((cell,i)=>cell.forEach((_,s)=>{if(affected(i,s))cell[s]=initial[i][s];}));
    }
    if (mode==="clone") {
        for(let t=0;t<28;t++)step();
        g=g.map(()=>g[15]);
        clamp=false;
    }
    const path=[g];
    for(let t=1;t<=71;t++){step();path.push(g);}
    return path.slice(0,65).map((pre,wait)=>{
        const tick=wait+7, cells=path[tick], rows=cells[15];
        const frame={wait,tick,pre,cells,rows,detector:detector(rows,path[tick-4][15],cells[0])};
        // Keep the full 28 candidate slots, including unoccupied ones, in the softmax.
        const x=rows.map(([a,b])=>{const r=Array(28).fill(0);r[12]=a;r[27]=b;return r;});
        for (const mode of modes) {
            const r=score(x,seed,mode), p=[r.p[12],r.p[27],r.p[28],r.p[29]];
            frame.gain=r.gain;
            frame[mode]={p,prob:Math.max(...p),answer:names[p.indexOf(Math.max(...p))],
                         pooled:[r.pooled[12],r.pooled[27]]};
        }
        return frame;
    });
}
root.RecallReaders={run,score,seeds,modes,detector};
})(globalThis);
