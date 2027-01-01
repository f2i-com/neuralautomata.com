"""Real statements and repeated queries must share a single grid."""
import unittest
import torch
from chat import DEMO,Session

class InteractiveTest(unittest.TestCase):
    def test_demo(self):
        torch.set_num_threads(2)
        session=Session()
        answers=[]
        for line in DEMO:
            rows=session.send(line)
            if line.endswith('?'):
                self.assertEqual(len(rows),7)
                answers.append(rows[-1])
        self.assertEqual(answers,['Vera lives in Perth.','Vera lives in Hobart.',
                                  'The sources disagree.','Vera lives in Hobart.'])
        self.assertRaises(ValueError,session.send,'Una: Vera lives in Sydney.')
        self.assertEqual(session.send('Where does Vera live?')[-1],answers[-1])
        self.assertEqual(session.send('Where does Dana live?')[-1],"I don't know.")
