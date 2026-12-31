import {readFileSync} from 'node:fs';
import {table} from './followup-notes.mjs';

const read=name=>readFileSync(new URL('../experiments/recall/'+name,import.meta.url),'utf8');
const {aggregate,protocol,hardware}=JSON.parse(read('results.json'));
const names={
  cellular:'Cellular',transformer:'Transformer',gru:'GRU',
  offset:'Transformer + hint',neutral:'Cellular, random routes'
};
const pct=x=>x===1?'100%':(x*100).toFixed(2)+'%';
const bytes=x=>x.toLocaleString('en-US');
const series=key=>aggregate.filter(r=>r.key===key);
const lengths=series('cellular').map(r=>r.prompt_tokens+' tokens');
const [short]=series('cellular');
const [hint]=series('offset');
const [plain]=series('neutral');
const last=key=>series(key).at(-1);

// The damage file contains numeric columns and one unquoted pattern name.
const [columns,...lines]=read('lesions.csv').trim().split(/\r?\n/).map(line=>line.split(','));
function damage(percent,pattern,rounds,metric='accuracy'){
  const column=key=>columns.indexOf(key);
  const rows=lines.filter(row=>row[column('pattern')]===pattern &&
    +row[column('percent')]===percent && +row[column('repair_limit')]===rounds);
  if(rows.length!==protocol.seeds.length || column(metric)<0)throw Error('Incomplete damage results');
  return pct(rows.reduce((sum,row)=>sum+Number(row[column(metric)]),0)/rows.length);
}
const half=(rounds,metric)=>damage(50,'scatter',rounds,metric);

