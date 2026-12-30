# The story machine

Status: **proposal, waiting for Abdelah** (30 December 2026). He asked for story engineering as impressive as the 3D. It extends docs/team/design/story-engine.md (official numbers) and docs/team/design/analysis.md (the six questions).

**The idea:** today our code matches words. Small open models, free to download, compare meaning. They run in the news job on GitHub's computers (4 processors, 16 GB, free and unlimited for public repositories: https://docs.github.com/en/actions/reference/runners/github-hosted-runners). No key, no bill, nothing runs for visitors.

## The steps

1. **Read.** Headlines as now, plus official documents in full where reuse is allowed: the White House's orders (full text in its feed), UN News, ReliefWeb, GOV.UK, the EU Council. Terms to be checked for each before use.
2. **Connect.** A meaning model proposes that two headlines are one event. Our rules on place, time and numbers decide. The model never decides alone.
3. **Ledger.** Each story becomes a list of facts: who said it, when, the number, the exact words. Where sources disagree, both stay, side by side. A death toll keeps its history.
4. **Measure.** Official data gives the size: a share, a record, a change.
5. **Write.** From the ledger, following the six questions.
6. **Judge.** A second model reads every sentence against the words it cites. Not supported: the sentence is refused, or a person reads it. This comes on top of the validator and never replaces it.
7. **Show.** Tap a sentence: the source's words, the other outlets, the calculation, the judge's result. This is what nobody else shows, and the part people will talk about.

## Measured on 30 December 2026 (Abdelah's PC, prototype in .cache/engine/brain/)

| Test | Result |
| --- | --- |
| Meaning model (all-MiniLM-L6-v2, Apache-2.0, 23 MB) on 1,030 headlines | 4.6 s |
| Same events our grouping had split | found, for example, two reports of 14,000 Ebola cases and two of 75,000 dead in Gaza |
| Its 52 closest pairs outside the Cuba story, read by hand | about 25 right, 17 wrong, 10 unclear: good at proposing, not at deciding |
| Judge (nli-deberta-v3-xsmall, Apache-2.0, 87 MB) deciding "same event" | poor: 7 of 25 |
| Judge on 13 captions written as a test, 9 of them false | 13 of 13 right, 34 ms each. "$31 billion" for $3.1 billion was caught |
| Judge on 53 captions of our own films | 28 passed, 25 flagged. 11 flags came from the outlet's name we add to the text. One was a real gap: "Havana's harbour" isn't in the words "The world answers" cites. Most others are summaries of several quotes, which a person must read |

Small tests, labelled by one reader. Not yet proven on a week of news.

## What it doesn't do

- It doesn't write deep analysis. A larger open writing model may fit in 16 GB, with the judge behind it. That is a separate experiment, not a promise.
- The judge can be wrong both ways. It may stop a sentence, never approve one that the validator refuses.
- Outlets' article text is still not collected (ADR-0017).

## Order of work

1. The judge in the checks for hand-made films and in the news job, first only reporting. Read a week of its flags.
2. Meaning proposals plus our rules in the grouping. Goes live only if it beats today's grouping on a labelled set, with no new wrong merges.
3. The ledger, then official documents, then "tap a sentence".
4. The writing model experiment.

**Cost:** one dependency (@huggingface/transformers, Apache-2.0, 487 MB installed with its runtime, only in the news job and never in the site), 110 MB of models kept in the job's cache, and some seconds per run. Texts chosen or checked by a model say so on the page.
