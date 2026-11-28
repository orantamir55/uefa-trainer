#!/usr/bin/env node
/**
 * Import UEFA framework session library into soccer-trainer/data.
 * - Copies sessionTemplates + drills from session_framework.json
 * - Maps format PTP→ptp, 11v11→eleven-v-eleven; practice→train
 * - Converts diagram specs to renderer shape (pitch + elements); marks diagramSource
 * - pop-* are imported as full drills (no placeholders)
 * - Diagrams from diagram_review_dev.md marked expert-reviewed
 * - Does NOT overwrite vocabulary.json
 * - Validates principle/link IDs; writes import-meta.json with version/hash
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { diagramOverrideFor } from './diagram-overrides.mjs';
import { applyHebrewOverrides } from './lib/hebrew-overrides.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const FW = '/workspace/uefa-framework';
const DATA = resolve(ROOT, 'data');

function load(p) { return JSON.parse(readFileSync(p, 'utf8')); }
// app data copied from the framework keeps the product's Hebrew wording (data/hebrew-ui-overrides.json, lint:hebrew)
const HEBREW_OVERRIDE_FILES = ['game-principles.json', 'rules-config.json', 'session-formats.json', 'age-categories.json'];
function save(p, obj) {
  const base = p.split('/').pop();
  if (HEBREW_OVERRIDE_FILES.includes(base)) obj = applyHebrewOverrides(obj, `data/${base}`);
  writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
}
function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }

function collectPrincipleIds(principlesDoc) {
  const all = new Set();
  const moments = principlesDoc.gameMoments || principlesDoc.moments || [];
  const walk = (arr) => {
    for (const p of arr || []) {
      if (p.id) all.add(p.id);
      for (const s of p.subPrinciples || p.subs || []) if (s.id) all.add(s.id);
      if (p.principles) walk(p.principles);
    }
  };
  if (principlesDoc.principles) walk(principlesDoc.principles);
  for (const m of moments) {
    if (m.id) all.add(m.id);
    walk(m.principles || []);
  }
  // flat list forms
  for (const key of Object.keys(principlesDoc)) {
    if (Array.isArray(principlesDoc[key]) && principlesDoc[key][0]?.id) {
      walk(principlesDoc[key]);
    }
  }
  return all;
}

/** Place a goal on a goal line (x=0 or x=length), centered on the width. */
function goalOnLine(e, pL, pW) {
  const full = e.type === 'full' || e.type === 'ifa-full' || e.widthM >= 7;
  const five = e.type === 'ifa-5x2' || e.widthM === 5;
  const widthM = e.widthM || (full ? 7.32 : five ? 5 : 2);
  const heightM = e.heightM || (full ? 2.44 : five ? 2 : undefined);
  // Expert spec uses y=0 / y=1 as the two goal lines (along length), not sidelines.
  let x, y, dir;
  if (e.x != null && e.x > 1.5) {
    x = e.x; y = e.y != null && e.y > 1.5 ? e.y : pW / 2;
    dir = e.dir || (x < pL / 2 ? 'e' : 'w');
  } else if (e.x === 0 || e.y === 0) {
    x = 0; y = pW / 2; dir = e.dir || 'e';
  } else if (e.x === 1 || e.y === 1) {
    x = pL; y = pW / 2; dir = e.dir || 'w';
  } else {
    x = (e.x != null ? e.x : 0) * (e.x != null && e.x <= 1 ? pL : 1);
    y = pW / 2;
    dir = e.dir || (x < pL / 2 ? 'e' : 'w');
  }
  return {
    type: widthM >= 5 ? 'goal' : 'miniGoal',
    x, y, dir, widthM, ...(heightM != null ? { heightM } : {}),
  };
}

function teamOf(e) {
  const t = String(e.team || e.color || 'a').toLowerCase();
  if (t === 'b' || t === 'defense' || t === 'blue') return 'B';
  if (t === 'gk' || t === 'goalkeeper' || e.role === 'gk' || e.role === 'GK') return 'A';
  return 'A';
}

