"""Interactive 1.9 chat with the supplementary detail check and explicit review."""
import argparse
from pathlib import Path
import torch
from chat import Session
from .detail import Detail
from .evaluate import filter_decision

class ReviewedWriter:
    def __init__(self,writer):
        self.writer=writer
        self.locator=Detail(writer.features)
        self.evidence=None
        self.detail=None

    def decode(self,text,reg,source='S0',year=None):
        d=self.writer.decode(text,reg,source,year)
        self.evidence,=self.locator.check([d],[reg])
        span=self.evidence['span']
        self.detail=text[slice(*span)] if span else None
        return filter_decision(d,self.evidence)

def confirm_write(proposal):
    print(proposal)
    return input('Apply this change to XDB? [y/N] ').strip().casefold() in ('y','yes')

class ReviewedSession(Session):
    """The callback is mandatory. Only approved decisions with consent reach the ledger."""
    def __init__(self,names=None,sources=None,xdb=None,confirm=confirm_write):
        if not callable(confirm):raise ValueError('Supply a review callback.')
        def review(proposal):
            if self.writer.detail:
                proposal='Check the uncertain detail “'+self.writer.detail+'”. Is the main report definite?\n'+proposal
            return confirm(proposal)
        super().__init__(names,sources,xdb,review)
        self.writer=ReviewedWriter(self.writer)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--names',nargs='+')
    p.add_argument('--sources',nargs='+')
    p.add_argument('--xdb',type=Path,metavar='FILE')
    args=p.parse_args()
    torch.set_num_threads(2)
    try:session=ReviewedSession(args.names,args.sources,args.xdb)
    except (ValueError,RuntimeError,OSError) as e:p.error(str(e))
    print('Language NCA 1.9 · evidence review ·',*session.registry,'· sources',*session.sources)
    print('Review each proposal. /quit exits.','Saved chat.' if args.xdb else 'Temporary session. /reset clears memory.')
    while True:
        try:
            line=input('> ').strip()
            if line=='/quit':break
            if line=='/reset':session.reset()
            elif line:print(*session.send(line),sep='\n')
        except (ValueError,KeyError,RuntimeError,OSError) as e:print('Check input.',e)
        except (EOFError,KeyboardInterrupt):break

if __name__=='__main__':main()
