/** Make sure http://127.0.0.1:8180 serves the app; start a local static server if it does not. */
import { spawn } from 'node:child_process';

const ROOT = '/workspace/soccer-trainer-v2';
const URL0 = 'http://127.0.0.1:8180/index.html';

async function up() {
  try {
    const r = await fetch(URL0, { cache: 'no-store' });
    return r.ok;
  } catch { return false; }
}

export async function ensureServer() {
  if (await up()) return () => {};
  const proc = spawn('python3', ['-m', 'http.server', '8180', '--bind', '127.0.0.1'], {
    cwd: ROOT, stdio: 'ignore', detached: true,
  });
  // Left running (detached) so parallel test files can share it; never holds the test process open.
  proc.unref();
  for (let i = 0; i < 60; i++) {
    if (await up()) return () => {};
    await new Promise((r) => setTimeout(r, 100));
  }
  try { proc.kill('SIGTERM'); } catch {}
  throw new Error('could not start a local server on 127.0.0.1:8180');
}
