"""Original paired worlds. Support is an event annotation, never a text search."""
import random

NAMES = {
    "train": "Nadia Tish Kale Uri Elva Xena Xavier Maxine Fran Corin Perry Sim Bo Zeke Iris Rory Otis Ivan Alba Jane Denny Tim Kay Ray Alta Pia Dan Silas Ada Chia Oscar Quin",
    "dev": "Basil Felix Tilly Ezra Wren Gwen Tegan Annette",
}
ROOM = "foyer cabin studio kitchen library office attic garage lounge shed cellar garden"
PLACE = "Oran Fife Wick Elgin Dover Harare Quito Malta Lagos Cairns Seville Bristol York Oslo Bern"
TOOL = "camera violin notebook trolley bag pen tape torch tablet bike guitar lamp"
HUE = "teal grey crimson lilac pink white purple red green lavender amber brown"
FAMILIES = ["polarity", "role", "reference", "intent", "visible", "reset"]

# The two dictionaries are disjoint template banks, including the fillers.
TRAIN = {
    "move": ["{0} will use the {1} instead of the {2}.", "For {0}, book the {1}, not the {2}."],
    "which": ["What room did we choose for {0}?", "Which room is for {0} now?"],
    "paint": ["{0} chose {1} paint over {2}.", "Use {1} rather than {2} for {0}'s wall."],
    "colour": ["What paint did {0} settle on?", "What colour is {0}'s wall now?"],
    "loan": ["{0} loaned the {2} to {1}.", "The {2} was lent by {0} to {1}."],
    "borrow": ["Who did the {0} go to?", "Who took the {0} on loan?"],
    "lend": ["Whose {0} was it originally?", "Who lent out the {0}?"],
    "owns": ["The {1} belongs to {0}.", "{0} owns a {1}."],
    "focus": ["Tell me about the owner of the {0}.", "Let's focus on whoever owns the {0}."],
    "ask": ["Where do they live now?", "What city are they based in?"],
    "friend": ["{0} calls {1} a friend.", "{0} has a friend called {1}."],
    "city": ["Home base for {0} is in {1}.", "Home for {0} is {1}."],
    "path": ["Where is {0}'s {1} based?", "Which city is home for {0}'s {1}?"],
    "listen": ["No ideas please, just hear me out.", "Just listen to me for now."],
    "advise": ["Suggest one thing to try.", "I want some advice now."],
    "action": ["What should you do for me?", "What kind of help do I want?"],
    "topic": ["My {0} broke at work.", "I am worried about my {0}."],
    "other": ["{0} wants you to {1}.", "{0} asked me to {1}."],
    "note": ["{0} spotted a {1} in {2}.", "{0} saw a {1} near {2}."],
}
DEV = {
    "move": ["Avoid the {2}. {0} is booked into the {1}."],
    "which": ["Where is {0}'s booking?"],
    "paint": ["Drop {2} from the order. {0}'s new shade is {1}."],
    "colour": ["Name the final shade for {0}."],
    "loan": ["The borrower of the {2} was {1} and its lender was {0}."],
    "borrow": ["Name the borrower of the {0}."],
    "lend": ["Who supplied the {0} on loan?"],
    "owns": ["{0} is the owner of the {1}."],
    "focus": ["I'm interested in the person with the {0}."],
    "ask": ["In which town do they reside?"],
    "friend": ["{1} is a friend of {0}."],
    "city": ["{1} is where {0} resides."],
    "path": ["Tell me the home town of the {1} of {0}."],
    "listen": ["Please hear my story without suggesting a fix."],
    "advise": ["Go ahead and give me a recommendation."],
    "action": ["Which response am I after?"],
    "topic": ["Something happened to my {0}."],
    "other": ["Someone called {0} would like you to {1}."],
    "note": ["On a trip to {2}, {0} noticed a {1}."],
}


