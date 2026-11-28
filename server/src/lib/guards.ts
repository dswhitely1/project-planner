import type { MiddlewareHandler } from 'hono';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function hostnameOf(hostHeader: string): string {
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':')[0] ?? '';
}

/** Origins allowed to make writes: the app itself (and the Vite dev server). */
export function localOrigins(ports: number[]): Set<string> {
  const out = new Set<string>();
  for (const p of ports) {
    for (const h of ['127.0.0.1', 'localhost', '[::1]']) out.add(`http://${h}:${p}`);
  }
  return out;
}

export interface GuardOptions {
  /**
   * Exact origins (scheme://host:port) allowed on writes. When omitted, any
   * loopback origin is allowed (used by in-process tests only).
   */
  allowedOrigins?: Set<string>;
}

function originAllowed(origin: string, allowed: Set<string> | undefined): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (allowed) return allowed.has(url.origin);
  return LOCAL_HOSTNAMES.has(url.hostname.toLowerCase());
}

/**
 * Blocks DNS rebinding (non-local Host header) and cross-site writes
 * (Origin not in the allowlist on non-GET requests, or a non-JSON body).
 * The server has no auth, so these are the protection against hostile
 * web pages — including other localhost apps — in the user's browser.
 */
export function localOnly({ allowedOrigins }: GuardOptions = {}): MiddlewareHandler {
  return async (c, next) => {
    const host = c.req.header('host') ?? new URL(c.req.url).host;
    if (!LOCAL_HOSTNAMES.has(hostnameOf(host).toLowerCase())) {
      return c.json({ error: { code: 'forbidden_host', message: 'Host not allowed' } }, 403);
    }
    const method = c.req.method;
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = c.req.header('origin');
      if (origin && !originAllowed(origin, allowedOrigins)) {
        return c.json({ error: { code: 'forbidden_origin', message: 'Origin not allowed' } }, 403);
      }
      const ct = c.req.header('content-type');
      const len = c.req.header('content-length');
      // Per RFC 9112 §6.3 a request has a body iff it has Content-Length or
      // Transfer-Encoding. Don't inspect the stream: the Node adapter gives even
      // bodiless DELETEs a non-null body, which made every delete a 415.
      const hasBody =
        (len !== undefined && len !== '0') || c.req.header('transfer-encoding') !== undefined;
      const mediaType = ct?.split(';')[0]?.trim().toLowerCase();
      if (hasBody && mediaType !== 'application/json') {
        return c.json(
          { error: { code: 'unsupported_media_type', message: 'Expected application/json' } },
          415,
        );
      }
    }
    return next();
  };
}

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // React/dnd-kit set inline style attributes (label colors, drag transforms).
  "style-src 'self' 'unsafe-inline'",
  // No remote images: pasted markdown can't beacon out.
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** Anti-framing, CSP, and MIME-sniffing headers on every response. */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('Content-Security-Policy', CSP);
  c.header('X-Frame-Options', 'DENY');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
};
