"""Synthetic favourite-colour dialogues. Vocabulary positions 0–31 match Recall v1."""
import numpy as np

WORDS = ['<start>', '<visit>', '.', '?', 'What', 'does', 'like', 'likes',
         'prefers', 'Now', 'prefer', '<end>']
NAMES = ['Mira', 'Theo', 'Ari', 'Lena', 'Jude', 'Kai', 'Nora', 'Leo']
COLOURS = ['red', 'blue', 'green', 'amber', 'pink', 'teal', 'gold', 'purple',
           'white', 'orange', 'grey', 'black']
VISIT, NAME, COLOUR = 1, len(WORDS), len(WORDS) + len(NAMES)

# The possessive / contracted 's occupies a token. Normalise case to the
# vocabulary, including 'Now' and 'What', before looking up a word.
TRAIN_FACTS = [
    '{name} likes {colour}',
    '{name} prefers {colour}',
    'Now {name} likes {colour}',
    'Now {name} prefers {colour}',
    '{name} really likes {colour}',
    '{name} likes {colour} best',
    '{name} loves {colour}',
    '{name} always chooses {colour}',
    '{name} is fond of {colour}',
    '{name} is a fan of {colour}',
    '{name} usually goes for {colour}',
    'these days {name} prefers {colour}',
    'right Now {name} loves {colour}',
    'please remember that {name} likes {colour}',
    "please remember {name} 's favourite colour is {colour}",
    "{name} 's favourite colour is {colour}",
    "{name} 's top choice is {colour}",
    "{name} 's favourite is {colour} these days",
    "the colour {name} likes most is {colour}",
    "for {name} the answer is {colour}",
    "I think {name} prefers {colour}",
    "{colour} is {name} 's favourite colour",
    "{colour} is the colour {name} prefers",
    "{colour} is the top choice for {name}",
    "{colour} is What {name} likes best",
    "the favourite colour of {name} is {colour}",
    "the best colour for {name} is {colour}",
    "it 's {colour} for {name}",
    "{name} would pick {colour}",
    "{name} would choose {colour} every time",
    "{name} has a preference for {colour}",
    "according to {name} the best colour is {colour}",
]

TRAIN_QUESTIONS = [
    'What does {name} like',
    'What does {name} prefer',
    'What colour does {name} like',
    'which colour does {name} prefer',
    'What colour does {name} like best',
    'What does {name} like most',
    'which colour would {name} pick',
    'What would {name} choose',
    'which colour is {name} fond of',
    'What is the favourite colour of {name}',
    "What is {name} 's favourite colour",
    "What 's {name} 's favourite",
    "What is {name} 's top choice",
    "What 's the best colour for {name}",
    "can you tell me {name} 's favourite colour",
    "could you please tell me What {name} likes",
    "do you remember What colour {name} prefers",
    "can you remind me What {name} likes most",
    "please remind me of {name} 's favourite colour",
    "which colour does {name} usually choose",
    "What colour would {name} pick these days",
    "What is {name} 's favourite right Now",
    "these days What does {name} prefer",
    "which colour is the top choice for {name}",
]

TEST_FACTS = [
    '{name} Now likes {colour}',
    '{name} Now prefers {colour}',
    '{name} really loves {colour} these days',
    "{colour} is Now {name} 's top choice",
    "I think {colour} is {name} 's favourite",
    "{name} would usually choose {colour}",
    "please remember that {colour} is the best colour for {name}",
    "the colour of choice for {name} is {colour}",
    "{name} likes {colour} most right Now",
    "{colour} is the colour that {name} really likes",
    "for {name} it 's always {colour}",
    "{name} 's favourite colour these days is {colour}",
]

TEST_QUESTIONS = [
    'What does {name} like Now',
    'What does {name} prefer Now',
    'Now What does {name} like',
    'Now What does {name} prefer',
    "What 's {name} 's favourite colour",
    "could you remind me which colour {name} likes best",
    "do you remember {name} 's top choice",
    "which colour would {name} choose right Now",
    "can you please tell me the favourite colour of {name}",
    'What colour is {name} a fan of',
    'What would {name} usually pick',
    "please tell me What colour {name} would pick",
]

VOCAB = WORDS + NAMES + COLOURS
for template in TRAIN_FACTS + TRAIN_QUESTIONS:
    for word in template.split():
        if word not in ('{name}', '{colour}') and word not in VOCAB:
            VOCAB.append(word)

_INDEX = {word: i for i, word in enumerate(VOCAB)}


def _encode(template):
    return [-1 if word == '{name}' else -2 if word == '{colour}' else _INDEX[word]
            for word in template.split()]


_FACTS = [[_encode(t) for t in group] for group in (TRAIN_FACTS, TEST_FACTS)]
_QUESTIONS = [[_encode(t) for t in group] for group in (TRAIN_QUESTIONS, TEST_QUESTIONS)]


def batch(rng, size, updates=2, delay=0, mode='train'):
    """One template per sentence position and batch. No padding or answer hints.

    The caller's RNG advances by the same amount for every mode and delay.
    Reuse its seed to pair batches. Extra sentences overwrite other people.
    Half the probes ask about a change, the rest about an unaffected person.
    """
    if not (1 <= updates < 8 and size > 0 and delay >= 0):
        raise ValueError('Check size, updates and delay')
    if mode not in ('train', 'new_facts', 'new_questions', 'both'):
        raise ValueError('Unknown wording mode')
    facts = _FACTS[mode in ('new_facts', 'both')]
    questions = _QUESTIONS[mode in ('new_questions', 'both')]
    data, forms = (np.random.default_rng(seed) for seed in rng.integers(2**63, size=2))
    row = np.arange(size)
    changed = row % 2 == 0
    data.shuffle(changed)
    order = data.random((size, 8)).argsort(axis=1)
    values = data.integers(12, size=(size, 8))
    changes = data.random((size, 8)).argsort(axis=1)
    who = changes[row, np.where(changed, data.integers(updates, size=size),
                                 data.integers(updates, 8, size=size))]
    old = values[row, who] + COLOUR
    answer_form = questions[forms.integers(len(questions))]
    fact_forms = forms.integers(len(facts), size=8+updates+delay)
    columns = [0]

    def statement(index, key, colour):
        fields = {-1: key+NAME, -2: colour+COLOUR}
        columns.extend(fields.get(word, word) for word in facts[fact_forms[index]])
        columns.append(2)

    for i, key in enumerate(order.T):
        statement(i, key, values[row, key])
    columns.append(VISIT)
    for i, key in enumerate(changes[:, :updates].T):
        value = (values[row, key] + data.integers(1, 12, size=size)) % 12
        values[row, key] = value
        statement(8+i, key, value)
    for i in range(delay):
        key = data.integers(7, size=size)
        key += key >= who
        statement(8+updates+i, key, data.integers(12, size=size))
    columns.append(VISIT)
    columns.extend(who+NAME if word == -1 else word for word in answer_form)
    columns.extend([3, values[row, who]+COLOUR, 2, 11])
    result = np.empty((size, len(columns)), dtype=np.int64)
    for j, values_at_position in enumerate(columns):
        result[:, j] = values_at_position
    return result, old.astype(np.int64, copy=False)
