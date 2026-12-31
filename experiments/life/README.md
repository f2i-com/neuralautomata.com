# Life and cooperation

Five small simulations explore what individuals can achieve with limited information. Each study exposes the rules behind the result. **Starting set** chooses one of eight reproducible starts. The blue button changes one setting and replays to the same step, or to the opening example when used at step zero. Use **Keep result** on the website to see both frames together.

The web player runs a ZIPP graph for each step. The SoftN player uses the matching portable JavaScript implementation with the same inputs, rules and drawing code. No pre-trained model or outside service is required. Foragers inherit changing linear weights, signal players learn from feedback, and the remaining studies use fixed rules.

## Forager race

Start with patches and mutation on. At step 12 both fields have had the same harvest. By step 120 the two populations have spent ten generations in different family lines.

Each 30 × 24 field wraps at the edges. Thirty-two foragers compete for 180 berries. They score four directions using three integer weights, one for a berry at the destination, one for the number of berries bordering that destination and one for continuing straight. ZIPP multiplies the sensory values by each individual's weights and sums them. The highest score wins, with random tie breaking. All moves use the same snapshot. Several foragers can land together, but the first in a shuffled order gets the berry.

Every 12 steps each offspring gets four candidate parents sampled with replacement. Selection takes the best fed among them. The control takes the first candidate. Initial weights range from −3 to 3. Optional mutation changes one weight by +1 or −1, clipped at ±5. The two fields receive the same fresh berries, start positions, headings, tie breakers and mutation draws each generation.

| Berry pattern | Mutation | Mean berries with selection | Mean with random parents |
| --- | --- | ---: | ---: |
| Patches | On | 1,215.125 | 641.875 |
| Patches | Off | 1,199.250 | 597.250 |
| Scattered | On | 1,176.125 | 571.375 |
| Scattered | Off | 1,175.875 | 550.500 |

Selection led in all 32 paired runs at step 120. Improvement with mutation off is possible because movement preferences already differ at the start. The study fixes the sensors, available actions and inheritance scheme. It measures selection among those movement rules. [Forager data](./evolution.csv)

## Signal game

Compare starting sets 1 and 2 at step 48. In set 1 the circle is usually sent as ×. Set 2 uses +. Both groups have the same expected success rate.

Each game pairs one of six senders with one of six listeners. A sender sees a randomly chosen shape and selects a symbol. A listener sees only the received symbol and picks a shape. Their independent score tables start at zero. Both players pick uniformly at random 9% of the time. Otherwise they choose a highest-scoring action, breaking ties uniformly.

A step batches 48 games from the same tables. ZIPP compares targets with guesses and adds +1 for each successful action or −1 for each miss to both players' chosen entries. Scores are clipped to ±12 after the batch. With feedback off the update is zero. A noisy channel substitutes an independent uniform symbol for every transmission.

At step 48 all eight clear, rewarded runs achieved five distinct codes between them. Every shape had a preferred signal, with expected next-game accuracy of 88.54% in every run. Each preferred choice has probability 94%, including exploration. The probability of matching after both choices is 0.94² + 2 × 0.03². Random replacement or disabling feedback left expected accuracy at one third. The cumulative hit rate includes early learning and varies with the sampled games.

The displayed code summarises sender choices across players. A question mark means no symbol has probability above one half. Shapes, symbols and a shared reward are supplied. Their pairing emerges from play. This is a three-symbol signalling game with no grammar. [Signal data](./language.csv)

## Island food web

Try the narrow opening with grass returning after four steps. At step 144 switch to a solid wall, then try regrowth after 16 steps.

The 48 × 18 habitat has hard edges. Grazers start on both sides, hunters only on the left. Animals consider four neighbouring cells. ZIPP scores allowed moves above waiting, and food above empty places. A random integer breaks most ties. Hunters resolve claims first, then surviving grazers, in shuffled order within each species. A move into prey eats it. A grazer consumes grass on its new square or where it stayed.

Hunters reproduce after four meals and grazers after five, leaving a new animal in the vacated square when they move. Six missed meals kill a hunter, five kill a grazer. Eaten grass spends the chosen delay unavailable. The rules allow population peaks and declines without a clock forcing either population to rise. The chart rescales both curves to the largest count seen so far.

