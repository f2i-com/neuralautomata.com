import {readFileSync} from 'node:fs';
import {labLinks} from './recall-lab-index.mjs';

// The portable app and ZIPP page share their controls and layout. Keep them
// in a separate tree so experiment styles never change the site navigation.
export function conversationPage(icon,header){
  const standalone=readFileSync(new URL('../experiments/recall-conversation/index.html',import.meta.url),'utf8');
  const panel=standalone.match(/<main id="app"[\s\S]+?<\/main>/)?.[0];
  if(!panel)throw Error('Missing Recall Conversation panel');
  return `<div class="wrap patterns conversation-page">${header}
    ${labLinks('conversation')}
    <div id="conversation-host">
      <template shadowrootmode="open">
        <link rel="stylesheet" href="@/recall-conversation.css">
        ${panel.replace('src="icon.svg"','src="@/mark.svg"')}
      </template>
    </div>
    <noscript>Enable JavaScript to run the model, or download the project below.</noscript>
    <p id="conversation-error" role="alert" hidden></p>
    <div class="lab-credit">
      <a href="@/experiments/recall-conversation/study.html">Explore the results ${icon('right',15)}</a>
      <a href="@/softn/index.html#recall-conversation">Run in SoftN ${icon('right',15)}</a>
      <a download href="@/downloads/recall-conversation.softn">Download for SoftN ${icon('download',15)}</a>
      <a href="https://www.zipp.org/">Powered by ZIPP <span id="processor"></span> ${icon('external',14)}</a>
    </div>
    <section class="observations" aria-label="Recall Conversation research">
      <div class="experiment-text">
        <h3>Can a memory connect two clues?</h3>
        <p>In <strong>Open memory</strong>, ask “What does Mira’s tutor play?” The example calls Leo her mentor and lists the cello as his instrument. The model needs to match both pairs of words. Try <strong>Clarify</strong> to see what happens when Leo plays a sport as well.</p>
        <p>Teach a fact with a field you invent, like “Mira’s constellation is Lyra.” Ask for that exact field. The map learns where to put the answer. Matching different words for a new field is harder.</p>
        <h3>What does sleep protect?</h3>
        <p>Under <strong>Test cell loss</strong>, choose <strong>Compare</strong>. Two copies of your map lose the same cells. One has an extra sleep pass first. Sleep rehearses recent writes and makes extra copies nearby. Repair can restore a fact from a surviving copy. Try losing 100% of the cells to find the limit. This test leaves your saved map intact.</p>
        <h3>Can a small model follow a conversation?</h3>
        <p>Switch to <strong>Guided conversation</strong> for a separate memory. Ask who Mira’s friend is, then ask “What does he do?” and “What about Eva?” The last question keeps the topic and changes the person. Watch which facts appear in the numbered steps.</p>
        <p>Now try the five-step question. Follow the chain from Mira to Leo, Nia, Finn and Eva. Change Eva’s job and ask again. The model can use the new answer without another training run.</p>
        <h3>What did the tests measure?</h3>
        <p>Guided conversation uses a small Transformer to plan reads and writes. Recall 4.3 stores and retrieves facts. Even a successful lookup can answer the wrong question if the model follows the relationships in the wrong order.</p>
        <p>When we supplied the steps, both memory systems, a Transformer with current facts and a dictionary followed all 2,880 paths correctly. In a separate language test, Guided conversation found 34 of 37 paths using unfamiliar phrasing. It asked for three rephrases.</p>
        <p>Across 3,072 facts, 2,298 survived 50% random cell loss before sleep and 2,864 survived after sleep. The extra copies protect facts. Replaying the keys helps the system find the right cell first.</p>
        <p>Open memory matched all 24 new combinations of familiar words in a small follow-up test. It guessed on two of 12 unsupported prompts. For example, it read “animal birthday” as “pet”. Check which field it picked before relying on a result.</p>
        <a class="more" href="@/experiments/recall-conversation/study.html">Inspect the trials and missed questions ${icon('right',16)}</a>
        <a class="more" download href="@/downloads/recall-conversation.zip">Download the offline demo, models, data and tests ${icon('download',16)}</a>
      </div>
      <div class="sources">
        <div class="eyebrow">Related experiments</div>
        <a href="@/experiments/recall/index.html"><strong>Recall 4.3 ${icon('right',15)}</strong><p>Compare two schedules for checking which source to trust when reports disagree.</p></a>
        <a href="@/experiments/recall-association/index.html"><strong>Association ${icon('right',15)}</strong><p>Change one connection between people and see which suggestions move with it.</p></a>
        <a href="@/experiments/recall-sleep/index.html"><strong>Sleep ${icon('right',15)}</strong><p>Test how a pause before damage affects the answer.</p></a>
        <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-conversation"><strong>Source and replication guide ${icon('external',15)}</strong></a>
        <p>Use fictional details. This browser can save facts and source scores locally. The ZIPP page, SoftN app and original Recall experiment keep separate memories.</p>
      </div>
    </section>
  </div>`;
}
