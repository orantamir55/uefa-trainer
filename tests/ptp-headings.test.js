// v2.16: PTP U9–U12 visible headings start with the code, then the title, then duration.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PTP_DISPLAY_HEADINGS, ptpDisplayHeading, ptpHeadingLine, PTP_BLOCK_TITLES, BLOCK_LABEL } from '../js/generator-v2.js';
import { scanHebrewLatin } from '../js/coach-text.js';
import { blockLabel, renderV2Plan } from '../js/render-v2.js';

const EXPECTED = ['P1', 'P2', 'T1', 'T2', 'T3', 'P3', 'P4'];
const face = (lang) => (x) => (typeof x === 'string' ? x : (x?.[lang] || x?.he || x?.en || ''));

function stubSession(ids, durationMin = 10) {
  return {
    blocks: ids.map((id) => ({ id, durationMin, name: { he: 'תרגיל', en: 'Drill' }, playerAllocation: { perArea: [] } })),
    players: 12, goalkeepers: 1, outfieldPlayers: 11, durationMin: durationMin * ids.length, ageBand: 'U9-U10',
  };
}

/** textContent of each [data-testid="phase-title-*"] in the rendered plan HTML. */
function phaseTitleDomText(html) {
  const out = [];
  const re = /data-testid="phase-title-([^"]+)"[^>]*>([\s\S]*?)<\/h3>/g;
  let m;
  while ((m = re.exec(html))) {
    const text = m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
    out.push({ id: m[1], text });
  }
  return out;
}

describe('PTP headings (v2.16)', () => {
  it('maps to P1, P2, T1, T2, T3, P3, P4 and never P5', () => {
    assert.deepEqual(PTP_DISPLAY_HEADINGS, EXPECTED);
    assert.deepEqual(EXPECTED.map((id, i) => ptpDisplayHeading(i, id)), EXPECTED);
    assert.equal(ptpDisplayHeading(0, 'P5'), 'P1');
    assert.equal(ptpDisplayHeading(6, 'P5'), 'P4');
    assert.equal(ptpDisplayHeading(3, 'mystery'), 'T2');
    assert.equal(ptpDisplayHeading(7, 'extra'), 'extra');
    for (const id of EXPECTED) {
      assert.equal(blockLabel(id, 'he'), id);
      assert.equal(blockLabel(id, 'en'), id);
    }
  });

  it('rendered DOM text is «code · title · duration» in Hebrew and English (screen / print / print-full)', () => {
    const heWanted = EXPECTED.map((id) => `${id} · ${PTP_BLOCK_TITLES[id].he} · 10′`);
    const enWanted = EXPECTED.map((id) => `${id} · ${PTP_BLOCK_TITLES[id].en} · 10′`);
    assert.equal(heWanted[0], 'P1 · משחק פתיחה · 10′');
    assert.equal(enWanted[0], 'P1 · Opening game · 10′');
    const session = stubSession(EXPECTED, 10);
    for (const [lang, wanted] of [['he', heWanted], ['en', enWanted]]) {
      const html = renderV2Plan(session, { lang, face: face(lang), renderDiagram: () => '' });
      const got = phaseTitleDomText(html);
      assert.deepEqual(got.map((x) => x.id), EXPECTED, lang);
      assert.deepEqual(got.map((x) => x.text), wanted, lang);
      assert.ok(wanted.every((line) => line.startsWith(line.split(' · ')[0] + ' · ')));
      assert.doesNotMatch(html, />P5[<\s·]/);
    }
    assert.equal(ptpHeadingLine(0, 'P1', 'he', 10), 'P1 · משחק פתיחה · 10′');
  });

  it('short or odd-id templates map the first 7 positions in order', () => {
    const shortIds = ['A', 'B', 'C', 'D'];
    const session = stubSession(shortIds, 10);
    const html = renderV2Plan(session, { lang: 'he', face: face('he'), renderDiagram: () => '' });
    assert.deepEqual(phaseTitleDomText(html).map((x) => x.text), [
      'P1 · משחק פתיחה · 10′', 'P2 · משחק שני · 10′', 'T1 · אימון 1 · 10′', 'T2 · אימון 2 · 10′',
    ]);
    shortIds.forEach((id, i) => {
      assert.equal(ptpHeadingLine(i, id, 'he', 10).startsWith(EXPECTED[i] + ' · '), true);
    });
  });

  it('allows P1–P4 and T1–T3 as heading codes in Hebrew text, not P5', () => {
    assert.deepEqual(scanHebrewLatin('P1 P2 T1 T2 T3 P3 P4'), []);
    assert.ok(scanHebrewLatin('P5').includes('P5'));
  });

  it('11v11 part labels stay descriptive, not PTP codes', () => {
    assert.equal(blockLabel('activation', 'he'), 'הפעלה');
    assert.equal(blockLabel('activation', 'en'), 'Activation');
    assert.equal(blockLabel('practice', 'he'), 'תרגול');
    assert.equal(blockLabel('practice', 'en'), 'Practice');
    assert.equal(blockLabel('mainTraining', 'he'), 'אימון מרכזי');
    assert.equal(blockLabel('mainTraining', 'en'), 'Main training');
    assert.equal(blockLabel('finalGame', 'he'), 'משחק סיום');
    assert.equal(blockLabel('finalGame', 'en'), 'Final game');
  });

  it('lists shown U9–U12 PTP templates that do not have exactly 7 standard blocks', () => {
    const hidden = new Set((JSON.parse(readFileSync(new URL('../data/hidden-drills.json', import.meta.url), 'utf8')).hiddenTemplates || []).map((h) => h.id));
    const templates = JSON.parse(readFileSync(new URL('../data/session-templates.json', import.meta.url), 'utf8')).templates;
    const odd = [];
    for (const t of templates) {
      const tid = t.id || '';
      if (hidden.has(tid)) continue;
      const ages = JSON.stringify(t.ageBands || t.ages || []);
      const youth = /U9|U10|U11|U12/.test(ages) || /u9|u10|u11|u12/.test(tid);
      const ptp = /ptp/i.test(tid) || t.format === 'ptp' || t.formatRaw === 'ptp';
      if (!youth || !ptp) continue;
      const ids = (t.blocks || []).map((b) => b.id);
      if (ids.length !== 7 || JSON.stringify(ids) !== JSON.stringify(EXPECTED)) odd.push({ id: tid, ids });
    }
    assert.deepEqual(odd, [], odd.map((o) => o.id).join(', '));
  });
});
