# Security — daily-planner

**Date:** 2026-11-28
**Audit:** `.10x/reviews/2026-11-28-security-review.md`

## Threat model (summary)
No auth by design: single user, loopback-only. Defences, in order:
1. Bind 127.0.0.1.
2. Host allowlist (DNS rebinding).
3. Exact Origin allowlist on writes (CSRF from other sites and other localhost ports).
4. JSON-only bodies (forces CORS preflight; no CORS headers are ever sent).
5. CSP + frame-ancestors none (XSS and clickjacking defence in depth).
6. Sanitized markdown (raw HTML escaped, DOMPurify).
7. Parameterized SQL and quoted FTS terms.
8. Private file permissions.

## Decisions
- Origin allowlist computed at startup in `main.ts` (`localOrigins([port] or [port, 5173])`). Tests without an allowlist fall back to "any loopback origin".
- CSP permits `style-src 'unsafe-inline'` because React and dnd-kit set inline style attributes. Scripts are `'self'` only.
- Remote images are blocked by CSP as an anti-beacon measure. If image embedding is ever wanted, add an explicit opt-in allowlist via an ADR.

## Status
PASS: 2 medium and 6 low/info findings fixed (commit eb90890). No open findings.

## Addendum (2026-11-28): body detection regression
The Phase 5 guard change made every real DELETE return 415. Fixed: body presence is now RFC 9112 based (Content-Length/Transfer-Encoding). CSRF posture unchanged. See `reviews/2026-11-28-incident-delete-415.md`. New rule: transport-level guards are tested against the real server (`e2e/api.spec.ts`).

## Addendum (2026-11-28): dependency advisory closed
- `drizzle-kit@0.31.11` (latest stable) declares `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` (deprecated, merged into tsx), which pins `esbuild ~0.18.20` (GHSA-67mh-4wv8-2f99).
- drizzle-kit's shipped code (`bin.cjs`, `api.js`) never references `@esbuild-kit`; it's a dead declared dependency.
- **Fix:** root `package.json` `overrides: { "@esbuild-kit/core-utils": { "esbuild": ">=0.25.0" } }` (dedupes to the tree's patched esbuild).
- **Verified:** `npm audit` 0 vulnerabilities; `npm ls` valid; clean `npm ci` OK; `drizzle-kit generate` and `check` work.
- **Rejected:** drizzle-kit 1.0 RC (needs pre-release drizzle-orm and a new migration format) and the `audit fix --force` downgrade to drizzle-kit 0.18.
- **Remove the override** once a stable drizzle-kit drops `@esbuild-kit`.

## Addendum (2026-11-28): MCP server (ADR-008)
- **No new network surface.** The MCP server is a stdio child process of Claude Code running as the user; it only makes outbound HTTP to the loopback API, so it's subject to the same server-side rules.
- Node fetch sends no `Origin`, so the write guard treats it like any local non-browser client (unchanged threat model: same-user local processes are trusted).
- **No delete tools.** Writes are non-destructive and permission-prompted per tool in Claude Code.
- `.mcp.json` contains no secrets.

## Addendum (2026-11-28): activity actor (ADR-009)
`X-Planner-Actor` is self-asserted attribution, not authentication. It is validated (`^[a-z0-9-]{1,32}$`, else 400). Cross-origin pages can't send it without a CORS preflight, which is never approved, so remote sites can't forge attribution. Local same-user processes are trusted (unchanged).
