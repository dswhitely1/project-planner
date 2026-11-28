# Security Review — daily-planner

**Date:** 2026-11-28
**Reviewer:** independent security pass with live probing (curl against a running server, XSS payload tests), then fixes.
**Threat model:** single user, no auth, bound to 127.0.0.1. Adversaries:
- hostile web pages in the user's browser (CSRF, DNS rebinding, framing, cross-origin reads)
- hostile content pasted into issues (stored XSS, beacons)
- injection into SQL / FTS5
- other local OS users reading data

**Result:** PASS after fixes. No critical or high findings.

## Findings and resolution
| # | Severity | Finding | Fix (commit eb90890) | Regression test |
|---|---|---|---|---|
| 1 | Medium | Origin check ignored the port, so any `http://localhost:<any>` page (dev servers, notebooks) could write. | Exact-origin allowlist: the app's own port, plus Vite 5173 outside production. | `lib/guards.test.ts` |
| 2 | Medium | No anti-framing or security headers (clickjacking). | CSP (`default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; …`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP. | `guards.test.ts`, plus a browser console sweep showing no unintended violations |
| 3 | Low | NUL byte in search caused a 500 (FTS string error). | Control characters stripped in `toFtsQuery`. | `guards.test.ts` |
| 4 | Low | `q` bypassed the criteria schema (no 200-char limit). | `q` is merged and then validated. | `guards.test.ts` |
| 5 | Low | No body size limit. | Hono `bodyLimit` of 1 MB on `/api/*` returns 413. | `guards.test.ts` |
| 6 | Low | Remote images in markdown could beacon. | CSP `img-src 'self' data:` (verified blocked in a real browser). | console sweep |
| 7 | Low | Data, logs, and backups were world-readable (0644/0755). | `umask 077` and data dir chmod 0700. Verified 0700 dirs and 0600 files. | manual |
| 8 | Info | Content-Type prefix match (`application/json-evil`). | Exact media-type parse. Body detection no longer relies on headers alone. | `guards.test.ts` |

## Verified blocked
- **Host header:** forged Hosts / DNS rebinding (`evil.com`, `localhost.evil.com`, `127.0.0.1.evil.com`, `0.0.0.0`) are rejected.
- **Origin:** `null` and look-alike origins are rejected.
- **Simple-request CSRF:** text/plain, form-urlencoded, missing content-type, and chunked bodies return 415.
- **Cross-origin reads:** no CORS headers are sent.
- **SQL:** all raw `sql` fragments are parameterized.
- **FTS5:** operators/syntax are neutralized by per-term quoting.
- **Static serving:** path traversal returns index.html.
- **Markdown:** about 29 XSS payloads (javascript:/data:/vbscript: links in many encodings, raw HTML, SVG, iframes, event handlers, DOM clobbering) are escaped or stripped.

## Dependencies
- `npm audit --omit=dev`: 0 vulnerabilities.
- Dev-only: 4 moderate in `esbuild <=0.24.2` via drizzle-kit (GHSA-67mh-4wv8-2f99 affects esbuild's `serve`, which is unused). Accepted; revisit on a drizzle-kit update.

## Residual risk (accepted)
- Any local process running as the same OS user can call the API (no auth by design). Out of scope for a single-user local tool.
- CSP allows `style-src 'unsafe-inline'` (React style attributes). Scripts remain `'self'` only.

## Update (2026-11-28)
The dev-only esbuild advisory is closed via npm `overrides` (details in `decisions/security/daily-planner.md`). `npm audit`: **0 vulnerabilities**.

