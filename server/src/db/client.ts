import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };
/** A Drizzle transaction handle; services accept either a Db or a Tx. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type DbOrTx = Db | Tx;

export const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../drizzle',
);

export function openSqlite(file: string): Database.Database {
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  return sqlite;
}

export function wrap(sqlite: Database.Database): Db {
  return drizzle(sqlite, { schema }) as Db;
}

/** Number of migrations not yet applied to this database. */
export function pendingMigrationCount(sqlite: Database.Database): number {
  const all = readMigrationFiles({ migrationsFolder: MIGRATIONS_DIR });
  const hasTable = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'")
    .get();
  if (!hasTable) return all.length;
  const applied = sqlite.prepare('SELECT hash FROM __drizzle_migrations').all() as {
    hash: string;
  }[];
  const appliedSet = new Set(applied.map((r) => r.hash));
  return all.filter((m) => !appliedSet.has(m.hash)).length;
}

export function runMigrations(db: Db): void {
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });
}

/** Fresh in-memory DB with all migrations applied. For tests. */
export function createTestDb(): Db {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = wrap(sqlite);
  runMigrations(db);
  return db;
}

export interface OpenedDb {
  db: Db;
  backupPath: string | null;
}

/**
 * Opens the on-disk database. If migrations are pending and the DB already
 * has data, takes a backup first (ADR-002), keeping the newest `keepBackups`.
 */
export async function openDatabase(dataDir: string, keepBackups = 5): Promise<OpenedDb> {
  fs.mkdirSync(path.join(dataDir, 'backups'), { recursive: true });
  const file = path.join(dataDir, 'planner.db');
  const existed = fs.existsSync(file);
  const sqlite = openSqlite(file);
  if (existed) {
    const row = sqlite.prepare('PRAGMA quick_check').get() as { quick_check: string };
    if (row.quick_check !== 'ok') {
      sqlite.close();
      throw new Error(
        `Database failed integrity check (${row.quick_check}). ` +
          `Restore a backup from ${path.join(dataDir, 'backups')} with: npm run restore -- <file>`,
      );
    }
  }
  let backupPath: string | null = null;
  if (existed && pendingMigrationCount(sqlite) > 0) {
    backupPath = await backupDatabase(sqlite, dataDir, keepBackups);
  }
  const db = wrap(sqlite);
  runMigrations(db);
  return { db, backupPath };
}

export async function backupDatabase(
  sqlite: Database.Database,
  dataDir: string,
  keep = 5,
): Promise<string> {
  const dir = path.join(dataDir, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(dir, `planner-${stamp}.db`);
  await sqlite.backup(dest);
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^planner-.*\.db$/.test(f))
    .sort();
  for (const f of files.slice(0, Math.max(0, files.length - keep))) {
    fs.rmSync(path.join(dir, f));
  }
  return dest;
}
