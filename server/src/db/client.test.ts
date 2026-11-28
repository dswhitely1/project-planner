import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { backupDatabase, createTestDb, openDatabase, openSqlite } from './client';

const dirs: string[] = [];
function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-test-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe('database', () => {
  it('applies migrations to an in-memory db, including FTS', () => {
    const db = createTestDb();
    const tables = db.$client
      .prepare("SELECT name FROM sqlite_master WHERE type IN ('table') ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);
    expect(tables).toEqual(expect.arrayContaining(['issues', 'projects', 'issues_fts']));
  });

  it('creates a fresh on-disk db without a backup', async () => {
    const dir = tmpDir();
    const { backupPath, db } = await openDatabase(dir);
    expect(backupPath).toBeNull();
    expect(fs.existsSync(path.join(dir, 'planner.db'))).toBe(true);
    db.$client.close();
  });

  it('backs up an existing db when migrations are pending', async () => {
    const dir = tmpDir();
    // An existing DB with no migrations applied yet.
    openSqlite(path.join(dir, 'planner.db')).close();
    const { backupPath, db } = await openDatabase(dir);
    expect(backupPath).not.toBeNull();
    expect(fs.existsSync(backupPath!)).toBe(true);
    db.$client.close();
    // Re-open: nothing pending, no new backup.
    const again = await openDatabase(dir);
    expect(again.backupPath).toBeNull();
    again.db.$client.close();
  });

  it('refuses to open a corrupted database', async () => {
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'planner.db'), Buffer.alloc(8192, 7));
    await expect(openDatabase(dir)).rejects.toThrow();
  });

  it('keeps only the newest N backups', async () => {
    const dir = tmpDir();
    const sqlite = openSqlite(path.join(dir, 'planner.db'));
    for (let i = 0; i < 4; i++) {
      await backupDatabase(sqlite, dir, 2);
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(fs.readdirSync(path.join(dir, 'backups'))).toHaveLength(2);
    sqlite.close();
  });
});
