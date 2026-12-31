export const repo = 'https://github.com/f2i-com/neuralautomata.com';
export const f2i = 'https://f2i.com/products/neural-automata/';
export const nativeLab = repo + '/tree/3393d4abbfe59ef89b786730f778e49dbd27bf7d';
export const native = nativeLab + '/research/fast_memory_language';
export const studies = [
  {
    slug:'cellular-memory', id:'memory', tab:'Memory', name:'Cellular memory', type:'Memory',
    summary:'Can eight cells remember a new value without changing the weights they learnt in training?',
    intro:'We gave eight cells a set of keys and values, then asked one cell to recall a value written at another. The cells could change their private memories. Their shared weights stayed fixed.',
    result:'The model recalled every bit in the main test. When we erased the cell that received the value, exact recall fell to 0.39%.',
    method:'Each cell holds a matrix of 128 numbers. One learned rule, with 385 parameters, writes a key and an eight-bit value into that matrix. A query starts at a different cell and travels around the ring, collecting contributions from each cell. The decoder turns the result into eight bits. The query contains the key alone.',
    detail:'We held out 512 eight-record episodes and reused them across three training seeds. An answer counted only when all eight bits matched. A random byte has a 1 in 256 chance of matching.',
    columns:['Test condition','Exact recall'],
    rows:[['Intact memory','100%'],['Replace the queried value','100%'],['Erase the writer’s memory','0.39%'],['Disable the relay','0.39%'],['Erase all memory','0.20%']],
    limit:'A simple dictionary with exact addressing also scored 100% on the main task. The test shows where these fresh associations live. It only uses 16 familiar keys and says little about learning the meaning of a new word.',
    experiment:'Write a new byte, then erase the cell that saw it. Watch the answer change while the weights stay fixed.',
    files:[['Baseline results','baseline-results.md'],['Training code',native]]
  },
  {
    slug:'causal-language', id:'language', tab:'Language', name:'Byte-level language',type:'Language',
    summary:'How much text can a small model see when each cell only reads two positions back?',
    intro:'We trained a small model to predict the next byte of a sentence. Every position runs the same rule eight times. Going beyond the eight training steps let the model look further back, but its predictions got worse.',
    result:'The model made its best predictions at the eight steps it trained with. Going to 32 steps expanded the window to 65 bytes and more than tripled the loss.',
    method:'Each byte has 32 state values. In one update it can read its own state and two earlier positions. Each extra update brings two more bytes into view. After eight steps it can use 17 bytes, counting the current one. This model has 29,056 parameters and runs independently of the eight-cell memory model.',
    detail:'We combined colours, characters, actions and objects to make 4,096 English sentences. Training used 3,584 combinations. We kept 512 for validation and scored 16 fixed batches. The table changes the number of steps at inference on a single trained model. Lower bits per byte means a better prediction.',
    columns:['Updates','Window','Bits per byte'],
    rows:[['1','3 bytes','3.6238'],['4','9 bytes','0.9012'],['8','17 bytes','0.4644'],['16','33 bytes','0.6635'],['32','65 bytes','1.6321']],
    limit:'The held-out sentences reuse familiar words and short phrases. One training run on templates gives us a way to study context, with little evidence about free-form writing. Higher sampling temperatures often produce broken words.',
    experiment:'Start with “The ” and generate text. Change the temperature with the same seed to see which words survive.',
    files:[['Baseline results','baseline-results.md'],['Training code',native]]
  },
  {
    slug:'texture-editing',id:'texture',tab:'Texture',name:'Local texture editing',type:'Patterns',
    summary:'If we replace one patch of noise, how far does the change spread through the final texture?',
    intro:'A small learned rule turns noise into a texture. We changed a square of the starting noise and ran the whole model again, leaving the rest of its input alone.',
    result:'Allowing eight extra cells around the brush captured 99.99793% of the total squared change. One cell outside that margin still shifted by 0.310 on a scale from −1 to 1.',
    method:'A model with 1,633 parameters looks at a 5 × 5 neighbourhood on a 96 × 96 grid whose edges wrap around. It runs for 32 steps. We replaced a 16 × 16 patch with noise from a second seed, then compared every output cell with the original. A full redraw using the second seed served as a control.',
    detail:'We used the same 32 seed pairs across three synthetic styles and two brush positions, giving 192 edits. For each row we summed the squared differences in that region across all trials, then divided by the total over the full grids.',
    columns:['Region','Share of change'],
    rows:[['Inside the brush','79.75%'],['Brush + 4 cells','99.47%'],['Brush + 8 cells','99.99793%'],['Full redraw, brush + 8 cells','11.13%']],
    limit:'The model still recomputes the full grid. It cannot guarantee that every cell outside the brush stays fixed. The large individual change occurred in the Silk style, with seed 49226 and a brush centred on the corner.',
    experiment:'Move the brush and compare the difference map with a full redraw. Try the Silk corner case to see the largest spillover.',
    files:[['All trials','texture-pairs.csv'],['Pooled results','texture-results.json']]
  },
  {
    slug:'story-recall', id:'stories',name:'Story recall',type:'Language',
    summary:'Why can a model get a question wrong when it has stored the right answer?',
    intro:'We rewrote the events in short stories, the questions about them, or both. Then we tested whether the model had trouble recording a relationship or finding the answer later.',
    result:'Rewriting only the questions cut the score from 640 to 308. Telling the model which kind of fact to read restored all 640, with the stored facts unchanged.',
    method:'We used one frozen Relation NCA checkpoint, a Transformer hybrid with structured memory. For each telling we asked where the traveller went, where their luggage went and which item they had. The model ranked four candidate words per question. A telling passed only if all three answers were correct.',
    detail:'We tested 640 tellings made from 20 authored scenes. In the read intervention we supplied the question category. In the write intervention we specified the relationship to record at eight sentence endings. This table uses questions asked immediately after the story.',
    columns:['Rephrased part','Unaided','Read hint','Write hint','Both hints'],
    rows:[['Neither','640','640','640','640'],['Questions','308','640','308','640'],['Events','190','190','640','640'],['Both','125','202','349','640']],
    limit:'The experimenter knew which operations to supply. The extra labels identify a problem with how the model selects operations. The model still needs to learn those choices on independently written stories.',
    files:[['Intervention results','story-recall.json']]
  },
  {
    slug:'message-passing', id:'relay',name:'Message passing',type:'Memory',
    summary:'What survives a chain of 64 reports when speakers pass on only their best guess?',
    intro:'We compared two ways to send a belief from one person to another along a simulated chain. A speaker could share its full internal state or pass on the place it thought an object was.',
    result:'The consistency-trained cellular model went from 145 to 562 correct pairs out of 576 with the simpler message. A gated recurrent unit (GRU) got 575 right either way.',
    method:'A speaker has five possible answers, including “unknown”. The compact message turns its own prediction into the state the network would have after seeing that place once. We changed only the outgoing message and used the same frozen networks in both conditions.',
    detail:'Each pair of histories changes who witnessed one event. Both histories have to be correct after 64 reports. Three training seeds use the same 192 pairs, giving 576 evaluations per condition.',
    columns:['Model','Full state','Predicted place'],
    rows:[['Direct cellular model','224','545'],['With consistency loss','145','562'],['Direct GRU','575','575']],
    limit:'The experiment provides the graph of who talks to whom. The short message discards uncertainty and source information. In a different test covering 1,024 events, complete histories for the consistency-trained model rose only from 442 to 444 out of 768.',
    files:[['Results by seed','message-passing.json']]
  },
  {
    slug:'growth-rules',id:'growth',name:'Learning a growth rule',type:'Patterns',
    summary:'A tiny network can grow moss around walls. What changes when it needs to see an entire row?',
    intro:'On one board, moss spreads to neighbouring tiles. On another, one active tile should light every open tile in its row in a single step, even across walls. The difference is how far a cell needs to see.',
    result:'The cellular model solved every larger moss board after 12 steps. It missed every larger row board after one step. A local Transformer reached the same two scores.',
    method:'The network sees a 3 × 3 patch of activity and wall bits. It uses 481 parameters to predict whether the centre tile turns on. We trained on 8 × 8 boards, then tested on 24 × 24 boards. For moss, cells stay active and spread up, down, left and right unless blocked by a wall.',
    detail:'Each model saw 10,240 labelled boards per training seed. We evaluated the same 256 larger boards with three seeds. Each entry counts entirely correct boards out of 768 evaluations.',
    columns:['Model','Moss, step 12','Row, step 1'],
    rows:[['Cellular model','768','0'],['Local Transformer','768','0'],['Global Transformer','738','70'],['Known rule','768','768']],
    limit:'Two tiles can have identical neighbourhoods but need different answers because of a seed far down the row. A local model cannot tell those cases apart in a single step. When the rule is known, writing it by hand solves both tasks exactly.',
    files:[['All runs','growth-results.json']]
  }
];
