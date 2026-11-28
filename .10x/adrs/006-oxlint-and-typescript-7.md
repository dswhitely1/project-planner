# ADR-006: Lint with oxlint (+ tsgolint) and compile-check with TypeScript 7

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** tooling
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
TypeScript was pinned to ~6.0.3 because typescript-eslint (latest 8.74.0 and canary 8.74.1-alpha.7) only supports `typescript <6.1.0`: it depends on the JS compiler API that TS 7 (Go-native) no longer exposes. The user chose to move to TS 7 now. ESLint is only used for linting; no other tool here uses the `typescript` JS API (Vite/Vitest use oxc/rolldown, tsx and drizzle-kit use esbuild, Playwright uses Babel).

## Decision
- **Typecheck:** `typescript@7` (native `tsc`), same per-package `tsc -p … --noEmit` setup.
- **Lint:** replace ESLint + typescript-eslint + eslint-plugin-react-hooks with **oxlint**, using **oxlint-tsgolint** (built on typescript-go) for type-aware rules. Config lives in `.oxlintrc.json`.
- **Rule parity:** keep every rule we relied on: recommended correctness, `no-unused-vars` (underscore-ignored), `typescript/consistent-type-imports`, `react/rules-of-hooks`, `react/exhaustive-deps`, `react/set-state-in-effect`, `react/preserve-manual-memoization`.
- **New type-aware rules:** `typescript/no-floating-promises`, `typescript/no-misused-promises`.
- Prettier unchanged.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Stay on TS 6 + ESLint until typescript-eslint supports TS 7 | Zero work; mature ecosystem | Indefinite pin; no type-aware linting today | User chose to move now |
| Biome | Fast, lint + format in one | Not type-aware via tsc; would also replace Prettier (bigger change); React Compiler rule coverage uncertain | oxlint keeps parity with fewer moving parts |
| TS 7 for `tsc`, TS 6 aliased for ESLint | Keeps ESLint | Two compilers; fragile module resolution; typescript-eslint resolves `typescript` by name | Brittle hack |

## Consequences
### Positive
- No version pin; faster typecheck and lint.
- Gains type-aware promise rules we didn't have.

### Negative
- oxlint's rule names and config differ from ESLint's; some ESLint plugins have no equivalent (none in use here).
- tsgolint is newer than typescript-eslint, so it may have rough edges.

### Risks
- **TS 7 may flag new errors or reject options.** Mitigation: fix them in this change; `npm run check` is the gate.
- **tsgolint false positives.** Mitigation: per-line disables with a reason, reviewed in the diff.

## Dependencies
- Supersedes the "TS pinned ~6.0.3" decision in `decisions/staff-engineer/daily-planner.md`.
