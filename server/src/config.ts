import os from 'node:os';
import path from 'node:path';

export const HOST = '127.0.0.1';

export function loadConfig(env = process.env) {
  const dataDir = env.PLANNER_DATA_DIR ?? path.join(os.homedir(), '.jira-clone');
  const port = Number(env.PORT ?? 4317);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  // Built web app to serve; e2e points this at its own build so `npm run check` never
  // rebuilds the copy a running planner serves (PLAN-7).
  const webDir = env.PLANNER_WEB_DIR ? path.resolve(env.PLANNER_WEB_DIR) : undefined;
  return { dataDir, port, production: env.NODE_ENV === 'production', webDir };
}
