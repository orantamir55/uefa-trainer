#!/usr/bin/env node
/**
 * Cut a FROZEN release: releases/v2.<N>/{standalone.html, SHA256SUMS, RELEASE.md}. Never overwrites.
 *   npm run release -- v2.1 --gates /path/gates.md [--notes /path/notes.md]
 *   npm run release -- --next --gates …           (next free v2.<N>)
 * Refuses when the folder already exists, and when a release gate fails: lint:counts (any player-count mismatch
 * between text, diagram and organisation, or a generated block that does not place the whole squad) or
 * lint:hebrew (truncated UI text / foreign characters). Files are made read-only after writing.
 * Dev builds keep going to dist/ (or STANDALONE_OUT); a release is never rebuilt in place.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, chmodSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REL = join(root, 'releases');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
let version = args.find((a) => /^v\d+\.\d+$/.test(a));
if (!version && args.includes('--next')) {
  const ns = (existsSync(REL) ? readdirSync(REL) : []).map((d) => d.match(/^v2\.(\d+)$/)).filter(Boolean).map((m) => Number(m[1]));
  version = `v2.${ns.length ? Math.max(...ns) + 1 : 0}`;
}
if (!version) { console.error('usage: npm run release -- v2.<N> --gates <file>   (or --next)'); process.exit(2); }
const dir = join(REL, version);
if (existsSync(dir)) { console.error(`REFUSED: ${dir} already exists — releases are frozen and never overwritten.`); process.exit(1); }
const gatesFile = opt('--gates');
if (!gatesFile || !existsSync(gatesFile)) { console.error('REFUSED: --gates <file> with the gate counts is required.'); process.exit(2); }

// release gates that need no browser: a single mismatch refuses the release
for (const [name, script] of [['lint:counts', 'scripts/lint-counts.mjs'], ['lint:hebrew', 'scripts/lint-hebrew.mjs']]) {
  const lintArgs = [join(root, script), '--quiet'];
  if (name === 'lint:counts') lintArgs.push('--report', resolve('/workspace/release-notes', `${version}-count-mismatches.md`));
  const r = spawnSync(process.execPath, lintArgs, { cwd: root, encoding: 'utf8' });
  process.stdout.write(r.stdout || '');
  if (r.status !== 0) { console.error(`REFUSED: ${name} failed (exit ${r.status}). Fix the findings before a release.`); process.exit(1); }
}

mkdirSync(dir, { recursive: true });
const out = join(dir, 'standalone.html');
execFileSync(process.execPath, [join(root, 'scripts/build-standalone.mjs')], { cwd: root, env: { ...process.env, STANDALONE_OUT: out }, stdio: 'inherit' });
const buf = readFileSync(out);
const sha = createHash('sha256').update(buf).digest('hex');
const built = statSync(out).mtime;
const il = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'medium' }).format(d) + ' Asia/Jerusalem';
const meta = JSON.parse(readFileSync(join(root, 'data/session_framework.pinned.meta.json'), 'utf8'));
writeFileSync(join(dir, 'SHA256SUMS'), `${sha}  standalone.html\n`);
const notes = opt('--notes') && existsSync(opt('--notes')) ? readFileSync(opt('--notes'), 'utf8').trim() : '';
writeFileSync(join(dir, 'RELEASE.md'), `# ${version}

- Build time: ${il(built)}
- standalone.html: ${buf.length} bytes, sha256 \`${sha}\`
- Library snapshot: data/session_framework.pinned.json — sha256 \`${meta.sha256}\`, source mtime ${meta.sourceMtimeIsrael}, pinned ${meta.pinnedAtIsrael}, validate:v2 ${meta.validateV2?.errors ?? '?'} errors / ${meta.validateV2?.warnings ?? '?'} warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
${readFileSync(gatesFile, 'utf8').trim()}
${notes ? `\n## Notes\n${notes}\n` : ''}`);
execFileSync(process.execPath, [join(root, 'scripts/build-pwa.mjs'), version], { cwd: root, stdio: 'inherit' });
for (const f of ['standalone.html', 'SHA256SUMS', 'RELEASE.md']) chmodSync(join(dir, f), 0o444);
chmodSync(dir, 0o555);
console.log(`RELEASED ${version} → ${out}\n  sha256 ${sha}\n  built ${il(built)}`);
