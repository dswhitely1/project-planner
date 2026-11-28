import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { z } from 'zod';

export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: ContentfulStatusCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (what: string) => new AppError('not_found', 404, `${what} not found`);
export const conflict = (code: string, message: string, details?: unknown) =>
  new AppError(code, 409, message, details);
export const badRequest = (code: string, message: string, details?: unknown) =>
  new AppError(code, 400, message, details);

export function parseOrThrow<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new AppError('validation_error', 400, 'Invalid input', r.error.issues);
  }
  return r.data;
}
