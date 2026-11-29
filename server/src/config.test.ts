import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('has no web dir override by default', () => {
    expect(loadConfig({}).webDir).toBeUndefined();
  });

  it('takes PLANNER_WEB_DIR as an absolute path (e2e builds into its own dir, PLAN-7)', () => {
    expect(loadConfig({ PLANNER_WEB_DIR: 'web/dist-e2e' }).webDir).toBe(
      path.resolve('web/dist-e2e'),
    );
  });
});
