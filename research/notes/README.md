# Research notes

Working notes, source logs, and family conversations live here. Nothing in `research/notes/` is bundled into the public website, **so make your repository private before adding real relatives' words or sensitive findings.**

## Suggested reading order when picking up research

1. [`../../RESEARCH.md`](../../RESEARCH.md): evidence, privacy, access, and writing rules.
2. `STATE.md` (create one as you work): a short dated log of what was finished last and what is still open.
3. [`PRIVATE.md`](PRIVATE.md): anything sensitive or unproven that must stay off the public site.
4. `../<branch>/log.md`: searches already tried and dead ends, so nobody repeats them.

## Where to put things

| Kind of note | Where |
| --- | --- |
| Why two people are linked | `parentEvidence` in `../<branch>/branch.json` |
| Unproven possibilities | `leads` in `../<branch>/branch.json` (and `"Still to find"` on the site) |
| What was searched and ruled out | `../<branch>/log.md` |
| What relatives told you, word for word | `conversations/YYYY-MM-DD-topic.md` |
| Sensitive facts kept off the site | `PRIVATE.md` |
| Instructions for AI research helpers | [`RULES.md`](RULES.md) |

## Exporting a research snapshot

The site's runtime bundles omit proven `parentEvidence` and empty fields to keep downloads small. To write a full validated snapshot for offline scripts or analysis:

```sh
node scripts/merge.ts --research
```
