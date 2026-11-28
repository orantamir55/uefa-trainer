import { it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
it('npm run release refuses to overwrite an existing frozen release', () => {
  assert.ok(existsSync('releases/v2.0/standalone.html'));
  const before = createHash('sha256').update(readFileSync('releases/v2.0/standalone.html')).digest('hex');
  const r = spawnSync(process.execPath, ['scripts/release.mjs', 'v2.0', '--gates', 'package.json'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /REFUSED/);
  assert.equal(createHash('sha256').update(readFileSync('releases/v2.0/standalone.html')).digest('hex'), before);
});
