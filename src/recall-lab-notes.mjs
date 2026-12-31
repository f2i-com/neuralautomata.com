// Result totals are paired with the archived, reproducible CSVs in recall-labs.
export const reports={
  sleep:[
    'A correction lands in the first of five cells. Each quiet shift copies the first four cells into the next four positions at once. Press Step to watch the new value move. Damage both applies the same mask to each side. Guess uses the original repair routine. Guard accepts only surviving copies tagged with the latest revision.',
    'In 64 paired runs with half the cells erased at random, the original repair recovered 35 recent answers with no sleep and 61 after four shifts. Old answers fell from 26 to zero. All five copies disappeared in three cases. The protected read withheld those answers.',
    'We rotated 16 stories across four damage masks each on the seed 71 checkpoint. The full 1,472 comparisons include whole columns and other loss levels. The revision records must survive. Copying within one column cannot help if that column is erased.',
    'https://distill.pub/2020/growing-ca/','Growing Neural Cellular Automata','An example of testing persistence and recovery separately. Here we measure the age of the answer that survives.'],
  contradiction:[
    'A direct correction supersedes an earlier claim. Independent reports can disagree. The player decodes each claim from its own five cells. Last arrival keeps only the last message received. The fitted decision uses agreement, age, source history and the score difference to decide when to defer.',
    'On 1,024 held-out fictional histories the last arrival was correct 538 times. The explicit rule answered 678 and got 593 right. A fitted model with a 74% threshold answered 648 and got 579 right (89.35% of answers). It gave fewer wrong answers, at the cost of more deferrals. Swapping the strongest and weakest sources reduced its accuracy among answers to 80.55%.',
    'Corrections are explicitly labelled. We use invented source histories. Zoe and Sam start at 75% reliability, Kai at 95% and Liv or a new source at 50%. The percentage on each claim measures the neural reading of its words. It cannot tell you whether the person is telling the truth.',
    'https://arxiv.org/abs/2410.10813','LongMemEval','A benchmark for conversational memory, including changes to information and knowing when to abstain.'],
  forgetting:[
    'The two memories start at full strength. Every half-life halves the remaining strength. Practice restores a fraction of what was lost. In Fade cells, the app scales a temporary copy before asking the network. Cutoff only leaves the vectors intact. Either rule can withhold an answer that falls below the threshold.',
    'We tested 16 pairs, swapping the practised person and rehearsing every 16 ticks. At tick 32 the model recalled 16 of 16 practised facts and none of the 16 unattended ones with fading enabled. With threshold only, the unattended vectors still decoded correctly. At tick 64 the threshold hid all 16 of those readable answers.',
    'Decay is an imposed rule. The model weights stay fixed. The faded line shows the passive forecast. Try No decay, or press Quiet steps to check that moving a copy never resets its age.',
    'https://aclanthology.org/P16-1174/','A Trainable Spaced Repetition Model for Language Learning','A study of half-life models for learning. This demo uses adjustable constants and makes no prediction about human recall.'],
  association:[
    'A meeting links two memory addresses. With every hop, part of the signal returns to the starting person and the rest follows weighted links. The percentages show where the signal landed. The network reads the suggested preferences separately. Adding a meeting scales earlier link weights by the selected retention fraction.',
    'On 4,096 future encounters in 128 synthetic networks with groups and a frequent visitor, two hops surfaced the right person in 60.47% of cases. One hop reached 49.00% but returned shorter lists. Filling those lists with popular names to match the two-hop lengths brought the comparison to 57.74%.',
    'There was no clear two-hop benefit with uniformly random meetings. All 96 direct answers survived inspection unchanged. The graph uses 264 bytes for addresses and weights. A suggested link never proves a fact about the starting person.',
    'https://arxiv.org/abs/1810.05997','Predict then Propagate','A related use of personalised PageRank. Here we use small, visible steps with an adjustable restart share.'],
  dreaming:[
    'Each row starts with a copy of the same fictional story. The top row of labels shows the original facts. Exact repeats decoded memories. Recombined deliberately gives a person someone else’s preference. Shuffled permutes the values. All replay branches draw from a fixed pool, so an invention cannot become new evidence.',
    'After four events followed by 50% scattered damage, Sleep and Exact each recovered 127 of 128 answers over 32 masks. No replay recovered 118. Recombination produced 127 invented answers and one unavailable result. Shuffling retained 25 correct answers. Damaging the cells before replay left both Sleep and Exact at 118.',
    'Exact replay gave no advantage over four quiet shifts here. Recombination is a deliberately destructive test. This experiment updates separate memory copies, never the weights or your Recall conversations.',
    'https://arxiv.org/abs/1705.08690','Continual Learning with Deep Generative Replay','This paper investigates replay for training. The five branches here isolate changes to memory at inference time.']
};