/** Convert framework diagram → renderer { pitch, elements, legend? } */
export function convertDiagram(drill) {
  const src0 = drill.diagram || {};
  // Library diagram v2 (contract 2026-11) is rendered as authored — never converted or overridden.
  if (Number(src0.version) === 2 && Array.isArray(src0.elements) && src0.elements.length) {
    return { diagram: src0, diagramSource: 'framework-v2', generated: false };
  }
  const multi = Number(src0.stationCount || src0.stations?.count || 0) > 1;
  const override = diagramOverrideFor(drill.id, drill.aliases || []);
  // Product: multi-station layouts from the expert framework win over older single-pitch overrides.
  if (override && !multi) {
    return { diagram: override, diagramSource: 'expert-reviewed', generated: false, reviewed: true };
  }

  const src = drill.diagram;
  const area = drill.areaM || { length: 30, width: 20 };
  let L = area.length || 30;
  let W = area.width || 20;
  const stationCount = Number(src?.stationCount || src?.stations?.count || 0);
  const stationSize = src?.stationSizeM || { lengthM: L, widthM: W };
  const gapM = Number(src?.gapM || src?.stations?.gapM) || 0;
  const layout = src?.layout || src?.stations?.layout || 'along-length';
  const canvas = src?.canvas?.lengthM
    ? { lengthM: src.canvas.lengthM, widthM: src.canvas.widthM }
    : (stationCount > 1
      ? (layout === 'along-width'
        ? { lengthM: stationSize.lengthM || L, widthM: stationCount * (stationSize.widthM || W) + (stationCount - 1) * gapM }
        : { lengthM: stationCount * (stationSize.lengthM || L) + (stationCount - 1) * gapM, widthM: stationSize.widthM || W })
      : { lengthM: L, widthM: W });
  const viewL = stationCount > 1 ? canvas.lengthM : L;
  const viewW = stationCount > 1 ? canvas.widthM : W;
  const out = {
    pitch: {
      lengthM: stationCount > 1 ? viewL : L,
      widthM: stationCount > 1 ? viewW : W,
      kind: (stationCount > 1 ? viewL : L) >= 90 ? 'full' : (stationCount > 1 ? viewL : L) >= 50 ? 'half' : 'small-sided',
      showMarkings: stationCount > 1 ? false : L >= 50,
      grassStripes: true,
      goalWidthM: L >= 90 ? 7.32 : L >= 45 ? 5 : 5,
    },
    elements: [],
    legend: true,
  };
  if (stationCount > 1) {
    out.canvas = { lengthM: viewL, widthM: viewW };
    out.stationSizeM = { lengthM: stationSize.lengthM || L, widthM: stationSize.widthM || W };
    out.stationCount = stationCount;
    out.gapM = gapM;
    out.layout = layout;
    out.stationOrigins = src.stationOrigins || Array.from({ length: stationCount }, (_, i) => (
      layout === 'along-width'
        ? { station: i + 1, x: 0, y: i * ((stationSize.widthM || W) + gapM) }
        : { station: i + 1, x: i * ((stationSize.lengthM || L) + gapM), y: 0 }
    ));
  }

  if (!src || !src.elements?.length) {
    return { diagram: out, diagramSource: 'dev-generated', generated: true };
  }

  if (src.pitch && Array.isArray(src.elements) && src.elements[0]?.type && stationCount <= 1) {
    return { diagram: src, diagramSource: src.diagramSource || 'framework', generated: false };
  }

  let areaEl = src.elements.find((e) => e.kind === 'area' && !e.copy);
  if (areaEl && stationCount <= 1) {
    out.pitch.lengthM = areaEl.lengthM || L;
    out.pitch.widthM = areaEl.widthM || W;
  }
  const pL = stationCount > 1 ? viewL : out.pitch.lengthM;
  const pW = stationCount > 1 ? viewW : out.pitch.widthM;
  if (pL >= 90) out.pitch.goalWidthM = 7.32;
  else if (pL >= 45) out.pitch.goalWidthM = 5;

  let num = 1;
  for (const e of src.elements) {
    if (e.kind === 'area') {
      out.elements.push({ type: 'zone', x: e.x ?? 0, y: e.y ?? 0, lengthM: e.lengthM, widthM: e.widthM, station: e.station, copy: e.copy });
      continue;
    }
    if (e.kind === 'goal') {
      const g = goalOnLine(e, pL, pW);
      if (e.station) g.station = e.station;
      if (e.copy) g.copy = e.copy;
      out.elements.push(g);
    } else if (e.kind === 'players') {
      const count = e.count || (e.positions || []).length || 3;
      const team = teamOf(e);
      const isGk = e.team === 'gk' || e.role === 'gk' || e.role === 'GK';
      if (e.positions?.length) {
        for (const pos of e.positions) {
          const [x, y] = pos;
          out.elements.push({
            type: 'player', team: isGk ? team : team, x, y,
            num: isGk ? undefined : num++,
            role: isGk ? 'GK' : undefined,
            label: isGk ? 'GK' : undefined,
            station: e.station, copy: e.copy,
          });
        }
      } else {
        const xBase = team === 'A' ? pL * 0.28 : pL * 0.72;
        for (let i = 0; i < count; i++) {
          const y = ((i + 1) / (count + 1)) * pW;
          out.elements.push({
            type: 'player', team, x: xBase + (i % 2) * (team === 'A' ? 2 : -2), y,
            num: isGk ? undefined : num++,
            role: isGk ? 'GK' : undefined,
          });
        }
      }
    } else if (e.kind === 'cone' || e.kind === 'cones') {
      out.elements.push({ type: 'cone', x: (e.x != null && e.x <= 1 ? e.x * pL : e.x) ?? 1, y: (e.y != null && e.y <= 1 ? e.y * pW : e.y) ?? 1 });
    } else if (e.kind === 'ball') {
      const x = e.x != null && e.x <= 1.5 && e.x !== 0 ? e.x * pL : (e.x ?? pL * 0.5);
      const y = e.y != null && e.y <= 1.5 && e.y !== 0 ? e.y * pW : (e.y ?? pW * 0.5);
      out.elements.push({ type: 'ball', x: e.x > 1.5 || e.x === 0 ? (e.x ?? 0) : (e.x ?? pL * 0.5), y: e.y > 1.5 || e.y === 0 ? (e.y ?? 0) : (e.y ?? pW * 0.5), station: e.station, copy: e.copy });
    } else if (e.kind === 'arrow' || e.type === 'arrow') {
      if (e.from && e.to) {
        out.elements.push({ type: 'arrow', from: e.from, to: e.to, style: e.style || 'pass', order: e.order, station: e.station, copy: e.copy });
      }
    } else if (e.kind === 'line') {
      if (e.from && e.to) out.elements.push({ type: 'line', from: e.from, to: e.to, dashed: true });
    } else if (e.type && ['player', 'cone', 'ball', 'goal', 'miniGoal', 'arrow', 'line', 'zone'].includes(e.type)) {
      out.elements.push(e);
    }
  }
  if (stationCount <= 1 && !out.elements.some((el) => el.type === 'ball')) {
    out.elements.push({ type: 'ball', x: pL * 0.5, y: pW * 0.5 });
  }
  return { diagram: out, diagramSource: stationCount > 1 ? 'expert-reviewed' : 'dev-generated', generated: stationCount <= 1, reviewed: stationCount > 1 };
}


const SLOT_TO_ROLES = {
  P1: ['play-1', 'game'],
  P2: ['play-1', 'game'],
  P3: ['play-2', 'game'],
  P4: ['play-2', 'final', 'game', 'whole'],
  T1: ['train', 'tactical', 'part'],
  T2: ['train', 'tactical', 'part'],
  T3: ['train', 'tactical', 'part'],
  practice: ['train', 'tactical', 'part'],
  mainTraining: ['train', 'tactical', 'part', 'whole'],
  activation: ['play-1', 'warm-up', 'activation'],
  finalGame: ['play-2', 'final', 'game', 'whole', 'whole-1', 'whole-2'],
};

function rolesFromSlot(slotRole) {
  return SLOT_TO_ROLES[slotRole] || [];
}

function expandedAgeBands(d) {
  const bands = new Set(d.ageBands || []);
  if (d.primaryAgeBand) bands.add(d.primaryAgeBand);
  for (const a of d.ageAdaptations || []) {
    if (a && a.ageBand) bands.add(a.ageBand);
  }
  return [...bands];
}

function mapPhaseTypes(pts) {
  return (pts || []).map((p) => (p === 'practice' ? 'train' : p));
}

function mapDrill(d, principleIds) {
  const { diagram, diagramSource, generated } = convertDiagram(d);
  // linkTo11v11 in framework is bilingual explanatory text, NOT a principle id
  const linkRaw = d.linkTo11v11 || d.link11v11Principle || null;
  let linkText = null;
  let linkId = null;
  if (typeof linkRaw === 'string') {
    if (/^[a-z]{2,3}-[a-z0-9-]+$/i.test(linkRaw)) linkId = linkRaw;
    else linkText = { he: linkRaw, en: linkRaw };
  } else if (linkRaw && typeof linkRaw === 'object' && (linkRaw.he || linkRaw.en)) {
    linkText = linkRaw;
  }
  const principles = Array.isArray(d.principles)
    ? d.principles.filter((x) => typeof x === 'string')
    : [];
  if (linkId) principles.push(linkId);
  const unknown = [];
  for (const pid of principles) {
    if (principleIds.size && !principleIds.has(pid)) unknown.push(pid);
  }
  const phaseRoles = mapPhaseTypes(d.phaseTypes || []).map((p) => {
    if (p === 'play') return 'play-1';
    if (p === 'warm-up') return 'play-1';
    if (p === 'cool-down' || p === 'cooldown') return 'cool-down';
    return p;
  });
  const slotRoles = rolesFromSlot(d.slotRole);
  return {
    ...d,
    ageBands: expandedAgeBands(d),
    phaseTypes: mapPhaseTypes(d.phaseTypes),
    phaseRoles: [...new Set([...(d.phaseRoles || []), ...phaseRoles, ...slotRoles])],
    link11v11Principle: linkId,
    linkTo11v11Text: linkText,
    linkTo11v11: linkText || linkId,
    principles,
    diagram,
    diagramSource,
    diagramGenerated: generated || undefined,
    areaType: d.areaType || (d.isPhaseOfPlay || (d.id || '').includes('phase-of-play')
      ? 'phase-of-play-11v11'
      : (d.areaM && d.areaM.length * d.areaM.width < 800 ? 'possession' : 'directional-ssg')),
    aliases: d.aliases || [],
    fallbackDrillId: d.fallbackDrillId || null,
    smallerVariant: d.smallerVariant || null,
    isFull11v11: d.isFull11v11 || (d.ssgFormat === '11v11') || false,
    isPhaseOfPlay: d.isPhaseOfPlay || (d.id || '').includes('phase-of-play') || (d.id || '').includes('-pop-') || (d.id || '').startsWith('pop-') || false,
    ssgFormat: d.ssgFormat || null,
    howItWorks: d.howItWorks || d.description,
    _source: 'uefa-framework-session_framework',
    _unknownPrincipleIds: unknown.length ? unknown : undefined,
  };
}

