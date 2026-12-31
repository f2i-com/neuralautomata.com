# Local short conversations

This experiment recognises 37 kinds of conversational turns, follows a small set of explicit rules for short replies to the previous turn and samples a response with a trained word-level GRU. The approved-response check makes it a bounded conversation demo. It can neither read the memory grid nor answer general factual questions.

```js
import {chat,encode} from './model.mjs';
const first=chat('Do you like music?');
const second=chat('And you?', [{user:'Do you like music?',reply:first.text,intent:first.intent}]);
const vector=encode('What music do you like?');
```

## Learning and generation

[The editable examples](dialogues.txt) contain 504 distinct normalised prompts and 91 replies. [Simple additions](dataset.mjs) such as a greeting or “please” expand the prompts to 1,791. A 264,512-parameter encoder projects hashed words, word pairs and character trigrams into a normalised 64-dimensional vector. It learns a cosine classifier with dropout and cross entropy on those prompts. The separate 118,070-parameter GRU receives a response type and predicts one word at a time. Both models started from random initialisation. There are 47 response types including [contextual alternatives](context.json). No original facts or private messages are training inputs.

The classifier score is an uncalibrated softmax. Low lexical coverage, a weak cosine or a low score leads to a generic fallback. Explicit previous-turn rules handle phrases such as “another one” after a poem or “and you?” after a music question. They inspect only the previous intent and occasionally the previous reply. The decoder samples the full vocabulary at temperature 0.88. The app allows three proposals for a complete approved reply of the chosen type before selecting an approved fallback. This trades novelty for predictable text. Generated tokens, scores and the fallback flag remain available to the caller.

## Evidence

The [probes](probes.json) include examples from a separate author who had not seen the training materials. Two questions repeated training prompts after normalisation. [Recorded results](results.json) keep those separate from the 21 remaining social turns. The model recognised 14 of 21, misclassified six and deferred one. Of seven independent unsupported requests, four were declined, including tests of personal memory outside the remit of this module.

On additional author-written probes, 28 of 30 casual topics and 15 of 16 short follow-ups matched. Only 11 of 20 unsupported requests were declined. The context test supplies a previous intent directly. The model can miss emotions or respond confidently to an unrelated subject. These small tests do not establish general comprehension. All 752 sampled raw decoder sequences matched an approved response. This measures reproduction of training text and says nothing about selecting the correct topic.

The JS encoder and decoder agreed with the exported PyTorch model on 37 vectors with class probabilities and 141 generated sequences. Both use the exported signed 8-bit coefficients. Run `node check.mjs` with Node 24 to reproduce the recorded outcomes. In a separate copy use `python -B train.py --seed 51031` with PyTorch 2.11 and Python 3.11 to replace the weights and native references. Review changes before overwriting measurements with `node check.mjs --write`. New training runs can change the numerical weights.
