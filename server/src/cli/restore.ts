import { loadConfig } from '../config';
import { RestoreError, restoreDatabase } from '../db/restore';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run restore -- <path/to/backup.db>');
  process.exit(2);
}
const { dataDir, port } = loadConfig();

// Refuse while the server is running: replacing a live SQLite file corrupts it.
try {
  const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
    signal: AbortSignal.timeout(1000),
  });
  if (res.ok) {
    console.error(`The planner is running on port ${port}. Stop it first, then restore.`);
    process.exit(1);
  }
} catch {
  // Not running: good.
}

try {
  process.umask(0o077);
  const { safetyCopy } = await restoreDatabase(dataDir, file);
  if (safetyCopy) console.log(`Previous database saved to ${safetyCopy}`);
  console.log(`Restored ${file} → ${dataDir}/planner.db. Start the planner with: npm start`);
} catch (err) {
  console.error(err instanceof RestoreError ? err.message : err);
  process.exit(1);
}
