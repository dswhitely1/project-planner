import path from 'node:path';
import { loadConfig } from '../config';
import { backupDatabase, openSqlite } from '../db/client';

const { dataDir } = loadConfig();
const sqlite = openSqlite(path.join(dataDir, 'planner.db'));
const dest = await backupDatabase(sqlite, dataDir, 20);
sqlite.close();
console.log(`Backup written to ${dest}`);
