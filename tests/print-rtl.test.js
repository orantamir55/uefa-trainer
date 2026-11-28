// Print RTL (requirement 4): headless Chrome prints the Hebrew plan to A4 PDF (field sheet + full), pdftotext's Hebrew
// word order must match the DOM (no reversed words, word pairs and lines in order, full-print LCS ≥ 90%), mixed
// numeric runs stay in logical order, SVG Hebrew labels have an RTL/plaintext base; PNGs rendered with pdftoppm.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = '/workspace/soccer-trainer-v2';
it('print RTL: Hebrew order in the printed PDF matches the DOM (field sheet + full)', { timeout: 240000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'rtl-test-'));
  const html = join(dir, 'standalone.html');
  execFileSync(process.execPath, ['scripts/build-standalone.mjs'], { cwd: root, env: { ...process.env, STANDALONE_OUT: html }, stdio: 'ignore' });
  const r = spawnSync(process.execPath, ['scripts/print-rtl-check.mjs', '--app', `file://${html}`], { cwd: root, env: { ...process.env, RTL_OUT: join(dir, 'out') }, encoding: 'utf8', timeout: 220000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /print-rtl: OK/);
  assert.match(r.stdout, /ok {3}u12-overload\/field/);
  assert.ok(existsSync(join(dir, 'out', 'u12-overload-field-1.png')), 'PNG rendered');
});
