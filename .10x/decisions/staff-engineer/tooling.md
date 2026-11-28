# Staff Engineer — tooling (ADR-006)

**Date:** 2026-11-28

## Change
- Removed: eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, globals, `eslint.config.js`.
- Added: `typescript@^7.0.2`, `oxlint@^1.95.0`, `oxlint-tsgolint@^7.0.2009`, `.oxlintrc.json`.
- `npm run lint` = `oxlint --type-aware --deny-warnings`.

## Rule parity + additions
- Kept: correctness category, no-unused-vars (`^_` ignored), consistent-type-imports, rules-of-hooks, exhaustive-deps, set-state-in-effect, preserve-manual-memoization.
- New (type-aware): no-floating-promises, no-misused-promises; tsgolint defaults such as require-array-sort-compare, unbound-method, no-meaningless-void-operator.
- Verified active with a planted probe: conditional hook and floating promise both flagged.

## Findings fixed in the migration
- `issues/service.ts`: label-ID sort used the default lexicographic compare. Harmless for the equality check, but now numeric.
- `web/src/lib/store.ts`: `use` depended on `this`, so destructuring would break it. Rewritten with closures.
- BacklogPage memo: replaced an exhaustive-deps suppression with honest dependencies.
- Tests: removed `void x` placeholders; explicit string comparators.

## Results
- TS 7 typecheck: 0 errors, no config changes needed, about 0.6 s for all 4 packages.
- `npm run check`: PASS (110 unit/integration, 7 e2e).
