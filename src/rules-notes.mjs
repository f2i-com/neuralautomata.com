import {table} from './followup-notes.mjs';
export const ruleNotes={
  copy:{
    body:`<h3>Where did the heart go?</h3>
    <p>Choose the heart and all eight neighbours. Jump to step 15, then press <strong>Step</strong>. Every stray dot disappears and eight hearts remain. Try a boat, a rocket or a drawing of your own. Choose four neighbours to remove the diagonal copies.</p>
    ${table(['Heart','Lit pixels','Exact copies','Pixels off target'],[['Step 15','614','0 of 8','598'],['Step 16','272','8 of 8','0'],['Step 31','2,198','0 of 8','2,182'],['Step 32','272','8 of 8','0']])}
    <h3>Why the sudden change?</h3>
    <p>Think of each lit pixel sending a dot to each neighbour. Two dots arriving together cancel. Three leave one. Now take two steps. Going up then right has a partner, right then up. These paths cancel too. Only paths that repeat the same direction survive. Double the time again and the same argument applies at a bigger scale.</p>
    <p>That is why steps 8, 16 and 32 give clean copies. The corners mark where we check all 49 pixels of each stamp. The last score also counts stray dots anywhere else. The boxes are drawn after the calculation.</p>
    <p>A tiny network with 25 adjustable numbers learned the odd or even answer for counts from zero to eight. It saw no pictures during training. We checked its output against an independent simulation for every step, including custom drawings.</p>`,
    refs:[
      ['https://arxiv.org/abs/1503.04249','Odd-rule cellular automata','Ekhad, Sloane and Zeilberger classify square-grid rules driven by odd counts.'],
      ['https://arxiv.org/abs/2506.04912','Differentiable logic cellular automata','Miotti and colleagues train networks of logic gates. Stamp echo uses a small network trained on counts.'],
      ['@/experiments/snow/index.html','Snow stars','See how a single extra seed changes a crystal that can only grow.']
    ]
  },
  sort:{
    body:`<h3>Can the last bar catch up?</h3>
    <p>Set the start to <strong>Smallest last</strong> and press Reset, then Run. Follow the mint bar down the chart. With 32 bars it takes 31 steps to reach the front. Starting backwards takes only one step longer, even though it needs 496 swaps. Many neighbours can swap at once.</p>
    <p>On one step, pairs 1 and 2, 3 and 4, and so on decide whether to swap. On the next step the pairs shift along by one. Put a wall in the middle and two shorter staircases can appear. Each half sorts itself, but a short bar on the right can never cross to the left.</p>
    ${table(['32 bars · set 1','Swaps by step 32','Pairs still wrong'],[['Take turns','235','0'],['Centre wall','130','105'],['Same pairs','7','228'],['Take turns · raw','207','28']])}
    <h3>Two perfect training scores</h3>
    <p>We trained two single neurons to answer one question. Should the taller bar move right? Both got all 64 pairs of numbers from 1 to 8 right. Only the comparison is learned. We supply the partners and carry out each swap.</p>
    <p>Try <strong>Raw numbers</strong>. With larger numbers the neuron sometimes leaves a taller bar on the left, even for 11 beside 10. <strong>Relative heights</strong> subtracts the average of the two heights first. Now both 11 beside 10 and 2 beside 1 look like +0.5 beside −0.5.</p>
    <p>With alternating pairs we tried 32 shuffles at each of 16, 32 and 64 bars. Within 64 steps the centred model sorted all 96 rows. The raw model finished zero. This result concerns these two fitted models. Different training choices could produce a different comparison.</p>`,
    refs:[
      ['https://pages.cs.wisc.edu/~tvrdik/15/html/Section15.html','Parallel sorting on a line','The alternating schedule is called odd–even transposition sorting. These course notes explain why local comparisons work.'],
      ['https://arxiv.org/abs/2506.04912','Learning discrete rules','A related approach trains logic circuits for cellular automata. Our comparator learns one threshold.'],
      ['@/experiments/jam/index.html','Ghost jams','Watch a different rule move gaps backwards through traffic.']
    ]
  },
  chase:{
    body:`<h3>Can every cell change while the shapes stay still?</h3>
    <p>Choose <strong>Random</strong>, set the number of neighbours to <strong>2</strong> and jump to 96. Press Replay. Soon all 4,096 cells advance together. A pair of different colours stays different. Every border stays in place even as the colours keep cycling.</p>
    <p>Try 3 on the same grid. Fewer cells change but the boundaries move. At 4 most runs freeze. Try set 17 to find the exception. Seven cells were still changing at step 96.</p>
    ${table(['Neighbours','All cycling','Frozen','Mean edge changes'],[['2','32 of 32','0 of 32','0'],['3','0 of 32','0 of 32','1,702.41'],['4','0 of 32','31 of 32','0.88']])}
    <p>Each row summarises the same 32 random starts at step 96. We count an edge between horizontal or vertical neighbours of different colours. A moving border can count twice, once where an edge vanishes and once where one appears.</p>
    <h3>How the curves begin</h3>
    <p>Return to <strong>Three slices</strong> with 3 neighbours and press Replay. Straight edges meet at a point. Each colour spreads into a patch on one side while losing ground on the other. Watch the fronts curl around that meeting point. Try <strong>Two colours</strong> to break the cycle.</p>
    <p>This is a hand-written cellular automaton with no learned weights. Every cell counts its eight neighbours on the same old grid. Opposite sides connect. We use it as a comparison for learned rules that also count neighbours.</p>`,
    refs:[
      ['https://math.ucdavis.edu/~gravner/papers/fgg.pdf','Thresholds and travelling waves','Fisch, Gravner and Griffeath study how the number of neighbours needed for a change affects waves and spirals.'],
      ['https://www.math.ucdavis.edu/~gravner/papers/cca.pdf','Cyclic cellular automata in two dimensions','The mathematics of colours advancing in a cycle on a grid.'],
      ['@/experiments/sync/index.html','Fireflies','Try a rule where each clock can wait for a neighbour.']
    ]
  }
};