export const benchmark=`<div id="benchmark" class="experiment-text">
  <h3>Can a preference survive 64 distractions?</h3>
  <p>Mira likes teal. Later she switches to blue. After hearing 64 statements about other people, can a model still say “blue”? The cellular model answered all ${protocol.stories} test questions correctly after each of three training runs. It had a head start because we designed its initial memory routes to suit the sentence pattern.</p>
  <p>We generated stories about eight people and twelve colours. Two people changed their minds. Half the questions asked about a change and half asked about an unchanged preference. Each model chose the next word after the question mark from all 32 possible tokens, including punctuation.</p>
  ${table(['Correct answers','Parameters',...lengths],protocol.models.map(key=>[
    names[key],bytes(series(key)[0].params),...series(key).map(r=>pct(r.accuracy.mean))
  ]))}
  <p>Each percentage averages the same stories across training seeds ${protocol.seeds.join(', ')}. The longer prompts add 16 or 64 statements before the question. Training prompts ran from 45 to 60 tokens. The longer tests also introduce a change in wording because the extra statements omit “Now”.</p>
  <p>At 50 tokens, the Transformer and GRU did much better on recently changed preferences than on facts left untouched. The last column shows how often each model guessed correctly if we cleared all state just before the question.</p>
  ${table(['50 tokens','Changed','Unchanged','Cleared'],protocol.models.map(key=>{
    const r=series(key)[0];
    return [names[key],pct(r.updated_accuracy.mean),pct(r.unchanged_accuracy.mean),pct(r.cold_accuracy.mean)];
  }))}
  <p>The cellular model with the designed routes scored ${pct(short.cold_accuracy.mean)} when it saw only the final question and visit marker. Guessing uniformly among the twelve colours would average ${pct(1/12)}.</p>
  <h3>Why the starting routes matter</h3>
  <p>In “Mira likes teal” and “What does Mira like?” the name sits exactly two positions before the colour or the question mark. The cellular model applies the same local rule twice, each time combining a position with its left neighbour. This lets the name influence both writing and reading.</p>
  <p>Each of 16 memory columns holds five cells. A learned gate blends the current token into the top cell. Older values move down one row per token. A second set of gates mixes the bottom cells into the next-word prediction and can also choose to ignore memory. Each cell holds 48 numbers. The weights stay fixed during a conversation.</p>
  <p>Initially each pair of tokens 16 places apart in the vocabulary favours the same column. This gives each name a distinct route. All weights can change during training. With random starting routes, mean accuracy at 50 tokens fell to <strong>${pct(plain.accuracy.mean)}</strong>.</p>
  <p>We also gave one head of the Transformer a hint to pay attention two positions back. At 50 tokens its scores ranged from ${pct(hint.accuracy.min)} to ${pct(hint.accuracy.max)} across seeds. The hint helps with position but supplies no memory columns. These results depend on the grammar, the starting weights and the available storage.</p>
  <h3>Move a single word</h3>
  <p>We added “Now” to each of the same 512 questions. With “Now What does Mira like?” the cellular model scored <strong>100%</strong> across all three runs. With “What does Mira like Now?” it scored <strong>0%</strong>. Every answer was a verb. Both versions have 51 tokens. Only the first leaves the name in the expected place.</p>
  <p>We also moved “Now” in just the two updates, keeping the original length. When “Now Mira likes blue” became “Mira Now likes blue”, the model gave the previous colour for every changed preference. It still got every unchanged one right. This is a narrow test of word order. <a download href="@/data/recall-stress.csv">Compare all five models (CSV)</a>.</p>
  <h3>Can neighbours recover a lost answer?</h3>
  <p>In a separate set of 512 short stories we cleared the cellular model’s two short context vectors before the question. We then erased individual cells at random or removed whole columns. The six tokens of a question shift the older rows out before the answer. Only the top row carries the original memory into an unassisted answer. Repair can copy older rows back up first. These are one-time erasures, averaged across the three cellular training runs.</p>
  ${table(['Erased','Scattered','Repaired','Columns','Repaired'],[0,25,50,75,100].map(n=>[
    n+'%',damage(n,'scatter',0),damage(n,'scatter',4),damage(n,'banks',0),damage(n,'banks',4)
  ]))}
  <p>When we erased half the cells at random, repair raised recall from <strong>${half(0)}</strong> to <strong>${half(4)}</strong>. The repair rule copies from an adjacent cell in the same column for up to four rounds, favouring the newer neighbour. An empty column has no donor. We wrote this rule by hand.</p>
  <p>Repair can also bring back a stale answer. Among people who changed their minds, the old colour appeared ${half(0,'stale_rate')} of the time before repair and ${half(4,'stale_rate')} afterwards. The most recent change had less time to spread down the column. After repair the model recalled ${half(4,'first_accuracy')} of first changes and ${half(4,'latest_accuracy')} of second changes.</p>
  <h3>How many attempts are enough?</h3>
  <p>Ask with repair first tries the damaged memory. When the most likely word scores below 90%, a hand-written rule runs one round of copying and tries again. It stops at 90%, after four rounds or when no more cells can be filled. We tested this separately from the fixed two local updates per token.</p>
  <p>At 50% scattered loss this matched full repair at <strong>91.54%</strong> with an average of 0.95 copying rounds instead of 3.61. The trade-off was 1.95 question passes instead of one. Across 1,536 predictions on 512 stories, 87 wrong answers still scored at least 90%. <a download href="@/data/recall-adaptive.csv">See the stopping tests (CSV)</a>.</p>
  <h3>What does the memory cost?</h3>
  <p>The cellular model kept ${bytes(short.state_bytes.mean)} bytes at every length. The Transformer stored earlier keys and values for attention, reaching ${bytes(last('transformer').state_bytes.mean)} bytes at 306 tokens. The GRU, a recurrent network, carried a single state of ${bytes(last('gru').state_bytes.mean)} bytes. Matching the number of trainable parameters leaves these differences in working memory.</p>
  <p><strong>Perplexity</strong> measures how surprising the whole story was to the model. Lower is better. At 306 tokens the cellular model got every colour question right yet had the highest perplexity. Recalling a preference and predicting all the surrounding words are different skills.</p>
  ${table(['Model','Tokens','Perplexity','ms/token','State (B)','Peak (B)'],aggregate.map(r=>[
    names[r.key],r.prompt_tokens,r.perplexity.mean.toFixed(2),r.median_ms_per_token.mean.toFixed(4),
    bytes(r.state_bytes.mean),bytes(r.peak_bytes.mean)
  ]))}
  <p>We timed one stream at a time in PyTorch on one CPU thread (${hardware.cpu}, 32-bit floats). The table averages each seed’s median of five runs after warm-up, including allocation and Python overhead. State counts bytes retained at the end. Peak counts live tensor storage visible between operations, including state. Both exclude weights, input, fixed buffers, allocator overhead and internal workspaces. Browser performance will vary.</p>
  <h3>How to repeat the test</h3>
  <p>Each model trained on the same generated batches per seed for 2,000 steps of 96 stories each. We added the loss on the answer to the average loss over all next-token predictions, giving the answer extra weight. The shared training schedule may suit some models better than others. All models carried their state across visit markers and started each story empty. The demo uses the cellular weights from seed 71. It clears short context on a new visit, a reload or damage and asks on a temporary copy so repeated questions leave saved facts alone.</p>
  <p>This tests fixed sentence forms and familiar names. We haven’t tested free conversation, unfamiliar names or a learned decision about how many steps to take.</p>
  <p><a download href="@/downloads/recall.zip">Download the models, code and instructions (ZIP)</a> or inspect the individual runs in the <a download href="@/data/recall.csv">benchmark CSV</a> and <a download href="@/data/recall-lesions.csv">damage CSV</a>.</p>
</div>`;
