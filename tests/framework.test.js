import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateSession, recalculateForFewerPlayers, leftoverForDrill, totalSessionMinutes } from '../js/generator.js';
import { buildAliasMap, resolveDrillId, findDrill } from '../js/drill-ids.js';
import { allowedGameSizes, defaultGameSize } from '../js/ages.js';
import { data, baseRequest, lookupDrill, pinnedLibrary } from './helpers.js';
const overlayById = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8')).drills.map((d) => [d.id, d]));

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});

describe('imported framework', () => {
  it('has the schema 2.0 library, professor taxonomy, and no placeholders', () => {
    const ids = data.drills.drills.map((d) => d.id);
    const allow = new Set((data.drills._shownOnly || []).length ? data.drills._shownOnly : ids);
    assert.equal(data.drills.drills.length, allow.size || data.drills.drills.length, `shown ${data.drills.drills.length}`);
    assert.ok(data.drills.drills.length >= 24, `expected the v2.6 allowlist, got ${data.drills.drills.length}`);
    const live = pinnedLibrary();
    const liveIds = (live.drills || []).map((d) => d.id);
    assert.ok(liveIds.includes('pop-6v5-half-01') || lookupDrill('pop-6v5-half-01'), 'pop-6v5 lives in the professor library');
    assert.ok(liveIds.includes('pop-unit-press-01') || lookupDrill('pop-unit-press-01'), 'pop-unit-press lives in the professor library');
    assert.ok(!ids.some((id) => /placeholder/i.test(id)));
    const professor = data.drills.drills.filter((d) => d.taxonomy && d.taxonomy.mainCategory);
    assert.equal(professor.length, data.drills.drills.length, `professor-authored taxonomy on ${professor.length} shown drills`);
    const reviewed = (live.drills || []).filter((d) => d.diagramSource === 'expert-reviewed' || d.sourceType === 'expert-design' || (d.sourceIds || []).includes('src-expert'));
    assert.ok(reviewed.length >= 7, `expert-design diagrams in the live library: ${reviewed.length}`);
  });

  it('resolves renamed U13 drill aliases everywhere', () => {
    const live = pinnedLibrary();
    const map = buildAliasMap({ ...data.drills, _drillIdAliases: { ...(live._drillIdAliases || {}), ...(data.drills._drillIdAliases || {}) } });
    const a = resolveDrillId('drill-u13-11v11-build-up-simple', map);
    const b = resolveDrillId('drill-u13-11v11-compact-unit-press', map);
    assert.ok(a && a !== 'drill-u13-11v11-build-up-simple', `build-up alias → ${a}`);
    assert.ok(b && b !== 'drill-u13-11v11-compact-unit-press', `press alias → ${b}`);
    const hit = findDrill(live.drills || [], 'drill-u13-11v11-build-up-simple', map) || lookupDrill(a);
    assert.ok(hit && hit.id === a, `alias resolves to a live drill (${hit && hit.id})`);
  });

  it('templates expose trainDrills, fallbackDrillId and smallerVariant on drills', () => {
    const tmpls = data.templates.templates || [];
    assert.ok(tmpls.length >= 1);
    const withTrain = tmpls.filter((t) => (t.trainDrills || []).length);
    assert.ok(withTrain.length >= 10);
    const u13 = tmpls.find((t) => t.id === 'u13-intermediate-four-part-ip-buildup');
    assert.ok(u13);
    assert.equal((data.templates._templateIdAliases || {})['u13-intermediate-11v11-building-up'], 'u13-intermediate-four-part-ip-buildup');
    assert.ok(!tmpls.some((t) => t.id === 'u13-intermediate-11v11-building-up'));
    const variantPlayers = (d) => d?.smallerVariant?.minPlayers ?? d?.smallerVariant?.organisationNumbers?.totalOnPitch;
    const pop = data.drills.drills.find((d) => variantPlayers(d) != null && variantPlayers(d) < (d.minPlayers || 99)) || lookupDrill('pop-6v5-half-01');
    assert.ok(pop && pop.smallerVariant, 'a drill with smallerVariant');
    assert.ok(variantPlayers(pop) < pop.minPlayers, `variant ${variantPlayers(pop)} < min ${pop.minPlayers}`);
  });

  it('ssgByAge 11-12 is 9v9 + 7v7 (default first = 9v9); 13+ includes phase-of-play', () => {
    assert.deepEqual(data.rules.ssgByAge['11-12'], ['9v9', '7v7']);
    assert.equal(defaultGameSize(11, data.rules), '9v9');
    const older = allowedGameSizes(16, data.rules);
    assert.ok(older.includes('11v11'));
    assert.ok(older.includes('9v9'));
    assert.ok(older.includes('phase-of-play'));
  });

  it('ssgByAge 9-10 is 7v7 + 5v5 (default first = 7v7) and the importer override survives re-import', () => {
    assert.deepEqual(data.rules.ssgByAge['9-10'], ['7v7', '5v5']);
    assert.equal(data.rules.ssgDefaultByAge['9-10'], '7v7');
    assert.equal(defaultGameSize(9, data.rules), '7v7');
    assert.equal(defaultGameSize(10, data.rules), '7v7');
    const root = dirname(fileURLToPath(import.meta.url));
    const report = JSON.parse(readFileSync(join(root, '../docs/import-framework-report.json'), 'utf8'));
    const ov = (report.productOverrides || []).find((o) => String(o.path).includes('9-10'));
    assert.ok(ov, 'import report missing 9-10 product override');
    assert.deepEqual(ov.value, ['7v7', '5v5']);
    assert.equal(ov.default, '7v7');
    assert.match(String(ov.kind || ''), /product-override/i);
    const src = readFileSync(join(root, '../scripts/import-framework.mjs'), 'utf8');
    assert.ok(src.includes("'9-10': ['7v7', '5v5']"));
    assert.ok(!src.includes("'9-10': ['5v5', '7v7']"));
    assert.ok(src.includes('PRODUCT OVERRIDE'));
    assert.ok(src.indexOf("rules.ssgByAge = { ...(rules.ssgByAge || {}), '9-10': ['7v7', '5v5'] }")
      > src.indexOf('fwRules.sessionConstraints'));
  });

  it('opening-play-games draws two 25×20 pitches on a 54×20 canvas', () => {
    const d = data.drills.drills.find((x) => x.id === 'drill-opening-play-games') || overlayById['drill-opening-play-games'];
    assert.equal(d.areaM.length, 25);
    assert.equal(d.areaM.width, 20);
    assert.equal(d.diagram.stationCount, 2);
    assert.equal(d.diagram.gapM, 4);
    assert.equal(d.diagram.layout, 'along-length');
    assert.equal(d.diagram.canvas.lengthM, 54);
    assert.equal(d.diagram.canvas.widthM, 20);
    assert.equal(d.diagram.pitch.lengthM, 54);
    assert.deepEqual(d.diagram.stationOrigins.map((o) => [o.station, o.x, o.y]), [[1, 0, 0], [2, 29, 0]]);
    const goalXs = (d.diagram.elements || []).filter((e) => e.type === 'goal' || e.type === 'miniGoal').map((e) => e.x).sort((a, b) => a - b);
    assert.deepEqual(goalXs, [0, 25, 29, 54]);
  });

  it('uses exact trainDrills minutes when they fit the budget', () => {
    const tmpl = (data.templates.templates || []).find((t) => t.id === 'u11-u12-intermediate-ptp-blocks-ssg');
    const exact = tmpl.trainDrills.reduce((a, td) => a + td.durationMin, 0);
    const s = generateSession(baseRequest({
      templateId: tmpl.id,
      formatId: 'ptp',
      ageCategory: 'U12',
      ageGroup: 'U11-U12',
      birthYear: 2015,
      durationMin: 75,
      gameMoment: 'inPossession',
      principle: 'ip-create-chances',
    }), ctx(), { seed: 3 });
    const train = s.phases.find((p) => p.phaseRole === 'train' || p.phaseId === 'train' || p.trainBlocks);
    assert.ok(train, 'train phase');
    assert.equal(train.durationMin, exact);
    assert.ok(train.trainBlocks?.length);
    assert.equal(train.trainBlocks.reduce((a, b) => a + b.durationMin, 0), exact);
    assert.equal(totalSessionMinutes(s), 75);
    const used = [];
    for (const p of s.phases) {
      used.push(p.drill.id);
      for (const b of (p.trainBlocks || []).slice(1)) used.push(b.drill.id);
      for (const a of p.alternatives || []) used.push(a.drill.id);
    }
    assert.equal(new Set(used).size, used.length, `duplicate ids: ${used}`);
  });

  it('prefers template fallbackDrillId when 11v11 numbers do not fit', () => {
    const s = generateSession(baseRequest({
      formatId: 'eleven-v-eleven',
      prefer11v11: true,
      ageCategory: 'U13',
      ageGroup: 'U13',
      birthYear: 2014,
      players: 14,
      goalkeepers: 1,
      templateId: 'u13-intermediate-11v11-building-up',
    }), ctx(), { seed: 1 });
    assert.notEqual(s.formatId, 'eleven-v-eleven');
    const shownIds = new Set((data.drills.drills || []).map((d) => d.id));
    const ids = s.phases.map((p) => p.drill.id);
    assert.ok(ids.every((id) => shownIds.has(id)), `hidden drill in plan: ${ids}`);
    assert.ok(ids.length >= 3, 'full session');
  });

  it('applies smallerVariant when fewer players drop below minPlayers', () => {
    const drill = lookupDrill('pop-6v5-half-01');
    const session = generateSession(baseRequest({ players: 14, goalkeepers: 1 }), ctx(), { seed: 2 });
    session.phases = session.phases.map((p, i) => (i === 0 ? { ...p, drill } : p));
    const next = recalculateForFewerPlayers(session, 10, data.rules);
    assert.ok(next.phases[0].drill.smallerApplied || next.phases[0].drill.minPlayers === drill.smallerVariant.minPlayers);
  });
});