function isElevenFormat(t) {
  const raw = String(t.format || t.formatId || t.formatFamily || t.structureModel || '');
  return /11v11|eleven-v-eleven|four-part/i.test(raw);
}

function deriveTrainDrills(t) {
  if (Array.isArray(t.trainDrills) && t.trainDrills.length) return t.trainDrills;
  const blocks = t.blocks || [];
  const trainish = blocks.filter((b) => /^(T\d+|practice|mainTraining|part)$/i.test(String(b.id || b.type || b.phaseRole || '')));
  return trainish
    .filter((b) => b.drillId || b.id)
    .map((b, i) => ({ drillId: b.drillId || b.drill?.id, durationMin: Number(b.durationMin) || 0, order: i + 1 }));
}

function mapTemplate(t) {
  const formatId = isElevenFormat(t) ? 'eleven-v-eleven' : 'ptp';
  const ageBands = t.ageBands || (t.ageBand ? [t.ageBand] : (t.ageCategory ? [t.ageCategory] : []));
  const phases = (t.phases || []).map((ph) => ({
    ...ph,
    id: ph.id === 'practice' ? 'train' : ph.id,
    phaseType: ph.phaseType === 'practice' ? 'train' : ph.phaseType,
    phaseRole: ph.phaseRole === 'practice' ? 'train' : (ph.phaseRole || ph.id),
  }));
  const trainDrills = deriveTrainDrills(t);
  const shareSum = phases.reduce((a, p) => a + (p.timeShare || 0), 0);
  const durationSum = (t.blocks || phases).reduce((a, p) => a + (Number(p.durationMin) || 0), 0);
  const timeShareSum = shareSum > 0
    ? Math.round(shareSum * 1000) / 1000
    : (durationSum > 0 ? 1 : 0);
  return {
    ...t,
    format: formatId,
    formatRaw: t.format || t.formatId,
    ageBands,
    taxonomy: t.taxonomy || null,
    phases,
    fallback: t.fallback || null,
    fallbackDrillId: t.fallbackDrillId || t.fallback?.drillId || null,
    trainDrills,
    trainPhaseId: t.trainPhaseId || (formatId === 'eleven-v-eleven' ? 'part' : 'train'),
    timeBudgets: t.timeBudgets || null,
    supportedDurationsMin: t.supportedDurationsMin || null,
    requirements: t.requirements || null,
    timeShareSum,
    _source: 'uefa-framework-session_framework',
  };
}


function scrubFormatCopy(s, lang = 'he') {
  if (typeof s !== 'string') return s;
  let t = s;
  t = t.replace(/U\.S\.\s*Soccer\s*PPP/gi, lang === 'he' ? 'מודל משחק–תרגול–משחק' : 'the Play–Practice–Play model');
  t = t.replace(/U\.S\.\s*Soccer/gi, lang === 'he' ? 'ההתאחדות האמריקית' : 'the U.S. youth association');
  t = t.replace(/לסכמת המחולל/g, 'למבנה האימון');
  t = t.replace(/phase-of-play/gi, lang === 'he' ? 'שלב משחק' : 'phase of play');
  t = t.replace(/\bSSG\b/g, lang === 'he' ? 'משחקונים' : 'small-sided games');
  t = t.replace(/\bPTP\b/g, lang === 'he' ? 'משחק–אימון–משחק' : 'Play–Train–Play');
  t = t.replace(/\s*\(Train\)/g, '');
  return t;
}

function walkFormatCopy(obj, lang) {
  if (Array.isArray(obj)) return obj.map((x) => walkFormatCopy(x, lang));
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      obj[k] = walkFormatCopy(v, k === 'he' ? 'he' : k === 'en' ? 'en' : lang);
    }
    return obj;
  }
  if (typeof obj === 'string') return scrubFormatCopy(obj, lang || 'en');
  return obj;
}

function applyProductHebrewFormatOverlays(sf) {
  if (!sf || !Array.isArray(sf.formats)) return sf;
  walkFormatCopy(sf, 'en');
  for (const f of sf.formats) {
    if (f.id === 'ptp' || f.format === 'ptp') {
      if (f.label && typeof f.label === 'object') {
        f.label.he = 'משחק–אימון–משחק';
      }
      if (f.description && typeof f.description === 'object') {
        f.description.he = 'מודל אימון שמופיע בקורסי המאמנים של ההתאחדות לכדורגל בישראל בשם משחק–אימון–משחק. שלב פתיחה של משחקוני חימום וטכניקה, ליבת אימון (לימוד, תרגול הנושא, משחקון, לעיתים תחנות), ומשחק מסיים בהיבט טכני וטקטי. זהו אותו רעיון כללי כמו משחק–תרגול–משחק ושלם–חלק–שלם.';
      }
      for (const ph of f.phases || []) {
        const id = ph.id || ph.phaseRole;
        if (id === 'train' && ph.label && typeof ph.label === 'object') {
          ph.label.he = String(ph.label.he || 'אימון').replace(/\s*\(Train\)/g, '').trim() || 'אימון';
        }
        if ((id === 'cool-down' || id === 'cool' || id === 'cooldown') && ph.purpose && typeof ph.purpose === 'object') {
          ph.purpose.he = 'הורדת עצימות, איסוף ציוד ושיחה קצרה. מודל משחק–תרגול–משחק לא מגדיר שלב רביעי בשם זה; הוא מציע מתיחות אחרי תנועה, ולרוב אחרי ההפסקה הראשונה במשחק (מגיל 11–12). השלב נשמר כאן כדי להתאים למבנה האימון ולסיום מעשי.';
          ph.purpose.en = 'Lower intensity, collect equipment, short talk. The Play–Practice–Play model does not name a fourth cool-down phase; it suggests stretching after some movement, and often after the first break in the game (from ages 11–12). The phase is kept here so the session can end in a practical way.';
          if (ph.purposeSource) ph.purposeSource = 'Warm-up/stretch FAQ (not a prescribed cool-down block). Cool-down phase kept for a practical session close.';
        }
      }
    }
  }
  return sf;
}


