# English passage stress panel

I wrote these synthetic passages independently, without consulting reader code, training data, or predictions. The panel contains 24 families of four passages, each with three questions. The 288 turns include 208 answers and 80 unknowns.

Each family repeats the same questions. Variant `a` provides a direct wording control. The remaining variants change participants, wording, or which facts the passage establishes. Some change more than one detail. Compare results within families and keep all four variants together when reporting uncertainty.

## Reading the labels

- Treat each passage independently. Split the text at sentence-ending periods and count from one.
- `ANSWER` gives one exact name or place in `values` and the single sufficient sentence in `sentences`. For `UNKNOWN`, both arrays are empty.
- Only asserted facts count. A plan, possibility, offer, or denial alone cannot establish a positive answer. With “without”, keep the main event and exclude the event or participant ruled out.
- A follower follows and a helper helps. Giving someone a hand counts as helping. Placing faith or confidence in someone counts as trusting them. The owner and the pet occupy different roles.
- Keep move origin, move destination, current home, and workplace separate. A past move alone does not establish a current address.

Each turn's `category` identifies the requested relation and direction. Check action, value, and evidence together for an exact match. All 72 question positions change their target value or answerability at least once across their four variants.
