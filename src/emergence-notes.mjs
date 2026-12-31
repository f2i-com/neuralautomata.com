import {table} from './followup-notes.mjs';

export const emergence={
  ink:{
    body:`<h3>Who draws the stripes?</h3>
    <p>Choose <strong>Initial noise</strong> on the left, then press <strong>Replay</strong>. Every cell on the right begins with one bit of that same noise. None knows its position, the shape of a stripe or what the other end of the stripe is doing.</p>
    <p>Each cell counts the fraction of ink in a disk of 21 cells including itself, then in the surrounding ring of 60. It adds a bias in percentage points to the inner reading. If that beats the ring, the cell fills. If it falls short, the cell empties. A tie preserves the cell. All cells read the previous grid, and the edges wrap around.</p>
    <h3>What does the outer ring contribute?</h3>
    <p>Choose <strong>Fixed 50%</strong> and <strong>Stripes</strong>. The two sides now use the same bias, but the left compares every disk with a constant. The right measures each ring separately. Ink nearby encourages more ink. Ink a little further away suppresses it.</p>
    <p>We ran both rules on the same 16 starting grids for 16 steps. These are the averages. A boundary is a horizontal or vertical pair with one full and one empty cell. The 64 × 64 grid has 8,192 such neighbour pairs in total.</p>
    ${table(['Bias','Ring coverage','Fixed coverage','Ring boundaries','Fixed boundaries'],[['−15 points','21.73%','0%','877','0'],['0 points','50.02%','45.93%','1,320.50','395.75'],['+15 points','77.92%','100%','890.25','0']])}
    <p>At zero bias the ring gave 3.34 times as many boundaries. Counting ink alone hides the difference between big solid patches and narrow winding lines. Boundaries alone cannot tell noise from stripes. The island count joins neighbours across edges, including the seams of the grid. A diagonal touch alone leaves two islands separate.</p>
    <p>We chose the weights of this threshold neuron by hand. The names of the presets describe typical patterns on these starting grids.</p>`,
    refs:[
      ['https://www.sciencedirect.com/science/article/pii/0025556484900609','Local activation and inhibition','David Young models pattern formation using an activator and an inhibitor. Our binary rule compares two neighbourhoods directly.'],
      ['https://distill.pub/selforg/2021/textures/','Self-organising textures','Niklasson and colleagues train cellular rules to reproduce the appearance of a texture. Here one threshold lets us inspect the effect of spatial range.'],
      ['@/research/texture-editing/index.html','Local texture editing','Change a patch of noise feeding a trained texture model and measure the reach of the edit.']
    ]
  },
  jam:{
    body:`<h3>Can a queue move backwards?</h3>
    <p>Choose <strong>65 cars</strong> and <strong>One queue</strong>. Follow the gold line from top to bottom. The strip above the diagram shows the road at the current step. Its right edge connects to the left. Vertical sections of the gold line mean the car had to wait.</p>
    <p>At step 34, every empty space has a car immediately behind it. Switch to <strong>Open spaces</strong>. Each passing car fills a gap and leaves another one a place to the left. The pink queue in the original view moves left with this pattern, even though the gold car travelled 49 places right in 100 steps.</p>
    <h3>What did the network learn?</h3>
    <p>A site reads the three bits for its left neighbour, itself and its right neighbour. If the centre is empty it takes the left bit. If occupied it takes the right bit. These eight possible decisions make up elementary cellular automaton rule 184.</p>
    <p>We trained a 21-parameter network with four hidden units on all eight examples. It got every decision right. The training set contained no queues or sequences. Applying this exact local rule repeatedly generates the motion. The gold marker only observes the result.</p>
    <h3>When does the road carry the most traffic?</h3>
    <p>Every move requires one car and one empty destination. With 35 cars, the cars set the limit. With 65, the gaps do. Each of our 990 runs reached its limit, covering all 99 car counts and ten starting arrangements per count.</p>
    ${table(['Starting queue','First at limit','Ready at step 100','Waiting'],[['35 cars','Step 34','35','0'],['50 cars','Step 49','50','0'],['65 cars','Step 34','35','30']])}
    <p>Spacing matters along the way. In 100 steps the 65 cars made 2,905 moves from one queue and 3,500 from even spacing. This ring has a single speed, no overtaking and simultaneous decisions.</p>`,
    refs:[
      ['https://arxiv.org/abs/adap-org/9705003','Deterministic traffic rules','Fukś and Boccara study extensions of rule 184 and how a road’s density limits its flow.'],
      ['https://arxiv.org/abs/1809.02942','Cellular automata as neural networks','Gilpin studies how local neural networks represent and learn cellular rules. We give the learner the complete three-bit table.'],
      ['https://arxiv.org/abs/2506.04912','Differentiable logic automata','Miotti and colleagues train circuits that operate on discrete states. Our network uses a threshold after the final layer.']
    ]
  },
  pile:{
    body:`<h3>Almost every cell can disagree</h3>
    <p>Choose <strong>Biggest split</strong>. This adds 4,096 grains to one patch on a layer of two grains per cell and jumps to round 226. Gold marks the side with more grains at that location. The grids disagree at 993 of 1,089 cells. Now press <strong>Settle</strong>. Switch back to <strong>Grain count</strong> to see what both piles made.</p>
    <h3>What happens at a single cell?</h3>
    <p>Four grains make a cell unstable. Each toppling sends one grain in each compass direction. A grain that crosses the edge leaves the board. In one round a selected cell spends every group of four it had at the start. Incoming grains wait until a later round.</p>
    <p>The left selects every cell. The right selects one checkerboard colour, then the other. Choose <strong>One cell</strong> to see why the starting shape matters. From the centre, each wave reaches the opposite colour just in time for its turn. A wider patch can start with both colours ready.</p>
    <h3>Do they end in the same state?</h3>
    <p>We tried three layouts, four deposits and three starting layers. In 24 of the 36 pairs the heights differed along the way. Ten pairs finished on different rounds. All 36 agreed on every final height and the number of times each cell toppled. An independent check fired just one cell at a time.</p>
    ${table(['Deposit / layer','Peak differences','All done','Checker done','Lost per grid'],[['2,048 on 0 · patch','253','389','389','80'],['2,048 on 0 · point','0','385','385','80'],['4,096 on 2 · patch','993','663','664','3,972']])}
    <p>This is the order independence of the abelian sandpile. Both schedules perform legal topplings until all cells are stable. A round can contain different amounts of work. This experiment uses a fixed redistribution rule and gives no evidence that a learned rule would also be order independent.</p>`,
    refs:[
      ['https://arxiv.org/abs/cond-mat/9808047','The abelian sandpile','Dhar reviews the mathematics of repeated topplings. Here you can compare the paths to one final pattern.'],
      ['https://arxiv.org/abs/2502.05989','Asynchronous cellular automata','Baburin and colleagues investigate how automata can compute reliably under different update schedules.'],
      ['@/experiments/freeze/index.html','Freeze frame','Try a trained pattern repair rule where the choice of cells allowed to update changes the outcome.']
    ]
  }
};
