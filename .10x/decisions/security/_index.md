# Security — Decisions Index

## Cross-cutting principles
- No-auth local app: Host allowlist, exact Origin allowlist on writes, JSON-only bodies, no CORS.
- CSP + anti-framing on every response; sanitized markdown; private data dir (0700/0600).

## Active features
- [daily-planner](daily-planner.md): threat model, decisions; PASS
