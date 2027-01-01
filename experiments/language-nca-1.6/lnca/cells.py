"""A typed, source-isolated NCA. Only neighbourhood messages carry values to cell 15."""
import json
from pathlib import Path
import numpy as np
from .tokens import PERSON, SOURCE, FIELDS, GROUPS

SETTINGS = json.loads((Path(__file__).resolve().parents[1]/'weights/cells.json').read_text(encoding='utf8'))
ROUTES = ('learned', 'fixed', 'untrained')
NORTH = np.array([16 if i < 4 else i-4 for i in range(16)])
WEST = np.array([16 if i % 4 == 0 else i-1 for i in range(16)])


def _key(source, person, field):
    if source not in SOURCE or person not in PERSON or field not in FIELDS:
        raise ValueError('Invalid source, subject or relation')
    return source, person, field


class Grid:
    """Persistent state is sparse over address planes and dense inside each plane.

    Writes generate a new transient pulse in one plane. Reads sample only the
    southeast latch. Frames are diagnostics, never used by inference.
    """
    def __init__(self, ticks=7, rule='learned'):
        if type(ticks) != int or not 1 <= ticks <= 128 or rule not in ROUTES:
            raise ValueError('Unsupported tick count or rule')
        self.ticks = ticks
        self.rule = rule
        self.params = np.asarray(SETTINGS['initial' if rule=='untrained' else 'learned'], np.float32)
        self.planes = {}
        self.frames, self.pulses, self.blocked = [], [], []
        self.updates = 0

    def copy(self):
        g = Grid(self.ticks, self.rule)
        g.planes = {key:x.copy() for key,x in self.planes.items()}
        g.frames = [x.copy() for x in self.frames]
        g.pulses = [x.copy() for x in self.pulses]
        g.blocked = list(self.blocked)
        g.updates = self.updates
        return g

    @property
    def nbytes(self):
        return sum(x.nbytes for x in self.planes.values())

    def _apply(self, key, channel, gain):
        if not 0 <= gain <= 1 or any(type(i)!=int or not 0<=i<16 for i in self.blocked):
            raise ValueError('Bad signal or mask')
        live = self.planes.get(key)
        if live is None:
            live = self.planes[key] = np.zeros((16,13), np.float32)
        a,b,c,d = self.params
        self.frames, self.pulses = [], []
        # Index 16 is a permanently zero boundary, not a trainable cell.
        pulse = np.zeros((17,13), np.float32)
        incoming = np.zeros_like(live)
        incoming[0,channel] = gain
        for tick in range(self.ticks):
            if tick:
                np.maximum(pulse[NORTH], pulse[WEST], out=incoming)
            if self.rule=='fixed':
                pulse[:16] = np.where(incoming>.5, incoming, 0)
                gate = (pulse[:16].max(1,keepdims=True)>.5).astype(np.float32)
            else:
                pulse[:16] = np.tanh(np.maximum(a*incoming-abs(b),0))
                gate = np.tanh(np.maximum(c*pulse[:16].max(1,keepdims=True)-abs(d),0))
            live += gate * (pulse[:16]-live)
            if self.blocked:
                pulse[self.blocked] = 0
                live[self.blocked] = 0
            self.pulses.append(pulse[:16].max(1).tolist())
            self.frames.append(live.max(1).tolist())
        self.updates += 16*self.ticks

    def write(self, source, person, field, value, gain=1.0):
        key = _key(source, person, field)
        if value not in GROUPS[field]:
            raise ValueError('Value outside field vocabulary')
        self._apply(key, GROUPS[field].index(value)+1, gain)

    def retract(self, source, person, field, gain=1.0):
        self._apply(_key(source,person,field), 0, gain)

    def _read(self, person, field, source=None):
        found = {}
        for src in SOURCE if source is None else (source,):
            x = self.planes.get(_key(src,person,field))
            if x is None:
                continue
            row = x[15]
            index = int(row.argmax())
            if index and row[index]>.5:
                found[src] = GROUPS[field][index-1]
        choices = set(found.values())
        value = 'Conflict' if len(choices)>1 else next(iter(choices),'Unknown')
        return value,list(found)

    def read(self, person, field, source=None):
        return self._read(person,field,source)[0]

    def trace(self, person, fields, source=None):
        if not 1 <= len(fields) <= 6 or any(f not in ('trusts','follows','helps') for f in fields[:-1]):
            raise ValueError('Invalid bounded path')
        result = []
        for field in fields:
            value,sources = self._read(person,field,source)
            result.append(dict(person=person, field=field, value=value, sources=sources))
            if value in ('Unknown','Conflict'):
                break
            person = value
        return result
