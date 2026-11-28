import type { Context } from 'hono';
import { badRequest } from './errors';

/** Reads a JSON body, treating an empty body as `{}`. */
export async function jsonBody(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest('invalid_json', 'Request body is not valid JSON');
  }
}

export function idParam(c: Context, name = 'id'): number {
  const raw = c.req.param(name);
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw badRequest('invalid_id', `Invalid ${name}`);
  return n;
}

/** Parses `?criteria=<json>` (or returns {}). */
export function jsonQuery(c: Context, name: string): unknown {
  const raw = c.req.query(name);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw badRequest('invalid_json', `Query parameter "${name}" is not valid JSON`);
  }
}
