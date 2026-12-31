"""Random, closed-vocabulary preference conversations. No project or personal data."""
import numpy as np

WORDS = ['<start>', '<visit>', '.', '?', 'What', 'does', 'like', 'likes',
         'prefers', 'Now', 'prefer', '<end>']
NAMES = ['Mira', 'Theo', 'Ari', 'Lena', 'Jude', 'Kai', 'Nora', 'Leo']
COLOURS = ['red','blue','green','amber','pink','teal','gold','purple','white','orange','grey','black']
VOCAB = WORDS + NAMES + COLOURS
VISIT, NAME, COLOUR = 1, len(WORDS), len(WORDS) + len(NAMES)


def batch(rng, size, updates=2, delay=0, changed=None):
    """An equal mixture of changed and unaffected targets, one probe per story.
    Every delay statement rewrites another person's preference. Rows are shuffled
    independently. The correct colour is the third token from the end.
    """
    assert 1 <= updates <= 7
    if changed is None:
        changed = np.arange(size) % 2 == 0
        rng.shuffle(changed)
    seq = [np.zeros((size, 1), dtype=np.int64)]
    row = np.arange(size)
    def col(v):
        return np.broadcast_to(v, (size,))[:, None]
    def statement(k, c, now=False):
        if now:
            seq.append(col(9))
        seq.extend([col(k+NAME), col(rng.integers(7, 9, size)), col(c+COLOUR), col(2)])
    order = rng.random((size, 8)).argsort(axis=1)
    values = rng.integers(0, 12, (size, 8))
    for key in order.T:
        statement(key, values[row, key])
    change_order = rng.random((size, 8)).argsort(axis=1)
    who = change_order[row, np.where(changed, rng.integers(updates, size=size),
                                      rng.integers(updates, 8, size=size))]
    old = values[row, who].copy()
    seq.append(col(VISIT))
    for key in change_order[:, :updates].T:
        updated = (values[row, key] + rng.integers(1, 12, size)) % 12
        values[row, key] = updated
        statement(key, updated, True)
    for _ in range(delay):
        key = rng.integers(7, size=size)
        key += key >= who
        statement(key, rng.integers(12, size=size))
    seq.extend([col(VISIT), col(4), col(5), col(who+NAME), col(rng.choice([6,10], size)),
                col(3), col(values[row, who]+COLOUR), col(2), col(11)])
    return np.concatenate(seq, axis=1), old+COLOUR