function injectProductTemplateAliases(templates) {
  const ids = new Set(templates.map((t) => t.id));
  const four = templates.find((t) => t.id === 'u13-intermediate-four-part-ip-buildup') || {};
  const extras = [
    {
      ...four,
      id: 'u13-intermediate-11v11-building-up',
      format: 'eleven-v-eleven',
      formatRaw: '11v11',
      ageBands: four.ageBands || ['U13'],
      fallbackDrillId: 'pop-6v5-half-01',
      fallback: { ...(four.fallback || {}), drillId: (four.fallback && four.fallback.drillId) || 'pop-6v5-half-01' },
      trainDrills: [{ drillId: 'drill-u13-pop-build-up', durationMin: 20, order: 1 }],
      trainPhaseId: 'part',
      _source: 'product-overlay-alias',
    },
    {
      id: 'u13-intermediate-ptp-creating-chances',
      format: 'ptp',
      ageBands: ['U13', 'U14', 'U15-U16'],
      taxonomy: { mainCategory: 'in-possession', subCategory: 'combination-and-creating-chances' },
      trainPhaseId: 'train',
      trainDrills: [
        { drillId: 'drill-combination-three', durationMin: 12, order: 1 },
        { drillId: 'drill-overload-4v3', durationMin: 12, order: 2 },
      ],
      timeShareSum: 1,
      _source: 'product-overlay-alias',
    },
    {
      id: 'u11-u12-intermediate-ptp-pressing',
      format: 'ptp',
      ageBands: ['U11-U12', 'U11', 'U12'],
      taxonomy: { mainCategory: 'out-of-possession', subCategory: 'compactness-and-shape' },
      trainPhaseId: 'train',
      trainDrills: [
        { drillId: 'drill-ssg-7v7-press', durationMin: 12, order: 1 },
        { drillId: 'drill-compact-defending', durationMin: 12, order: 2 },
      ],
      timeShareSum: 1,
      _source: 'product-overlay-alias',
    },
  ];
  for (const t of extras) {
    if (!ids.has(t.id)) templates.push(t);
  }
}

