import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openSqlite } from './client';
import { isHealthySqlite, restoreDatabase } from './restore';

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-restore-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function dbWith(file: string, value: string) {
  const db = openSqlite(file);
  db.exec('CREATE TABLE t (v TEXT)');
  db.prepare('INSERT INTO t VALUES (?)').run(value);
  db.close();
}
function read(file: string): string {
  const db = new Database(file, { readonly: true });
  try {
    return (db.prepare('SELECT v FROM t').get() as { v: string }).v;
  } finally {
    db.close();
  }
}

describe('restoreDatabase', () => {
  it('restores a backup, keeps a safety copy of the current db, and clears WAL files', async () => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'backups'));
    dbWith(path.join(dir, 'planner.db'), 'current');
    fs.writeFileSync(path.join(dir, 'planner.db-wal'), 'stale');
    const backup = path.join(tmp(), 'old.db');
    dbWith(backup, 'from-backup');

    const { safetyCopy } = await restoreDatabase(dir, backup);
    expect(fs.existsSync(path.join(dir, 'planner.db-wal'))).toBe(false);
    expect(read(path.join(dir, 'planner.db'))).toBe('from-backup');
    expect(safetyCopy && read(safetyCopy)).toBe('current');
  });

  it('refuses a file that is not a healthy SQLite db', async () => {
    const dir = tmp();
    const junk = path.join(dir, 'junk.db');
    fs.writeFileSync(junk, 'not a database');
    expect(isHealthySqlite(junk)).toBe(false);
    await expect(restoreDatabase(dir, junk)).rejects.toThrow(/Not a healthy SQLite/);
    await expect(restoreDatabase(dir, path.join(dir, 'missing.db'))).rejects.toThrow(/not found/);
  });
});
