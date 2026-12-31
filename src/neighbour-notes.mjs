import {table} from './followup-notes.mjs';
export const studies={
  snow:{
    body:`<h3>A tiny change at the centre</h3>
    <p>Both crystals grow for the same number of steps. Try <strong>Lace</strong> with two seeds and turn on <strong>Mark different cells</strong>. Gold shows ice that has no partner at the same position in the other picture. Press Replay to watch the differences spread.</p>
    <p>On this grid a cell has six neighbours. An empty cell freezes if the number of icy neighbours matches its rule. Once frozen, it stays frozen. Lace accepts one neighbour, Star accepts one or three, and Solid accepts one or two.</p>
    <h3>Why do the arms match?</h3>
    <p>Start with one seed and turn the board by one sixth of a circle. The starting picture and the rule both stay the same. Every step preserves that symmetry. Adding one seed next to the centre breaks the starting symmetry. The 60° score counts how many frozen cells still land on ice after that turn.</p>
    ${table(['Rule at step 40','One seed','Two seeds','Positions changed'],[['Lace','2,545','2,562','1,661'],['Star','3,097','3,138','997'],['Solid','4,921','5,002','81']])}
    <p>The table compares one seed with two <strong>under each rule</strong>. The live left panel always keeps Lace for comparison. For Lace the total changes by just 17 cells, hiding a difference at 1,661 positions.</p>
    <p>We trained a network with 43 adjustable numbers on the seven neighbour counts for each of the three rules. It learned all 21 freeze decisions. It never saw a crystal. This geometric growth model leaves out the physics of water vapour and temperature.</p>`,
    refs:[
      ['https://math.ucdavis.edu/~gravner/papers/hl.pdf','Digital snowflakes','Gravner and Griffeath examine growth from a seed under rules where one frozen neighbour is enough to freeze a cell.'],
      ['https://arxiv.org/abs/2110.14237','Learning graph cellular automata','Grattarola and colleagues study rules on connected cells. Here six neighbours feed a single count to the network.'],
      ['@/experiments/ink/index.html','Living ink','Try a rule that also allows a cell to switch off.']
    ]
  },
  sync:{
    body:`<h3>Can a wall help a crowd agree?</h3>
    <p>Pick <strong>Set 1</strong> and jump to step <strong>48</strong>. Everyone starts on one of four beats. With all connections open, 122 of the 144 lights now share a beat. Switch to <strong>One opening</strong> and all 144 agree. Close that last link and the two rooms settle on different beats.</p>
    <p>A clock normally goes from 0 to 1 to 2 to 3 and back to 0. At 2 or 3 it waits for one step if a neighbour is on 1. Only the four compass directions count. Every clock decides at the same time. This rule was written by hand.</p>
    <h3>Reading the lights</h3>
    <p>Equal colours mean equal timing. Colours are measured against a steady clock so lights that stay together keep their colour. The line tracks the size of the largest group from step 0 to 160. The dotted line marks the starting point. The clocks keep ticking even after every light agrees.</p>
    ${table(['Connections','Together by 160','Mean step when all agree'],[['All neighbours','32 of 32','71.78'],['One opening','32 of 32','77.41'],['Closed wall','12 of 32','61.33 for those 12'],['None','0 of 32','Never in these runs']])}
    <p>We reused 32 starting grids. The single opening was faster in eight, tied in four and slower in twenty. Try <strong>Set 4</strong>. With all links it took 52 steps. With one opening it took 88. A closed wall lets the halves agree independently, sometimes on the same beat by chance.</p>`,
    refs:[
      ['https://arxiv.org/abs/1407.1103','Firefly clocks','Hanbaek Lyu describes how a neighbour can delay a clock. We use four states on a square grid.'],
      ['https://arxiv.org/abs/1610.00837','Time to synchronise','Lyu investigates how the arrangement of the links affects synchronisation. Our finite set of runs tests one grid size.'],
      ['@/experiments/index.html#pulse','Pulse Garden','Compare a message crossing a wall with clocks learning to agree across one.']
    ]
  },
  vote:{
    body:`<h3>When can fewer votes help?</h3>
    <p>The board starts out dark. We flip a group of cells to pink, then let every cell copy the most popular colour in its voting group. Mint shows a repaired spot. The rule only sees the current bits, with no record of which ones were damaged.</p>
    <p>On the left each cell votes with the four cells beside it. Even the corner of a pink square has three pink votes, enough to stay pink. On the right only the cell itself and its neighbours above and to the right vote. At the top right corner two of those three are dark. The corner changes and exposes the next cells.</p>
    <h3>Same number of errors, different shapes</h3>
    <p>Choose <strong>324</strong> starting errors. Try <strong>Band</strong>, then <strong>Cut band</strong>. The board wraps around, so a whole band has no end. Moving one column of errors onto its top edge opens a gap. Jump to <strong>64</strong> to see which rule cleared it.</p>
    ${table(['Shape','Five votes · errors left','Three votes · errors left'],[['Square','324','0'],['Band','324','324'],['Cut band','324','0']])}
    <p>With 324 scattered errors the three-vote rule cleared all 32 starting grids in 64 steps. Five votes cleared none. At 576 scattered errors the three-vote rule still had errors on one grid. These are tests of a single burst of damage.</p>
    <p>We trained one small threshold neuron per rule on every possible neighbourhood. Each learned the exact majority decision. The difference comes from which cells get to vote.</p>`,
    refs:[
      ['https://arxiv.org/abs/math-ph/0102009','Toom’s voting rule','Peter Gács discusses the north, east and centre rule and a related variant. We test the original three votes.'],
      ['https://arxiv.org/abs/2508.15726','Neural memory under noise','Pajouheshgar and colleagues investigate local rules that remember under continuing noise. Here the errors all arrive at the start.'],
      ['@/experiments/clock/index.html','Memory clock','See what happens when errors can recur while a memory waits.']
    ]
  }
};
