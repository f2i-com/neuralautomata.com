# Reusing a name or a speaker slot

Will reported that Bill is a pilot. Retiring the **person** Will kept that report. Retiring the **speaker** Will removed it. Across five seeds, all 720 checks of the resulting memory and all 135 refusal checks passed.

For each seed, we moved Will through all 16 person slots. Every speaker supplied six facts about Will, and each reported that Bill trusts, helps and follows Will. We also tested each of the eight speaker slots with a report and a withdrawal in flight. A replacement person waited six ticks for pending writes to finish. Replacing a speaker cancelled that speaker’s writes immediately and let another speaker’s update reach the reader.

We checked live sessions and sessions reloaded immediately before or after replacement, both at replacement and 128 ticks later. Each check compared the full grid, routing queue, registries and conversation cues against the expected state. Four questions per check ran on separate copies, giving 2,880 correct answers including incoming and outgoing relationships. New reports using the vacated slot also worked.

The refusal tests covered invalid names, duplicate slots, missing identities and five capacity cases per seed. With one person slot left, a report naming two new people registered neither person nor the new speaker. These are scripted checks of explicit replacement calls. They do not measure whether the system can infer an identity change from conversation.

Run `python -B identity.py` to regenerate [the results](results/identity.csv). Slot numbers start at zero.
