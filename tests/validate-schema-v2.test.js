import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validateDocument } from '../scripts/validate-schema-v2.mjs';

const schema = JSON.parse(readFileSync(new URL('../docs/schema-v2/session-v2.schema.json', import.meta.url), 'utf8'));
const EXAMPLES = ['example-session-u10-play-forward-60', 'example-session-u12-overload-90', 'example-session-u14-build-up-11v11-90'];
const load = (n) => JSON.parse(readFileSync(new URL(`../docs/schema-v2/${n}.json`, import.meta.url), 'utf8'));

for (const n of EXAMPLES) {
  test(`schema v2: ${n} passes schema + depth rules`, () => {
    const r = validateDocument(load(n), schema);
    assert.deepEqual(r.errors, []);
  });
}

test('schema v2: validator catches depth-rule and schema violations', () => {
  const e = load('example-session-u10-play-forward-60');
  e.blocks[0].durationMin += 1;
  e.blocks[1].playerAllocation.perArea[0].players = 99;
  e.blocks[2].coachingPoints = { he: ['א'], en: ['a'] };
  delete e.blocks[6].successCriteria;
  delete e.references;
  e.summary = 'x';
  const r = validateDocument(e, schema);
  const all = r.errors.join('\n');
  assert.match(all, /!= durationMin 60/);
  assert.match(all, /P2: playerAllocation 106 != players 14/);
  assert.match(all, /T1: needs 3–5 coaching points/);
  assert.match(all, /P4: successCriteria/);
  assert.match(all, /references required/);
  assert.ok(r.warnings.some((w) => /deprecated "summary"/.test(w)));
  const short = load('example-session-u14-build-up-11v11-90');
  short.parts.pop();
  assert.match(validateDocument(short, schema).errors.join('\n'), /four-part needs exactly 4 parts/);
});

const LIB = new URL('../data/session_framework.pinned.json', import.meta.url).pathname; // pinned last-valid snapshot
test('schema v2: professor library report (data issues are reported, not fatal)', { skip: !existsSync(LIB) }, () => {
  const r = validateDocument(JSON.parse(readFileSync(LIB, 'utf8')), schema);
  assert.equal(r.kind, 'library');
  if (r.errors.length) console.log(`[validate:v2] library: ${r.errors.length} errors, ${r.warnings.length} warnings`);
});