def make_pair(rng, split, family, world):
    """Choose roles, causal dependencies and interventions before realising the story."""
    pick = lambda pool, n: rng.sample(pool.split(), n)
    a, b, c, d, e, f = pick(NAMES[split], 6)
    x, y, z = pick(PLACE, 3)
    item, extra, spare = pick(TOOL, 3)
    room1, room2 = pick(ROOM, 2)
    style = TRAIN if split == "train" else DEV
    events = []  # (kind, args for side 0, args for side 1, needed)
    def add(kind, left, right=None, needed=False):
        events.append((kind, left, right or left, needed))

    hidden = []
    if family == "polarity":
        paint = rng.choice([True, False])
        field, ask = ("paint", "colour") if paint else ("move", "which")
        x, y, z = pick(HUE if paint else ROOM, 3)
        add(field, (a, x, y), (a, y, x), True)
        add(field, (b, y, x))
        add("note", (a, extra, rng.choice(PLACE.split())))
        question = (ask, a)
        choices = [x, y, z, f"Neither {x} nor {y}."]
    elif family == "role":
        borrower = rng.choice([True, False])
        add("loan", (a, b, item), (b, a, item), True)
        add("loan", (c, d, extra))
        add("note", (d, item, z))
        question = ("borrow" if borrower else "lend", item)
        choices = [b, a, d, c] if borrower else [a, b, c, d]
    elif family == "reference":
        add("owns", (a, item), needed=True)
        add("city", (a, x), (a, y), True)
        add("city", (b, y))
        question = ("ask",)
        choices = [x, y, z, f"Neither {x} nor {y}."]
    elif family == "intent":
        add("topic", (item,))
        add("other", (a, "listen"))
        add("other", (b, "offer advice"))
        question = ("action",)
        choices = ["I will listen.", "I will give advice.", f"{a} will listen.", f"{b} will give advice."]
    else:
        depth = rng.choice([1, 1, 2, 3] if family == "visible" else [0, 1, 2])
        path = [a, b, c, d][:depth + 1]
        for src, dst in zip(path, path[1:]):
            add("friend", (src, dst), needed=True)
        add("city", (path[-1], x), (path[-1], y), True)
        if family == "reset":
            hidden, events = events, []
        add("city", (e, x))
        if depth <= 1 or family == "reset":
            add("friend", (f, a))
        if family == "reset":
            add("note", (a, item, y))
        question = ("path", a, "friend's " * (depth - 1) + "friend") if depth else ("ask",)
        if depth == 0:
            question = ("direct", a)
        choices = [x, y, z, f"Neither {x} nor {y}."]

    extra_turns = {"reference": 1, "intent": 2}.get(family, 0)
    for _ in range(max(0, rng.choice([4, 5]) - len(events) - extra_turns)):
        event = ("note", (rng.choice([c, d, e]), spare, rng.choice(PLACE.split())))
        if not any(k == event[0] and left == event[1] for k, left, *_ in events):
            add(*event)
    rng.shuffle(events)
    if family == "reference":
        add("focus", (item,), needed=True)
    if family == "intent":
        # The second self-directed request reverses the first, ignoring other speakers.
        events.insert(0, ("request", ("advise",), ("listen",), False))
        events.insert(rng.randint(1, len(events)), ("request", ("listen",), ("advise",), True))
    support = [i for i, event in enumerate(events) if event[-1]]
    assert bool(support) == (family != "reset")
    perm = rng.sample(range(len(choices)), len(choices))
    flip = rng.randrange(2)
    def render(kind, *args):
        if kind == "direct":
            return ("Where is {} based?" if split == "train" else "Tell me {}'s home town.").format(*args)
        return rng.choice(style[kind]).format(*args)
    query = render(*question)
    # Use the same paraphrases and acknowledgements on both sides.
    histories = [[], []]
    for kind, left, right, _ in events:
        index = rng.randrange(len(style["listen" if kind == "request" else kind]))
        ack = rng.choice(("Okay.", "Got it.", "I see.")) if split == "train" else "Thanks."
        for history, args in zip(histories, (left, right)):
            user = style[args[0]][index] if kind == "request" else style[kind][index].format(*args)
            history.append(dict(user=user, assistant=ack))
    assert (histories[0] == histories[1]) == (family == "reset")
    for side in (0, 1):
        i = side ^ flip
        uid = f"{world}-{side}"
        case = dict(id=uid, pair=world, side=side, family=family, history=histories[i], question=query, world=world)
        label = dict(id=uid, answers=[choices[j] for j in perm], correct=perm.index(i),
                     target=choices[i], support=support, absent=not support,
                     events=[(k, row[i]) for k, *row in events],
                     beforeReset=[(k, row[i]) for k, *row in hidden])
        yield case, label


def generate(split, n):
    rng = random.Random({"train": 128731, "dev": 96149}[split])
    seen = set()
    records, discarded = [], []
    attempt = 0
    while len(records) < 2 * n:
        pair = f"selector-{split}-{attempt:05d}"
        rows = list(make_pair(rng, split, FAMILIES[(len(records) // 2) % len(FAMILIES)], pair))
        attempt += 1
        keys = {(tuple(t["user"] for t in c["history"]), c["question"]) for c, _ in rows}
        if keys & seen:
            discarded.append(pair)
            continue
        seen.update(keys)
        records.extend(rows)
    cases, labels = zip(*records)
    return list(cases), list(labels), discarded
