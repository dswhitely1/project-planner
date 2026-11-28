import os from 'node:os';
import path from 'node:path';

export const HOST = '127.0.0.1';

export function loadConfig(env = process.env) {
  const dataDir = env.PLANNER_DATA_DIR ?? path.join(os.homedir(), '.jira-clone');
  const port = Number(env.PORT ?? 4317);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  return { dataDir, port, production: env.NODE_ENV === 'production' };
}
