# Planner runbook

The planner is one local Node process (`npm start`) on `127.0.0.1:4317`. All of its state is in the data directory, `~/.jira-clone/` by default (`PLANNER_DATA_DIR` overrides it):

| Path                                          | What                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| `planner.db` (+ `-wal`, `-shm` while running) | The database. **This is your data.**                                          |
| `backups/planner-<timestamp>.db`              | Automatic pre-migration backups (newest 5) and manual `npm run backup` copies |
| `logs/server.log` (+ `.1`–`.3`)               | Server log, rotated at 5 MB                                                   |

**Health check:** `curl -s http://127.0.0.1:4317/api/health` returns `{"ok":true}`.

---

## Upgrade

```sh
npm run backup                         # belt and braces; startup also backs up before migrating
git pull
npm ci
npm run build
# restart: Ctrl-C and `npm start`, or if using launchd:
launchctl kickstart -k gui/$(id -u)/local.planner
```

If migrations run, the log shows `Pre-migration backup written to …`.

## Roll back an upgrade

Migrations only go forward. To go back to an older version, restore the database that the older version used:

```sh
# 1. stop the planner (Ctrl-C, or: launchctl bootout gui/$(id -u)/local.planner)
git checkout <previous-commit-or-tag>
npm ci && npm run build
npm run restore -- ~/.jira-clone/backups/planner-<timestamp-just-before-upgrade>.db
npm start
```

`npm run restore` refuses to run while the planner is up. It verifies the backup with `PRAGMA integrity_check`, saves the current DB to `backups/` first, and removes stale WAL/SHM files.

---

## Incidents

### The planner won't start

Read the last lines of `~/.jira-clone/logs/server.log` (or the terminal). Then match the message:

| Message                                                                                    | Cause                                                   | Fix                                                                                        |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Port 4317 is already in use`                                                              | Another planner instance, or another app                | `lsof -nP -iTCP:4317 -sTCP:LISTEN` to find it. Stop it, or run with `PORT=4320 npm start`. |
| `Data directory is not writable`                                                           | Permissions or full disk                                | `ls -ld ~/.jira-clone` should show `drwx------` owned by you. Check `df -h ~`.             |
| `Failed to open or migrate database` / `file is not a database` / `failed integrity check` | DB damaged (e.g. disk issue, file copied while running) | See **Database corrupted** below.                                                          |
| `Cannot find module` / tsx errors                                                          | Dependencies not installed after a pull                 | `npm ci && npm run build`                                                                  |
| Blank page at `http://127.0.0.1:4317`                                                      | Web app not built                                       | `npm run build`, then restart                                                              |

### A migration failed during an upgrade

The pre-migration backup was taken **before** the failure. Fix or roll back the code (see **Roll back an upgrade**), then restore that backup with `npm run restore -- <file>`.

### Database corrupted

1. Stop the planner.
2. List backups, newest last: `ls -1 ~/.jira-clone/backups/`.
3. `npm run restore -- ~/.jira-clone/backups/<newest>.db`. The damaged file is kept as `backups/planner-corrupt-*.db` or a timestamped copy.
4. `npm start`. Anything changed since that backup is lost. If you need it, the damaged copy can sometimes be salvaged with `sqlite3 damaged.db .recover | sqlite3 recovered.db`.

### Search results look wrong or stale

The full-text index is kept in sync by triggers. To rebuild it, stop the planner and run:

```sh
sqlite3 ~/.jira-clone/planner.db "INSERT INTO issues_fts(issues_fts) VALUES('rebuild');"
```

### Changes made elsewhere don't show up live, or the app hangs

Live updates come over one long-lived connection per tab (`GET /api/events`, ADR-011).

- **Hangs with several tabs open:** each planner tab holds one connection, and the browser allows about 6 per server. Close extra planner tabs, keeping one.
- **No live updates:** check the stream directly. `curl -N http://127.0.0.1:4317/api/events` should print `event: ready` and then an `event: change` line whenever something is edited. If it does, reload the tab. The tab also reconnects by itself within about 2 s after a server restart and then refetches everything.
- **Blank page after an upgrade or rebuild:** restart once (`npm run build && npm start`). Since PLAN-7 the server reads `index.html` fresh and returns 404 for stale asset URLs, so later rebuilds don't blank the page.

### The UI shows "Origin not allowed" or "Host not allowed"

The server only accepts its own origin (`http://127.0.0.1:<port>`, `http://localhost:<port>`), plus the Vite dev server on `:5173` outside production. Open the app at one of those URLs, not through a proxy or a custom hostname.

---

## Backups: recommended habit

Startup backups only happen when there's a migration. For routine protection, back up regularly, e.g. weekly with cron or launchd:

```sh
cd /path/to/jira-clone && npm run -s backup
```

Manual backups are kept up to 20. Copy `~/.jira-clone/backups/` to Time Machine or other storage. The data directory is private (0700), so only your user can read it.
