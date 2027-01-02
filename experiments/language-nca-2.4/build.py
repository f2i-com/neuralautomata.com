"""Assemble the main 2.4 reader with bounded periods and the original frozen model weights."""
from pathlib import Path
import pack,hashlib
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'Language NCA 2.4.html'
def assemble():
    source=pack.inline
    def inline(name):
        if name in ['attribution.js','events.js']:
            return (ROOT/'reader'/name).read_text('utf8')
        s=source(name)
        if name=='app.js':
            marker="  {name:'Two moves in reverse order'"
            assert marker in s
            s=s.replace(marker,"""  {name:'Who helped Vera?',text:'Vera was helped by Noor and Otis. Bea said Theo helped Vera.',
   welcome:'Compare the two helpers with the person mentioned in the report.',
   asks:['Who helped Vera?','Who said Theo helped Vera?','Who did Bea say helped Vera?']},
  {name:'A bounded residence',text:'Vera lived in Perth from 2018 to 2023. Vera now lives in Sydney.',
   welcome:'Compare 2019 and 2024 with the present. Remove the second sentence to test missing evidence.',
   asks:['Where did Vera live in 2019?','Where did Vera live in 2024?','Where does Vera live now?']},
"""+marker)
        if name=='index.html':
            s=s.replace('<title>Language NCA 2.4','<title>Language NCA 2.4 · Shared actions and dates')
        return s
    try:
        pack.inline=inline
        return pack.assemble()
    finally:pack.inline=source
if __name__=='__main__':
    data=assemble();OUT.write_bytes(data)
    print(OUT.name,len(data),hashlib.sha256(data).hexdigest())
