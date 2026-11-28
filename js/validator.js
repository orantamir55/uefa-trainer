import { canonicalPhaseId, phaseMatchesRole } from './format-aliases.js';
import { allowedGameSizes } from './ages.js';
import { drillMatchesTopic, inferTheme, topicMismatchMessage, isGeneralMoment, topicLabel } from './topic.js';
import { isElevenGameDrill } from './drill-ids.js';
import { playersFitDrill, areaFitsField } from './drill-ids.js';
import { stationCanvasSize, stationOriginsFor } from './diagram.js';
/** Session validator. Thresholds from rules-config. Area/transitions/water/40% are rules of thumb — never UEFA standards. */

export function ruleValue(v, fallback) {
  if (v == null) return fallback;
  if (typeof v === 'object' && v.value != null) return v.value;
  return v;
}


const EQUIP_LABEL = {
  bibs: { he: 'גופיות', en: 'Bibs' },
  goals: { he: 'שערים', en: 'Goals' },
  miniGoals: { he: 'שערים קטנים', en: 'Mini-goals' },
  balls: { he: 'כדורים', en: 'Balls' },
  cones: { he: 'קונוסים', en: 'Cones' },
  discs: { he: 'צלחות סימון', en: 'Discs' },
  poles: { he: 'מקלות', en: 'Poles' },
  mannequins: { he: 'בובות', en: 'Mannequins' },
  goalkeepers: { he: 'שוערים', en: 'Goalkeepers' },
  hoops: { he: 'חישוקים', en: 'Hoops' },
  hurdles: { he: 'משוכות', en: 'Hurdles' },
  ladders: { he: 'סולמות קואורדינציה', en: 'Ladders' },
  flags: { he: 'דגלים', en: 'Flags' },
  rebounders: { he: 'קירות החזרה', en: 'Rebounders' },
};

function equipWord(key, lang = 'he') {
  return EQUIP_LABEL[key]?.[lang] || (lang === 'he' ? (EQUIP_LABEL[key]?.he || 'ציוד נוסף') : key);
}

function equipmentAvailable(session, request) {
  const out = {};
  for (const src of [request?.equipment, session?.request?.equipment, session?.equipmentOnHand]) {
    for (const [k, v] of Object.entries(src || {})) {
      const n = Number(v);
      if (n) out[k] = Math.max(out[k] || 0, n);
    }
  }
  return out;
}

function drillLabel(d) {
  return {
    he: d?.name?.he || d?.title?.he || d?.name?.en || 'התרגיל',
    en: d?.name?.en || d?.title?.en || d?.name?.he || 'the drill',
  };
}

function issue(code, he, en, extra = {}) {
  return { code, message: he, he, en, ...extra };
}

/**
 * Grow or shrink a drill's area toward the rule-of-thumb m²/player range,
 * clamped to the available field. Directional SSGs around ~70 m²/player
 * expand toward 100+ instead of only warning.
 */
function mapAlong(value, oldMax, newMax) {
  if (value == null || Number.isNaN(Number(value))) return value;
  const v = Number(value);
  if (Math.abs(v - 0) < 0.81) return 0;
  if (Math.abs(v - oldMax) < 0.81) return newMax;
  return Math.round(v * (newMax / Math.max(oldMax, 0.1)) * 10) / 10;
}

