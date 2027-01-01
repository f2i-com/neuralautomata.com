"""Frozen names, diacritics, counterfactual swaps and two missing-link controls."""
from pathlib import Path
import hashlib,sys,json
names='Élodie Bogdan Sørenna Franziska Yūko Björne Nícolas Özge Mădălin Deepika Lukáš Frédérique Małgosia Amélina Jérôme Mónica'.split()
places='Zürich Tübingen Bogotá Düsseldorf Wrocław Reykjavík Valparaíso Malmö Córdoba Göteborg Montréal Liège Pécs Poznań Rīga Gdańsk'.split()
plain='Gregory Priscilla Astrid Imogen Hugh Anastasia Alistair Douglas Mahmoud Marcella Idris Isabelle Leonardo Athena Victor Nathaniel'.split()
towns='Oxford Hamilton Nottingham Bordeaux Manchester Barcelona Singapore Dundee Newcastle Helsinki Brussels Cambridge Edinburgh Coventry Milan Baltimore'.split()
anchors='Renee Warren Bonnie Violet Silas Esther Georgia Irene'.split()
def challenges():
    for i in range(32):
        first=anchors[i%8]
        for kind in ('accent','plain','missingCity','missingFriend'):
            accented=kind=='accent' or ('missing' in kind and i%2)
            for side in range(2):
                j=(i+side*5)%16
                b=(names if accented else plain)[j]
                c=(places if accented else towns)[(i*3+side*5)%16]
                city=i>=16
                middle=plain[(j+3)%16]
                h=[first+' lives in Brighton.']
                if city:h.append(first+' is friends with '+middle+'.')
                h.append((middle if city else first)+' is friends with '+b+'.')
                h.append('I started walking to work last Thursday.')
                if kind not in ('missingCity','missingFriend'):h.append(b+' lives in '+c+'.')
                else:h.append('My neighbour is visiting '+c+'.')
                h.append('That afternoon it rained for hours and I took the bus instead.')
                length=(2 if city else 1)+(kind=='missingFriend')
                q='Where does '+first+"'s friend"*length+' live?'
                expected=b+' lives in '+c+'.' if kind in ('plain','accent') else ('Where does '+b+' live?' if kind=='missingCity' else 'Who is '+b+'’s friend?')
                yield dict(group=kind+'-'+str(i),family=kind,side=side,history=[(t,'Okay.') for t in h],
                           question=q,expected=expected,person=b,city=c)
if __name__=='__main__':
    root=Path(sys.argv[1]);root.mkdir(exist_ok=True,parents=True)
    rows=list(challenges())
    assert len(rows)==256 and len({(str(t['history']),t['question']) for t in rows})==256
    dest=root/'challenge.jsonl'
    text=''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows).encode()
    if dest.exists():assert text==dest.read_bytes()
    else:dest.write_bytes(text)
    print(len(rows),hashlib.sha256(text).hexdigest())
