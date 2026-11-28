import type { MiddlewareHandler } from 'hono';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function hostnameOf(hostHeader: string): string {
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':')[0] ?? '';
}

/**
 * Blocks DNS-rebinding (non-local Host header) and cross-site writes
 * (non-local Origin on non-GET requests). The server has no auth, so these
 * are the only protection against hostile web pages in the user's browser.
 */
export const localOnly: MiddlewareHandler = async (c, next) => {
  const host = c.req.header('host') ?? new URL(c.req.url).host;
  if (!LOCAL_HOSTNAMES.has(hostnameOf(host).toLowerCase())) {
    return c.json({ error: { code: 'forbidden_host', message: 'Host not allowed' } }, 403);
  }
  const method = c.req.method;
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = c.req.header('origin');
    if (origin) {
      let ok: boolean;
      try {
        ok = LOCAL_HOSTNAMES.has(new URL(origin).hostname.toLowerCase());
      } catch {
        ok = false;
      }
      if (!ok) {
        return c.json({ error: { code: 'forbidden_origin', message: 'Origin not allowed' } }, 403);
      }
    }
    const ct = c.req.header('content-type');
    const len = c.req.header('content-length');
    const hasBody = (len !== undefined && len !== '0') || c.req.header('transfer-encoding');
    if (hasBody && !ct?.toLowerCase().startsWith('application/json')) {
      return c.json(
        { error: { code: 'unsupported_media_type', message: 'Expected application/json' } },
        415,
      );
    }
  }
  return next();
};
