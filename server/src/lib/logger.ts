import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 5 * 1024 * 1024;
const KEEP = 3;

export interface Logger {
  info(msg: string): void;
  error(msg: string, err?: unknown): void;
}

export function createLogger(logDir: string | null): Logger {
  const file = logDir ? path.join(logDir, 'server.log') : null;
  if (logDir) fs.mkdirSync(logDir, { recursive: true });

  function rotate() {
    if (!file) return;
    try {
      if (fs.statSync(file).size < MAX_BYTES) return;
    } catch {
      return;
    }
    for (let i = KEEP - 1; i >= 1; i--) {
      const from = `${file}.${i}`;
      if (fs.existsSync(from)) fs.renameSync(from, `${file}.${i + 1}`);
    }
    fs.renameSync(file, `${file}.1`);
    const overflow = `${file}.${KEEP}`;
    if (fs.existsSync(overflow)) fs.rmSync(overflow);
  }

  function write(level: string, msg: string) {
    const line = `${new Date().toISOString()} ${level} ${msg}\n`;
    process.stderr.write(line);
    if (file) {
      try {
        rotate();
        fs.appendFileSync(file, line);
      } catch {
        // Logging must never crash the server.
      }
    }
  }

  return {
    info: (msg) => write('INFO', msg),
    error: (msg, err) =>
      write('ERROR', err instanceof Error ? `${msg}: ${err.stack ?? err.message}` : msg),
  };
}

export const silentLogger: Logger = { info: () => {}, error: () => {} };
