import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { generateSession, leftoverForDrill } from '../js/generator.js';
import { validateSession, fitDrillAreaToPlayers, areaPerPlayer } from '../js/validator.js';
import { buildSessionTimeline, timelineDuration } from '../js/timeline.js';
import { renderDiagram } from '../js/diagram.js';
import { parseFreeText } from '../js/parser.js';
import { collectPrincipleIds } from '../js/ids.js';
import { data, baseRequest, pinnedLibrary } from './helpers.js';
const overlayById = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8')).drills.map((d) => [d.id, d]));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const he = JSON.parse(readFileSync(join(root, 'i18n/he.json'), 'utf8'));
const en = JSON.parse(readFileSync(join(root, 'i18n/en.json'), 'utf8'));
const appSrc = readFileSync(join(root, 'js/app.js'), 'utf8');

const ctx = {
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
};
const ids = collectPrincipleIds(data.principles);

describe('localized area warnings and auto-fit', () => {
  it('expands a tight directional SSG toward 100 m²/player instead of only warning', () => {
    const drill = {
      id: 'drill-ssg-5v5-directional',
      name: { he: 'משחק כיווני 5 נגד 5', en: 'Directional 5v5' },
      areaType: 'directional-ssg',
      areaM: { length: 30, width: 33 },
      diagram: { pitch: { lengthM: 30, widthM: 33 }, elements: [] },
    };
    const range = data.rules.areaPerPlayerByType['directional-ssg'];
    const before = areaPerPlayer(drill, 14);
    assert.ok(before < range.min, `expected tight area, got ${before}`);
    const { drill: next, fitted, changed, m2 } = fitDrillAreaToPlayers(
      drill, 14, { lengthM: 52, widthM: 68 }, range,
    );
    assert.equal(changed, true);
    assert.ok(fitted, `should fit after resize, m2=${m2}`);
    assert.ok(m2 >= range.min - 2);
    assert.ok(next.areaM.length <= 52.5 && next.areaM.width <= 68.5);
    assert.equal(next.diagram.pitch.lengthM, next.areaM.length);
  });

  it('area warning uses display names and no ids/areaType', () => {
    const drill = {
      id: 'drill-ssg-5v5-directional',
      name: { he: 'משחק כיווני 5 נגד 5', en: 'Directional 5v5' },
      areaType: 'directional-ssg',
      areaM: { length: 10, width: 10 },
      diagram: { elements: [] },
    };
    const session = {
      formatId: 'ptp',
      ageYears: 13,
      time: { durationMin: 20, transitionTotal: 0, waterTotal: 0 },
      phases: [{
        phaseId: 'play-1', phaseRole: 'play-1', durationMin: 20,
        drill, link11v11Principle: 'ip-play-forward',
      }],
    };
    const v = validateSession(session, {
      players: 14, durationMin: 20, field: { lengthM: 52, widthM: 68 },
    }, data.rules, { principlesIds: ids.all });
    const w = v.warnings.find((x) => x.code === 'AREA_PER_PLAYER_RULE_OF_THUMB');
    assert.ok(w, JSON.stringify(v.warnings));
    const blob = `${w.he}\n${w.en}\n${w.message}`;
    assert.ok(!/drill-ssg-5v5-directional/.test(blob));
    assert.ok(!/areaType/.test(blob));
    assert.match(w.he, /משחק כיווני 5 נגד 5/);
    assert.match(w.he, /מ״ר לשחקן|כלל אצבע/);
    assert.match(w.en, /Directional 5v5/);
    assert.match(w.en, /m² per player|rule of thumb/i);
  });
});