/** Scale diagram elements when the pitch size changes so goals stay on the goal lines. */
export function scaleDiagramToPitch(diagram, newL, newW) {
  if (!diagram) return diagram;
  const oldL = Number(diagram.canvas?.lengthM || diagram.pitch?.lengthM) || newL;
  const oldW = Number(diagram.canvas?.widthM || diagram.pitch?.widthM) || newW;
  const mapX = (x) => mapAlong(x, oldL, newL);
  const mapY = (y) => mapAlong(y, oldW, newW);
  const mapPair = (p) => (Array.isArray(p) ? [mapX(p[0]), mapY(p[1])] : p);
  const next = {
    ...diagram,
    pitch: { ...(diagram.pitch || {}), lengthM: newL, widthM: newW },
    canvas: diagram.canvas ? { ...diagram.canvas, lengthM: newL, widthM: newW } : diagram.canvas,
    stationOrigins: (diagram.stationOrigins || []).map((o) => ({ ...o, x: mapX(o.x), y: mapY(o.y) })),
    stationSizeM: diagram.stationSizeM ? {
      lengthM: mapAlong(diagram.stationSizeM.lengthM, oldL, newL),
      widthM: mapAlong(diagram.stationSizeM.widthM, oldW, newW),
    } : diagram.stationSizeM,
    elements: (diagram.elements || []).map((el) => {
      const e = { ...el };
      if (e.x != null) e.x = mapX(e.x);
      if (e.y != null) e.y = mapY(e.y);
      if (e.from) e.from = mapPair(e.from);
      if (e.to) e.to = mapPair(e.to);
      if (e.x1 != null) {
        e.x1 = mapX(e.x1); e.y1 = mapY(e.y1);
        e.x2 = mapX(e.x2); e.y2 = mapY(e.y2);
      }
      if (e.type === 'zone' || e.type === 'area') {
        if (e.lengthM != null) e.lengthM = Math.round(e.lengthM * (newL / Math.max(oldL, 0.1)) * 10) / 10;
        if (e.widthM != null) e.widthM = Math.round(e.widthM * (newW / Math.max(oldW, 0.1)) * 10) / 10;
      }
      return e;
    }),
  };
  return next;
}

export function scaleMultiStationToStationSize(diagram, newSL, newSW) {
  if (!diagram || !(diagram.stationCount > 1)) return scaleDiagramToPitch(diagram, newSL, newSW);
  const oldSL = Number(diagram.stationSizeM?.lengthM) || newSL;
  const oldSW = Number(diagram.stationSizeM?.widthM) || newSW;
  const n = diagram.stationCount;
  const gap = Number(diagram.gapM) || 0;
  const layout = diagram.layout || 'along-length';
  const oldOrigins = diagram.stationOrigins?.length ? diagram.stationOrigins : stationOriginsFor(n, oldSL, oldSW, gap, layout);
  const origins = stationOriginsFor(n, newSL, newSW, gap, layout);
  const canvas = stationCanvasSize(n, newSL, newSW, gap, layout);
  const originOf = (el) => {
    if (el.station) return oldOrigins.find((o) => o.station === el.station) || oldOrigins[0];
    const x = el.x ?? el.from?.[0] ?? 0;
    let best = oldOrigins[0], dist = Infinity;
    for (const o of oldOrigins) {
      const d = Math.abs((x ?? 0) - o.x) + Math.abs((el.y ?? 0) - o.y);
      if (d < dist) { dist = d; best = o; }
    }
    return best;
  };
  const sx = newSL / Math.max(oldSL, 0.1);
  const sy = newSW / Math.max(oldSW, 0.1);
  const mapEl = (el) => {
    const oldO = originOf(el);
    const neu = origins.find((o) => o.station === oldO.station) || origins[0];
    const mx = (x) => neu.x + (Number(x) - oldO.x) * sx;
    const my = (y) => neu.y + (Number(y) - oldO.y) * sy;
    const e = { ...el };
    if (e.x != null) e.x = mx(e.x);
    if (e.y != null) e.y = my(e.y);
    if (e.from) e.from = [mx(e.from[0]), my(e.from[1])];
    if (e.to) e.to = [mx(e.to[0]), my(e.to[1])];
    if (e.type === 'zone' || e.type === 'area') {
      if (e.lengthM != null) e.lengthM = Math.round(e.lengthM * sx * 10) / 10;
      if (e.widthM != null) e.widthM = Math.round(e.widthM * sy * 10) / 10;
    }
    return e;
  };
  return {
    ...diagram,
    pitch: { ...(diagram.pitch || {}), lengthM: canvas.lengthM, widthM: canvas.widthM },
    canvas,
    stationSizeM: { lengthM: newSL, widthM: newSW },
    stationOrigins: origins,
    elements: (diagram.elements || []).map(mapEl),
  };
}

