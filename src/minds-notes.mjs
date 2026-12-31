import {table} from './followup-notes.mjs';
const probe='<p>Each of 64 squares holds a number from 0 to 255. The white frame marks the cell we ask for an answer. Each cell sees itself and up to four neighbours inside its square. They vote on each of eight bits. A tie keeps the old bit. One wrong bit spoils the whole answer.</p>';
const sample='<p>The table combines 16 sets of 64 addresses after six steps. The display shows one set at a time. The local vote is fixed by hand. The associations are written into cell states. We do not change the voting rule to teach it new numbers.</p>';
const learn=['https://distill.pub/2020/selforg/mnist/','Self-classifying MNIST digits','Another way to spread a decision through local updates. Here the cells vote on bits in a fixed square.'];
const local=(key,name,description)=>['@/experiments/'+(key.startsWith('#')?'index.html'+key:key+'/index.html'),name,description];
export const minds={
  selective:{
    body:`<h3>When is a shortcut worth taking?</h3>
      <p>Try a price of 15 points. Move the marked letter from 21 to 63 places away. On the left the model uses all three chances to read distant letters. On the right it decides up front how many chances to take. Look for the gold marks at steps 3, 6 and 9.</p>
      <p>The two sequences differ at a single letter. Each row in the picture shows another step. Bright cells show where the predictions for the two sequences differ. The lower bars show how much probability went to the correct answers.</p>
      ${table(['Distance · price','Long reads','Gate correct','All links correct'],[['21 · 5','2','128','128'],['21 · 15','1','113','128'],['27 · 15','2','128','128'],['63 · 15','3','90','90']])}
      <h3>What the gate learned</h3>
      <p>We kept the trained Cue trace model fixed. We measured how often it got the letter right at four budgets on 64 training pairs per distance. Between the five training distances the gate estimates accuracy by following a straight line between scores. It subtracts a price for each long read and chooses the best estimated score.</p>
      <p>The table uses 64 separate test pairs at step 10, giving 128 answers per row. At distance 27 the gate saved one read without losing an answer. Charging more for a read can cost accuracy. This is a shared schedule chosen from distance, a first step toward individual cells choosing whom to contact. The budget counts communication opportunities, not runtime.</p>`,
    refs:[local('influence','Cue trace','The trained predictor behind this experiment. Compare direct attention with actual influence.'),['https://arxiv.org/abs/1810.11187','TarMAC','A related model learns to target messages between agents. Our gate decides how often to connect.'],local('adaptive','Early exit','Let individual cells decide when to stop.')]
  },
  transplant:{
    body:`<h3>Can a memory move?</h3>
      <p>Start with a quarter of the cells. Gold means the recipient now gives the donor’s answer. Mint means it kept its own. Keep this result and try three quarters.</p>
      ${probe}
      ${table(['Cells donated','Whole squares','Scattered cells'],[['25%','256','59'],['50%','512','506'],['75%','768','964']])}
      <p>The table counts exact donor answers out of 1,024. At 25% a cluster protects a minority of donor values. At 75% the scattered donor values often win local votes in many more squares. The two automata have the same address layout and code for numbers. Moving between unrelated codes is still an open question.</p>${sample}`,
    refs:[local('swap','Memory swap','Swap where the memory looks, while leaving the stored values in place.'),local('distributed','Missing cells','Try losing cells instead of replacing their contents.'),learn]
  },
  distributed:{
    body:`<h3>Where do backups help?</h3>
      <p>Erase 70% of the cells and use <strong>Keep result</strong>. Switch from scattered loss to erasing square by square. Both runs erase the same number of cells. A surviving copy can spread through its square, but it cannot cross into the next one.</p>
      ${probe}
      ${table(['Damage','One copy','Sixteen copies'],[['70% scattered','313','1,021'],['70% grouped','306','320'],['90% scattered','111','831']])}
      <p>These are correct answers out of 1,024. Sixteen copies use sixteen times as many occupied cells at the start. The extra storage helps most if the faults are spread out. Damage clears stored values once. The empty cells can still work.</p>${sample}`,
    refs:[local('#afterimage','Afterimage','Compare scattered damage to a single hole in an image.'),local('sleep','Quiet repair','Change an answer instead of leaving a blank.'),learn]
  },
  sleep:{
    body:`<h3>Does time alone repair a memory?</h3>
      <p>The two sides start with the same damaged memory. No more answers come in. The left waits while the right keeps voting. Try a different wrong bit in each cell, then make every damaged cell flip the same bit.</p>
      ${probe}
      ${table(['Damage','Idle','After voting'],[['75% · mixed bits','238','1,010'],['75% · same bit','238','60'],['100% · mixed bits','0','982']])}
      <p>Even with every cell damaged, most copies can still be right about any one bit. Shared errors can turn the same vote against the correct answer. We tested recall after one disturbance and a short time without input. This isolates local repair, without modelling biological sleep or testing long-term retention.</p>${sample}`,
    refs:[['https://arxiv.org/abs/2402.10956','Sleep-like unsupervised replay','A different consolidation approach that uses offline replay. The grids here receive no replay.'],local('vote','Local vote','See how the shape of a mistake can keep a vote from fixing it.'),local('adaptive','Early exit','What happens if a cell accepts its first complete answer?')]
  },
  adaptive:{
    body:`<h3>How soon can a cell stop?</h3>
      <p>Start with a single correct copy in each square. Cells close to that copy get an answer before distant ones. On the right each cell stops updating when it has all eight bits. Try eight starting copies, then introduce errors.</p>
      ${probe}
      ${table(['Start','Keep voting','Early exit','Active updates'],[['1 clean copy','1,024','1,024','40,656'],['8 clean copies','1,024','1,024','8,956'],['8 copies · 25% wrong','889','815','12,025']])}
      <p>Both scores are out of 1,024. Continuing to vote takes 98,304 cell updates in every row. The last column counts active cells on the early-exit side summed over steps and sets. A complete answer can be wrong. Early exit can lock in those mistakes. The stopping test is hand-written and the graph can still process padding in its last batch, so the count does not measure a speedup.</p>${sample}`,
    refs:[['https://arxiv.org/abs/1603.08983','Adaptive computation time','Graves explores learning when to stop recurrent computation. This experiment uses an explicit local stop condition.'],local('selective','Selective links','Trade long-distance communication against accuracy.'),local('sleep','Quiet repair','Test the benefit of extra steps on damaged answers.')]
  }
};
