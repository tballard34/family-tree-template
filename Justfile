# List all commands
default:
    just --list --unsorted

# =============================================================================
# Setup
# =============================================================================

# Install dependencies
setup:
    pnpm install

# =============================================================================
# Run and publish
# =============================================================================

# Run the site at http://localhost:5199
local:
    pnpm run dev

# Build the site into dist/, the same way Vercel does
build:
    pnpm run build

# Serve the built site at http://localhost:5198
preview:
    pnpm run preview

# Publish from this computer (pushing to main does this automatically when connected to Vercel)
deploy-prod:
    vercel build --prod && vercel deploy --prebuilt --prod --yes

# =============================================================================
# Lint, format, types and tests
# =============================================================================

# Lint, fixing what can be fixed
lint:
    pnpm exec oxlint --fix

# Lint without changing files
lint-check:
    pnpm run lint

# Format
format:
    pnpm exec oxfmt

# Check formatting without changing files
format-check:
    pnpm exec oxfmt --check

# Check types
type-check:
    pnpm run typecheck

# Run the unit tests (just test kin runs only the files with kin in the name)
[positional-arguments]
test *args:
    pnpm exec vitest run "$@"

# Lint and format, fixing what can be fixed
fix: lint format

# Everything to run before a push: format, agent rules, unit tests, then the full build (data, lint, types, perf)
check: format-check rulesync-check test build

# =============================================================================
# Performance
# =============================================================================

# Check build payload budgets, critical path, CSP hash and thumbnail hygiene (run after build)
[positional-arguments]
perf *args:
    node scripts/perf-check.ts "$@"

# Inspect every JS/CSS/JSON chunk and its top module contributors
perf-bundle:
    node scripts/perf-bundle.ts

# =============================================================================
# Family data
# =============================================================================

# Check and merge research/ into the data the site loads
data:
    pnpm run data

# Check one branch while working on it (just check-branch 00-sample-family)
check-branch branch:
    node scripts/check-branch.ts {{branch}}

# Bring in a relative's GEDCOM file; without links it lists the people in it
[positional-arguments]
import-gedcom *args:
    node scripts/import-gedcom.ts "$@"

# Remake the map behind the family's places (coastlines, states and counties, water)
map-data:
    node scripts/map-data.ts

# =============================================================================
# Agent rules
# =============================================================================

# Regenerate AGENTS.md, CLAUDE.md and the agent hooks from .rulesync/
rulesync:
    pnpm exec rulesync generate

# Check the generated agent files are up to date
rulesync-check:
    pnpm exec rulesync generate --check

# =============================================================================
# Bombadil
# =============================================================================

# just bombadil --time 3m 390x664 spends longer on one size; bombadil/run.ts lists the other options.
# Build the site and click around it at six screen sizes, looking for errors and broken layout
[positional-arguments]
bombadil *args: _bombadil-ready
    node bombadil/run.ts "$@"

# Look through the last run at one size, step by step
bombadil-inspect size="390x664":
    cd bombadil && pnpm exec bombadil browser inspect ../tmp/bombadil/{{size}}/trace.bin

_bombadil-ready:
    cd bombadil && pnpm install --frozen-lockfile --silent
    pnpm exec tsc -p bombadil