export function fitDrillAreaToPlayers(drill, players, field, range) {
  if (!drill?.areaM || !range) {
    const m2 = drill?.areaM ? (drill.areaM.length * drill.areaM.width) / Math.max(1, Number(players) || 1) : null;
    return { drill, fitted: false, changed: false, m2 };
  }
  const n = Math.max(Number(players) || 1, 1);
  const origL = Number(drill.areaM.length) || 0;
  const origW = Number(drill.areaM.width) || 0;
  const m2 = (origL * origW) / n;
  if (m2 >= range.min - 1e-6 && m2 <= range.max + 1e-6) {
    return { drill, fitted: true, changed: false, m2 };
  }
  const target = m2 < range.min ? range.min : range.max;
  const aspect = origL / Math.max(0.1, origW);
  let width = Math.sqrt((target * n) / aspect);
  let length = width * aspect;
  const maxL = field?.lengthM || 105;
  const maxW = field?.widthM || 68;
  if (length > maxL) {
    length = maxL;
    width = Math.min(maxW, (target * n) / Math.max(1, length));
  }
  if (width > maxW) {
    width = maxW;
    length = Math.min(maxL, (target * n) / Math.max(1, width));
  }
  length = Math.max(8, Math.round(length));
  width = Math.max(8, Math.round(width));
  while ((length * width) / n < range.min && (length < maxL || width < maxW)) {
    if (length / Math.max(width, 1) >= aspect && length < maxL) length += 1;
    else if (width < maxW) width += 1;
    else if (length < maxL) length += 1;
    else break;
  }
  while ((length * width) / n > range.max && (length > 8 || width > 8)) {
    if (length >= width && length > 8) length -= 1;
    else if (width > 8) width -= 1;
    else break;
  }
  const nextM2 = (length * width) / n;
  const diagram = drill.diagram?.pitch ? (drill.diagram?.stationCount > 1 ? scaleMultiStationToStationSize(drill.diagram, length, width) : scaleDiagramToPitch(drill.diagram, length, width)) : drill.diagram;
  const next = {
    ...drill,
    areaM: { ...drill.areaM, length, width },
    areaAdjusted: true,
    diagram,
  };
  const fitted = nextM2 >= range.min - 2 && nextM2 <= range.max + 2;
  return { drill: next, fitted, changed: true, m2: nextM2 };
}

