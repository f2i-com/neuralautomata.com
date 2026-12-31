// Summary values below correspond to each experiment’s downloadable measurements.
export function table(head,rows){
  return `<div class="scrolltable" tabindex="0" role="region" aria-label="Measured results"><table><thead><tr>${head.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(([label,...cells])=>'<tr><th scope="row">'+label+'</th>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
}
export const research={
  influence:{
    body:`<h3>Does the answer depend on the cue?</h3>
    <p>Two 64-symbol sequences have the same last 21 inputs. Only the marked symbol differs. The model tries to predict that symbol from the last position. The two thin strips show the inputs. Each row below them shows how much changing the cue altered the predicted probabilities at every position after another update.</p>
    <p>We measure change with <strong>total variation</strong>. Add up the absolute differences between the two sets of four probabilities and divide by two. Zero means identical predictions. A score near 100% means the two predictions place their probability on almost completely different answers. The brighter the cell, the greater the change.</p>
    <h3>Which messages get through?</h3>
    <p>Each position reads itself and its two left neighbours. After ten local steps the final position can only depend on the last 21 inputs. With communication enabled, each position also reads from its prefix at steps 3, 6 and 9. The full version gives some weight to every available position. Top four keeps the four highest scores and rescales their weights to sum to one.</p>
    <p>Try <strong>Top four</strong> at distance 58. At step 3 the final position gives the cue no direct weight. By step 10 some of the cue’s effect can arrive through intermediate positions. Over 256 held-out pairs, the average change was 49.54% at that distance.</p>
    <h3>At the far end of the sequence</h3>
    <p>We trained one small model with full communication at distances 1–42. We kept its weights fixed while changing the routes. This table shows step 10 at distance 63, beyond the training range. Each mode saw the same 256 pairs, giving 512 chances to retrieve a cue.</p>
    ${table(['Communication','Mean change','Correct cues'],[['Local only','0%','133 / 512'],['Full prefix','75.47%','356 / 512'],['Top four','4.36%','147 / 512']])}
    <p>The marker and a preference for nearby positions help determine the routes. This is a controlled four-symbol task. We have not tested language comprehension or a model trained specifically for sparse communication.</p>`,
    refs:[
      ['@/softn/index.html#reach','Signal reach','See which earlier positions have any path to an output. Cue trace tests what happens to a specific prediction along those paths.'],
      ['https://arxiv.org/abs/1701.04128','Effective receptive fields','Luo and colleagues distinguish potential connections from measured influence in convolutional networks. Here we measure the effect of a single input substitution.'],
      ['https://arxiv.org/abs/2106.06899','Top-k attention','Gupta and colleagues study attention restricted to the highest scores. Our small experiment measures retrieval when we restrict a trained rule to four inputs.']
    ]
  },
  traffic:{
    body:`<h3>When does a second path help?</h3>
    <p>Each row in the selector gives a route for A. Each column gives one for B. The numbers predict how many distinct signals will arrive if the run finishes. The animated grid shows individual firings. A pink cross marks a blocked copy, which can still have a surviving twin on another path.</p>
    <p>Choose <strong>Direct</strong> for both sensors and start them together. They ask for the same relay on step 6. With no priority rule, both requests are lost. Keep recovery at three steps and delay B by three. A gets through while B arrives too early. A delay of four lets both take the shortcut.</p>
    <h3>Counting deliveries and work</h3>
    <p>We ran every route pair with delays from 0 to 12 and recovery times from 0 to 8. Each policy saw 117 schedules and 234 signals. A motor counts a signal only once even when both copies arrive. Throughput uses a fixed 44-step window, long enough for the latest detour. We count every firing, including those by extra copies.</p>
    ${table(['Routes A / B','Delivered','Mean firings'],[['Direct / direct','180 / 234','41.23'],['Direct / outer','234 / 234','58.00'],['Both / both','234 / 234','98.68']])}
    <p>Separating the routes delivered every signal in 28 steps on average after dispatch. Duplicating both also delivered every signal and lowered the average to 25.85 steps, at a cost of about 70% more firings. The trade-off depends on these routes and the rule for simultaneous arrivals. The circuit uses hand-written logic.</p>`,
    refs:[
      ['@/softn/index.html#relay','Relay brain','Follow a single signal through a layered circuit. Disabling one bridge changes its first arrival.'],
      ['@/experiments/index.html#pulse','Pulse Garden','Try a recovery cycle in a grid where a wavefront carries the signal.'],
      ['https://arxiv.org/abs/patt-sol/9304001','Excitable cellular automata','Fisch, Gravner and Griffeath study threshold dynamics with automatic recovery. This experiment gives each wired relay a tunable recovery period.']
    ]
  },
  clock:{
    body:`<h3>How many chances did a bit have to flip?</h3>
    <p>Both clocks start with the same 256 sets of four bytes from <a href="@/experiments/swap/index.html">Memory swap</a>. Each set uses four rings of eight bits, 32 bits in total. A move shifts every bit one position around its ring. A reader compensates for the rotation. A bright dot means all eight bits of that byte are correct.</p>
    <p>At the default speed the fast ring moves every tick and the slow ring every fourth tick. Let errors happen only on a move. After 128 ticks the slow ring has faced only 32 opportunities per bit to flip. Now choose <strong>Equal transfers</strong>. Both rings have faced the same number of opportunities and the advantage disappears.</p>
    <h3>When the result reverses</h3>
    <p>Give each bit a 1 in 512 chance of flipping on every elapsed tick, even while the ring is still. To finish 128 transfers, the slow ring must wait 512 ticks. The extra exposure now costs it most of its remaining correct bytes.</p>
    ${table(['At sample 128','Fast correct','Slow correct'],[['128 ticks · errors on moves','163','629'],['128 moves · errors on moves','163','163'],['128 ticks · errors on ticks','163','163'],['128 moves · errors on ticks','163','11']])}
    <p>Every cell in the table counts exact matches out of 1,024 bytes. We give corresponding logical bits the same sequence of random draws. Equal exposure therefore gives identical errors by design. A second flip can also undo an earlier one. Neither clock corrects errors or improves a transfer’s reliability.</p>`,
    refs:[
      ['@/experiments/swap/index.html','Memory swap','Use the same ring design to test how addresses affect recall and inspect one set of cues at a time.'],
      ['https://arxiv.org/abs/2508.15726','Non-equilibrium memories','Pajouheshgar and colleagues study local systems that retain information under noise. Our rings isolate how often a bit is exposed to noise.'],
      ['@/softn/index.html#relay','Relay brain','See the delay imposed by a clock that allows only some relays to fire on each step.']
    ]
  }
};
