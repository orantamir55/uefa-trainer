/** v2.5: data/hidden-drills.json hides drills product-side (professor source untouched); a full plan is still built. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data } from './helpers.js';
import { runPipeline } from './harsh/pipeline.mjs';
import { PTP_SLOTS, buildSessionV2, expectedSlots } from '../js/generator-v2.js';
import { renderDroppedLine } from '../js/render-v2.js';

const hiddenDoc = JSON.parse(readFileSync(new URL('../data/hidden-drills.json', import.meta.url), 'utf8'));
const hidden = hiddenDoc.hidden;
const hiddenTemplates = hiddenDoc.hiddenTemplates || [];
const lib = data.drills.drills || data.drills;
const ids = new Set(lib.map((d) => d.id));

describe('hidden drills (v2.5)', () => {
  it('every entry is documented (reason, date) and the drill left data/drills.json and every template', () => {
    // v2.10: cover-p3 and the remaining drill-oran-* stay shown (t2 hidden in v2.16).
    assert.ok(!hidden.some((h) => h.id.includes('cover-p3')));
    const oranShown = ['drill-oran-p1-4v4-plus-2n', 'drill-oran-p2-5v5-plus-1n-directional', 'drill-oran-p3-9v9-plus-4n', 'drill-oran-t1-3v2-to-4v3', 'drill-oran-t3-5v4-gk-waves', 'drill-oran-p4-3v2-four-seconds'];
    assert.ok(!hidden.some((h) => oranShown.includes(h.id)));
    assert.ok(!hidden.some((h) => h.id === 'drill-senior-mdp1-main-8v8-recover'));
    for (const h of hidden) {
      assert.ok(h.reason && /^\d{4}-\d{2}-\d{2}$/.test(h.date), `${h.id} needs reason + date`);
      assert.ok(!ids.has(h.id), `${h.id} still in the library`);
      // captain: a replacement only from the U11–U12 drills both reviewers approved; none fits → the block is dropped
      if (h.replacedBy) assert.ok(['drill-u11-protect-t3-4v4-plus-1gk-protect-goal-goalkeeper', 'drill-u11-ssg-p2-5v4-law'].includes(h.replacedBy));
      else assert.ok(h.onHidden === 'drop-block' || h.onHidden === 'hide', `${h.id} onHidden`);
    }
    const tpl = (data.templates.templates || []).flatMap((t) => [...(t.blocks || []), ...(t.parts || [])]);
    // drop-block removes the block. onHidden hide leaves the professor template structure (e.g. session-001) untouched; the drill is simply not shown.
    for (const h of hidden) {
      if (h.onHidden === 'drop-block') assert.ok(!tpl.some((b) => b.drillId === h.id), `${h.id} still in a template`);
    }
  });
  it('cover templates include P3 again; generated cover requests stay a full plan from shown drills', () => {
    const hiddenIds = new Set(hidden.map((h) => h.id));
    for (const [text, dur] of [['U12 pressure cover and balance, 20 players, 60 minutes', 60], ['U12 pressure cover and balance, 20 players, 90 minutes', 90], ['U11 pressure cover and balance, 16 players, 75 minutes', 75]]) {
      const { session: s } = runPipeline(text, {});
      const items = s.v2.blocks;
      const sum = items.reduce((a, b) => a + b.durationMin, 0) + (s.v2.closing?.durationMin || 0);
      assert.equal(sum, dur, `${text}: ${sum}`);
      assert.ok(items.length >= 6, `${text}: ${items.map((x) => x.id)}`);
      for (const it of items) assert.ok(!hiddenIds.has(it.drillId), `${text}: hidden ${it.drillId}`);
      // v2.7: cover-p3 is shown, so a cover template keeps P3
      if (s.v2.templateId === 'u11-u12-intermediate-ptp-blocks-def-cover') assert.deepEqual(items.map((x) => x.id), PTP_SLOTS);
    }
    for (const tid of ['u11-u12-intermediate-ptp-blocks-def-cover', 'u9-u10-intermediate-ptp-blocks-def-cover']) {
      const tpl = data.templates.templates.find((t) => t.id === tid);
      assert.ok(tpl.blocks.some((b) => b.id === 'P3'), `${tid} is missing P3`);
      assert.ok(!tpl.droppedHiddenBlocks?.length, `${tid} still has droppedHiddenBlocks`);
      const authored = Number(tpl.durationMin || tpl.time?.durationMin || 75);
      const blockSum = (tpl.blocks || []).reduce((a, b) => a + (Number(b.durationMin) || 0), 0);
      const transitions = Number(tpl.time?.transitionTotal) || 0;
      assert.ok(blockSum + transitions === authored || blockSum === authored || Math.abs(blockSum - authored) <= 6, `${tid} minutes ${blockSum}+${transitions} vs ${authored}`);
    }
  });
  it('every U9–U12 cover request × player count gets a full plan from shown drills (cover-p3 may be picked)', () => {
    const bad = new Set(hidden.map((h) => h.id));
    const fails = [];
    for (const age of [9, 10, 11, 12]) {
      for (let n = 8; n <= 22; n += 2) {
        for (const text of [`U${age} pressure cover and balance, ${n} players`, `U${age} cover all the time, ${n} players`]) {
          const { session: s, clarify } = runPipeline(text, {});
          if (clarify) continue; // a clarify question is not a plan with a hidden drill
          const items = s?.v2?.blocks || s?.v2?.parts || s?.blocks || [];
          const okSlots = items.map((x) => x.id).join() === expectedSlots(s?.v2, true).join();
          if (s?.v2 && !okSlots) fails.push(`${text}: slots ${items.map((x) => x.id)}`);
          if (!items.length) fails.push(`${text}: empty plan`);
          for (const it of items) {
            if (bad.has(it.drillId)) fails.push(`${text}: hidden ${it.drillId}`);
            else if (it.drillId && !ids.has(it.drillId)) fails.push(`${text}: unknown ${it.drillId}`);
          }
        }
      }
    }
    assert.deepEqual(fails, []);
  });

  it('v2.6 overlay drills and local templates are hidden, archived, and not restored; two templates redirect', () => {
    const overlayIds = hidden.filter((h) => h.release === 'v2.6' && h.onHidden === 'hide' && !String(h.id).startsWith('drill-oran-')).map((h) => h.id);
    assert.equal(overlayIds.length, 28);
    const arch = JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8'));
    assert.deepEqual(arch.drills.map((d) => d.id).sort(), [...overlayIds].sort());
    assert.equal(hiddenTemplates.length, 3);
    const byT = Object.fromEntries(hiddenTemplates.map((h) => [h.id, h.replacedBy]));
    assert.equal(byT['u13-intermediate-11v11-building-up'], 'u13-intermediate-four-part-ip-buildup');
    assert.equal(byT['u11-u12-intermediate-ptp-pressing'], 'u11-u12-intermediate-ptp-blocks-def-compactness');
    assert.equal(byT['u13-intermediate-ptp-creating-chances'], null);
    const shownT = new Set((data.templates.templates || []).map((t) => t.id));
    for (const id of overlayIds) assert.ok(!ids.has(id), `${id} still shown`);
    for (const id of Object.keys(byT)) assert.ok(!shownT.has(id), `${id} still shown`);
    assert.ok(shownT.has('u13-intermediate-four-part-ip-buildup'));
    assert.ok(shownT.has('u11-u12-intermediate-ptp-blocks-def-compactness'));
    const aliases = data.templates._templateIdAliases || {};
    assert.equal(aliases['u13-intermediate-11v11-building-up'], 'u13-intermediate-four-part-ip-buildup');
    assert.equal(aliases['u11-u12-intermediate-ptp-pressing'], 'u11-u12-intermediate-ptp-blocks-def-compactness');
  });
  it('v2.18 shownOnly allowlist is 209 (191 + 15 B4 r2 + 3 re-shown token-spacing drills); v2.6 overlays stay hidden', () => {
    const allow = hiddenDoc.shownOnly || [];
    assert.equal(allow.length, 209);
    assert.equal(hidden.filter((h) => h.release === 'v2.8').length, 0);
    assert.equal((hiddenDoc.shownOnlyMeta?.fullyPassed || []).length, 3);
    assert.equal((hiddenDoc.shownOnlyMeta?.awaitingBasisNoteLabel || []).length, 21);
    for (const id of allow) assert.ok(ids.has(id), `${id} is not in the shown library`);
    const shownIds = [...ids];
    for (const id of shownIds) assert.ok(allow.includes(id), `shown ${id} is not on the allowlist`);
    for (const h of hidden) assert.ok(!ids.has(h.id), `${h.id} still shown`);
    assert.ok(ids.has('drill-u15-ssg-prac-8v8'));
    // v2.10: cover-p3, all seven oran-*, u11-ssg-t1 / u11-ssg-p1, and the three newly unhidden drills are shown
    for (const id of ['drill-u11-cover-p3-8v8-plus-2gk-cover-all-time', 'drill-u9-cover-p3-7v7-cover-all-time', 'drill-oran-p1-4v4-plus-2n', 'drill-oran-p2-5v5-plus-1n-directional', 'drill-oran-p3-9v9-plus-4n', 'drill-oran-t1-3v2-to-4v3', 'drill-oran-t3-5v4-gk-waves', 'drill-oran-p4-3v2-four-seconds', 'drill-u11-ssg-p1-4v4-directional', 'drill-u11-ssg-t1-5v4-step-up', 'drill-senior-mdp1-main-8v8-recover']) {
      assert.ok(allow.includes(id), id);
      assert.ok(ids.has(id), id);
    }
    assert.equal(shownIds.length, 209);
    const v213StillShown = ['drill-u17-tda-prac-6v5-break', 'drill-u15-tad-main-8v7-rest-defence'];
    for (const id of v213StillShown) {
      assert.ok(!hidden.some((h) => h.id === id), id);
      assert.ok(allow.includes(id), id);
      assert.ok(ids.has(id), id);
    }
    const v216Hidden = ['drill-oran-t2-4v3-wide-overlap', 'drill-u15-ssg-main-8v7-cond', 'drill-u17-tad-main-9v9-recover-shape', 'drill-u15-ssg-11v11-conditioned'];
    for (const id of v216Hidden) {
      assert.ok(hidden.some((h) => h.id === id && h.release === 'v2.16'), id);
      assert.ok(!allow.includes(id), id);
      assert.ok(!ids.has(id), id);
    }
    assert.equal(hidden.filter((h) => h.release === 'v2.16').length, 15);
    assert.equal(hidden.filter((h) => h.release === 'v2.6').length, 28);
    assert.equal(hidden.filter((h) => h.release === 'v2.17').length, 18); // 18 old part-4 finals; the 3 token-spacing hides were re-shown in v2.18
    const v218Reshown = ['drill-u17-tf-main-8v8-plus-2gk-long-pass-into-the-target-zone', 'drill-u17-hp-prac-6v6-plus-2gk-the-touchline-trap', 'drill-senior-hp-main-8v8-plus-2gk-man-oriented-then-zonal-press'];
    for (const id of v218Reshown) {
      assert.ok(!hidden.some((h) => h.id === id), id);
      assert.ok(allow.includes(id), id);
      assert.ok(ids.has(id), id);
    }
    const v218B4 = ['drill-u14-blk-prac-6v6-plus-2gk-mid-block-close-the-middle', 'drill-u17-blk-final-11v11-mid-block-defend-the-central-corridor', 'drill-senior-tdd-main-9v9-plus-2gk-rest-defence-in-the-corridor'];
    for (const id of v218B4) {
      assert.ok(allow.includes(id), id);
      assert.ok(ids.has(id), id);
    }
    assert.equal(hidden.length, 61);


  });
  it('templates that cannot build a full session from the shown drills are hidden and redirected', () => {
    const shownT = new Set((data.templates.templates || []).map((t) => t.id));
    const hiddenT = data.drills._hiddenTemplates || [];
    const aliases = data.templates._templateIdAliases || data.drills._templateIdAliases || {};
    for (const h of hiddenT) {
      assert.ok(!shownT.has(h.id), `${h.id} still shown`);
      if (h.replacedBy) {
        assert.ok(shownT.has(h.replacedBy), `redirect ${h.id} → ${h.replacedBy} is not live`);
        assert.equal(aliases[h.id], h.replacedBy);
      }
    }
    // the two original v2.6 redirects still resolve to a live template
    for (const id of ['u13-intermediate-11v11-building-up', 'u11-u12-intermediate-ptp-pressing']) {
      const dest = aliases[id];
      assert.ok(dest && shownT.has(dest), `${id} redirect ${dest}`);
    }
    assert.ok(shownT.size >= 1, 'at least one live template remains');
  });
  it('a 6-block plan tells the coach in one line (screen + full print, hidden on the one-page sheets)', () => {
    const line = renderDroppedLine({ droppedSlots: { slots: ['P3'] } }, { lang: 'he' });
    assert.match(line, /class="v2-dropped muted print-full-only"[^>]*>בלוק אחד הושמט זמנית, והזמן חולק בין שאר הבלוקים\.</);
    assert.equal(renderDroppedLine({ blocks: [] }), '');
    assert.ok(!/[\u0590-\u05FF]/.test(renderDroppedLine({ droppedSlots: { slots: ['P3'] } }, { lang: 'en' })));
  });
});
