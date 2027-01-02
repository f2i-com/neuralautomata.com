# Language NCA 2.2

[Try Preview](Language%20NCA%202.2%20Preview.html) · [Explore the study](study.html) · [Open Mini](viewer/Language%20NCA%202.2%20Mini.html) · [Open Full](viewer/Language%20NCA%202.2.html)

This local reading experiment tests whether a small network can tell who did what to whom. The original 2.0 lab and 2.1 experiment remain intact. The three standalone pages run directly from disk. All questions and passages stay local. Approved facts are stored as plaintext in the browser. Use fictional material.

| Build | Download | Best use |
| --- | ---: | --- |
| Preview | 460,116 bytes | Try the latest movement and ownership checks |
| Mini | 459,057 bytes | Reproduce the original 2.2 graph comparison without the large base |
| Full | 7,437,869 bytes | Inspect the 5M model, grid, hybrid, passage scan and learned response frames |

## Try a conversation

Start with Sarah and Midnight. Ask where Sarah lives, then “What about her cat?” Select a reply to see the supporting sentences. Edit Gosford to Hobart and replay the questions. Ask where Sarah worked and why she moved. Remove Midnight’s travel sentence. Ownership alone leaves the cat’s new location unknown.

Choose **New** and try this passage.

> Kit is Bea’s helper. Bea follows Min. Min follows Ari. Kit lives in Hobart.

Ask “Who helps Bea?” and “Where does Bea’s helper live?” Inspect the marked subject and object. Try “Who follows Ari’s follower?” Switch the order of the names and replay. In Full, the settings offer reader and rendering controls. The optional decoder copies into a short learned response frame. The normal conversation view composes the reply from the evidence.

**Review facts** opens an explicit selection and confirmation step. A passage containing a command cannot save it. Clearing the passage removes conversational state. Saved records remain in local XDB storage. Full and Mini use the 2.2 namespace. Preview uses a separate namespace. Browser file storage behaviour can differ by browser and origin.

## What improved

Two separately authored panels tested the frozen readers. The first covered 60 short conversations. The second stressed 24 families of role and movement changes. In the second panel, 2.1 scored 210/288, the 2.2 reader without the new verifier scored 222, ordinary supervised training scored 222, and training with swapped arguments scored 236. The Preview build reached 247. It fixed 11 additional questions with explicit movement checks. The difference from 2.1 was 12.8 percentage points, with a paired family bootstrap interval from 5.9 to 20.8 points.

| Exact turns | 2.1 | 2.2 Mini | Preview |
| --- | ---: | ---: | ---: |
| New stress stories | 210/288 | 236/288 | 247/288 |
| New shorter conversations | 280/300 | 294/300 | 300/300¹ |
| Earlier unfamiliar wording | 126/300 | 144/300 | 144/300¹ |
| Earlier travel stories | 142/150 | 141/150 | 142/150¹ |
| Earlier 2.0 panel | 166/332 | 167/332 | 167/332¹ |

¹ We designed the Preview checks after seeing the four earlier results. These are regressions. Only the stress panel was still unseen by that point. All panels are synthetic and there is no independent human adjudication.

Full and Mini agreed on all 1,082 conversational turns outside the stress panel, including evidence and state. The base network is advisory in graph conversation mode by design. It still matters for the other paths. There is no clear evidence of a cellular advantage. The earlier 12 main training runs and four longer controls were reused and verified. Two new 7,405-parameter argument models were trained. The Mini app also retains the 10,376-parameter question and 6,629-parameter movement networks. It combines these 24,410 learned parameters with deterministic software.

The Preview gave 178 factual replies on the stress panel. Five had incorrect content and one further reply failed the exact citation requirement. “Dev offered to help Anya” was misread as evidence of completed help. Current home and distant past moves still get confused. The change to move questions also loses a valid earlier location for Fig. Most importantly, the older unfamiliar conversations still yield only 144/300. This is a research reader for a limited set of English relationships.

## Research files

- [Architecture, splits and interpretation](METHOD.md)
- [Five skills on 1,000 generated worlds](GENERATED.md)
- [Capacity, reader controls and precision](CAPACITY.md)
- [Two anonymous review forms and rubric](review/README.md)
- [Reproduction commands and environment](REPRODUCE.md)
- [Previous release checks](results/prior.json)

The next useful experiment is to train the reader to distinguish an offer, an intention and a completed event, and separate time of mention from time of occurrence. Hold out new phrasing families and keep all four existing panels plus the new stress stories for regression testing.
