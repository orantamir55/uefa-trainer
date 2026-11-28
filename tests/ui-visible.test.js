import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession } from '../js/generator.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { isGeneralMoment, drillMatchesTopic } from '../js/topic.js';
import { scanInternalVisible } from '../js/coach-text.js';
import { data, baseRequest } from './helpers.js';
import { readFileSync } from 'fs';

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});

const he = JSON.parse(readFileSync(new URL('../i18n/he.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../i18n/en.json', import.meta.url), 'utf8'));

function phaseLabel(p, lang) {
  const dict = lang === 'he' ? he : en;
  const role = p.phaseRole || p.phaseId || '';
  const id = p.phaseId || '';
  if (role === 'play-1' || id === 'play-1') return dict['phase.play1'];
  if (role === 'train' || id === 'train' || id === 'practice') return dict['phase.train'];
  if (role === 'play-2' || id === 'play-2') return dict['phase.play2'];
  if (role === 'cool-down' || role === 'cooldown' || id === 'cool-down' || id === 'cooldown') return dict['phase.cooldown'];
  return (p.label && (p.label[lang] || p.label.he)) || dict['phase.train'];
}

function drillName(d, lang) {
  return d?.name?.[lang] || d?.name?.he || d?.title?.[lang] || d?.title?.he || 'Drill';
}

function visibleSessionText(session, lang = 'he') {
  const parts = [];
  for (const p of session.phases) {
    parts.push(phaseLabel(p, lang));
    parts.push(drillName(p.drill, lang));
    for (const a of p.alternatives || []) parts.push(drillName(a.drill, lang));
  }
  return parts.join('\n');
}

describe('visible UI never shows internal ids', () => {
  it('phase + drill names are human labels; known ids absent from visible text', () => {
    const s = generateSession(baseRequest({
      ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, formatId: 'ptp', durationMin: 75,
    }), ctx(), { seed: 42 });
    const knownIds = new Set();
    for (const p of s.phases) {
      knownIds.add(p.phaseId);
      knownIds.add(p.drill.id);
      for (const a of p.alternatives || []) knownIds.add(a.drill.id);
    }
    for (const lang of ['he', 'en']) {
      const text = visibleSessionText(s, lang);
      assert.ok(text.includes(lang === 'he' ? 'משחק' : 'Play') || text.includes(lang === 'he' ? 'אימון' : 'Train'));
      for (const id of knownIds) {
        // allow id only if it somehow equals a human name (shouldn't)
        const nameHit = s.phases.some((p) => drillName(p.drill, lang) === id);
        if (!nameHit) assert.ok(!text.split(/\s+/).includes(id), `visible ${lang} text must not contain id ${id}`);
      }
      assert.ok(!/\bplay-1\b/.test(text), 'play-1 must not appear as visible token');
      assert.ok(!/\bpop-unit-press-01\b/.test(text));
      assert.ok(!/\bdrill-[a-z0-9-]+\b/.test(text), `drill-* id leaked into ${lang} visible text: ${text}`);
    }
  });
});

describe('unique drills within a session (all templates)', () => {
  it('every generated session has unique drill ids across primaries + alternatives', () => {
    const formats = ['ptp', 'eleven-v-eleven'];
    const templates = data.templates.templates || [];
    const cases = [
      baseRequest({ formatId: 'ptp', ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015 }),
      baseRequest({ formatId: 'ptp', ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10 }),
      baseRequest({ formatId: 'eleven-v-eleven', ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 20, goalkeepers: 2 }),
      ...templates.slice(0, 8).map((tmpl) => baseRequest({
        formatId: tmpl.format === 'eleven-v-eleven' || tmpl.formatRaw === '11v11' ? 'eleven-v-eleven' : 'ptp',
        templateId: tmpl.id,
        ageCategory: (tmpl.ageBands || ['U13'])[0],
        ageGroup: (tmpl.ageBands || ['U13'])[0],
        birthYear: 2014,
        players: tmpl.format === 'eleven-v-eleven' || tmpl.formatRaw === '11v11' ? 20 : 14,
        goalkeepers: tmpl.format === 'eleven-v-eleven' || tmpl.formatRaw === '11v11' ? 2 : 1,
      })),
    ];
    for (const req of cases) {
      const s = generateSession(req, ctx(), { seed: 7 });
      const ids = [];
      for (const p of s.phases) {
        ids.push({ id: p.drill.id, role: p.phaseRole || p.phaseId, drill: p.drill });
        for (const a of p.alternatives || []) ids.push({ id: a.drill.id, role: p.phaseRole || p.phaseId, drill: a.drill });
      }
      const seen = new Map();
      for (const row of ids) {
        if (!seen.has(row.id)) { seen.set(row.id, row); continue; }
        const first = seen.get(row.id);
        const wholeish = (r) => /whole|play-1|play-2/.test(String(r.role || ''));
        const elevenOk = isElevenGameDrill(row.drill) && isElevenGameDrill(first.drill) && wholeish(row) && wholeish(first);
        assert.ok(elevenOk, `duplicate drills in session format=${req.formatId} template=${req.templateId}: ${ids.map((x) => x.id).join(',')}`);
      }
    }
  });
});


import { formatTimelineLine } from '../js/timeline.js';
import { leftoverForDrill } from '../js/generator.js';

describe('visible text on plan, print and field (no ids / AC / i18n keys)', () => {
  it('he.json and en.json expose lang toggle keys used by the UI', () => {
    assert.ok(he['common.langToEn']);
    assert.ok(he['common.langToHe']);
    assert.ok(en['common.langToEn']);
    assert.ok(en['common.langToHe']);
    assert.notEqual(he['common.langToEn'], 'common.langToEn');
  });

  it('timeline, leftover note and mock print/field text never leak ids or raw keys', () => {
    const s = generateSession(baseRequest({
      ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011,
      formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2,
      durationMin: 75,
    }), ctx(), { seed: 5 });
    const knownIds = [];
    for (const p of s.phases) {
      knownIds.push(p.phaseId, p.drill.id);
      for (const a of p.alternatives || []) knownIds.push(a.drill.id);
      for (const b of p.trainBlocks || []) knownIds.push(b.drill.id);
    }
    const leftover = leftoverForDrill(s.request.players, s.request.goalkeepers, s.phases[0].drill);
    const visible = [
      visibleSessionText(s, 'he'),
      visibleSessionText(s, 'en'),
      formatTimelineLine(s.timeline, 'he'),
      leftover.he,
      leftover.en,
      he['common.langToEn'],
      he['common.langToHe'],
      he['equip.balls'],
      he['equip.cones'],
      he['equip.bibs'],
    ].join('\n');
    assert.ok(!/common\.langTo(En|He)/.test(visible));
    assert.ok(!/\bAC-[A-Z0-9-]+\b/.test(visible));
    assert.ok(!/\bareaType\b/.test(visible));
    for (const id of knownIds) {
      if (!id || !/[-_]/.test(id) && !/^drill/.test(id)) continue; // skip words like "part"
      assert.ok(!visible.split(/\s+/).includes(id), `leaked ${id} in ${visible}`);
    }
    assert.ok(!/\bdrill-[a-z0-9-]+\b/.test(visible), visible);
    assert.ok(!/\boop-keep-compact\b/.test(visible));
    assert.ok(!/\boutOfPossession\b/.test(visible));
  });
});