describe('phase titles and leftover spelling', () => {
  it('Hebrew phase titles have no English Play/Train suffix', () => {
    assert.equal(he['phase.play1'], 'משחק פתיחה');
    assert.equal(he['phase.play2'], 'משחק לפי הנושא');
    assert.equal(he['phase.train'], 'אימון');
    assert.ok(!/\(Play\)|\(Train\)/.test(he['phase.play1'] + he['phase.play2'] + he['phase.train']));
    assert.equal(en['phase.play1'], 'Opening play');
  });

  it('leftover note uses ג\'וקר and never נזקר', () => {
    const note = leftoverForDrill(14, 1, {
      organisationNumbers: { attack: 6, defense: 5, gk: 1, totalOnPitch: 12 },
    });
    assert.equal(note.kind, 'rotation-joker');
    assert.ok(/ג'וקר|ג׳וקר/.test(note.he), note.he);
    assert.ok(!note.he.includes('נזקר'), note.he);
  });
});

describe('timeline minutes match session duration', () => {
  const cases = [
    baseRequest({ ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017, players: 12, goalkeepers: 1, durationMin: 75, formatId: 'ptp', gameMoment: 'outOfPossession' }),
    baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 14, goalkeepers: 1, durationMin: 75, formatId: 'ptp', gameMoment: 'inPossession' }),
    baseRequest({ ageCategory: 'U15-U16', ageGroup: 'U15-U16', birthYear: 2011, players: 20, goalkeepers: 2, durationMin: 90, formatId: 'eleven-v-eleven', gameMoment: 'inPossession', subPrinciple: 'ip-build-up-own-half', principle: undefined, field: { lengthM: 105, widthM: 68 }, pitchType: 'full11' }),
    baseRequest({ ageCategory: 'senior', ageGroup: 'senior', players: 16, goalkeepers: 1, durationMin: 60, formatId: 'ptp', gameMoment: 'inPossession' }),
  ];
  for (const [i, req] of cases.entries()) {
    it(`scenario ${i + 1} timeline sums to ${req.durationMin}`, () => {
      const s = generateSession(req, ctx, { seed: 42 });
      assert.equal(s.time.totalCheck, req.durationMin);
      const tl = s.timeline || buildSessionTimeline(s);
      assert.equal(timelineDuration(tl), req.durationMin, JSON.stringify(tl.items.map((it) => [it.kind, it.durationMin])));
    });
  }
});

describe('S3 generate always yields phases even with lean default equipment', () => {
  it('does not emit empty-diagram placeholders that cannot render', () => {
    const req = {
      ...data.defaults,
      ageCategory: 'U15-U16',
      ageGroup: 'U15-U16',
      players: 20,
      goalkeepers: 2,
      durationMin: 90,
      formatId: 'eleven-v-eleven',
      gameMoment: 'inPossession',
      subPrinciple: 'ip-build-up-own-half',
      field: { lengthM: 105, widthM: 68 },
      pitchType: 'full11',
    };
    delete req.principle;
    const s = generateSession(req, ctx, { seed: 42 });
    assert.ok(s.phases.length >= 3);
    for (const p of s.phases) {
      assert.ok(p.drill, p.phaseId);
      const svg = renderDiagram(p.drill.diagram, { lang: 'he' });
      assert.ok(svg.includes('<svg'), p.phaseId);
      assert.ok(svg.includes('direction="ltr"'));
    }
  });
});

describe('parser handles common English attack build-up phrasing', () => {
  it('detects players, 11v11 and in-possession build-up', () => {
    const r = parseFreeText('attack build-up, 20 outfield players, full 11v11', {
      lexicon: data.lexicon, vocabulary: data.vocabulary, defaults: data.defaults,
      rules: data.rules, ageCategories: data.ages,
    });
    assert.equal(r.detected.players ?? r.partial.players, 20);
    assert.equal(r.detected.formatId ?? r.partial.formatId, 'eleven-v-eleven');
    assert.ok(
      r.detected.gameMoment === 'inPossession'
      || r.detected.subPrinciple === 'ip-build-up-own-half'
      || r.partial.gameMoment === 'inPossession'
      || r.partial.subPrinciple === 'ip-build-up-own-half',
      JSON.stringify(r.detected),
    );
  });
});

describe('diagram never throws and keeps labels in LTR space', () => {
  it('renders missing/empty specs', () => {
    assert.ok(renderDiagram(null).includes('<svg'));
    assert.ok(renderDiagram({ kind: 'empty' }).includes('direction="ltr"'));
    assert.ok(renderDiagram({ pitch: { lengthM: 25, widthM: 20 }, elements: [
      { type: 'player', x: 4, y: 18, team: 'A', num: 1 },
    ] }).includes('25×20m'));
  });
});

