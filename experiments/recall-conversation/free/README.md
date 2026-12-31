# Free reply

This is a small decoder-only Transformer trained locally from random initialisation. It reads the recent conversation and samples each next word. There is no intent selector, answer list, memory query, post-generation wording check or external service inside this module. It can respond naturally to familiar requests and make serious mistakes with unfamiliar ones. Any apparent fact about a person is generated text. Use the separate memory reader for actual records.

```js
import {say, params} from './model.mjs';
const user = 'Tell me a story about a fox';
const first = say(user, [], 1);
const second = say('another one', [{user, reply:first.text}], 1);
console.log(params, first.text, second.text);
```

The first story begins “A clever fox lived beside the river.” The follow-up begins “A gentle fox lived at the station.” The seed controls sampling. Changing the previous conversation can also change the result.

## What was trained

[The corpus generator](corpus.py) combines original [handwritten conversations](extra.json), the local [social experiment’s examples](../social/dialogues.txt) and synthetic turns with different activities, topics, feelings, story elements and word orders. The trainer uses the social examples as ordinary English. The label names are absent from model inputs. No pretrained checkpoint, teacher model or external transcript was used.

The revised run used 10,588 dialogues including repeated examples, 11,585 training rows and 1,787 distinct target replies. It sampled preceding turns and also included responses in the context. There were 2,155 different complete reply sequences across targets and those prefixes. The word vocabulary has 1,102 entries. Punctuation is tokenised separately, words are lowercased and unfamiliar words become an unknown token. This is a limited English vocabulary. Words missing from it can collapse very different requests into the same prompt.

[Training](train.py) uses 451,872 learned parameters, 96 channels, three causal attention blocks, four heads per block, rotary position encoding, RMS normalisation, and feed-forward layers of width 224. Only assistant target tokens contribute to the loss. Input token dropout teaches the unknown symbol. AdamW runs for 3,800 steps with batches of 96, a peak learning rate of 0.0025, gradient clipping and a one-cycle learning-rate schedule. Matrices are quantised after training to signed eight-bit integers with a scale per tensor.

[The JavaScript runtime](model.mjs) retains at most four earlier exchanges and truncates the prompt to its last 38 tokens, including speaker markers. It sees up to 28 tokens of the new user message and can sample up to 34 new tokens. After the end token the decoder stops. The runtime uses temperature 0.88 and nucleus sampling at 0.92. It returns the sampled tokens and their conditional sampling probabilities, the effective prompt, the number of unknown tokens and a completion flag. The displayed text restores basic punctuation spacing and sentence case. Use plain text rendering.

## Evidence and limitations

- The [initial model](initial.json) handled few of the first independently authored conversational prompts. We expanded the training examples after seeing those failures. The 20 prompts and four follow-ups in [the development suite](probes.json) therefore serve as regression checks. Some answer the wrong question, including a prompt about feeling flat that received a reply about sleep. The [results](results.json) show every reply.
- A separate [fresh check](../adapting/fresh-results.json) was prepared before inspecting the revised outputs. None of its 20 full model prompts appeared in the training prefixes. Two final user messages, “One more, please!” and “How about you?”, appeared in other contexts. The other 18 final messages were absent. See [the overlap audit](overlap.py).
- The same new request frame was run for 19 familiar story topics under three seeds. All 57 outputs mentioned the requested topic. **56/57 complete token sequences** were absent from training targets and complete contextual replies. This measures exact reuse. A new combination can be made from familiar phrases and does not establish originality or quality.
- A follow-up of “Another one, please.” after the first story retained the named topic in **10/19** cases. Without that history the same message and seed returned a generic follow-up with none of the 19 topic words. Topic mention does not guarantee coherent plot continuity.
- The [native reference](reference.py) runs the exported coefficients in PyTorch. All **124** sampled JavaScript sequences agreed with it, counting repeated setup turns. Maximum absolute sampling probability difference was below 0.0000023. Matching an implementation does not make its answers true or useful.

## Reproduce

Run `node check.mjs` here with Node 24 to compare local output with the archived reference and measurements. No network connection or Python installation is needed for inference or this check.

Use Python 3.11 and PyTorch 2.11 with the adjacent social training files to regenerate the reference and audit prompt overlap.

```sh
python -B reference.py
node check.mjs
python -B overlap.py
```

To train a new checkpoint in a separate copy, run the commands below. They replace the exported weights and recorded measurements. GPU training may produce different parameters even with the same seed. Review the new responses before publishing.

```sh
python -B train.py --device cuda:0 --seed 65043
python -B reference.py
node check.mjs --write
```

Use `--device cpu` for CPU training. The option `--original` selects the earlier corpus and 2,900-step schedule for an exploratory comparison. Rebuild the enclosing app to include new weights in the web and SoftN bundles.
