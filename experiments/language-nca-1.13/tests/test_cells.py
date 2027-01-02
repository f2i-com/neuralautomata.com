"""The grid controls never receive a language transcript or an answer key."""
import json
import subprocess
import unittest
from pathlib import Path
import numpy as np
from lnca.cells import Grid, SETTINGS
from lnca.tokens import PERSON, SOURCE, FIELDS, GROUPS

ROOT = Path(__file__).resolve().parents[1]


class TestCellReader(unittest.TestCase):
    def test_source_addressing(self):
        g = Grid()
        self.assertEqual(g.read('P2','city'), 'Unknown')
        g.write('S0','P2','city','Perth')
        g.write('S1','P2','city','Darwin')
        self.assertEqual(g.read('P2','city'), 'Conflict')
        self.assertEqual(g.read('P2','city','S1'), 'Darwin')
        g.retract('S1','P2','city')
        self.assertEqual(g.read('P2','city'), 'Perth')
        g.write('S0','P2','city','Hobart')
        self.assertEqual(g.read('P2','city'), 'Hobart')
        g.retract('S0','P2','city')
        self.assertEqual(g.read('P2','city'), 'Unknown')

    def test_causality(self):
        for t in (1,4,6,7,14):
            g = Grid(t)
            g.write('S0','P7','city','Sydney')
            self.assertEqual(g.updates,16*t)
            for tick,frame in enumerate(g.frames):
                for k,v in enumerate(frame):
                    self.assertEqual(v>0, tick>=k//4+k%4)
                    self.assertEqual(g.pulses[tick][k]>0, tick==k//4+k%4)
            self.assertEqual(g.read('P7','city'),'Sydney' if t>=7 else 'Unknown')

    def test_structural_no_bypass(self):
        g = Grid()
        g.write('S0','P1','city','Perth')
        y = g.planes['S0','P1','city']
        y[:15] = 0
        self.assertEqual(g.read('P1','city'),'Perth')
        y[15] = 0
        self.assertEqual(g.read('P1','city'),'Unknown')
        y[15,2] = 1
        self.assertEqual(g.read('P1','city'),'Hobart')

    def test_untouched_slots(self):
        g = Grid()
        for s in SOURCE:
            for i,p in enumerate(PERSON):
                for f in FIELDS:
                    g.write(s,p,f,GROUPS[f][i % len(GROUPS[f])])
        self.assertEqual(g.nbytes,239616)
        for i,p in enumerate(PERSON):
            for f in FIELDS:
                self.assertEqual(g.read(p,f),GROUPS[f][i % len(GROUPS[f])])
        original = g.planes['S0','P2','city'].copy()
        for _ in range(16):
            g.retract('S1','P3','job')
        np.testing.assert_array_equal(g.planes['S0','P2','city'],original)

    def test_copy_queries_and_paths(self):
        g = Grid()
        for i in range(5):
            g.write('S0','P'+str(i),'trusts','P'+str(i+1))
        g.write('S2','P5','job','artist')
        branch = g.copy()
        branch.retract('S0','P2','trusts')
        fields = ['trusts']*5+['job']
        path = g.trace('P0',fields)
        self.assertEqual([x['value'] for x in path],['P1','P2','P3','P4','P5','artist'])
        self.assertEqual(path[-1]['sources'],['S2'])
        self.assertEqual(g.updates,6*7*16)
        short = branch.trace('P0',fields)
        self.assertEqual(len(short),3)
        self.assertEqual(short[-1]['value'],'Unknown')
        branch.write('S1','P0','trusts','P3')
        self.assertEqual(branch.trace('P0',fields)[0]['value'],'Conflict')
        self.assertEqual(len(branch.trace('P0',fields)),1)

    def test_damage(self):
        for block,expected in [([0],'Unknown'), ([15],'Unknown'), ([6],'Perth'),
                               ([3,6,9,12],'Unknown'), ([1,4],'Unknown')]:
            g = Grid()
            g.blocked = block
            g.write('S0','P0','city','Perth')
            self.assertEqual(g.read('P0','city'),expected)

    def test_invalid(self):
        self.assertRaises(ValueError,Grid,0)
        self.assertRaises(ValueError,Grid,7,'other')
        g = Grid()
        for args in [('S8','P0','job','artist'),('S0','P0','city','P2'),
                     ('S1','P15','city','Perth'),('S1','P0','script','P1')]:
            self.assertRaises(ValueError,g.write,*args)
        self.assertRaises(ValueError,g.trace,'P0',['city','trusts'])
        self.assertRaises(ValueError,g.trace,'P0',['trusts']*7)
        self.assertEqual(g.nbytes,0)

    def test_training_parameters(self):
        js = (ROOT/'viewer/cells.js').read_text(encoding='utf8')
        params = json.loads(js.split('const params = ',1)[1].split(';',1)[0])
        self.assertEqual(SETTINGS['learned'],params['learned'])
        self.assertEqual(SETTINGS['initial'],params['initial'])

    def test_browser_parity(self):
        script = """
        global.window=global;
        require('./viewer/cells.js');
        const rows=[];
        for(const rule of ['learned','fixed','untrained'])for(const n of [1,4,7,14]){
          const g=new CellGrid(n,rule);
          g.write('S1','P0','trusts','P2');
          for(const [s,v,gain] of [['S0','Perth',1],['S0','Hobart',.9],['S2','Darwin',1],
                                   ['S2',null,1],['S0','Sydney',.17],['S0',null,1]]){
            if(v)g.write(s,'P2','city',v,gain);
            else g.retract(s,'P2','city');
            rows.push([g.frames,g.pulses,g.copy().trace('P0',['trusts','city'])]);
          }
        }
        console.log(JSON.stringify(rows));
        """
        rows = iter(json.loads(subprocess.check_output(['node','-e',script],cwd=ROOT)))
        for rule in ['learned','fixed','untrained']:
            for n in [1,4,7,14]:
                g=Grid(n,rule)
                g.write('S1','P0','trusts','P2')
                for s,v,gain in [('S0','Perth',1),('S0','Hobart',.9),('S2','Darwin',1),
                                 ('S2',None,1),('S0','Sydney',.17),('S0',None,1)]:
                    if v:g.write(s,'P2','city',v,gain)
                    else:g.retract(s,'P2','city')
                    frames,pulses,path=next(rows)
                    self.assertEqual(path,g.trace('P0',['trusts','city']))
                    np.testing.assert_allclose(frames,g.frames,atol=1e-6,rtol=0)
                    np.testing.assert_allclose(pulses,g.pulses,atol=1e-6,rtol=0)
        self.assertIsNone(next(rows,None))

if __name__=='__main__': unittest.main()