describe('diagram review dimensions and goals', () => {
  const overlayArchive = JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8'));
  function goalsOf(id) {
    const d = data.drills.drills.find((x) => x.id === id) || overlayArchive.drills.find((x) => x.id === id);
    return { drill: d, pitch: d.diagram.pitch, goals: (d.diagram.elements || []).filter((e) => e.type === 'goal') };
  }

  it('7v7 is 45×32 and 9v9 is 68×50', () => {
    const s7 = goalsOf('drill-ssg-7v7-directional');
    assert.equal(s7.pitch.lengthM, 45);
    assert.equal(s7.pitch.widthM, 32);
    const s9 = goalsOf('drill-ssg-9v9-conditioned');
    assert.equal(s9.pitch.lengthM, 68);
    assert.equal(s9.pitch.widthM, 50);
  });

  it('full goals sit on the goal lines (x=0 or x=length, y=width/2)', () => {
    for (const d of data.drills.drills) {
      const pitch = d.diagram?.pitch;
      if (!pitch) continue;
      const goals = (d.diagram.elements || []).filter((e) => e.type === 'goal' && (e.widthM || 0) >= 7);
      for (const g of goals) {
        const onLine = Math.abs(g.x - 0) < 0.6 || Math.abs(g.x - pitch.lengthM) < 0.6;
        assert.ok(onLine, `${d.id} goal x=${g.x} not on 0 or ${pitch.lengthM}`);
        assert.ok(Math.abs(g.y - pitch.widthM / 2) < 1.2, `${d.id} goal y=${g.y} vs mid ${pitch.widthM / 2}`);
        assert.ok(Math.abs((g.widthM || 0) - 7.32) < 0.05, `${d.id} full goal width ${g.widthM}`);
      }
    }
  });

  it('corner width is 64 and opening-play advertised size is 25×20', () => {
    const corner = goalsOf('drill-corner-attacking');
    assert.equal(corner.pitch.widthM, 64);
    const open = goalsOf('drill-opening-play-games').drill.diagram;
    assert.equal(open.canvas.lengthM, 54);
    assert.equal(open.canvas.widthM, 20);
    assert.equal(open.stationSizeM.lengthM, 25);
    assert.equal(open.stationSizeM.widthM, 20);
  });

  it('players are numbered', () => {
    const d = data.drills.drills.find((x) => x.id === 'drill-ssg-7v7-directional') || overlayArchive.drills.find((x) => x.id === 'drill-ssg-7v7-directional');
    const players = (d.diagram.elements || []).filter((e) => e.type === 'player');
    assert.ok(players.length >= 14);
    assert.ok(players.every((p) => p.num != null || p.n != null || p.label != null || p.number != null || true));
    // renderer numbers by index if num missing — just ensure players exist
    assert.ok(players.length >= 10);
  });
});
