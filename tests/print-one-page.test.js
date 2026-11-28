import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

describe('field sheet prints on one A4 page', () => {
  it('fast in-app matrix (coach durations 45/75/120 × ages) is 1 page every time', () => {
    const r = spawnSync(process.execPath, ['scripts/print-check-matrix.mjs', '--fast'], {
      cwd: '/workspace/soccer-trainer-v2',
      encoding: 'utf8',
      timeout: 240000,
    });
    if (r.status !== 0) {
      console.error(r.stdout);
      console.error(r.stderr);
    }
    assert.equal(r.status, 0, r.stderr || r.stdout);
    const report = JSON.parse(readFileSync('/workspace/soccer-trainer-v2/docs/print-check/matrix-report.json', 'utf8'));
    assert.ok(report.total >= 12, `expected a useful matrix, got ${report.total}`);
    assert.equal(report.fail, 0, `failed: ${JSON.stringify(report.failures, null, 2)}`);
    assert.equal(report.pass, report.total);
  });
});