| Grass delay | Runs with a crossing through the gap | Mean grazers at step 144 | Mean hunters at step 144 |
| ---: | ---: | ---: | ---: |
| 4 | 8 / 8 | 223.00 | 41.875 |
| 8 | 5 / 8 | 187.25 | 15.500 |
| 16 | 1 / 8 | 87.00 | 0.000 |

The arrival field records the first hunter strictly beyond the divider. The count on the right includes descendants. With a 16-step delay all 24 runs across the three layouts lost their hunters by step 144. The short observation window cannot establish a lasting cycle or predict real population sizes. [Food web data](./ecosystem.csv)

## Maze messengers

Choose 48 scouts. Starting set 1 has 38 passages on the required route. The group visits the last of them at step 21. A single notebook finally contains all 38 at step 49. Repeat in silence to keep every movement identical while preventing exchanges.

The maze is a random spanning tree of 20 × 10 rooms. Scouts see doors at their present room and pick one at random, avoiding the previous room unless forced to return. Each notebook marks traversed passages. After each move scouts in the same room pair up in index order. ZIPP gathers each partner's notebook and takes the elementwise maximum of the two binary maps. Any unpaired scout reads its own notebook. In silence every scout reads only its own.

Only the readout knows the reference route. The mint pieces show what a single best notebook covers. All notes counts the union of route pieces seen anywhere. Success requires one notebook that could trace the whole route. The walker need never have made the entire trip.

| Scouts | Group found every piece | Complete notebook with meetings | Complete notebook in silence |
| ---: | ---: | ---: | ---: |
| 48 | 8 / 8 | 8 / 8 | 0 / 8 |
| 24 | 7 / 8 | 2 / 8 | 0 / 8 |
| 12 | 4 / 8 | 1 / 8 | 0 / 8 |

Results cover 160 steps. Scouts share room identifiers and can copy a whole notebook instantly. They never use the growing map to steer. Moving on every step also prevents scouts that start on opposite checkerboard colours from ever meeting. [Maze data](./collective.csv)

## Trading posts

Each of 169 villages grows one crop. It takes two different ingredients to prepare one meal. A village with at least two units offers one, then combines its imported ingredient with the other unit. Each exchange feeds two villages. They can trade at most once per day. Unused stock carries forward.

Each day a village harvests two units with probability 78%. Drought lowers the gold crop's chance to 28%. Both maps get the same weather and crops. Mixing the crops preserves the number of farms of each type. ZIPP computes which offers are compatible from each village's stock and its neighbours' crops. The left map hears offers one step away. On the right offers are visible within the selected horizontal-plus-vertical distance. This models communication range directly, with no transit cost or relay delay.

Villages choose in a shuffled order. A village prefers its last partner if available, then the closest partner, with a daily lottery for ties. Repeat trades count exchanges in which both partners last traded with each other, even if some days have passed. The model supplies willingness to trade, equal prices and partner preference. It measures how geography and communication range affect matching under these assumptions.

| Crops | Harvest | Meals with local offers | Meals within five steps |
| --- | --- | ---: | ---: |
| Separate regions | Equal chances | 11.51% | 50.32% |
| Mixed | Equal chances | 60.72% | 75.29% |
| Separate regions | Drought | 4.52% | 21.53% |
| Mixed | Drought | 25.52% | 27.69% |

Coverage divides meals made by 169 possible meals per day over 48 days. Each row averages eight starts. When producers are mixed and one crop is scarce, the extra reach helps little. [Trade data](./civilisation.csv)

## Reproduce

With Node.js 22 or newer, run `node experiments/life/test.mjs` from the repository or kit root. Use `--record` to regenerate the five CSVs after an intentional change. Each records step zero and the five jump positions for every setting. Blank event times mean the event has yet to occur at the recorded step.

The suite exercises all 280 configurations for 29,568 updates per backend. It checks model state against the portable implementation at each step, compares complete raster frames and readouts at all sample points, and verifies both ZIPP WebAssembly and CPU JavaScript. Additional checks cover harvest accounting, chance-level accuracy, the closed divider, matched scout walks, trade eligibility, conservation of crop units and the identical one-step trade control. All results describe these specific simulations and starting sets.
