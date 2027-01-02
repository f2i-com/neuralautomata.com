"""Year-granularity event history. Reconstruct a cellular state for one cutoff."""
from lnca.cells import Grid
from lnca.runtime import exact

def ordinal(year):
    if year is None:return 10000
    if type(year) is not int or not 1000<=year<=9999:
        raise ValueError('Expected a four-digit effective year or None for current.')
    return year

def snapshot(events,year=None,grid=True):
    """Replay eligible events chronologically. List order breaks ties within a year."""
    cutoff=ordinal(year)
    rows=sorted((ordinal(e[0]),i,e[1:]) for i,e in enumerate(events))
    ops=[event for date,_,event in rows if date<=cutoff]
    if not grid:return exact(ops)
    g=Grid()
    for op,s,p,f,v in ops:
        if op=='WRITE':g.write(s,p,f,v)
        elif op=='RETRACT':g.retract(s,p,f)
        else:raise ValueError('Unknown event.')
    return g

class Timeline:
    def __init__(self):
        self.events=[]
        self.current=Grid()

    def append(self,year,action):
        # Validate before committing. This also handles events arriving out of order.
        if action[0] not in ('WRITE','RETRACT'):raise ValueError('Invalid report.')
        row=(year,*action)
        current=snapshot(self.events+[row])
        self.events.append(row)
        self.current=current

    def at(self,year):
        return self.current if year is None else snapshot(self.events,year)
