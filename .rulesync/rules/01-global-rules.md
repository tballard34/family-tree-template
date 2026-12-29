---
root: true
targets:
  - agentsmd
  - claudecode
description: "Always apply: evidence and privacy rules, writing, publishing, and where the agent rules live."
globs:
  - "**/*"
---

# Working on the family tree

This is a static, sourced family tree site built for relatives, mostly on phones. The repository ships with clearly labeled fictional sample data (the Linden family) so you can run and test everything out of the box before swapping in your own family.

## If you connect a family feedback form

If you configure `feedbackForm` in `src/family-config.ts` (for example, a Google Form whose answers go to a private Google Sheet):

- Nothing should go from the form straight to the site by itself. Save an answer in `research/notes/conversations/` first, then verify and cite it like anything else a relative says.
- Keep the response sheet and form edit link private. Never commit raw form links or private answers to a public repository.

## Rules

- Read `README.md` for the stack and `RESEARCH.md` for the evidence, privacy and writing rules before changing data.
- Every fact needs a source. Parent links are `proven` or `probable`; weaker ones go in `leads`.
- Living people appear by name only. Don't look up private people who may be alive.
- Keep display names the family uses via `callNameOverrides` in `src/family-config.ts`.
- When you add people, update their timeline events, sources and stories in the same pass. Stories are plain, specific, short and few.
- **Make your repository private before adding real family data.** Research logs, family conversations and `research/family-password.txt` belong in a private repo, and nothing listed in `research/notes/PRIVATE.md` may go on the public site.
- `research/notes/` holds working notes, reports and family conversations. Read its `README.md` first. Put anything worth keeping there, not in `tmp/`.
- When a relative tells you something about the family, even in chat, save their words in `research/notes/conversations/` and cite it as a source.
- What relatives say isn't all certain. Keep “I think” as “I think”, leave guesses off the site, and write “I don't know” in the log so nobody asks again.
- When you ask the family a question, on the site or in chat, say who it is about, whose side they are on and how they are related. Don't assume relatives know maiden names.
- Before pushing to `main`: `just fix`, then `just check`, and look at the change on a phone-sized screen.
- When several agents work on the repo at once, make changes in your own git worktree, not the shared main folder, and commit only your own files. If `main` has moved, rebase onto it and run `just check` again before pushing. Never force-push.
- The `Justfile` lists the commands. Use `pnpm`, never `npm` or `yarn`.
- Everything is TypeScript, scripts included: Node 24 runs `scripts/*.ts` directly.
- After changing code, `just lint-check`, `just format-check` and `just type-check` must pass. oxlint and oxfmt only; don't add ESLint, Prettier or ast-grep. A stop hook runs all three when an agent finishes.
- Unit tests are few, on purpose: `just test` covers the data checks (`scripts/lib.test.ts`) and relationship names (`src/lib/kin.test.ts`). Add one only for logic that is easy to get wrong and hard to see on screen, and only if you can name the bug that would make it fail. Don't test what a type already guarantees, what a mock was told to return, or a copy of the code's own formula.
- If a built-in oxlint rule can check a convention, turn it on in `.oxlintrc.json`, fix what it finds, and keep the prose here short.
- Keep changes small: the simplest solution that works, no code kept for backward compatibility, no unrelated cleanup, and leave existing comments alone.
- Dependencies are pinned to exact versions at least a day old (`.npmrc`, `pnpm-workspace.yaml`). Upgrade React, Vite, TypeScript or Tailwind to a new major version on its own, not with routine updates.
- For layout, use the `phone:` and `short:` (phone held sideways) variants from `src/index.css`, not `max-md:`, and look at both.
- After a change to layout or navigation, run `just bombadil` (about a minute) and read `tmp/bombadil/summary.md`. A failed check is a claim: look at its screenshot, then fix the site, or fix the check in `bombadil/specification.ts` if the check is wrong. Never loosen a check just to pass.
- There are no GitHub Actions by default. The build runs data checks, lint, types and payload budgets (`scripts/perf-check.ts`), so a failed build leaves the live site as it was. Use `just perf` and `just perf-bundle` to inspect sizes.
- Style with Tailwind utilities and the named colors in `src/index.css` (`bg-surface`, `text-accent`), never raw color values, so dark mode keeps working.
- Don't put information in a hover tooltip: phones have no hover. Show it on screen, and give icon-only buttons an `aria-label`. Never remove the keyboard focus outline set in `src/index.css`.
- What is open on screen lives in the address (`src/lib/url-state.ts`), so it can be linked to.
- Work for later goes in `tasks/`, one kebab-case Markdown file each. Check its assumptions against the code before starting, and don't invent requirements or estimates.
- `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json` and `.codex/` are generated. Edit `.rulesync/`, then run `just rulesync`.
