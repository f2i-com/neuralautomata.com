import {table} from './followup-notes.mjs';

const local=(id,title,note)=>['@/experiments/'+id+'/index.html',title,note];
const digital='https://arxiv.org/abs/2608.02606';

export const matter={
  compression:{
    body:`<h3>When is a better picture worth 98 extra bytes?</h3>
      <p>Choose <strong>Ripples</strong> at step 6. Keep the result and try straight lines. Repeat with <strong>Sharp tiles</strong>. Look at the corners where light and dark squares meet.</p>
      <p>Both files store 289 brightness samples from a picture with 16,641 pixels. Straight lines fill each gap halfway between two values. The network looks at four nearby samples and adjusts that estimate. It learned from short stretches of waves and sharp edges.</p>
      ${table(['Mean error at step 6','Learned · 395 bytes','Lines · 297 bytes'],[['Ripples','6.17','10.34'],['Folded cloth','5.19','12.69'],['Sharp tiles','45.79','39.43']])}
      <p>Lower is better. We average how far each pixel misses its original brightness on a scale of 0 to 255. The learned rule helped on the two smooth pictures. Straight lines gave a smaller error on the tiles and used less space.</p>
      <p>Each file includes an eight-byte header. The larger one also stores all 49 network settings at two bytes each. The shared program and colour scale stay outside both files. These three drawings give us a small test of filling gaps. Photographs may behave differently.</p>`,
    refs:[
      ['https://arxiv.org/abs/2403.15525','Latent neural cellular automata for image restoration','Menta and colleagues restore images in a compact representation learned by an autoencoder. Here we store a regular grid of samples.'],
      local('morph','Seed portraits','See how much of a picture a network can store in its learned settings.'),
      local('copy','Stamp echo','Compare estimating missing pixels with making exact copies of a tiny drawing.')
    ]
  },
  worlds:{
    body:`<h3>How far past the edge should we draw?</h3>
      <p>Stay at <strong>Home</strong> in World One. Set the border to two cells and move from step 2 to step 3. The first 143 pink marks appear where a piece disagrees with the continuous map.</p>
      <p>Every location starts at a height set by its coordinates and world number. A small rule trained to smooth noisy patches estimates each new height from the cell and its four neighbours. The four pieces on the right grow independently. Each draws an extra border and trims it off before we compare the maps.</p>
      ${table(['Extra border','Different heights at step 8','Largest gap'],[['None','1,717','26'],['2 cells','624','4'],['8 cells','0','0']])}
      <p>We compare all 6,400 heights. A change can travel one cell per step, so an eight-cell border covers every neighbour that could matter in eight steps. Visit East and return Home. The same settings recreate the same ground each time. There is no saved history of changes to the land.</p>`,
    refs:[
      ['https://arxiv.org/abs/2109.05489','Neural cellular automata for level generation','Earle and colleagues search for rules that generate varied game levels. Our test asks whether independently generated pieces agree.'],
      local('maze','Wave maze','Follow a wave through a map and measure the time it takes to reach a destination.'),
      local('snow','Snow stars','Add a second seed and watch how far its influence travels through a growing crystal.')
    ]
  },
  circuits:{
    body:`<h3>Why does adding one take eight steps?</h3>
      <p>Choose <strong>127 and 1</strong>. Start at step 1 and follow the gold arrows to the left. At step 7 the bottom row reads zero. Advance one more step to see the last carry reach the column worth 128.</p>
      <p>Each cell adds two digits and the carry it received from its right. A register holds one digit of the result. Choose <strong>First step only</strong> to close the registers while the carries keep moving.</p>
      ${table(['When to save','Step 1','Step 7','Step 8'],[['Every step','126','0','128'],['First step only','126','126','126'],['Never','0','0','0']])}
      <p>One network learned all 32 combinations of five input bits, including the old saved bit and permission to write. We supplied the wiring and timing. Try <strong>Different · XOR</strong> to see a comparison that each cell can finish in one step without a carry.</p>`,
    refs:[
      [digital,'Self-Organising Digital Circuits','Barylli and colleagues train a model to configure logic gates on a graph. Here the connections are fixed and the network learns what one cell should output.'],
      local('repair','Broken wires','Use the same learned XOR operation to carry a running answer around broken cells.'),
      local('clock','Memory clock','Change how often a stored bit moves and see when a longer wait helps.')
    ]
  },
  morph:{
    body:`<h3>What if a flower gets a butterfly’s instructions?</h3>
      <p>Choose the flower and <strong>Change halfway</strong>. Pause at step 16, then run to step 33. Look for the flower’s centre inside the butterfly’s wings.</p>
      <p>The first cell sends out a shape label. Each new cell receives that label and its position relative to the seed. One network chooses a colour and the cell passes the signal on. Switching the label changes only cells the wave has yet to paint.</p>
      ${table(['Target at step 33','Keep label','Change halfway'],[['Flower','99.0%','46.7%'],['Butterfly','98.0%','47.9%'],['Jellyfish','88.6%','37.5%']])}
      <p>We count exact colour matches among pixels painted in either picture. Empty background in both earns no points. The target stays the same when the signal changes. All three designs were in training, so this measures how well one network can redraw familiar shapes.</p>`,
    refs:[
      ['https://arxiv.org/abs/2512.08360','Conditional Morphogenesis','Sakour gives cells a shared digit label to guide growth. Here a label travels outwards and can change along the way.'],
      local('freeze','Freeze frame','See which signals a damaged flower needs to rebuild its centre.'),
      local('snow','Snow stars','Keep the growth rule fixed and change the starting cells.')
    ]
  },
  repair:{
    body:`<h3>Can one opening save the calculation?</h3>
      <p>Try <strong>Solid wall</strong>, then <strong>Wall with a gap</strong>. One broken cell moves to an earlier column. The number of faults stays at 16. Follow the white lines to see how a single surviving answer can spread out again.</p>
      <p>Each row reads the same digits from left to right. A one flips its running answer between even and odd. A zero leaves it alone. On the right, a cell can also take the answer from a row just above or below in the previous column. Every working route has read the same digits so far.</p>
      ${table(['Working outputs at step 16','Straight lanes','With detours'],[['No faults','16','16'],['Scattered · pattern one','0','16'],['Solid wall','0','0'],['Wall with a gap','0','15']])}
      <p>The numbers count how many of 16 outputs delivered the correct answer for Message A. Each cell uses the learned XOR rule from Carry chain. The detours follow fixed connections. Broken cells stay broken, and a full wall stops both grids.</p>`,
    refs:[
      [digital,'Self-Organising Digital Circuits','Barylli and colleagues study how circuits can reconfigure around permanent faults. Our grid tests how far a fixed set of backup paths can go.'],
      local('circuits','Carry chain','Explore the single-bit network behind the running calculation.'),
      local('distributed','Missing cells','Compare permanent failures with erasing stored values in cells that can still work.')
    ]
  }
};
