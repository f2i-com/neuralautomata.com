"""Transfer both language heads. Raw and masked support see identical rows."""
import argparse
import torch
from roles15 import prepare,fit,load_head,Lexicon
from gate16 import prepare as blocks,fit as tune
from wording16 import role_stream

def train(seed,device):
    steps=700
    data,counts=prepare(Lexicon(),seed,steps*96,device,role_stream)
    fit(seed,'context16',load_head('context-11').state_dict(),data,counts,device,steps)
    del data
    data=blocks(seed,96*steps,device)
    for mode in ('masked','raw'):
        tune(seed,mode,data,device)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device)
