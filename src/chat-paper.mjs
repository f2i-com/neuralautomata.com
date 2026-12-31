import data from '../public/data/recall-chat.json' with {type:'json'};

const row=(name,r,stats=r)=>`<tr><th scope="row">${name}</th><td>${r.blind.both}</td><td>${r.human.both}</td><td>${r.v5.both}</td><td>${stats.history.passed}</td><td>${stats.nll.toFixed(4)}</td></tr>`;
const rows=(budget,size)=>['prior','repeat','joint','individual'].map(mode=>row(size+' · '+mode,data.models[budget+'-'+mode])).join('');
const label=(n,section)=>`<div class="paper-label"><span>Neural Automata &nbsp; / &nbsp; Recall Chat</span><span>0${n} &nbsp; ${section}</span></div>`;
export const paper=`<article class="paper">
<section>
${label(1,'Research note')}
<h1>Can a small language model follow a change of plan?</h1>
<p class="lead">We trained a 49.75 million parameter model from scratch, changed how it practised conversation and tested what it could infer from earlier messages.</p>
<div class="paper-actions"><a class="button primary" href="@/softn/index.html#recall-chat">Try Recall Chat →</a><a class="button" href="@/downloads/recall-chat.pdf">Read PDF</a><a class="more" href="@/data/recall-chat.json">Measurements · JSON</a></div>
<h2>Abstract</h2>
<p>Keeping the question fixed lets us isolate the effect of conversation history. We paired two histories with different correct replies and taught Recall to prefer the matching reply in each. Across two training budgets, this added practice did not reliably improve performance on unfamiliar contexts. The packed model solved both sides of 19 of 24 pairs from human-written service dialogues, a score also reached by counting shared words. It solved just 11 of 60 pairs about corrections, changes of intent and implicit references.</p>
<figure class="comparison">
<figcaption>01 &nbsp; One question, two inputs</figcaption>
<div class="setup">“I picked Monday.” &nbsp; → &nbsp; “It is Friday, not Monday.”</div>
<strong>“What is the day now?”</strong>
<div class="split"><div><span>History on · 39 tokens</span>“You switched to Friday.”</div><div><span>History off · 8 tokens</span>“The day is nowhere to be.”</div></div>
</figure>
<p class="caption">An illustrative run of the bundled model with deterministic decoding. The app supplies the example turns, including two short acknowledgements. Both final answers are generated. The correction uses a familiar training pattern. We selected this example to show the effect, so it carries no weight in the test scores.</p>
<h2>What the chat demonstrates</h2>
<p>Recall Chat isolates the language model. Its only context is recent text. It cannot consult the separate cellular fact store or graph reasoner. A successful answer shows that text in the current window can steer generation. It tells us little about retaining a fact over days or updating a belief.</p>
</section>

<section>
${label(2,'Method')}
<h2>From prose to paired conversations</h2>
<p>We started from random weights. Two runs used about 253.5 million and 500 million next-token targets from filtered English <a href="https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu">FineWeb-Edu</a> prose. Both used the same model size. We continued with about 17.3 million dialogue targets and a previous contrastive pass of 1,086,615 positive labels. These checkpoints form the two <em>prior</em> controls.</p>
<figure class="pipeline">
<figcaption>02 &nbsp; One forward pass</figcaption>
<ol><li><strong>Text → IDs</strong>4,096 byte-level BPE entries</li><li><strong>11 decoder blocks</strong>10 heads × 64 features</li><li><strong>Next token</strong>4,096 output scores</li></ol>
</figure>
<p>Each block uses causal <a href="https://arxiv.org/abs/1706.03762">self-attention</a> with <a href="https://arxiv.org/abs/2104.09864">rotary positions</a> (base 1,000) followed by a 640 → 1,880 → 640 feed-forward network with ReLU. Each sublayer has a residual connection and pre-<a href="https://arxiv.org/abs/1910.07467">RMS normalization</a>. Separate embedding and output matrices bring the total to 49,750,400 learned parameters.</p>
<h3>Changing the training signal</h3>
<p>The new pass used 54,483 pairs. In 41,084 the final prompt is identical across the two histories. Generated scenes cover choices, timing, reference, preference and how to respond. We mixed in 13,399 replay pairs from earlier practice. Swapping the two intended answers supplies two mismatched examples per pair.</p>
<div class="equation"><strong>g = L(wrong) − L(correct)</strong>For each history, L is average negative log probability per reply token, including the end marker. A positive gap favours the intended answer.</div>
<p><b>Repeat</b> minimises next-token loss on the intended replies. <b>Joint</b> adds 0.23 × softplus(0.8 − 4g) using the pair’s mean gap. <b>Individual</b> averages that penalty after computing it separately on each side. The aim was to stop a large win on one side compensating for a loss on the other.</p>
<p class="caption">Each arm saw 1,786,278 positive labels in 1,363 updates, up to 40 pairs per batch. We matched order and random seed (60517), using AdamW with peak rate 0.000055, weight decay 0.05, gradient clipping at 1 and a warm-up followed by cosine decay.</p>
</section>

<section>
${label(3,'Results')}
<h2>Recognising a reply is easier than writing one</h2>
<p>We score each candidate under each history. Both decisions must favour the matching reply by mean per-token log probability. Ties fail. With history removed, both sides present identical inputs, so this strict test becomes impossible. An independent fair guess on each side would succeed on a quarter of pairs in expectation.</p>
<figure><figcaption>03 &nbsp; Correct pairs, automatic checks and held-out loss</figcaption>
<div class="scroll"><table><thead><tr><th scope="col">Reading · pass</th><th>Fresh<br>/60</th><th>Human<br>/24</th><th>Old<br>/24</th><th>Cues<br>/300</th><th>Loss<br>↓</th></tr></thead><tbody>
${rows('mid','253.5M')}${rows('full','500M')}${row('500M · packed',data.quantized,data.quantized.natural)}</tbody></table></div></figure>
<p class="caption">Fresh comprises 20 AI-authored pairs each on correction, intent and reference, written separately from training. Human uses <a href="https://aclanthology.org/D19-1459/">Taskmaster-1</a>. Old repeats 24 earlier pairs. Cues checks expected wording and other surface properties on 100 prompts with history at seeds 17, 29 and 43. Loss is mean negative log likelihood in nats over 253,307 held-out targets. Packed uses the individual model’s stored weights expanded for PyTorch scoring.</p>
<h3>What changed?</h3>
<p>On fresh pairs, individual training changed the 500M result by −3.3 percentage points against its prior (95% paired bootstrap interval −11.7 to +5.0). At 253.5M the change was +1.7 points (−6.7 to +10.0). We resampled whole pairs 10,000 times. Neither interval excludes zero. Held-out loss increased in every new training arm.</p>
<p>For a separate writing test we sampled one answer per fresh history at seed 17 from the 500M prior and individual models. Two AI reviewers independently rated the shuffled, masked responses against the actual request. Both accepted the same 3/120 prior and 5/120 individual answers. They share a model family, and there were no human ratings. The small counts give little evidence for improved open-ended dialogue.</p>
</section>

<section>
${label(4,'Implementation')}
<h2>Inside the SoftN app</h2>
<p>One <a href="@/downloads/recall-chat.softn">SoftN project</a> contains the interface, tokenizer, weights and decoder. The app runs its JavaScript in <a href="https://github.com/f2i-com/softn.com/tree/2307d4a52d8e00dbfddbfb17793689eb2e3dfc15/packages/%40softn/container">SoftN’s ZIPP engine</a>. It calls a bundled WebAssembly module through <code>softn.wasm</code>. This module uses SIMD kernels adapted from <a href="https://github.com/f2i-com/zipp.org/tree/f229409374e4beab961f139ebf79d2262b1ae05c/crates/zipp-wasm/rust/zipp-kernels">ZIPP GPU Lab</a> on the CPU. No remote inference service is involved.</p>
<h3>How a turn runs</h3>
<p>We keep up to 12 recent exchanges and take the last 160 input tokens including role markers. The model computes attention keys and values once per position and stores them for the rest of the turn. Each new token extends this cache. Generation stops at the end marker or 96 reply tokens. The next request rebuilds the cache. New chat clears the active history and cache.</p>
<p>Default decoding picks the highest scoring permitted token. <b>Vary the wording</b> samples at temperature 0.88 from the smallest set reaching 92% probability mass. Role, padding and document markers are excluded. The app displays the seed. The research sampler uses unmasked scores, so generated text can differ.</p>
<h3>Fitting the model into a download</h3>
<p>Each matrix row uses signed bytes and one floating-point scale, its largest absolute weight divided by 127. We round to the nearest integer after scaling. Normalization weights stay in 32-bit floating point. The weight file is 50,050,848 bytes and the decoder reserves about 214.5 MB of linear memory, excluding the browser, archive and SoftN. The compressed project is about 46 MB.</p>
<p>Across four prefixes and four predictions each, all 16 greedy choices matched a Python implementation of the same packed weights. The largest absolute difference across 65,536 output scores was 0.0000191. Rounding changed some decisions against the original full-precision checkpoint, as the previous table shows.</p>
<p class="caption">Runtime requirements include a SoftN player with web-app WebAssembly support and a browser with SIMD. The package requests no network permissions. Chat turns live in memory during the session. Use fictional details, as the model may generate false or unsuitable replies.</p>
</section>

<section>
${label(5,'Interpretation')}
<h2>Where context still fails</h2>
<p>The 48 human conversations came from 48 separate <a href="https://github.com/google-research-datasets/Taskmaster/blob/d92cb6af3005f1dc09c39e75e7daf4a04905e00b/TM-1-2019/README.md">Taskmaster-1 self-dialogues</a>. A crowdworker wrote both roles. We manually paired coffee orders, pizza orders and movie bookings that share a final prompt. There are only 14 distinct prompts. The replies often repeat visible names or order details. Simply counting distinct words shared between the history and each answer solved 19/24 pairs.</p>
<figure class="scores"><figcaption>04 &nbsp; Packed model · both decisions correct</figcaption>
<div><span>Service dialogue</span><meter min="0" max="24" value="19">19 of 24</meter><b>19 / 24</b></div>
<div><span>Corrections</span><meter min="0" max="20" value="5">5 of 20</meter><b>5 / 20</b></div>
<div><span>Intent</span><meter min="0" max="20" value="4">4 of 20</meter><b>4 / 20</b></div>
<div><span>References</span><meter min="0" max="20" value="2">2 of 20</meter><b>2 / 20</b></div>
</figure>
<p>No complete normalized paired input or target matched the audited dialogue training sets. This check cannot rule out equivalent phrasing or overlap in pretraining. Some isolated prompts and cue targets recur. Families are small, all runs use one training seed, and the fresh examples reflect their AI author’s assumptions.</p>
<h3>What to try next</h3>
<p>A useful next test would hold word overlap constant while changing who did what. For example, swap two people’s roles without changing any nouns, then ask which person made a promise. Compare a model trained to identify the relevant earlier turn with the same model trained only on final replies. Collect independent human judgments of the generated answers.</p>
<h3>Sources and materials</h3>
<p class="caption">Reading used filtered FineWeb-Edu. Dialogue mixes included SmolTalk, UltraChat, <a href="https://arxiv.org/abs/1811.00207">EmpatheticDialogues</a>, Blended Skill Talk and synthetic examples. Per-pair provenance is incomplete. Filtering can introduce topic bias and cannot prevent memorisation. Taskmaster-1 by Byrne et al. (2019) was used only for evaluation under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
<p class="caption">Neural Automata · F2i · Research preview 1.0 &nbsp; / &nbsp; <a href="@/data/recall-chat.json">Measurements and hashes</a> · <a href="@/softn/index.html#recall-chat">Run the experiment</a> · <a href="@/softn/index.html#recall-conversation">Earlier memory lab</a></p>
</section></article>`;
