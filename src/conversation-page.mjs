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
        <h3>What can a tiny language model learn from scratch?</h3>
        <p>Start in <strong>Chat</strong> with <strong>Free reply</strong>. Try <strong>A fox story</strong>, then <strong>Another one</strong>. Does the second story keep the same animal? Choose <strong>Inspect generation</strong> to step through the words it sampled. The model sees only a short stretch of the conversation.</p>
        <p>We trained this 451,872-parameter Transformer from random weights on 10,588 short dialogues, including repeated examples. No outside model answers the messages. In our small relevance test it met the stated goal on 9 of 18 messages with new final wording. It handles some everyday language but can answer the wrong question, repeat itself or invent details.</p>
        <p>Switch to <strong>Everyday</strong> for a different experiment. A smaller model recognises a topic and generates a sentence. A wording check allows only reviewed replies for that topic. Compare both modes on the same message.</p>
        <h3>How does it learn a new fact or expression?</h3>
        <p>Read the sample passage and check the four suggested facts. Once saved, ask “Where does Mira’s friend live?” The question planner follows two links, first to Leo and then to Hobart. A separate checker compares the answer with the current records. You can see each step under the chat.</p>
        <p>Teach <strong>home base</strong> as a way to ask about a city. Choose <strong>Train phrase</strong>, then <strong>Try it</strong>. The browser trains a small set of weights on your phrases and practises earlier examples. Try asking the same question about another person. Approved facts and phrases stay on this device. The free writer’s weights stay fixed.</p>
        <p><a href="@/experiments/recall-conversation/study.html">Inspect replies and missed questions</a> or <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-conversation/free">see how the Transformer was trained</a>.</p>
        <h3>What happens when a fact changes?</h3>
        <p>Start in <strong>Story</strong>. Read the four suggested facts and save them. Ask where Mira lives. Now choose <strong>Try a correction</strong>. Her new city is Darwin. Tick the replacement, save it and ask again. The chat still contains both cities. Only the approved one is current in memory.</p>
        <p>Choose <strong>Earlier value</strong> to send the old record to the writer. The checker reads memory again before displaying the answer. Choose <strong>New chat</strong> to clear the model’s recent context while keeping approved facts. The two drafts now show what the stored record contributes.</p>
        <h3>Which parts were learned?</h3>
        <p>Rules find candidate facts in short English passages. You decide what to save. A 16 × 16 cellular map learns where to put the approved details. A small recurrent network trained on 50,000 fictional episodes reads the recent facts, a possible lookup and the question, then predicts the words and copy markers of an answer. Its weights stay fixed during a chat.</p>
        <p>The network answered 30 of 72 corrected stories from recent context alone. With the current record it answered all 72 correctly. Replacing that record with the old value misled it every time. A separate check caught those stale lookups. It cannot detect a false detail you approved. These are controlled tests with six kinds of facts.</p>
        <p><a href="@/experiments/recall-conversation/study.html">Compare the nine Story tests</a> or choose <strong>Write</strong> to train a separate, smaller network on your own text.</p>
        <h3>Can Recall discover a relationship?</h3>
        <p>In <strong>Discover</strong>, Mira brings a cello. Ask what would happen if she brought a roller instead. Recall predicts a different partner because it has grouped objects that appeared together on earlier visits. It learns which people meet in each setting. A repeated pairing by itself tells us nothing about friendship.</p>
        <p>Choose <strong>Reveal next visit</strong> four times. Watch Recall confirm its first guess, get the second wrong, wait for more evidence and try a new partner. Then restart and change the partner on visit 7. Check how one correction changes the forecast.</p>
        <p>Across 4,608 fictional visits, this method made 3,082 correct predictions and 116 errors. It waited 1,410 times. Copying the last matching visit got more right (3,597) and more wrong (244). Which would you choose if mistakes were expensive?</p>
        <h3>Can it write about what it learns?</h3>
        <p>Choose <strong>Write</strong> and rephrase Mira’s facts. A small trained network chooses the wording. The names and values come from Open memory. A wording check rejected 57 of 14,336 test drafts and displayed the saved details directly. It cannot tell if a saved fact is true.</p>
        <p>In <strong>Memory test</strong>, train a new model from scratch. Start with “Mira likes”, then try “Mira usually asks for” and choose <strong>Write again</strong>. The model can see only the last three words. Once the name drops out, everyone looks the same to it. Its drafts stay separate from saved facts.</p>
        <h3>Can a memory connect two clues?</h3>
        <p>In <strong>Open memory</strong>, ask “What does Mira’s tutor play?” The example calls Leo her mentor and lists the cello as his instrument. The model needs to match both pairs of words. Try <strong>Clarify</strong> to see what happens when Leo plays a sport as well.</p>
        <p>Teach a fact with a field you invent, like “Mira’s constellation is Lyra.” Ask for that exact field. The map learns where to put the answer. Matching different words for a new field is harder.</p>
        <h3>What does sleep protect?</h3>
        <p>Under <strong>Test cell loss</strong>, choose <strong>Compare</strong>. Two copies of your map lose the same cells. One has an extra sleep pass first. Sleep rehearses recent writes and makes extra copies nearby. Repair can restore a fact from a surviving copy. Try losing 100% of the cells to find the limit. This test leaves your saved map intact.</p>
        <h3>Can a small model follow a conversation?</h3>
        <p>Switch to <strong>Guided chat</strong> for a separate memory. Ask who Mira’s friend is, then ask “What does he do?” and “What about Eva?” The last question keeps the topic and changes the person. Watch which facts appear in the numbered steps.</p>
        <p>Now try the five-step question. Follow the chain from Mira to Leo, Nia, Finn and Eva. Change Eva’s job and ask again. The model can use the new answer without another training run.</p>
        <h3>What did the tests measure?</h3>
        <p>Guided chat uses a small Transformer to plan reads and writes. Recall 4.3 stores and retrieves facts. Even a successful lookup can answer the wrong question if the model follows the relationships in the wrong order.</p>
        <p>When we supplied the steps, both memory systems, a Transformer with current facts and a dictionary followed all 2,880 paths correctly. In a separate language test, Guided chat found 34 of 37 paths using unfamiliar phrasing. It asked for three rephrases.</p>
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
        <p>Use fictional details. This browser can save facts and source scores locally. Chat and Story share approved facts. Open memory and Guided chat have separate boards. The Zipp and SoftN versions also save separately.</p>
      </div>
    </section>
  </div>`;
}