export function validateSession(session, request, rules, { principlesIds } = {}) {
  // The generator may have widened the topic (requested sub → nearest content); judge against what it built.
  if (session?.request?.requestedSubCategory && request?.taxonomySubCategory
      && session.request.taxonomySubCategory !== request.taxonomySubCategory) {
    request = { ...request, taxonomySubCategory: session.request.taxonomySubCategory };
  }
  const hard = [];
  const warnings = [];
  const age = session.ageYears ?? request.ageYears;
  const min11 = ruleValue(rules.full11v11MinAge, 13);
  const maxForbid = ruleValue(rules.forbidFull11v11MaxAge, 12);

  const formatId = session.formatId;
  const phases = session.phases || [];

  if (!formatId || !phases.length) {
    hard.push(issue('FORMAT_INCOMPLETE', 'לאימון חסר מבנה של שלבים.', 'Session is missing its phase structure.'));
  }

  const reqs = rules.full11v11Requirements || {};
  const minOut = ruleValue(rules.full11v11MinOutfield ?? reqs.minOutfieldPlayers, 20);
  const minGk = ruleValue(rules.full11v11MinGK ?? reqs.minGoalkeepers, 2);
  if (session.hardError?.code === 'AC-PRO-11') {
    hard.push(session.hardError);
  }
  const gsNow = session.gameSize || request.gameSize;
  const adapted11 = !!session.adaptedFrom11v11 || (gsNow && gsNow !== '11v11' && /^\d+v\d+$/.test(String(gsNow)));
  if (formatId === 'eleven-v-eleven' && !adapted11 && gsNow === '11v11') {
    const out = request.players ?? session.request?.players;
    const gk = request.goalkeepers ?? session.request?.goalkeepers ?? 0;
    if (out != null && (out < minOut || gk < minGk)) {
      hard.push(issue(
        'AC-PRO-11',
        `אימון 11 נגד 11 מלא דורש לפחות ${minOut} שחקני שדה ו־${minGk} שוערים (נבחרו ${out} שחקני שדה ו-${gk} שוערים).`,
        `A full 11v11 session needs at least ${minOut} outfield players and ${minGk} goalkeepers (got ${out}+${gk}).`,
      ));
    }
  }

  // AC-PRO-09 / AC-PRO-10
  if (age <= maxForbid) {
    if (formatId === 'eleven-v-eleven') {
      hard.push(issue('AC-PRO-09', `אימון 11 נגד 11 מלא אינו מותר בגיל ${age}.`, `Full 11v11 is not allowed at age ${age}.`));
    }
    for (const p of phases) {
      if (p.drill?.isFull11v11 || p.drill?.ssgFormat === '11v11') {
        hard.push({ code: 'AC-PRO-09', message: `אימון 11 נגד 11 מלא אינו מותר בגיל ${age}.` });
      }
      const hasLink = p.link11v11Principle || p.drill?.link11v11Principle || p.linkTo11v11Text || p.drill?.linkTo11v11Text || p.drill?.linkTo11v11;
      if (!hasLink) {
        hard.push({ code: 'AC-PRO-10', message: 'בשלב הזה חסר קישור לעיקרון של 11 נגד 11.' });
      }
    }
  }

  // Game size vs age (U11–U12: 7v7 and 9v9 both ok; default 9v9)
  {
    const allowed = allowedGameSizes(age, rules);
    const gs = request.gameSize || session.gameSize;
    const adaptedSize = !!session.adaptedFrom11v11 || /^\d+v\d+$/.test(String(gs || '')) && gs !== '11v11';
    if (gs && !allowed.includes(gs) && !adaptedSize) {
      hard.push({ code: 'GAME_SIZE_NOT_ALLOWED', message: `גודל המשחק אינו מותר בגיל ${age}.` });
    }
    // full 11v11 game size under min age
    if (gs === '11v11' && age <= maxForbid) {
      hard.push(issue('AC-PRO-09', `גודל משחק 11 נגד 11 אינו מותר בגיל ${age}.`, `Game size 11v11 is not allowed at age ${age}.`));
    }
  }

  // Exact time budget including transitions + water
  const drillSum = phases.reduce((a, p) => a + (p.durationMin || 0), 0);
  const transSum = session.time?.transitionTotal ?? phases.reduce((a, p) => a + (p.transitionMinAfter || 0), 0);
  const waterSum = session.time?.waterTotal ?? 0;
  const total = drillSum + transSum + waterSum;
  const durationMin = request.durationMin || session.time?.durationMin || 0;
  if (total !== durationMin) {
    hard.push(issue('AC-COACH-05', `סך הדקות (${total}) לא שווה לאורך האימון (${durationMin} דקות).`, `Total minutes ${total} do not match the ${durationMin}-minute session.`));
  }

  // 40% game-time rule of thumb: ONLY Play1 + Play2 of PTP
  const minGameRatio = ruleValue(rules.minGameRatioAges9to12, 0.4);
  if (formatId === 'ptp' && age >= 9 && age <= 12) {
    const playSum = phases
      .filter((p) => p.phaseRole === 'play-1' || p.phaseRole === 'play-2' || p.phaseId === 'play-1' || p.phaseId === 'play-2')
      .reduce((a, p) => a + (p.durationMin || 0), 0);
    const ratio = playSum / durationMin;
    if (ratio + 1e-9 < minGameRatio) {
      warnings.push(issue(
        'GAME_RATIO_RULE_OF_THUMB',
        `חלק משחקי הפתיחה והיישום הוא ${(ratio * 100).toFixed(0)}%, והמומלץ הוא כ-${(minGameRatio * 100).toFixed(0)}% לפי כלל אצבע (ולא לפי תקן של אופ״א).`,
        `Opening and application play share ${(ratio * 100).toFixed(0)}% — about ${(minGameRatio * 100).toFixed(0)}% is a rule of thumb, not a UEFA standard.`,
        { source: 'rule-of-thumb' },
      ));
    }
  }

  const areaCfg = rules.areaPerPlayerByType || {};

  for (const p of phases) {
    const d = p.drill;
    if (!d) {
      hard.push(issue('MISSING_DRILL', 'לא נבחר תרגיל לאחד השלבים.', 'One of the phases has no drill.'));
      continue;
    }
    const isCool = /cool/.test(String(p.phaseRole || p.phaseId || ''));
    const role = p.phaseRole || p.phaseId || '';
    const topicOn = !isGeneralMoment(request) && !!(request.principle || request.gameMoment || request.taxonomyCategory);
    const blocks = p.trainBlocks?.length ? p.trainBlocks.map((b) => b.drill).filter(Boolean) : (d ? [d] : []);
    // A play phase filled with the nearest drill (no on-topic drill fits) carries its own coach note.
    if (!isCool && topicOn && !p.nearestFallback) {
      for (const bd of blocks) {
        if (!bd || bd.isFallback) continue;
        if (!drillMatchesTopic(bd, request, { role })) {
          hard.push(issue('TOPIC_MISMATCH', topicMismatchMessage(bd, request, 'he'), topicMismatchMessage(bd, request, 'en')));
        }
      }
    }
    if (!playersFitDrill(d, request) && !d.isFallback) {
      hard.push({ code: 'AC-COACH-01', message: `מספר השחקנים לא מתאים לתרגיל הזה (${d.minPlayers}–${d.maxPlayers}).` });
    }
    const field = session.request?.field || request.field;
    if (d.areaM && field) {
      if (!areaFitsField(d.areaM, field, d.diagram)) {
        hard.push(issue('AC-COACH-02', 'שטח התרגיל גדול משטח המגרש הזמין.', 'The drill area is larger than the available pitch.'));
      }
    }
    // Area-per-player by areaType (warning / soft unless wildly out) — rule of thumb
    const at = d.areaType || 'possession';
    const range = areaCfg[at];
    if (range && d.areaM && !d.isFallback) {
      const players = Math.max(request.players || d.minPlayers || 1, 1);
      const m2 = (d.areaM.length * d.areaM.width) / players;
      const min = range.min, max = range.max;
      if (m2 < min - 1 || m2 > max + 1) {
        const nm = drillLabel(d);
        const he = `בתרגיל «${nm.he}» השטח הוא כ־${m2.toFixed(0)} מ״ר לשחקן (המומלץ: ${min}–${max} לפי כלל אצבע, ולא לפי תקן של אופ״א).`;
        const en = `In «${nm.en}» the area is about ${m2.toFixed(0)} m² per player (recommended ${min}–${max} as a rule of thumb, not a UEFA standard).`;
        warnings.push(issue('AREA_PER_PLAYER_RULE_OF_THUMB', he, en, {
          source: 'rule-of-thumb',
          drillName: nm,
          m2,
          min,
          max,
        }));
      }
    }
    const avail = equipmentAvailable(session, request);
    for (const [k, v] of Object.entries(d.equipmentCounts || {})) {
      if ((avail[k] ?? 0) < v) {
        hard.push(issue(
          'AC-COACH-03',
          `לתרגיל «${drillLabel(d).he}» חסר ציוד (${equipWord(k, 'he')}).`,
          `«${drillLabel(d).en}» needs more equipment (${equipWord(k, 'en')}).`,
        ));
      }
    }
    if ((request.coaches || 1) <= 1 && d.needsParallelStations) {
      hard.push(issue('AC-COACH-04', `התרגיל «${drillLabel(d).he}» דורש תחנות במקביל, ולכן כדאי להביא מאמן נוסף.`, `«${drillLabel(d).en}» needs parallel stations — add another coach if you can.`));
    }
    const forbidFitnessAge = ruleValue(rules.forbidBallLessFitnessMaxAge, 12);
    if (d.ballLessFitness && age <= forbidFitnessAge) {
      hard.push(issue('AC-COACH-06', `אימון כושר בלי כדור לא מתאים לגיל ${age}.`, `Ball-less fitness is not suitable at age ${age}.`));
    }
    if (!d.diagram || !d.diagram.elements) {
      hard.push(issue('AC-COACH-09', `חסר תרשים לתרגיל «${drillLabel(d).he}».`, `«${drillLabel(d).en}» is missing a diagram.`));
    }
    if (d.shotOnGoal && (request.goalkeepers || 0) === 0 && age <= 12) {
      warnings.push(issue('AC-COACH-08', `התרגיל «${drillLabel(d).he}» כולל בעיטות לשער בלי שוער בגיל צעיר.`, `«${drillLabel(d).en}» includes shots on goal without a goalkeeper at a young age.`));
    }
    if (d.kickDirectionRisk) {
      hard.push(issue('AC-COACH-07', `שימו לב לכיוון הבעיטה בתרגיל «${drillLabel(d).he}».`, `Watch the kick direction in «${drillLabel(d).en}».`));
    }
    if (principlesIds && principlesIds.size) {
      for (const pid of [...(d.principles || []), p.link11v11Principle, d.link11v11Principle].filter((x) => typeof x === 'string')) {
        if (!principlesIds.has(pid) && !['inPossession','outOfPossession','transitionAttackToDefence','transitionDefenceToAttack','setPieces'].includes(pid)) {
          hard.push(issue('UNKNOWN_PRINCIPLE_ID', `יש עיקרון לא מוכר בתרגיל «${drillLabel(d).he}».`, `«${drillLabel(d).en}» references an unknown principle.`));
        }
      }
    }
    if (request.players % 2 === 1 && !d.adaptations?.oddPlayer) {
      warnings.push(issue('AC-COACH-10', `אין התאמה מוכנה לשחקן עודף בתרגיל «${drillLabel(d).he}».`, `«${drillLabel(d).en}» has no ready adaptation for an odd player.`));
    }
  }

  if (formatId === 'ptp' && !session.topicGap) {
    const hasTrain = phases.some((p) => p.phaseRole === 'train' || p.phaseId === 'practice' || p.phaseId === 'train');
    const hasP1 = phases.some((p) => p.phaseRole === 'play-1' || p.phaseId === 'play-1');
    const hasP2 = phases.some((p) => p.phaseRole === 'play-2' || p.phaseId === 'play-2');
    if (!hasP1 || !hasTrain || !hasP2) {
      hard.push(issue('AC-PRO-03', 'חסר שלב במשחק–אימון–משחק.', 'The session must include play, train and play phases.'));
    }
  }

  // No drill id may repeat across blocks in the same session (11v11 whole-1/whole-2 may share one game).
  if (!session.topicGap) {
    const seen = new Map();
    const collect = [];
    for (const p of phases) {
      const role = p.phaseRole || p.phaseId || '';
      const drills = [];
      if (p.trainBlocks?.length) drills.push(...p.trainBlocks.map((b) => b.drill).filter(Boolean));
      else if (p.drill) drills.push(p.drill);
      for (const a of p.alternatives || []) if (a?.drill) drills.push(a.drill);
      for (const bd of drills) {
        if (!bd?.id) continue;
        collect.push({ id: bd.id, role, drill: bd });
      }
    }
    for (const row of collect) {
      if (!seen.has(row.id)) { seen.set(row.id, row); continue; }
      const first = seen.get(row.id);
      const wholeish = (r) => /whole|play-1|play-2/.test(String(r.role || ''));
      const elevenOk = isElevenGameDrill(row.drill) && isElevenGameDrill(first.drill) && wholeish(row) && wholeish(first);
      const wholeReuse = /whole/.test(String(row.role || '')) && /whole/.test(String(first.role || ''));
      if (!elevenOk && !wholeReuse) {
        const nm = drillLabel(row.drill);
        hard.push(issue('DUPLICATE_DRILL', `התרגיל «${nm.he}» חוזר בשני שלבים באותו אימון.`, `Drill «${nm.en}» is repeated in more than one block of the same session.`));
        break;
      }
    }
  }

  return { ok: hard.length === 0, hard, warnings };
}

/** Test helper: m²/player for a drill given player count */
export function areaPerPlayer(drill, players) {
  const a = drill.areaM || { length: 0, width: 0 };
  return (a.length * a.width) / Math.max(players, 1);
}
