import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTokenSpacingConfig, pairFails } from '../scripts/lint-token-spacing.mjs';

test('token-spacing config default is 36px centre-to-centre at 360px', () => {
  const cfg = loadTokenSpacingConfig();
  assert.equal(cfg.viewportWidthPx, 360);
  assert.equal(cfg.minCentreToCentrePx, 36);
});

test('pairFails: 36px is the cut; equal-to-threshold passes', () => {
  assert.equal(pairFails(35.9, 28, 28, 36).fail, true);
  assert.equal(pairFails(36, 28, 28, 36).fail, false);
  assert.equal(pairFails(40, 28, 28, 36).fail, false);
  const mixed = pairFails(36, 24, 28, 36);
  assert.equal(mixed.fail, false);
  assert.equal(pairFails(35.9, 10, 20, 36).fail, true);
});
