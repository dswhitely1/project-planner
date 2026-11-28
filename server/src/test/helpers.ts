import { createApp } from '../app';
import { createTestDb, type Db } from '../db/client';

export function setup() {
  const db = createTestDb();
  const app = createApp({ db });
  const call = async <T = unknown>(method: string, path: string, body?: unknown) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  };
  return { db, app, call };
}

export type Ctx = ReturnType<typeof setup> & { db: Db };
