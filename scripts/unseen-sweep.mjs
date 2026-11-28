/** Heavy unseen-request sweep: the full bank over several seeds (npm test runs the default seed only). */
import { spawnSync } from 'node:child_process';
const seeds = (process.env.UNSEEN_SEEDS || '20261111,1,7,99,4242').split(',').map((s) => s.trim()).filter(Boolean);
let bad = 0;
for (const seed of seeds) {
  const r = spawnSync(process.execPath, ['--test', 'tests/unseen-requests.test.js'], {
    cwd: '/workspace/soccer-trainer-v2', encoding: 'utf8', env: { ...process.env, UNSEEN_SEED: seed },
  });
  const out = r.stdout + r.stderr;
  const i = out.indexOf('{\n  "seed"');
  const j = out.indexOf('\n}\n', i);
  let line = `seed ${seed}: exit ${r.status}`;
  try {
    const d = JSON.parse(out.slice(i, j + 2));
    line += ` · dev ${d.dev.topicPct}% (struct fails ${d.dev.structFails}) · held-out ${d.held.topicPct}% (struct fails ${d.held.structFails})`;
  } catch {}
  console.log(line);
  if (r.status !== 0) { bad += 1; console.log(out.split('\n').filter((l) => /failures|expected|✖/.test(l)).slice(0, 12).join('\n')); }
}
process.exitCode = bad ? 1 : 0;
