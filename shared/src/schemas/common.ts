import { z } from 'zod';

/** Local calendar date, `YYYY-MM-DD`, no timezone. */
export const zLocalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'Invalid calendar date');

export const zId = z.number().int().positive();
export const zColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected #RRGGBB');
export const zTimestamp = z.string();

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

export const ReorderSchema = z.object({ ids: z.array(zId).min(1) });
export type ReorderInput = z.infer<typeof ReorderSchema>;
