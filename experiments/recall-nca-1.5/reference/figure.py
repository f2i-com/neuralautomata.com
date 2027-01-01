"""Generate the measured donor-hit time courses as a portable SVG."""
from frozen import ROOT,np

parts=['''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 355" role="img" aria-labelledby="title desc">
<title id="title">One source cell against the other fifteen</title>
<desc id="desc">For both seed-one networks, a source-only edit changes no immediate answers and eventually all 192. The inverse edit loses every initial donor hit.</desc>
<rect width="920" height="355" rx="12" fill="white"/>
<g fill="#0b1d36" font-family="Arial,sans-serif" font-size="14">
<text x="36" y="31" font-size="20" font-weight="bold">Which edit lasts?</text>
<text x="36" y="54" fill="#495d74">Donor answers among 192 paired tests, full strength</text>
<path d="M501 37h31" stroke="#194de3" stroke-width="4"/>
<text x="540" y="42">Source only</text>
<path d="M667 37h31" stroke="#a54812" stroke-dasharray="7 4" stroke-width="4"/>
<text x="707" y="42">Other 15 cells</text>''']
for start,tag,title in [(70,"primary","Standard"),(515,"retention","Reset-trained")]:
    parts.append(f'<text x="{start}" y="93" font-weight="bold">{title}</text>')
    width=350
    for n in (0,48,96,144,192):
        y=280-n*170/192
        parts.append(f'<path d="M{start} {y}h{width}" stroke="#d7dfed"/>' +
                     f'<text x="{start-8}" y="{y+4}" text-anchor="end">{n}</text>')
    for t in (0,8,16,24,32,40):
        x=start+t*width/40
        parts.append(f'<text x="{x}" y="302" text-anchor="middle">{t}</text>')
    with np.load(ROOT/f"{tag}.npz") as data:
        for kind,col,dash in [("source","#194de3","none"),("except_source","#a54812","7 4")]:
            correct=(data[kind+"_predictions"][-1,:41]==data["truth"][None,:,1]).sum((1,2))
            points=" ".join(f"{start+i*width/40:.2f},{280-y*170/192:.2f}" for i,y in enumerate(correct))
            parts.append(f'<polyline points="{points}" fill="none" stroke="{col}" stroke-width="3.5" stroke-dasharray="{dash}"/>')
parts.append('<text x="460" y="336" text-anchor="middle">Quiet ticks after editing, before the nine-tick query</text></g></svg>')
(ROOT/"switch.svg").write_text("\n".join(parts)+"\n",encoding="utf8")
