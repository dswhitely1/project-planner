import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { backupDatabase, openSqlite } from './client';

export class RestoreError extends Error {}

/** True if `file` opens as SQLite and passes `PRAGMA integrity_check`. */
export function isHealthySqlite(file: string): boolean {
  try {
    const db = new Database(file, { readonly: true, fileMustExist: true });
    try {
      const row = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
      return row.integrity_check === 'ok';
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

/**
 * Replaces `<dataDir>/planner.db` with `backupFile`. The server must be stopped.
 * The current DB (if any) is backed up first, and stale WAL/SHM files are removed
 * so SQLite can't replay old pages over the restored file.
 */
export async function restoreDatabase(
  dataDir: string,
  backupFile: string,
): Promise<{ safetyCopy: string | null }> {
  const src = path.resolve(backupFile);
  if (!fs.existsSync(src)) throw new RestoreError(`Backup not found: ${src}`);
  if (!isHealthySqlite(src)) throw new RestoreError(`Not a healthy SQLite database: ${src}`);

  const target = path.join(dataDir, 'planner.db');
  let safetyCopy: string | null = null;
  if (fs.existsSync(target)) {
    try {
      const current = openSqlite(target);
      safetyCopy = await backupDatabase(current, dataDir, 20);
      current.close();
    } catch {
      // Current DB is unreadable (e.g. corrupted): keep a raw copy instead.
      safetyCopy = path.join(dataDir, 'backups', `planner-corrupt-${Date.now()}.db`);
      fs.copyFileSync(target, safetyCopy);
    }
  }
  for (const suffix of ['-wal', '-shm']) fs.rmSync(`${target}${suffix}`, { force: true });
  fs.copyFileSync(src, target);
  fs.chmodSync(target, 0o600);
  return { safetyCopy };
}
