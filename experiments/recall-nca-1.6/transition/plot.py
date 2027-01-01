"""Create a static chart of the measured tick series for the portable study."""
from frozen import ROOT,csv
with (ROOT/'timeline.csv').open() as f:raw=list(csv.DictReader(f))
rows=[r for r in raw if r['seed']=='1']
c=['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="534" viewBox="0 0 960 534">',
   '<title>One shared change looks like conflict</title>',
   '<desc>After the input is edited, the reader moves from Maya to Bill. At a 21 tick wait, all five frozen readers say Conflict even though both banks agree. The new head flags change without labelling it disagreement.</desc>',
   '<rect width="960" height="534" fill="#fff"/>',
   '<g font-family="system-ui, sans-serif" fill="#19263d" font-size="14">']
def txt(x,y,label,more=''):c.append(f'<text x="{x}" y="{y}" {more}>{label}</text>')
def line(x1,y1,x2,y2,color='#e0e7f0',width=1,style=''):
    c.append(f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{color}" stroke-width="{width}" {style}/>')
txt(38,39,'The two sources agree throughout', 'font-size="23" font-weight="bold"')
txt(38,65,'Both source banks change at the input. Every probe adds seven ticks to the wait.')
x=lambda t:88+12.98*t
y=lambda p:310-185*p
for k in [0,.25,.5,.75,1]:
    line(88,y(k),x(64),y(k));txt(76,y(k)+5,str(int(100*k))+'%','text-anchor="end"')
for k in [0,8,16,21,32,40,48,56,64]:
    txt(x(k),331,str(k),'text-anchor="middle"')
for key,start,label,color in [('p_old_conflict',89,'Frozen Conflict · seed 1','#ad5005'),
                              ('p_new_unsettled',346,'Unsettled · seed 1','#145cde'),
                              ('p_new_conflict',589,'New Conflict · seed 1','#04806c')]:
    line(start,99,start+20,99,color,3)
    txt(start+28,104,label)
    points=' '.join(f'{x(i):.2f},{y(float(r[key])):.2f}' for i,r in enumerate(rows))
    c.append(f'<polyline points="{points}" stroke="{color}" fill="none" stroke-width="3.5" stroke-linejoin="round"/>')
line(x(21),119,x(21),314,'#334155',1,'stroke-dasharray="4 4"')
txt(x(21)+8,166,'77.66%','font-weight="bold" fill="#994300"')
txt(38,368,'Waits where Conflict wins on the frozen reader', 'font-size="16" font-weight="bold"')
for i in range(1,6):
    # Use the actual top answer for low-probability boundaries.
    with (ROOT/'windows.csv').open() as f:window=next(z for z in csv.DictReader(f) if int(z['seed'])==i and z['mask']=='input')
    a,b=int(window['first']),int(window['last'])
    v=369+i*22
    txt(76,v+4,'Seed '+str(i),'text-anchor="end" font-size="13"')
    line(88,v,x(64),v)
    line(x(a)-5,v,x(b)+5,v,'#bc5d17',10)
    txt(x(b)+14,v+5,f'{a}–{b}')
line(x(21),380,x(21),488,'#334155',1,'stroke-dasharray="3 3"')
txt(460,517,'Quiet ticks before the question','text-anchor="middle"')
c.append('</g></svg>')
(ROOT/'timeline.svg').write_bytes(('\n'.join(c)+'\n').encode())
