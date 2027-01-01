"""A bounded associative matrix in each of sixteen cells. No stored key list."""
import random
import numpy as np

from lnca.cells import NORTH, WEST, SETTINGS
from lnca.tokens import PERSON, SOURCE, FIELDS, GROUPS


def address(seed, width, source, person, field):
    """Fixed bipolar features regenerated from an address, independent of writes."""
    index = (SOURCE.index(source)*len(PERSON)+PERSON.index(person))*len(FIELDS)+FIELDS.index(field)
    bits = random.Random(512*seed + index).getrandbits(width)
    packed = bits.to_bytes((width+7)//8, 'little')
    return np.unpackbits(np.frombuffer(packed, dtype=np.uint8), bitorder='little')[:width]


class Shared:
    def __init__(self, width, seed, ticks=7):
        if width < 1 or not 1 <= ticks <= 7:
            raise ValueError('Positive width and one to seven ticks required')
        self.width = width
        self.seed = seed
        self.scale = np.float32(1/np.sqrt(width))
        self.ticks = ticks
        self.blocked = []
        self.state = np.zeros((16,width,13), np.float32)
        self.params = np.array(SETTINGS['learned'], dtype=np.float32)

    @property
    def nbytes(self):
        return self.state.nbytes

    def code(self, source, person, field):
        return address(self.seed, self.width, source, person, field)

    def key(self, source, person, field):
        return (self.code(source,person,field).astype(np.float32)*2-1)*self.scale

    def _apply(self, source, person, field, channel, gain):
        if not 0 <= gain <= 1:
            raise ValueError('Bad gain')
        w = self.width
        signal = np.zeros((17, 2*w + 13), np.float32)
        incoming = np.zeros_like(signal[:16])
        # One of two rails carries each address bit. Only cell 0 sees this input.
        bits = self.code(source,person,field)
        incoming[0,:w] = bits*gain
        incoming[0,w:2*w] = (1-bits)*gain
        incoming[0,2*w+channel] = gain
        a,b,c,d = self.params
        for tick in range(self.ticks):
            if tick:
                np.maximum(signal[NORTH],signal[WEST],out=incoming)
            signal[:16] = np.tanh(np.maximum(a*incoming-abs(b),0))
            if self.blocked:
                signal[self.blocked] = 0
                self.state[self.blocked] = 0
            gate = np.tanh(np.maximum(c*signal[:16].max(1)-abs(d),0))
            # Skip exact zero gates. Each update uses only this cell's own
            # matrix and its arrived pulse, including the locally decoded key.
            active = np.flatnonzero(gate)
            if not len(active):
                continue
            pulse = signal[active]
            k = np.sign(pulse[:,:w]-pulse[:,w:2*w])*self.scale
            local = self.state[active]
            old = np.einsum('bi,bij->bj',k,local)
            delta = gate[active,None]*(pulse[:,2*w:] - old)
            self.state[active] = local + k[:,:,None]*delta[:,None,:]

    def write(self, source, person, field, value, gain=1.):
        self._apply(source,person,field,GROUPS[field].index(value)+1,gain)

    def retract(self, source, person, field, gain=1.):
        self._apply(source,person,field,0,gain)

    def _read(self, person, field, source=None):
        found = {}
        for src in SOURCE if source is None else (source,):
            row = self.key(src,person,field) @ self.state[15]
            channel = int(row.argmax())
            if 0 < channel <= len(GROUPS[field]) and row[channel] > .5:
                found[src] = GROUPS[field][channel-1]
        values = set(found.values())
        return ('Conflict' if len(values)>1 else next(iter(values),'Unknown')), list(found)

    def read(self, person, field, source=None):
        return self._read(person,field,source)[0]

    def trace(self, person, fields, source=None):
        if not 1 <= len(fields) <= 6 or any(f not in ('trusts','follows','helps') for f in fields[:-1]):
            raise ValueError('Invalid path')
        out = []
        for field in fields:
            value,sources = self._read(person,field,source)
            out.append(dict(person=person,field=field,value=value,sources=sources))
            if value in ('Unknown','Conflict'):
                break
            person = value
        return out