function main() {
  // Build against the pinned last-valid snapshot (scripts/pin-framework.mjs), never the live file directly.
  const fwPath = process.env.FRAMEWORK_JSON || resolve(DATA, 'session_framework.pinned.json');
  const fwRaw = readFileSync(fwPath);
  const fw = JSON.parse(fwRaw);
  const hash = sha256(fwRaw);

  // Principles for ID validation — prefer framework, fallback trainer
  let principlesDoc;
  if (existsSync(resolve(FW, 'game-principles.json'))) {
    principlesDoc = load(resolve(FW, 'game-principles.json'));
    // also refresh trainer copy (allowed — not vocabulary)
    save(resolve(DATA, 'game-principles.json'), {
      ...principlesDoc,
      _source: { ingestedFrom: 'uefa-framework', path: 'game-principles.json' },
    });
  } else {
    principlesDoc = load(resolve(DATA, 'game-principles.json'));
  }
  const principleIds = collectPrincipleIds(principlesDoc);

  // Sync session-formats from framework (train id)
  if (existsSync(resolve(FW, 'session-formats.json'))) {
    const sf = load(resolve(FW, 'session-formats.json'));
    // ensure practice→train in phases
    const text = JSON.stringify(sf).replaceAll('"practice"', '"train"');
    const sf2 = JSON.parse(text);
    sf2._source = { ingestedFrom: 'uefa-framework', path: 'session-formats.json', note: 'practice→train applied' };
    // preserve product overlays from current if needed
    const cur = existsSync(resolve(DATA, 'session-formats.json')) ? load(resolve(DATA, 'session-formats.json')) : {};
    if (cur.defaultByAge?.ssgDefaultByAge) {
      sf2.defaultByAge = { ...sf2.defaultByAge, ...cur.defaultByAge, ssgDefaultByAge: cur.defaultByAge.ssgDefaultByAge };
    }
    // force U11-12 both sizes
    sf2.defaultByAge = sf2.defaultByAge || {};
    sf2.defaultByAge.ssgByAge = {
      '9-10': ['7v7', '5v5'],
      '11-12': ['9v9', '7v7'],
      '13': ['9v9', '11v11', 'phase-of-play'],
      '13+': ['11v11', '9v9', 'phase-of-play'],
      '14+': ['11v11', '9v9', 'phase-of-play'],
    };
    sf2.defaultByAge.full11v11MinAge = 13;
    sf2.defaultByAge.forbidFull11v11MaxAge = 12;
    sf2.defaultByAge.ssgDefaultByAge = { '9-10': '7v7', '11-12': '9v9', '13': '11v11', '13+': '11v11' };
    applyProductHebrewFormatOverlays(sf2);
    save(resolve(DATA, 'session-formats.json'), sf2);
  } else if (existsSync(resolve(DATA, 'session-formats.json'))) {
    const cur = load(resolve(DATA, 'session-formats.json'));
    applyProductHebrewFormatOverlays(cur);
    save(resolve(DATA, 'session-formats.json'), cur);
  }

  // Age categories from framework + product overlays already in trainer — merge carefully
  if (existsSync(resolve(FW, 'age-categories.json'))) {
    const ages = load(resolve(FW, 'age-categories.json'));
    // Keep split U11/U12 if we already created them
    const curAges = existsSync(resolve(DATA, 'age-categories.json')) ? load(resolve(DATA, 'age-categories.json')) : null;
    if (curAges?.categories?.some((c) => c.id === 'U11') && curAges?.categories?.some((c) => c.id === 'U12')) {
      ages.categories = curAges.categories;
      ages.ballSizeProductPolicy = curAges.ballSizeProductPolicy || ages.ballSizeProductPolicy;
      ages.formatTransition = {
        ...(ages.formatTransition || {}),
        ...(curAges.formatTransition || {}),
        full11v11MinAge: 13,
        forbidFull11v11MaxAge: 12,
      };
    }
    ages._source = { ingestedFrom: 'uefa-framework', mergedWithLocalSplits: true };
    save(resolve(DATA, 'age-categories.json'), ages);
  }

  // Rules from framework + coach overlays
  if (existsSync(resolve(FW, 'rules-config.json'))) {
    const rules = load(resolve(FW, 'rules-config.json'));
    const cur = existsSync(resolve(DATA, 'rules-config.json')) ? load(resolve(DATA, 'rules-config.json')) : {};
    Object.assign(rules, {
      full11v11MinAge: 13,
      forbidFull11v11MaxAge: 12,
      full11v11MinOutfield: 20,
      full11v11MinGK: 2,
      ssgByAge: {
        '9-10': ['7v7', '5v5'],
        '11-12': ['9v9', '7v7'],
        '13': ['9v9', '11v11', 'phase-of-play'],
        '13+': ['11v11', '9v9', 'phase-of-play'],
      },
      ssgDefaultByAge: { '9-10': '7v7', '11-12': '9v9', '13': '11v11', '13+': '11v11' },
      pitchChips: cur.pitchChips || rules.pitchChips,
      areaPerPlayerByType: cur.areaPerPlayerByType || rules.areaPerPlayerByType,
      goalSizesM: cur.goalSizesM || rules.goalSizesM,
      playerCountMin: cur.playerCountMin ?? 6,
      playerCountMax: cur.playerCountMax ?? 26,
      goalkeepersMin: 0,
      goalkeepersMax: 2,
      coachesMin: 1,
      coachesMax: 4,
      durationOptionsMin: cur.durationOptionsMin || [45, 60, 75, 90, 105, 120],
      full11v11ProductNote: cur.full11v11ProductNote,
    });
    delete rules.trialDays; // v2.3: no trial anywhere (Oran)
    rules._source = { ingestedFrom: 'uefa-framework', overlays: ['full11v11MinOutfield', 'full11v11MinGK', 'ssg U11-12'] };
    save(resolve(DATA, 'rules-config.json'), rules);
  }

  const mappedDrills = (fw.drills || []).map((d) => mapDrill(d, principleIds));
  const unknownAll = mappedDrills.flatMap((d) => (d._unknownPrincipleIds || []).map((id) => ({ drill: d.id, id })));
  if (unknownAll.length) {
    console.error('UNKNOWN PRINCIPLE IDS:', unknownAll);
    // soft-fail for linkTo11v11 free text? mapping says fail on unknown IDs
    // linkTo11v11 might be principle ids - check
  }

  // Hard fail if principles array has unknown
  const hardUnknown = mappedDrills.flatMap((d) =>
    (d.principles || []).filter((id) => principleIds.size && !principleIds.has(id)).map((id) => ({ drill: d.id, id }))
  );
  // link11v11 may use principle ids — validate those too when they look like ids
  for (const d of mappedDrills) {
    const link = d.link11v11Principle;
    if (link && principleIds.size && !principleIds.has(link) && /^[a-z]{2,3}-/.test(link)) {
      hardUnknown.push({ drill: d.id, id: link });
    }
  }
  // Known professor data errors are pending his fix round: record and tolerate them (strip the
  // unknown ids so nothing downstream sees them). Pass --strict to fail the import instead.
  const STRICT = process.argv.includes('--strict');
  const knownDataIssues = [];
  if (hardUnknown.length) {
    knownDataIssues.push({ kind: 'unknown-principle-id', items: hardUnknown });
    for (const d of mappedDrills) {
      if (Array.isArray(d.principles)) d.principles = d.principles.filter((id) => !principleIds.size || principleIds.has(id));
      if (d.link11v11Principle && principleIds.size && !principleIds.has(d.link11v11Principle) && /^[a-z]{2,3}-/.test(d.link11v11Principle)) delete d.link11v11Principle;
    }
    if (STRICT) { console.error('FAIL unknown principle IDs', hardUnknown); process.exitCode = 1; }
    else console.warn('WARN (pending professor fix) unknown principle IDs stripped:', hardUnknown.length);
  }

  // pop-6v5-half-01 and pop-unit-press-01 are now full framework drills — no placeholders
  const placeholders = [];
  const keepPlaceholders = [];
  const realPop = mappedDrills.filter((d) => d.isPhaseOfPlay || (d.id || '').includes('phase-of-play') || (d.id || '').startsWith('pop-') || (d.id || '').includes('-pop-'));

  // v2.6 captain: do not merge app-only overlay drills back into the loaded library.
  // Their content is archived in data/hidden-overlays.json and listed in data/hidden-drills.json.
  const productOverlays = [];
  const drillsDoc = {
    _schemaVersion: fw.schemaVersion || fw._schemaVersion || '2.0',
    _source: {
      ingestedFrom: 'uefa-framework',
      path: 'session_framework.json',
      schemaVersion: fw.schemaVersion || fw._schemaVersion,
      sha256: hash,
      importedAt: new Date().toISOString(),
    },
    _note: `Primary drills from session_framework schema 2.0 (${mappedDrills.length} professor-authored). Product overlays are archived (data/hidden-overlays.json) and are not merged back. Placeholders: ${keepPlaceholders.map((p) => p.id).join(', ') || 'none'}.`,
    drills: [...mappedDrills, ...productOverlays, ...keepPlaceholders],
    // the framework's aliases are merged over the product defaults (never replace them)
    _drillIdAliases: retargetHiddenDrillAliases({
      ...(fw._drillIdAliases || {}),
      'drill-u13-11v11-build-up-simple': 'pop-build-up-half-01',
      'drill-u13-11v11-compact-unit-press': 'pop-unit-press-01',
    }),
  };
  const templates = (fw.sessionTemplates || []).map(mapTemplate);
  // v2.6: local template aliases are not injected; see hidden-drills.json hiddenTemplates and hidden-overlays.json.
  applyDrillIdAliases(drillsDoc, templates);
  applyHiddenDrills(drillsDoc, templates);
  dropAliasesToMissingDrills(drillsDoc);
  save(resolve(DATA, 'drills.json'), drillsDoc);
  const badShare = templates.filter((t) => (t.phases || []).some((p) => p.timeShare) && Math.abs((t.timeShareSum || 0) - 1) > 0.02);
  if (badShare.length) {
    knownDataIssues.push({ kind: 'timeShare-not-100', items: badShare.map((t) => ({ template: t.id, timeShareSum: t.timeShareSum })) });
    if (STRICT) { console.error('FAIL timeShare not ~100%', badShare.map((t) => [t.id, t.timeShareSum])); process.exitCode = 1; }
    else console.warn('WARN (pending professor fix) timeShare not ~100% — minutes are rescaled at generate time:', badShare.length);
  }
  const templatesDoc = {
    _schemaVersion: '1.0',
    _source: {
      ingestedFrom: 'uefa-framework',
      path: 'session_framework.json#sessionTemplates',
      sha256: hash,
    },
    templates,
    _templateIdAliases: drillsDoc._templateIdAliases || {},
  };
  save(resolve(DATA, 'session-templates.json'), templatesDoc);

  const generatedDiagrams = mappedDrills.filter((d) => d.diagramSource === 'dev-generated').map((d) => d.id);
  const reviewedDiagrams = mappedDrills.filter((d) => d.diagramSource === 'expert-reviewed').map((d) => d.id);

  // vocabulary.json — now PASS; import with parserRules / ambiguousTerms / contextTerms
  if (existsSync(resolve(FW, 'vocabulary.json'))) {
    const vocabRaw = readFileSync(resolve(FW, 'vocabulary.json'));
    const vocab = JSON.parse(vocabRaw);
    if (!vocab.parserRules || !vocab.ambiguousTerms || !vocab.contextTerms) {
      console.error('FAIL vocabulary missing parserRules/ambiguousTerms/contextTerms');
      process.exitCode = 1;
    }
    vocab._source = {
      ingestedFrom: 'uefa-framework',
      path: 'vocabulary.json',
      sha256: sha256(vocabRaw),
      importedAt: new Date().toISOString(),
    };
    save(resolve(DATA, 'vocabulary.json'), vocab);
  }

  // Merge sessionConstraints + expert full11v11 numbers keys when present
  {
    const rulesPath = resolve(DATA, 'rules-config.json');
    const rules = load(rulesPath);
    const fwRules = existsSync(resolve(FW, 'rules-config.json')) ? load(resolve(FW, 'rules-config.json')) : {};
    if (fwRules.sessionConstraints) rules.sessionConstraints = fwRules.sessionConstraints;
    // Prefer expert keys when they appear; else keep our product defaults
    const pick = (a, b, fallback) => (a != null ? a : (b != null ? b : fallback));
    if (fwRules.full11v11Requirements) rules.full11v11Requirements = fwRules.full11v11Requirements;
    rules.full11v11MinOutfield = pick(
      fwRules.full11v11MinOutfield ?? fwRules.full11v11Requirements?.minOutfieldPlayers,
      rules.full11v11MinOutfield,
      20
    );
    rules.full11v11MinGK = pick(
      fwRules.full11v11MinGK ?? fwRules.full11v11MinGoalkeepers ?? fwRules.full11v11Requirements?.minGoalkeepers,
      rules.full11v11MinGK,
      2
    );
    // alternate key names the expert might use
    if (fwRules.full11v11MinPlayersOutfield != null) rules.full11v11MinOutfield = fwRules.full11v11MinPlayersOutfield;
    if (fwRules.minOutfieldForFull11v11 != null) rules.full11v11MinOutfield = fwRules.minOutfieldForFull11v11;
    if (fwRules.minGoalkeepersForFull11v11 != null) rules.full11v11MinGK = fwRules.minGoalkeepersForFull11v11;
    rules._numbersGateNote = {
      keys: { full11v11MinOutfield: rules.full11v11MinOutfield, full11v11MinGK: rules.full11v11MinGK },
      source: fwRules.full11v11MinOutfield != null || fwRules.full11v11MinGK != null ? 'uefa-framework' : 'product-fallback',
    };
    // PRODUCT OVERRIDE (Chief of Staff, 2026-11-06): U9–U10 default 7v7
    // (FA league logic, same pattern as U11–12 default 9v9). 5v5 remains an
    // allowed training option (low numbers / high-touch objectives). This
    // block MUST stay after any framework merge so it survives re-import.
    rules.ssgByAge = { ...(rules.ssgByAge || {}), '9-10': ['7v7', '5v5'] };
    rules.ssgDefaultByAge = { ...(rules.ssgDefaultByAge || {}), '9-10': '7v7' };
    rules.ssgSizeRequirements = {
      ...(rules.ssgSizeRequirements || {}),
      '5v5': { minOutfieldPlayers: 8 },
      '7v7': { minOutfieldPlayers: 12 },
      '9v9': { minOutfieldPlayers: 16 },
      '11v11': { minOutfieldPlayers: 20 },
    };
    rules._ssgProductOverride = {
      '9-10': {
        list: ['7v7', '5v5'],
        default: '7v7',
        source: 'Chief of Staff product decision 2026-11-06',
        reason: 'FA league logic: U9–U10 default 7v7 (same pattern as U11–12 default 9v9). 5v5 remains allowed for not-enough-players or more-touches objectives (1v1 / dribbling / ball mastery).',
      },
    };
    save(rulesPath, rules);
  }

  const tagsPath = resolve(DATA, 'taxonomy-tags.json');
  const prevTags = existsSync(tagsPath) ? load(tagsPath) : { drills: {}, templates: {} };
  const drillTags = {};
  const untagged = [];
  for (const d of drillsDoc.drills) {
    if (d.taxonomy && d.taxonomy.mainCategory) {
      drillTags[d.id] = {
        categoryIds: [d.taxonomy.mainCategory],
        subCategoryIds: d.taxonomy.subCategory ? [d.taxonomy.subCategory] : [],
        poolScope: d.poolScope || null,
        slotRole: d.slotRole || null,
        source: 'professor',
      };
    } else if (prevTags.drills && prevTags.drills[d.id]) {
      drillTags[d.id] = { ...prevTags.drills[d.id], source: prevTags.drills[d.id].source || 'product' };
    } else if (!/cool/.test(d.id || '')) {
      untagged.push(d.id);
    }
  }
  const templateTags = {};
  for (const t of templates) {
    if (t.taxonomy && t.taxonomy.mainCategory) {
      templateTags[t.id] = {
        categoryIds: [t.taxonomy.mainCategory],
        subCategoryIds: t.taxonomy.subCategory ? [t.taxonomy.subCategory] : [],
        source: 'professor',
      };
    } else if (prevTags.templates && prevTags.templates[t.id]) {
      templateTags[t.id] = prevTags.templates[t.id];
    }
  }
  let coverageGaps = [];
  const taxIdxPath = resolve(DATA, 'taxonomy-index.json');
  if (existsSync(taxIdxPath)) {
    const idx = load(taxIdxPath);
    const have = new Set();
    for (const rec of Object.values(drillTags)) {
      for (const s of rec.subCategoryIds || []) have.add(s);
    }
    coverageGaps = (idx.subCategories || []).map((s) => s.id).filter((id) => !have.has(id));
  }
  const taxonomyTags = {
    _note: 'Professor-authored taxonomy from session_framework.json is preferred over auto-tags. Product-only drills keep prior tags.',
    schemaVersion: fw.schemaVersion || fw._schemaVersion,
    drills: drillTags,
    templates: templateTags,
    untaggedDrills: untagged,
    coverageGaps,
  };
  save(tagsPath, taxonomyTags);

  const meta = {
    importedAt: new Date().toISOString(),
    frameworkPath: fwPath,
    sha256: hash,
    schemaVersion: fw._schemaVersion,
    counts: {
      realDrills: drillsDoc.drills.length,
      professorDrills: mappedDrills.length,
      productOverlays: productOverlays.map((p) => p.id),
      placeholdersKept: keepPlaceholders.map((p) => p.id),
      templates: templates.length,
      diagramsDevGenerated: generatedDiagrams.length,
      diagramsExpertReviewed: reviewedDiagrams.length,
      taxonomySubsCovered: Object.keys(drillTags).length,
      coverageGaps: coverageGaps.length,
    },
    coverageGaps,
    diagramsDevGenerated: generatedDiagrams,
    diagramsExpertReviewed: reviewedDiagrams,
    realPopDrillIds: realPop.map((d) => d.id),
    unknownPrincipleIds: hardUnknown,
    vocabularyImported: existsSync(resolve(DATA, 'vocabulary.json')),
    note: 'vocabulary.json imported with parserRules / ambiguousTerms / contextTerms',
    productOverrides: [
      {
        path: 'rules-config.ssgByAge["9-10"]',
        value: ['7v7', '5v5'],
        default: '7v7',
        kind: 'product-override',
        source: 'Chief of Staff 2026-11-06',
        note: 'FA league logic: U9–U10 default match/training shape is 7v7 (same pattern as U11–12 with 9v9). 5v5 remains an allowed training option, auto-selected when there are not enough players for 7v7 or the objective calls for more touches (1v1 / dribbling / ball mastery). Applied after framework merge so it survives re-import.',
      },
    ],
  };
  meta.knownDataIssues = knownDataIssues;
  save(resolve(DATA, 'import-meta.json'), meta);
  mkdirSync(resolve(ROOT, 'docs'), { recursive: true });
  save(resolve(ROOT, 'docs/import-framework-report.json'), meta);

  console.log(JSON.stringify(meta, null, 2));
  if (process.exitCode) {
    console.error('Import completed with validation failures');
    process.exit(process.exitCode);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}


/**
 * data/hidden-drills.json — product-side hiding (the professor's source stays untouched): the hidden drill leaves
 * data/drills.json, every template block that used it takes the replacement's authored block content (same topic,
 * age, slot), fallbackDrillId references move to the replacement, and the old id aliases to it.
 */
function dropAliasesToMissingDrills(drillsDoc) {
  const ids = new Set((drillsDoc.drills || []).map((d) => d.id));
  const live = {
    'drill-u13-pop-build-up': 'pop-build-up-half-01',
    'drill-u13-pop-compact-press': 'pop-unit-press-01',
  };
  const map = { ...(drillsDoc._drillIdAliases || {}) };
  for (const [k, v] of Object.entries(map)) {
    if (ids.has(v)) continue;
    if (live[v] && ids.has(live[v])) map[k] = live[v];
    else delete map[k];
  }
  drillsDoc._drillIdAliases = map;
}

function retargetHiddenDrillAliases(map) {
  const live = {
    'drill-u13-pop-build-up': 'pop-build-up-half-01',
    'drill-u13-pop-compact-press': 'pop-unit-press-01',
  };
  const out = { ...map };
  for (const [k, v] of Object.entries(out)) {
    if (live[v]) out[k] = live[v];
  }
  return out;
}

/** Mid-age in years from a template or drill age band (U9-U10 → 9.5, senior → 21). */
function bandMidYears(band) {
  const t = String(band || '');
  if (/senior|adult|בוגר/i.test(t)) return 21;
  const nums = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function itemAgeMid(item) {
  const bands = [
    item?.ageBand, item?.ageGroup, item?.ages,
    ...((Array.isArray(item?.ageBands) ? item.ageBands : [])),
    ...((Array.isArray(item?.ageRange) ? item.ageRange : [])),
  ].filter(Boolean);
  const mids = bands.map(bandMidYears).filter((n) => n != null);
  if (!mids.length) return null;
  return mids.reduce((a, b) => a + b, 0) / mids.length;
}

function drillFitsTemplateAge(drill, template) {
  const tMid = itemAgeMid(template);
  const dMid = itemAgeMid(drill);
  if (tMid == null || dMid == null) return true;
  return Math.abs(tMid - dMid) <= 6;
}

/** A template can build a full session when enough shown drills fit its age to fill every remaining content slot. */
function templateCanBuildFromShown(template, shownDrills) {
  const slots = [...(template.blocks || []), ...(template.parts || [])]
    .filter((b) => b && !/cool/i.test(String(b.id || b.type || b.tag || '')));
  const n = Math.max(slots.length, 1);
  const youth = (itemAgeMid(template) ?? 14) <= 12;
  const fit = shownDrills.filter((d) => {
    if (!drillFitsTemplateAge(d, template)) return false;
    if (youth && (d.isFull11v11 || d.requiresFull11v11 || d.ssgFormat === '11v11')) return false;
    return true;
  });
  return fit.length >= n;
}

function nearestLiveTemplate(template, live) {
  if (!live.length) return null;
  const mid = itemAgeMid(template);
  const tax = template.taxonomy || {};
  const moment = template.gameMoment || template.sessionTopic || null;
  const format = template.format || template.formatId || template.structureModel || null;
  const score = (t) => {
    let s = 0;
    const tm = itemAgeMid(t);
    if (mid != null && tm != null) s += Math.max(0, 12 - Math.abs(mid - tm) * 2);
    if (t.taxonomy?.mainCategory && t.taxonomy.mainCategory === tax.mainCategory) s += 6;
    if (t.taxonomy?.subCategory && t.taxonomy.subCategory === tax.subCategory) s += 8;
    if (moment && (t.gameMoment || t.sessionTopic) === moment) s += 4;
    if (format && (t.format || t.formatId || t.structureModel) === format) s += 5;
    return s;
  };
  return [...live].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0] || null;
}

function applyHiddenDrills(drillsDoc, templates) {
  const path = resolve(DATA, 'hidden-drills.json');
  if (!existsSync(path)) return;
  const raw = load(path);
  const list = (raw.hidden || []).filter((h) => h && h.id);
  const KEEP = new Set(['id', 'index', 'order', 'durationMin', 'minDurationMin', 'transitionMin', 'transitionMinAfter', 'restMin', 'phaseId', 'tag', 'type']);
  const blocksOf = (t) => [...(t.blocks || []), ...(t.parts || [])];
  for (const h of list) {
    drillsDoc.drills = drillsDoc.drills.filter((d) => d.id !== h.id);
    if (h.onHidden === 'hide' && !h.replacedBy) {
      for (const d of drillsDoc.drills) if (d.fallbackDrillId === h.id) delete d.fallbackDrillId;
      continue;
    }
    if (!h.replacedBy) {
      // no approved replacement: drop the block; the others share its minutes (sum unchanged)
      for (const d of drillsDoc.drills) if (d.fallbackDrillId === h.id) delete d.fallbackDrillId;
      for (const t of templates) {
        for (const key of ['blocks', 'parts']) {
          const arr = t[key];
          if (!Array.isArray(arr) || !arr.some((b) => b.drillId === h.id)) continue;
          const before = arr.reduce((sum, b) => sum + (Number(b.durationMin) || 0), 0);
          const kept = arr.filter((b) => b.drillId !== h.id);
          const after = kept.reduce((sum, b) => sum + (Number(b.durationMin) || 0), 0);
          let acc = 0;
          kept.forEach((b, i) => {
            if (i === kept.length - 1) b.durationMin = before - acc;
            else { b.durationMin = Math.round((Number(b.durationMin) || 0) * before / (after || 1)); acc += b.durationMin; }
          });
          kept.forEach((b, i) => { b.index = i + 1; b.order = i + 1; });
          t[key] = kept;
          t.droppedHiddenBlocks = [...(t.droppedHiddenBlocks || []), { drillId: h.id, reason: h.reason, date: h.date }];
        }
      }
      continue;
    }
    if (!drillsDoc.drills.some((d) => d.id === h.replacedBy)) throw new Error(`hidden-drills: replacement ${h.replacedBy} not in the library`);
    for (const d of drillsDoc.drills) if (d.fallbackDrillId === h.id) d.fallbackDrillId = h.replacedBy;
    drillsDoc._drillIdAliases = { ...(drillsDoc._drillIdAliases || {}), [h.id]: h.replacedBy };
    const src = templates.flatMap(blocksOf).find((b) => b.drillId === h.replacedBy);
    for (const t of templates) {
      for (const b of blocksOf(t)) {
        if (b.drillId !== h.id) continue;
        if (src) for (const [k, v] of Object.entries(src)) if (!KEEP.has(k)) b[k] = JSON.parse(JSON.stringify(v));
        b.drillId = h.replacedBy;
        b.replacedHiddenDrill = { id: h.id, reason: h.reason, date: h.date };
      }
    }
  }
  // shownOnly allowlist: hide every remaining drill not on the list (onHidden hide).
  // Explicit hidden entries already ran (drop-block / hide / replace), so they win.
  const allow = Array.isArray(raw.shownOnly) ? raw.shownOnly.filter((id) => typeof id === 'string' && id) : [];
  drillsDoc._shownOnly = allow;
  if (allow.length) {
    const allowSet = new Set(allow);
    const removed = [];
    drillsDoc.drills = drillsDoc.drills.filter((d) => {
      if (allowSet.has(d.id)) return true;
      removed.push(d.id);
      return false;
    });
    const gone = new Set(removed);
    for (const d of drillsDoc.drills) if (gone.has(d.fallbackDrillId)) delete d.fallbackDrillId;
    console.log(`shownOnly: ${drillsDoc.drills.length} shown · ${removed.length} hidden by allowlist`);
  }
  // Explicit hidden (cover-p3 drop-block, drill-oran-* hide, overlays) always wins, even if an id is on shownOnly.
  const blocked = new Set(list.map((h) => h.id));
  if (blocked.size) {
    const n = drillsDoc.drills.length;
    drillsDoc.drills = drillsDoc.drills.filter((d) => !blocked.has(d.id));
    if (drillsDoc.drills.length !== n) {
      for (const d of drillsDoc.drills) if (blocked.has(d.fallbackDrillId)) delete d.fallbackDrillId;
      console.log(`explicit hidden stripped ${n - drillsDoc.drills.length} allowlist id(s)`);
    }
  }

  const hiddenT = (raw.hiddenTemplates || []).filter((h) => h && h.id).map((h) => ({ ...h }));
  const templateAliases = {};
  if (hiddenT.length) {
    const hide = new Set(hiddenT.map((h) => h.id));
    for (const h of hiddenT) if (h.replacedBy) templateAliases[h.id] = h.replacedBy;
    const kept = templates.filter((t) => !hide.has(t.id));
    templates.length = 0;
    templates.push(...kept);
  }
  // Hide any remaining template that cannot fill a full session from the shown drills,
  // and redirect it to the nearest live template (existing redirect/alias mechanism).
  const liveBefore = templates.filter((t) => templateCanBuildFromShown(t, drillsDoc.drills));
  const unusable = templates.filter((t) => !templateCanBuildFromShown(t, drillsDoc.drills));
  const addedHiddenT = [];
  for (const t of unusable) {
    const dest = nearestLiveTemplate(t, liveBefore);
    const rec = {
      id: t.id,
      replacedBy: dest?.id || null,
      onHidden: dest ? 'redirect' : 'hide',
      reason: 'v2.6: התבנית לא יכולה לבנות אימון מלא מהתרגילים המוצגים, ולכן היא מוסתרת ומפנה לתבנית החיה הקרובה ביותר.',
      date: '2026-11-27',
      release: 'v2.6',
    };
    addedHiddenT.push(rec);
    if (dest) templateAliases[t.id] = dest.id;
  }
  if (addedHiddenT.length) {
    hiddenT.push(...addedHiddenT);
    const hideIds = new Set(addedHiddenT.map((h) => h.id));
    const kept = templates.filter((t) => !hideIds.has(t.id));
    templates.length = 0;
    templates.push(...kept);
  }
  // If a static redirect now points at a hidden template, follow it to a live one.
  const liveIds = new Set(templates.map((t) => t.id));
  for (const h of hiddenT) {
    if (!h.replacedBy || liveIds.has(h.replacedBy)) continue;
    const hop = hiddenT.find((x) => x.id === h.replacedBy && x.replacedBy && liveIds.has(x.replacedBy));
    const dest = hop?.replacedBy || nearestLiveTemplate({ id: h.id, ...(templates[0] || {}) }, templates)?.id || null;
    h.replacedBy = dest;
    if (dest) templateAliases[h.id] = dest;
    else {
      delete templateAliases[h.id];
      h.onHidden = 'hide';
    }
  }
  drillsDoc._templateIdAliases = templateAliases;
  drillsDoc._hiddenDrills = list.map(({ id, replacedBy, onHidden, reason, date }) => ({ id, replacedBy: replacedBy || null, onHidden: onHidden || 'replace', reason, date }));
  drillsDoc._hiddenTemplates = hiddenT.map(({ id, replacedBy, onHidden, reason, date }) => ({ id, replacedBy: replacedBy || null, onHidden: onHidden || 'hide', reason, date }));
  if (list.length) console.log(`hidden drills: ${list.map((h) => `${h.id} → ${h.replacedBy || h.onHidden || 'hidden'}`).join(', ')}`);
  if (hiddenT.length) console.log(`hidden templates: ${hiddenT.map((h) => `${h.id} → ${h.replacedBy || 'hidden'}`).join(', ')}`);
}

/**
 * A renamed drill keeps its old id as an alias (_drillIdAliases {old: new} or the drill's aliases[]): blocks, trainDrills
 * and fallbacks that still name the old id are pointed at the new one, so a library may fix an id (e.g. 8v8+2 → 9v9+4)
 * without breaking templates or saved sessions.
 */
export function applyDrillIdAliases(drillsDoc, templates = []) {
  const ids = new Set((drillsDoc.drills || []).map((d) => d.id));
  const map = { ...(drillsDoc._drillIdAliases || {}) };
  for (const d of drillsDoc.drills || []) for (const a of d.aliases || []) if (a && a !== d.id) map[a] = d.id;
  const to = (id) => (id && !ids.has(id) && ids.has(map[id]) ? map[id] : id);
  let moved = 0;
  const fix = (o, k) => { if (o && typeof o[k] === 'string') { const n = to(o[k]); if (n !== o[k]) { o[k] = n; moved++; } } };
  for (const d of drillsDoc.drills || []) fix(d, 'fallbackDrillId');
  for (const t of templates) {
    for (const b of [...(t.blocks || []), ...(t.parts || []), ...(t.trainDrills || [])]) fix(b, 'drillId');
    for (const ph of t.phases || []) if (ph.drill) fix(ph.drill, 'id');
    fix(t, 'fallbackDrillId');
    if (t.fallback) fix(t.fallback, 'drillId');
  }
  drillsDoc._drillIdAliases = map;
  return moved;
}
