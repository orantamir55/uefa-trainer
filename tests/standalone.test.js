import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('standalone file:// build', () => {
  it('builds a single HTML file with no module imports or local-data fetch', () => {
    execSync('node scripts/build-standalone.mjs', { cwd: root, encoding: 'utf8' });
    const html = readFileSync(join(root, 'dist/standalone.html'), 'utf8');
    assert.ok(html.length > 10000);
    assert.ok(!/\bimport\s+/.test(html), 'standalone must not contain `import `');
    assert.ok(
      !/fetch\(\s*['"`][^'"`]*(?:data|i18n)\//.test(html),
      'standalone must not fetch() local data/i18n files'
    );
    assert.match(html, /window\.__INLINE_DATA__/);
    assert.match(html, /window\.__I18N__/);
    assert.match(html, /__LAST_SESSION__|__exportSession/);
    assert.doesNotMatch(html, /__setTrialStart|soccer-trainer-trial/);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
    assert.ok(scripts.length >= 1);
    const js = scripts.join('\n;\n');
    mkdirSync(join(root, 'dist'), { recursive: true });
    const tmp = join(root, 'dist/_standalone.check.cjs');
    writeFileSync(tmp, js);
    execSync(`node --check ${tmp}`, { cwd: root });
  });
});
