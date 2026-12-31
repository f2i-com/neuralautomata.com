import {life} from './life-notes.mjs';
import {matter} from './matter-notes.mjs';
import {minds} from './minds-notes.mjs';
import {ruleNotes} from './rules-notes.mjs';
import {studies} from './neighbour-notes.mjs';
import {emergence} from './emergence-notes.mjs';
import {research} from './followup-notes.mjs';
export const notes={
  ...life,
  ...matter,
  ...minds,
  ...ruleNotes,
  ...studies,
  ...emergence,
  ...research,
  swap:{
    body:`<h3>Where does a memory live?</h3>
      <p>Four different bytes appear as symbols on the left. Each of four rings holds eight bits. At every step a bit moves to the next cell around its ring. The readout knows how many steps have elapsed. Once the trial starts, the pictures are references only. The rings receive no more input from them.</p>
      <p>Try <strong>Swap pair</strong>. With one ring per tile, two answers trade places. The shared code stores the parity of each group of three bytes. The same operation recovers each original byte by identity, so a change in spatial address has no effect. With a single address, each write replaces the last. No memory clears the bank.</p>
      <h3>What happens when a relay slips?</h3>
      <p>With clean relays, normal reads recovered all four cues in both the local and shared designs. One address retained one cue, and an empty bank retained none. We used 256 sets of four distinct nonzero bytes at each delay. Swapping the top two reads redirected exactly those two answers on every clean local trial.</p>
      <p>Turning on noise gives each bit a 1 in 512 chance of flipping each step. A damaged bit in the shared code can affect three answers. The table gives exact byte recall from 1,024 normal reads per condition.</p>
      <div class="scrolltable"><table><thead><tr><th>Delay</th><th>Local</th><th>Shared</th></tr></thead><tbody>
      ${[[1,'98.14','94.82'],[8,'87.89','67.58'],[32,'61.43','26.17'],[128,'15.92','1.27']].map(([d,a,b])=>`<tr><th>${d} steps</th><td>${a}%</td><td>${b}%</td></tr>`).join('')}</tbody></table></div>
      <p>These are hand-written storage rules with a common 32-bit budget. The shared decoder has access to cue identity. Its immunity to address swaps follows from that design.</p>`,
    refs:[
      ['https://arxiv.org/abs/2508.15726','Non-equilibrium memories','Pajouheshgar and colleagues investigate local rules that preserve information under noise. These little rings give a baseline without error correction.'],
      ['https://arxiv.org/abs/2609.29281','Online task adaptation','Proroković separates recurrent state and associative memory. Our swap changes the read request while leaving stored bits alone.'],
      ['@/experiments/index.html#afterimage','Afterimage','Clear the visible layer of a picture and test whether its neighbours have stored a copy.']
    ]
  },
  freeze:{
    body:`<h3>Is a frozen cell still useful?</h3>
      <p>We grow <a href="@/experiments/index.html#bloom">Bloom</a> for 90 steps, remove a disc of radius 15 and hold some surviving cells still for 30 updates. One grid keeps a ring around the wound active. Its partner keeps the same number of survivors active at random. A third grid runs without a freeze. Each group uses the same update schedule.</p>
      <p>Frozen cells normally keep their last colour and position signal available to their neighbours. <strong>Silence frozen cells</strong> blocks those messages as well. Try radius 16. Only 88 of 3,516 survivors can send messages. The ring borders the wound, while scattered cells can be far from it.</p>
      <h3>What changed at the wound?</h3>
      <p>With messages blocked at radius 16, the ring reached 95% overlap in 16–17 steps. The scattered survivors needed 21–36 steps. Across five schedules the average overlap at step 30 was 99.22% for the ring and 93.07% for scattered survivors.</p>
      <p>Allow frozen cells to keep sending and the difference disappears. Every tested radius reached 95% in 16–17 steps, matching the unfrozen control. This result is specific to a trained flower whose position signals travel by a hand-written rule.</p>
      <p>Overlap compares predicted and target opacity. RGB error is the mean absolute colour error over the image on a 0–255 scale. We also track changes in survivors since the cut. Blue tint marks frozen sites and never enters a score. The SoftN edition replays every measured step of seed 1. The browser experiment runs the model live.</p>`,
    refs:[
      ['https://arxiv.org/abs/2607.12403','Fluctuations during self-maintenance','Masumori and colleagues found that suppressing small updates away from a wound could impair recovery. We separate holding state fixed from blocking outgoing messages.'],
      ['https://arxiv.org/abs/2609.36797','Where does randomness matter?','Zuo and colleagues distinguish randomness in training from randomness during execution. Here each intervention shares the same execution schedule as its control.'],
      ['https://distill.pub/2020/growing-ca/','Growing neural cellular automata','Mordvintsev and colleagues demonstrate growth and regeneration from local updates.']
    ]
  },
  maze:{
    body:`<h3>When a shortcut is too narrow</h3>
      <p>Both searches start from the same small square and use eight directions. Breadth-first search needs just one predecessor. The <a href="@/experiments/index.html#pulse">excitable wave</a> needs two firing neighbours at once. Each pulse fires for two steps and recovers for fourteen.</p>
      <p>In layout 1, a one-cell opening gives a shortest path of 67 steps. The wave takes 115. Widen the opening to two cells and the wave arrives at 78 while the shortest path stays at 67. Choose <strong>Delay</strong> to see the extra wait across the maze.</p>
      <h3>Can a learned rule predict the wave?</h3>
      <p>We first measured the hand-written rule. Then a small neural network learned when a resting cell should fire from 60 different neighbourhood patterns across 16 training layouts. The network sees eight firing indicators. Walls, ageing and recovery are supplied. The target location and shortest path stay out of the update.</p>
      <p>On 12 separate test layouts, seven widths and two directions, we compared first arrivals through step 180. Of 402,710 open cell observations, the wave reached 392,564. The network matched every arrival and every unvisited cell. Shortest paths agreed on reachability in 97.48% of cases and missed arrival time by 12.28 steps on average where both arrived.</p>
      <p>The network matched all 256 possible local firing patterns, so perfect rollout agreement follows from the shared recovery rule. This demonstrates local rule imitation. It gives no evidence that the model learned to plan routes.</p>`,
    refs:[
      ['https://arxiv.org/abs/2301.06820','Pathfinding neural cellular automata','Earle and colleagues studied learned and hand-coded search. Our shortest-path baseline separates connectivity from propagation.'],
      ['https://arxiv.org/abs/2609.36126','Reasoning with neural cellular automata','Etcheverry and colleagues test learned local updates on large mazes and other reasoning tasks. Our experiment asks only when a cell fires.'],
      ['https://arxiv.org/abs/patt-sol/9304001','Excitable cellular automata','Fisch, Gravner and Griffeath describe threshold rules followed by recovery cycles.']
    ]
  }
};