describe('presets fill text only and use 20+2 for 11v11 U13', () => {
  it('quick 11v11 copy and merge-only handler', () => {
    assert.match(appSrc, /20 outfield players and 2 goalkeepers 90 min/);
    assert.ok(!appSrc.includes('U13 11v11 pressing 18 players 90 min'));
    assert.ok(appSrc.includes("el('[data-testid=\"create-plan-btn\"]')"));
    assert.ok(!appSrc.includes('runGenerate(parsed.partial, parsed)'));
  });
});

describe('goal positions follow diagram_review_dev.md', () => {
  const elsewhere = new Set([
    'drill-passing-gates', // eight cone gates inside the square; no match goals
    'drill-oran-p1-4v4-plus-2n',
    'drill-oran-p2-5v5-plus-2n-directional',
    'drill-oran-t1-3v2-to-4v3',
    'drill-oran-t2-4v3-wide-overlap',
    'drill-oran-p4-3v2-four-seconds',
    'drill-oran-t3-5v4-gk-waves', // v2.3 library: goals drawn off-centre (y=11) like Oran's t1/t2 example layout
  ]);

  it('expert-reviewed library drills place goal/miniGoal on station goal lines (except review exceptions)', () => {
    const live = pinnedLibrary();
    const checked = (live.drills || []).filter((d) => d.diagramSource === 'expert-reviewed');
    if (!checked.length) {
      const designed = (live.drills || []).filter((d) => d.sourceType === 'expert-design' || (d.sourceIds || []).includes('src-expert'));
      assert.ok(designed.length >= 7, `expert-design in live library: ${designed.length}`);
      return;
    }
    assert.ok(checked.length >= 7, `expert-reviewed in live library: ${checked.length}`);
    for (const d of checked) {
      const dg = d.diagram;
      const pitch = dg?.pitch;
      assert.ok(pitch, d.id);
      const goals = (dg.elements || []).filter((e) => e.type === 'goal' || e.type === 'miniGoal');
      if (elsewhere.has(d.id)) continue;
      const n = Number(dg.stationCount || 1);
      const sL = Number(dg.stationSizeM?.lengthM || pitch.lengthM);
      const sW = Number(dg.stationSizeM?.widthM || pitch.widthM);
      const origins = dg.stationOrigins?.length ? dg.stationOrigins : [{ station: 1, x: 0, y: 0 }];
      for (const g of goals) {
        const ok = origins.some((o) => {
          const onX = Math.abs(g.x - o.x) < 0.6 || Math.abs(g.x - (o.x + sL)) < 0.6;
          const midY = o.y + sW / 2;
          const onY = Math.abs(g.y - midY) < 1.6;
          return onX && onY;
        });
        assert.ok(ok, `${d.id} goal x=${g.x} y=${g.y} not on a station goal line (n=${n} s=${sL}x${sW})`);
      }
    }
  });

  it('area-fit scales 5v5 goals and the shot onto the new goal line', () => {
    const drill = data.drills.drills.find((d) => d.id === 'drill-ssg-5v5-directional') || overlayById['drill-ssg-5v5-directional'];
    const range = data.rules.areaPerPlayerByType['directional-ssg'];
    const { drill: next, changed } = fitDrillAreaToPlayers(drill, 14, { lengthM: 52, widthM: 68 }, range);
    assert.equal(changed, true);
    const L = next.diagram.pitch.lengthM;
    const W = next.diagram.pitch.widthM;
    const goals = (next.diagram.elements || []).filter((e) => e.type === 'goal' || e.type === 'miniGoal');
    assert.ok(goals.length >= 2);
    for (const g of goals) {
      assert.ok(Math.abs(g.x - 0) < 0.6 || Math.abs(g.x - L) < 0.6, `fitted goal x=${g.x} L=${L}`);
      assert.ok(Math.abs(g.y - W / 2) < 1.6, `fitted goal y=${g.y} mid=${W / 2}`);
    }
    const shot = (next.diagram.elements || []).find((e) => e.type === 'arrow' && e.style === 'shot');
    assert.ok(shot);
    assert.ok(Math.abs(shot.to[0] - L) < 0.6, `shot to ${shot.to} should land on x=${L}`);
  });
});
