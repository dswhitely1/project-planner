import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4318;
// Fresh data dir per run so e2e never touches the real planner.db.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-e2e-'));
// Own build output so e2e never rebuilds web/dist under a running planner (PLAN-7).
const webDir = path.resolve('web/dist-e2e');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run build -w web -- --outDir dist-e2e && npm start',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      PLANNER_DATA_DIR: dataDir,
      PLANNER_WEB_DIR: webDir,
      NODE_ENV: 'production',
    },
  },
});
