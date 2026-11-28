import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from './harsh/pipeline.mjs';
// schema_delta_v2 §11.2 (workRest per drill) and §11.3 (zero players waiting) on generated plans.
const REQS = ['U10 12 שחקנים ושוער יסודות הגנה 75 דקות', 'בנייה מאחור U15 20 שחקנים ו-2 שוערים 90 דקות', 'יתרון מספרי U12 17 שחקנים ושוער 90 דקות',
  'לחץ גבוה U15 20+2 90 דקות', 'בני 12, 20+2 קומפקטיות', 'סיום U14 13+1 60 דקות', 'U16 recovery 20+2 90 minutes', 'מעבר מהגנה להתקפה U11 12+1 60 דקות'];
const WAIT = /מחכים|ממתינים|בתור|נכנס אחרי|הגל הבא|גל כניסה|נחים בצד|עומדים בצד|\bwaiting\b|\bqueue\b|\bin line\b|enters after|next wave|entry wave|resting players/i;
const NEG = /wait for the trigger/gi;
// General negation rule: a waiting word is fine when a negation cue (no / not / never / without / none, לא / בלי / ללא / אין / ולא)
// stands within the 5 words before it in the same sentence («not from a shooting queue», «בלי תור», «לא מחכים»).
const NEG_CUE = /^(?:no|not|never|without|none|nobody|neither|nor|לא|ולא|בלי|ללא|אין|ואין|שלא|אף)$/i;
function dropNegated(text) {
  return String(text).split(/(?<=[.!?;\n])|\\n/).map((sentence) => {
    const words = sentence.split(/(\s+)/);
    const out = [];
    const toks = [];
    for (const w of words) {
      if (/^\s*$/.test(w)) { out.push(w); continue; }
      const clean = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      WAIT.lastIndex = 0;
      const isWait = WAIT.test(w);
      const recent = toks.slice(-5);
      toks.push(clean);
      if (isWait && recent.some((t) => NEG_CUE.test(t))) continue;
      out.push(w);
    }
    return out.join('');
  }).join('');
}
it('§11.3 zero waiting + §11.2 workRest on every generated block', () => {
  let plans = 0;
  for (const t of REQS) for (const wave2Gate of [undefined, 'preview']) {
    const s = runPipeline(t, { wave2Gate }).session; const d = s?.v2; if (!d) continue; plans++;
    const squad = Number(s.request.players) + Number(s.request.goalkeepers || 0);
    for (const it of d.blocks || d.parts) {
      const a = it.playerAllocation || {};
      assert.ok(!(a.waiting > 0) && !(a.resting > 0) && !(a.offArea > 0), `${t} ${it.id} waiting`);
      const pa = a.perArea || [];
      assert.ok(pa.every((x) => x.active !== false), `${t} ${it.id} inactive area`);
      if (pa.length) assert.equal(pa.reduce((x, y) => x + (y.players || 0) * (y.count || 1), 0), squad, `${t} ${it.id} active ≠ squad`);
      const txt = dropNegated(JSON.stringify([it.flow, it.procedure, it.organisation, it.name, it.rulesConstraints]).replace(NEG, ''))
      assert.doesNotMatch(txt, WAIT, `${t} ${it.id} waiting wording`);
      if (it.id !== 'warmUp') assert.ok(it.workRest?.reps, `${t} ${it.id} no workRest`);
    }
  }
  assert.ok(plans >= 12, `plans ${plans}`);
});
