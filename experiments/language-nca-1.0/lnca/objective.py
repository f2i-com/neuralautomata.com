"""Paired external-evidence control. Only the label on the supplied response changes."""
from . import train
from .tokens import I
def run_control(options):
    predict=options['variant']=='predict-value'
    make=train.batch
    def replace(c,phase,step,seed,budget,stream,docs):
        rows,repeated=make(c,phase,step,seed,budget,stream,docs)
        if phase>=3:
            for x,y in rows:
                # Prompt REPLY P FIELD RETURNED_VALUE ACT. At FIELD, target the supplied value only in the unmasked arm.
                if len(x)>=5 and x[0]==I['REPLY'] and x[4]==I['ACT']:
                    y[2]=x[3] if predict else -100
        return rows,repeated
    train.batch=replace
    try:return train.run(**options)
    finally:train.batch=make
