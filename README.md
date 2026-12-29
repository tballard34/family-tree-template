# Family Tree Template

A sourced, phone-first static family tree site: a fan chart of ancestors, a navigable family tree of relatives, an artifact gallery with record highlight zoom, a timeline, an interactive map, written stories with footnotes, and open family questions. Every fact links to its source.

**Live demo (fictional sample family):** https://family-tree-template.vercel.app _(try unlocking close relatives with `sample-family`)_

> **Sample data notice:** This repository ships with **fictional temporary sample data** (the invented Linden, Halstead, Navarro, and Marlowe families) so you can run, explore, and test every feature right away. None of the sample people, records, places, or images represent real individuals. **Make your copy of this repository private before adding real family data, conversations, or a real family password.**

## Features

- **Phone-first, static, zero-backend:** React 19, TypeScript, Tailwind CSS, and D3, built with Vite into plain static files. No server, database, login, API key, or environment variable.
- **View from any relative's perspective:** Open `/ruth`, `/elena`, `/mateo`, `/clara`, etc. (or use the title menu in the top-left corner) to recenter the fan chart, relationship labels, stories, and map on that person.
- **Built-in evidence & privacy guardrails:** The build script (`scripts/merge.ts` + `scripts/lib.ts`) validates every branch JSON and refuses to build if a deceased person lacks sources, has an impossible lifespan or parent age, forms an ancestor loop, or leaks dates/stories on living people or names of password-protected relatives.
- **Client-side password-locked close family:** Relatives marked `familyOnly: true` are excluded from the public JSON bundles and encrypted at build time with AES-256-GCM + PBKDF2 (`scripts/merge.ts` / `src/lib/family.ts`). Try unlocking the sample close family with `sample-family`.
- **Dynamic social preview cards:** `scripts/build.ts` and `scripts/story-cards.ts` generate surname-specific Open Graph cards and story cards at build time so texted links show the relevant family name or story artwork.
- **Agent-ready workflow:** Rules and stop-hooks for Claude Code, Codex, and Cursor are managed in `.rulesync/` (`just rulesync`), alongside `RESEARCH.md` and `research/notes/RULES.md` for disciplined AI-assisted genealogy research.
- **Automated browser & performance verification:** `scripts/perf-check.ts` enforces gzipped bundle budgets, critical-path isolation, and CSP script hashes; `just bombadil` runs property-based browser checks across six viewport sizes.

## Run it locally

You need **Node 24**, **pnpm**, and **[just](https://just.systems)**.

```sh
just setup    # install dependencies
just local    # dev server at http://localhost:5199
just check    # format, rulesync, unit tests, data validation, lint, types, build, and perf budgets
just bombadil # click around the built site at six screen sizes (~1 min)
just          # list all commands
```

## Swap in your own family

1. **Create a private repository** from this template before adding real relatives or family conversations.
2. **Edit [`src/family-config.ts`](src/family-config.ts):**
   - Set `rootId`, `familySurname`, `siteTitle`, `siteUrl`, `contactName`, and `passwordSalt`.
   - Clear `demoPasswordHint` (`""`).
   - Optionally set `analyticsHost` (for Vercel Web Analytics) and `feedbackForm` (a Google Form URL + prefill `entry.<id>` field for “Know something?” buttons).
3. **Replace the sample data in `research/`:**
   - Replace `research/00-sample-family/`, `research/10-sample-cousins/`, and `research/chapters.json` with your own branches and stories.
   - Replace `research/family-password.txt` with your own family password.
   - Replace the sample images in `public/artifacts/` and remove `public/artifacts/00-sample/`.
   - Update `src/lib/mysteries.ts` (or set it to `[]` to hide the Mysteries tab).
   - Optionally add short family films in `src/lib/films.ts` and `public/films/` (the Videos tab appears automatically when `films` is non-empty).
4. **Update metadata and routing:**
   - Update the title, Open Graph tags, and domain in `index.html`, `public/site.webmanifest`, and `vercel.json`.
   - Replace `public/og.png` with your own surname card (or adapt `scripts/story-cards.ts`).
   - Update the search keywords in `bombadil/specification.ts` to match your family.
5. **Run `just check` and `just bombadil`**, then deploy to Vercel (or any static host).

## Where things are

| Path                            | What it is                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `src/family-config.ts`          | Single settings file for family name, root person, password salt, and optional form/analytics                  |
| `research/<branch>/branch.json` | People, events, sources, artifacts, and leads for one branch of the family _(currently fictional sample data)_ |
| `research/chapters.json`        | Written stories with footnotes shown on the Summary tab _(currently fictional sample data)_                    |
| `research/family-password.txt`  | Passphrase used at build time to encrypt `familyOnly` relatives _(currently `sample-family`)_                  |
| `research/<branch>/log.md`      | What was searched, identity arguments, and dead ends                                                           |
| `research/notes/`               | Templates for working notes, research helper rules, `PRIVATE.md`, and family conversations                     |
| `public/artifacts/`             | Record scans, photos, and maps _(currently generated fictional sample placeholders)_                           |
| `src/`                          | React + D3 frontend                                                                                            |
| `scripts/`                      | Data validation & merge, thumbnails, GEDCOM import, OG cards, map builder, perf budgets                        |
| `.rulesync/`                    | Source of truth for `AGENTS.md`, `CLAUDE.md`, and coding-agent stop hooks                                      |
| `bombadil/`                     | Property-based browser test runner and specification across six screen sizes                                   |

## Importing a GEDCOM file

To bring in an existing family tree export, list its people first and then link a matching person ID into a new branch:

```sh
just import-gedcom tree.ged 20-maternal
just import-gedcom tree.ged 20-maternal I12=halstead-ruth
```

Imported records are automatically marked as `compiled tree` / `probable` until verified against primary sources, and anyone who may be living is stripped to name-only.

## Map basemap

The vector basemap in `src/assets/map.json` is built from public-domain [Natural Earth](https://www.naturalearthdata.com) data with no place labels, so only your family's places appear labeled. Adding new family places doesn't require rebuilding it. If your family lived in countries outside the default highlight set, edit `FAMILY` and `nearHome` in `scripts/map-data.ts` and run `just map-data`.

## Agent rules and hooks

`AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, and `.codex/hooks.json` are generated from `.rulesync/`. Edit files in `.rulesync/` and run `just rulesync` to regenerate them. The stop hook (`.rulesync/hooks/check.ts`) runs `oxlint`, `oxfmt --check`, and `tsc --noEmit` automatically when a coding agent finishes editing files.

## Privacy model

- **Living people** (`living: true`): name only — no birth dates, places, events, or stories. Enforced by `scripts/lib.ts` and `bombadil/specification.ts`.
- **Close family behind a password** (`familyOnly: true`): excluded from public JSON (`src/data/fan.json`, `src/data/rest.json`), with an automated leak check that fails the build if any `familyOnly` name or ID still appears in public output. Encrypted into `src/data/family.json` using PBKDF2 (600,000 SHA-256 rounds) + AES-256-GCM. Because anyone can download the encrypted file and try offline guesses, keep `familyOnly` entries to names only and use a strong passphrase for real families.
- **No external fonts or trackers by default:** Inter and Newsreader are self-hosted via `@fontsource-variable/*`, enforced by a strict `Content-Security-Policy` in `vercel.json`.
