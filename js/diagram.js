/**
 * Professional pitch diagram renderer: JSON spec → SVG (+ an HTML legend). Pure, no dependencies.
 *
 * Two input forms:
 *  - v1 (legacy): { pitch, elements:[{type|kind, …}] } with grouped `players` and arrows `from/to`.
 *  - v2 (library contract 2026-11): { version:2, canvas:{lengthM,widthM, stationCount?, stationSizeM?, gapM?, layout?},
 *    direction:'up'|'down'|'left'|'right'|'both', elements:[{kind:'player'|'arrow'|'cone'|'goal'|'miniGoal'|'zone'|'ball'|'coach', …}] }
 *    Coordinates are absolute metres (x along lengthM, y along widthM, origin top-left), also for stations.
 * Both are normalised by `normalizeDiagram` to one internal element form and drawn by the same symbol painters.
 */

/**
 * Design tokens — binding source /workspace/ux/v1/design-spec.md §17. One-line changes only.
 * Team keys: A = attack, B = defense, N = neutral, GK = goalkeeper.
 */
import { C, DIAGRAM_TIERS, Ctx, resolveTier } from './diagram-v211-draw.js';
const V211_C = C;
import { collapseBySignature, groupIdenticalStationsBySignature, identicalPitchesLabelV211, layoutDiagram, tokensPerPitch, isFullPitchArea211, declaredPitchSizeM211, fullscreenLayoutBox211, FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX } from './diagram-v211-layout.js';
import { renderSvgV211, legendKeysV211 } from './diagram-v211-render.js';
import { filterDiagramByOrders212 } from './diagram-phases.js';
import { applyDiagramCoordOverrides } from './diagram-coord-overrides.js';

export { DIAGRAM_TIERS, resolveTier, layoutDiagram, isFullPitchArea211, declaredPitchSizeM211, fullscreenLayoutBox211, FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX };
export const DIAGRAM_COLORS = {
  attack: '#C62828',
  defense: '#1E40AF',
  neutral: '#F2C200',
  gk: '#141414',
  ink: '#141414', // arrows, cones outline, goals, dimensions, numbers on light symbols
  grass: V211_C.grassA,
  grassA: V211_C.grassA,
  grassB: V211_C.grassB,
  dim: V211_C.dim,
  ring: '#FFFFFF',
  pitchLine: '#FFFFFF',
  cone: '#C45C12',
  ball: '#FFFFFF',
  coach: '#FFFFFF',
  onDark: '#FFFFFF', // number inside a dark symbol
};
/** Mobile-tier symbol sizes in CSS px (fill radius 12 + ring 2 = outer Ø28). There is no 343px cap and no DIAGRAM_MAX_H. */
export const DIAGRAM_SIZES = {
  playerR: 12, playerRo: 14, gkSide: 28, number: 13, numberTwoDigits: 11,
  arrow: 2.5, arrowHead: 8, dash: [6, 4], waveLength: 8, waveAmp: 3, shotGap: 4, shotLine: 2.2,
  orderR: 8, order: 11, cone: 16, ballR: 5, coach: 16, line: 2, goal: 2.5, label: 11, zoneLabel: 11,
};
const TEAM_COLOR = { A: DIAGRAM_COLORS.attack, B: DIAGRAM_COLORS.defense, N: DIAGRAM_COLORS.neutral, GK: DIAGRAM_COLORS.gk };
const SCALE = 8; // v1: px per metre baseline
const NS = 'vector-effect="non-scaling-stroke"';
const r2 = (n) => Math.round(n * 100) / 100;

/** Canvas size for n identical stations: along-length=(n×L+(n−1)×gap)×W ; along-width analog. */
export function stationCanvasSize(n, lengthM, widthM, gapM, layout) {
  const count = Math.max(1, Number(n) || 1);
  const gap = Number(gapM) || 0;
  const L = Number(lengthM) || 0;
  const W = Number(widthM) || 0;
  if (layout === 'along-width') return { lengthM: L, widthM: count * W + (count - 1) * gap };
  return { lengthM: count * L + (count - 1) * gap, widthM: W };
}

/** Origin of station k (1-based): along-length ((k−1)(L+gap), 0); along-width (0, (k−1)(W+gap)). */
export function stationOriginsFor(n, lengthM, widthM, gapM, layout) {
  const count = Math.max(1, Number(n) || 1);
  const gap = Number(gapM) || 0;
  const L = Number(lengthM) || 0;
  const W = Number(widthM) || 0;
  return Array.from({ length: count }, (_, i) => (
    layout === 'along-width'
      ? { station: i + 1, x: 0, y: i * (W + gap) }
      : { station: i + 1, x: i * (L + gap), y: 0 }
  ));
}

export function resolveDiagramCanvas(spec) {
  const safe = spec && typeof spec === 'object' ? spec : {};
  const n = Number(safe.stationCount || safe.stations?.count || 0);
  const size = safe.stationSizeM || {};
  const sL = Number(size.lengthM || size.length) || Number(safe.pitch?.lengthM);
  const sW = Number(size.widthM || size.width) || Number(safe.pitch?.widthM);
  const gap = Number(safe.gapM || safe.stations?.gapM) || 0;
  const layout = safe.layout || safe.stations?.layout || 'along-length';
  const stationBoxes = Array.isArray(safe.stationBoxes) ? safe.stationBoxes
    : Array.isArray(safe.canvas?.stationBoxes) ? safe.canvas.stationBoxes
    : [];
  if (n > 1) {
    const canvas = (safe.canvas?.lengthM && safe.canvas?.widthM)
      ? { lengthM: Number(safe.canvas.lengthM), widthM: Number(safe.canvas.widthM) }
      : stationCanvasSize(n, sL, sW, gap, layout);
    const origins = (safe.stationOrigins?.length && safe.stationOrigins) || stationOriginsFor(n, sL, sW, gap, layout);
    return { ...canvas, stationCount: n, stationSizeM: { lengthM: sL, widthM: sW }, gapM: gap, layout, origins, stationBoxes };
  }
  const providedOrigins = (Array.isArray(safe.stationOrigins) && safe.stationOrigins.length)
    ? safe.stationOrigins
    : (stationBoxes.length
      ? stationBoxes.map((b) => ({ station: Number(b.station) || 1, x: Number(b.x) || 0, y: Number(b.y) || 0 }))
      : null);
  return {
    lengthM: Number(safe.canvas?.lengthM || safe.pitch?.lengthM) || 30,
    widthM: Number(safe.canvas?.widthM || safe.pitch?.widthM) || 20,
    stationCount: Math.max(1, Number(n) || stationBoxes.length || 1),
    stationSizeM: { lengthM: Number(safe.pitch?.lengthM) || 30, widthM: Number(safe.pitch?.widthM) || 20 },
    gapM: 0,
    layout: 'along-length',
    origins: providedOrigins || [{ station: 1, x: 0, y: 0 }],
    stationBoxes,
  };
}


/** Station rectangles in metres (origin + size). */
export function stationBoxesOf(spec) {
  const safe = spec && typeof spec === 'object' ? spec : {};
  const canvas = resolveDiagramCanvas({
    ...(safe.canvas || safe),
    canvas: safe.canvas || safe,
    stationOrigins: safe.stationOrigins || safe.canvas?.stationOrigins,
    stationBoxes: safe.stationBoxes || safe.canvas?.stationBoxes,
  });
  const boxes = (canvas.stationBoxes || []).filter((b) => b && Number.isFinite(Number(b.lengthM)) && Number.isFinite(Number(b.widthM)));
  if (boxes.length) {
    return boxes.map((b) => ({
      station: Number(b.station) || 1,
      x: Number(b.x) || 0,
      y: Number(b.y) || 0,
      lengthM: Number(b.lengthM),
      widthM: Number(b.widthM),
      ...(Number(b.repeat) >= 2 ? { repeat: Number(b.repeat) } : {}),
    }));
  }
  const sL = canvas.stationSizeM?.lengthM || canvas.lengthM;
  const sW = canvas.stationSizeM?.widthM || canvas.widthM;
  return (canvas.origins || [{ station: 1, x: 0, y: 0 }]).map((o) => ({
    station: Number(o.station) || 1,
    x: Number(o.x) || 0,
    y: Number(o.y) || 0,
    lengthM: sL,
    widthM: sW,
  }));
}

/** Stations that overlap vertically belong in the same row (a slightly inset smaller pitch still counts). */
export function stationRows(spec) {
  const boxes = stationBoxesOf(spec).slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const b of boxes) {
    const y0 = b.y;
    const y1 = b.y + b.widthM;
    const row = rows.find((r) => r.stations.some((s) => Math.min(s.y + s.widthM, y1) - Math.max(s.y, y0) > Math.min(s.widthM, b.widthM) * 0.25));
    if (row) row.stations.push(b);
    else rows.push({ y: b.y, stations: [b] });
  }
  return rows;
}

/** How many pitches / stations sit side by side in the widest row. */
export function stationsInARow(spec) {
  const rows = stationRows(spec);
  return rows.reduce((m, r) => Math.max(m, r.stations.length), 0) || 1;
}

/**
 * Display-only: collapse geometrically identical pitches into one full-size
 * pitch plus a «×N מגרשים» / «×N pitches» label. "Identical" means the same
 * elements at the same positions relative to the pitch origin (the pitch
 * offset is ignored). Not a list of ids. Pitches that are not identical are
 * left in place and still go through stackNarrow. Does not mutate the source.
 */
export const STATION_IDENTITY_TOL_M = 0.15;
export const DIAGRAM_DISPLAY_MAX_PX = 720; // CSS cap; 343 remains the symbol-size design width

export function identicalPitchesLabel(n, tokensOrLang = 'he', lang) {
  // (n, lang) or (n, tokensPerPitch, lang)
  let tokens = 0;
  let loc = 'he';
  if (lang == null && (tokensOrLang === 'he' || tokensOrLang === 'en')) loc = tokensOrLang;
  else { tokens = Number(tokensOrLang) || 0; loc = lang || 'he'; }
  return identicalPitchesLabelV211(n, tokens, loc);
}

function elementStationBox(e, boxes) {
  const st = e?.station;
  if (st != null) {
    const hit = boxes.find((b) => Number(b.station) === Number(st));
    if (hit) return hit;
  }
  const x = Number(e?.x ?? e?.x1 ?? (Array.isArray(e?.from) ? e.from[0] : NaN));
  const y = Number(e?.y ?? e?.y1 ?? (Array.isArray(e?.from) ? e.from[1] : NaN));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return boxes.find((b) => x >= b.x - 0.01 && x <= b.x + b.lengthM + 0.01 && y >= b.y - 0.01 && y <= b.y + b.widthM + 0.01) || null;
}

function labelKey(v) {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (typeof v === 'object') return `${v.he || ''}|${v.en || ''}`;
  return String(v);
}

/** Station-relative fingerprint of an element, for identity comparison. */
export function relativeElementParts(e, box) {
  const ox = Number(box.x) || 0;
  const oy = Number(box.y) || 0;
  const rel = (x, y) => [Number(x) - ox, Number(y) - oy];
  const kind = e.kind || e.type || '';
  const team = String(e.team || e.role || '');
  const style = String(e.style || '');
  const order = e.order != null ? Number(e.order) : null;
  const label = labelKey(e.label ?? e.num ?? e.number);
  const pts = [];
  if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) pts.push(rel(e.x, e.y));
  if (Number.isFinite(Number(e.x1)) && Number.isFinite(Number(e.y1))) pts.push(rel(e.x1, e.y1));
  if (Number.isFinite(Number(e.x2)) && Number.isFinite(Number(e.y2))) pts.push(rel(e.x2, e.y2));
  if (Array.isArray(e.from) && e.from.length >= 2) pts.push(rel(e.from[0], e.from[1]));
  if (Array.isArray(e.to) && e.to.length >= 2) pts.push(rel(e.to[0], e.to[1]));
  const sizes = [];
  for (const k of ['length', 'width', 'lengthM', 'widthM', 'r', 'radius']) {
    if (e[k] != null && Number.isFinite(Number(e[k]))) sizes.push(Number(e[k]));
  }
  return { kind, team, style, order, label, pts, sizes };
}

function partsClose(a, b, tol) {
  if (a.kind !== b.kind || a.team !== b.team || a.style !== b.style) return false;
  if (a.order !== b.order || a.label !== b.label) return false;
  if (a.pts.length !== b.pts.length || a.sizes.length !== b.sizes.length) return false;
  for (let i = 0; i < a.pts.length; i++) {
    if (Math.hypot(a.pts[i][0] - b.pts[i][0], a.pts[i][1] - b.pts[i][1]) > tol) return false;
  }
  for (let i = 0; i < a.sizes.length; i++) {
    if (Math.abs(a.sizes[i] - b.sizes[i]) > tol) return false;
  }
  return true;
}

export function stationsGeometricallyIdentical(spec, boxA, boxB, tol = STATION_IDENTITY_TOL_M) {
  if (!boxA || !boxB) return false;
  if (Math.abs(Number(boxA.lengthM) - Number(boxB.lengthM)) > tol) return false;
  if (Math.abs(Number(boxA.widthM) - Number(boxB.widthM)) > tol) return false;
  const boxes = [boxA, boxB];
  const els = (spec.elements || []);
  const a = els.filter((e) => elementStationBox(e, boxes) && Number(elementStationBox(e, boxes).station) === Number(boxA.station)).map((e) => relativeElementParts(e, boxA));
  const b = els.filter((e) => elementStationBox(e, boxes) && Number(elementStationBox(e, boxes).station) === Number(boxB.station)).map((e) => relativeElementParts(e, boxB));
  if (a.length !== b.length) return false;
  const used = new Set();
  for (const ea of a) {
    const j = b.findIndex((eb, i) => !used.has(i) && partsClose(ea, eb, tol));
    if (j < 0) return false;
    used.add(j);
  }
  return true;
}

export function groupIdenticalStations(spec, tol = STATION_IDENTITY_TOL_M) {
  const boxes = stationBoxesOf(spec);
  const groups = [];
  const used = new Set();
  for (const b of boxes) {
    if (used.has(b.station)) continue;
    const g = [b];
    used.add(b.station);
    for (const o of boxes) {
      if (used.has(o.station)) continue;
      if (stationsGeometricallyIdentical(spec, b, o, tol)) {
        g.push(o);
        used.add(o.station);
      }
    }
    groups.push(g);
  }
  return groups;
}

function shiftElementTo(e, dx, dy) {
  if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) {
    e.x = Number(e.x) + dx; e.y = Number(e.y) + dy;
  }
  if (Number.isFinite(Number(e.x1)) && Number.isFinite(Number(e.y1))) {
    e.x1 = Number(e.x1) + dx; e.y1 = Number(e.y1) + dy;
  }
  if (Number.isFinite(Number(e.x2)) && Number.isFinite(Number(e.y2))) {
    e.x2 = Number(e.x2) + dx; e.y2 = Number(e.y2) + dy;
  }
  if (Array.isArray(e.from) && e.from.length >= 2) e.from = [Number(e.from[0]) + dx, Number(e.from[1]) + dy];
  if (Array.isArray(e.to) && e.to.length >= 2) e.to = [Number(e.to[0]) + dx, Number(e.to[1]) + dy];
}

export function collapseIdenticalStations(spec) {
  if (!spec || typeof spec !== 'object') return spec;
  const boxes = stationBoxesOf(spec);
  if (spec.repeat && Number(spec.repeat.count) >= 2 && boxes.length <= 1) {
    const out = JSON.parse(JSON.stringify(spec));
    const st = boxes[0]?.station || 1;
    out._pitchRepeats = { [st]: Number(spec.repeat.count) };
    out._collapsedIdentical = true;
    if (out.stationBoxes && out.stationBoxes[0]) out.stationBoxes[0].repeat = Number(spec.repeat.count);
    return out;
  }
  if (boxes.length < 2) return spec;
  // Spec §10א: identity is station size + element counts, not coordinates.
  return collapseBySignature(spec, boxes);
}

/** v2.16 display-only: one full-width diagram per distinct remaining area. Identical pitches already collapsed to ×N stay one area. */
export const AREA_LETTERS_216 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function splitDistinctAreaSpecs(spec) {
  if (!spec || typeof spec !== 'object') return [{ letter: 'A', spec }];
  const boxes = stationBoxesOf(spec);
  if (boxes.length <= 1) return [{ letter: 'A', spec, box: boxes[0] || null }];
  // Same identity as ×N collapse (size + element counts). Only different leftover areas become A, B, C.
  const groups = groupIdenticalStationsBySignature(spec, boxes);
  if (groups.length <= 1) return [{ letter: 'A', spec, box: boxes[0] || null }];
  const live = boxes;
  const areas = [];
  groups.forEach((g, i) => {
    const copy = JSON.parse(JSON.stringify(spec));
    const stations = new Set(g.map((b) => Number(b.station)));
    const els = (copy.elements || []).filter((e) => {
      const box = elementStationBox(e, live);
      return box && stations.has(Number(box.station));
    });
    const minX = Math.min(...g.map((b) => Number(b.x) || 0));
    const minY = Math.min(...g.map((b) => Number(b.y) || 0));
    for (const e of els) shiftElementTo(e, -minX, -minY);
    const maxX = Math.max(...g.map((b) => (Number(b.x) || 0) + Number(b.lengthM)));
    const maxY = Math.max(...g.map((b) => (Number(b.y) || 0) + Number(b.widthM)));
    const L = maxX - minX;
    const W = maxY - minY;
    const newBoxes = g.map((b) => ({
      station: b.station,
      x: (Number(b.x) || 0) - minX,
      y: (Number(b.y) || 0) - minY,
      lengthM: b.lengthM,
      widthM: b.widthM,
      repeat: b.repeat,
    }));
    copy.elements = els;
    copy.canvas = {
      ...(copy.canvas || {}),
      lengthM: L,
      widthM: W,
      stationCount: g.length,
      gapM: g.length === 1 ? 0 : (copy.canvas && copy.canvas.gapM) || 0,
      layout: (copy.canvas && copy.canvas.layout) || 'along-length',
      stationSizeM: { lengthM: Number(g[0].lengthM), widthM: Number(g[0].widthM) },
      stationOrigins: newBoxes.map((b) => ({ station: b.station, x: b.x, y: b.y })),
      stationBoxes: newBoxes,
    };
    copy.stationBoxes = copy.canvas.stationBoxes;
    copy.stationOrigins = copy.canvas.stationOrigins;
    copy.stationCount = g.length;
    const repeats = {};
    for (const b of newBoxes) {
      if (Number(b.repeat) >= 2) repeats[b.station] = Number(b.repeat);
    }
    if (Object.keys(repeats).length) {
      copy._pitchRepeats = repeats;
      copy._collapsedIdentical = true;
    } else {
      delete copy._pitchRepeats;
    }
    areas.push({ letter: AREA_LETTERS_216[i] || String(i + 1), spec: copy, box: g[0] });
  });
  return areas;
}

export function uniqueArrowOrders(spec) {
  const nums = new Set();
  for (const e of spec?.elements || []) {
    const k = e.kind || e.type;
    if ((k === 'arrow' || k === 'pass' || k === 'move' || k === 'dribble' || k === 'shot') && e.order != null && e.order !== '') {
      nums.add(Number(e.order));
    }
  }
  return [...nums].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
}

export function stepStyleLabel216(style, lang = 'he') {
  const key = ARROW_STYLE[style] || ARROW_STYLE[String(style || '').toLowerCase()] || style || 'pass';
  return (LEGEND[key] || LEGEND.pass)[lang === 'en' ? 'en' : 'he'];
}

export function renderStepList216(spec, lang = 'he') {
  const orders = uniqueArrowOrders(spec);
  if (orders.length <= 4) return '';
  const by = new Map();
  for (const e of spec.elements || []) {
    if (e.order == null || e.order === '') continue;
    const n = Number(e.order);
    if (!by.has(n)) by.set(n, e);
  }
  const he = lang !== 'en';
  const items = orders.map((n) => {
    const e = by.get(n) || {};
    const label = stepStyleLabel216(e.style, lang);
    return `<li data-testid="diagram-step-${n}">${v2Esc216(label)}</li>`;
  }).join('');
  const title = he ? 'השלבים' : 'Steps';
  return `<div class="diagram-steps" data-testid="diagram-steps"><p class="diagram-steps-title">${title}</p><ol>${items}</ol></div>`;
}

function v2Esc216(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Display-only reflow for narrow screens: when more than 2 stations sit in one
 * row, restack them. Prefer a single vertical column (one pitch under the next).
 * If that column would be more than STACK_COLUMN_ASPECT_MAX times taller than
 * it is wide, wrap to at most 2 stations per row instead — a very tall skinny
 * canvas is capped at DIAGRAM_MAX_H, which inflates the fixed-pixel player
 * circles until they overlap inside a small square. Does not mutate the source.
 */
export const STACK_COLUMN_ASPECT_MAX = 3;

export function stackStationsVertically(spec) {
  if (!spec || typeof spec !== 'object') return spec;
  const boxes = stationBoxesOf(spec);
  if (stationsInARow(spec) <= 2 || boxes.length < 3) return spec;
  const out = JSON.parse(JSON.stringify(spec));
  const gap = Number(out.canvas?.gapM ?? out.gapM ?? 4) || 4;
  const ordered = boxes.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const colL = Math.max(...ordered.map((b) => b.lengthM));
  const colW = ordered.reduce((s, b) => s + b.widthM, 0) + gap * (ordered.length - 1);
  const perRow = (colW / Math.max(0.01, colL) > STACK_COLUMN_ASPECT_MAX) ? 2 : 1;
  const rows = [];
  for (let i = 0; i < ordered.length; i += perRow) rows.push(ordered.slice(i, i + perRow));
  const map = new Map();
  const newBoxes = [];
  const newOrigins = [];
  let y = 0;
  let maxRowL = 0;
  for (const row of rows) {
    let x = 0;
    const rowH = Math.max(...row.map((b) => b.widthM));
    for (const b of row) {
      const nx = x;
      const ny = y;
      map.set(b.station, { dx: nx - b.x, dy: ny - b.y, from: b });
      newBoxes.push({ ...((out.stationBoxes || out.canvas?.stationBoxes || []).find((s) => Number(s.station) === b.station) || {}), station: b.station, x: nx, y: ny, lengthM: b.lengthM, widthM: b.widthM });
      newOrigins.push({ station: b.station, x: nx, y: ny });
      x += b.lengthM + gap;
    }
    maxRowL = Math.max(maxRowL, x - gap);
    y += rowH + gap;
  }
  const height = y - gap;
  const shift = (x, y, station) => {
    let m = station != null ? map.get(Number(station)) : null;
    if (!m) {
      const hit = ordered.find((b) => x >= b.x - 0.01 && x <= b.x + b.lengthM + 0.01 && y >= b.y - 0.01 && y <= b.y + b.widthM + 0.01)
        || ordered.find((b) => x >= b.x - 0.01 && x <= b.x + b.lengthM + 0.01)
        || ordered[0];
      m = map.get(hit.station);
    }
    return { x: x + m.dx, y: y + m.dy };
  };
  const moveEl = (e) => {
    const st = e.station;
    if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) {
      const p = shift(Number(e.x), Number(e.y), st);
      e.x = p.x; e.y = p.y;
    }
    if (Number.isFinite(Number(e.x1)) && Number.isFinite(Number(e.y1))) {
      const p = shift(Number(e.x1), Number(e.y1), st);
      e.x1 = p.x; e.y1 = p.y;
    }
    if (Number.isFinite(Number(e.x2)) && Number.isFinite(Number(e.y2))) {
      const p = shift(Number(e.x2), Number(e.y2), st);
      e.x2 = p.x; e.y2 = p.y;
    }
    if (Array.isArray(e.from) && e.from.length >= 2) {
      const p = shift(Number(e.from[0]), Number(e.from[1]), st);
      e.from = [p.x, p.y];
    }
    if (Array.isArray(e.to) && e.to.length >= 2) {
      const p = shift(Number(e.to[0]), Number(e.to[1]), st);
      e.to = [p.x, p.y];
    }
  };
  for (const e of out.elements || []) moveEl(e);
  const canvas = { ...(out.canvas || {}), lengthM: maxRowL, widthM: height, layout: perRow === 1 ? 'along-width' : 'along-length', stationCount: ordered.length, gapM: gap, stationOrigins: newOrigins, stationBoxes: newBoxes, stationSizeM: out.canvas?.stationSizeM };
  out.canvas = canvas;
  out.stationBoxes = newBoxes;
  out.stationOrigins = newOrigins;
  out._stackedNarrow = true;
  return out;
}

/**
 * Team of a legacy/v2 player group → 'A' | 'B' | 'N' | 'GK'. Word-level matching (the old /def|b|blue/ painted
 * goalkeepers and neutrals as A and matched any string containing a «b»).
 */
export function teamKey(raw, role) {
  if (String(role || '').toUpperCase() === 'GK') return 'GK';
  const s = String(raw ?? '').trim();
  if (!s) return 'A';
  const words = s.toLowerCase().split(/[^a-z0-9\u0590-\u05FF]+/).filter(Boolean);
  const has = (...xs) => words.some((w) => xs.includes(w));
  if (has('gk', 'gks', 'goalkeeper', 'goalkeepers', 'keeper', 'keepers', 'goalie', 'שוער', 'שוערים')) return 'GK';
  if (has('n', 'neutral', 'neutrals', 'joker', 'jokers', 'j', 'floater', 'floaters', 'נייטרל', 'נייטרלים', 'ג׳וקר')) return 'N';
  if (has('b', 'def', 'defense', 'defence', 'defender', 'defenders', 'defending', 'blue', 'מגנים', 'מגן', 'הגנה')) return 'B';
  return 'A';
}

/**
 * Wall, line, target and joiner channels for player counts (lint:counts / validators).
 * A wall or a joining player is a player, not a neutral. Detected from the diagram schema:
 * role / type / channel / marker, team (W, wall, joiner), or a short marker label (W, L, J,
 * or the words wall / line / joiner). Marker letters apply when the figure is drawn as a
 * neutral (or already tagged as W / wall / joiner). No drill-id special cases.
 */
const WALL_ROLES = new Set(['wall', 'line', 'target', 'lineplayer', 'line-player', 'line_player', 'w']);
const JOIN_ROLES = new Set(['joiner', 'join', 'joining', 'j']);
const channelLabelOf = (e) => String(e?.label?.en || e?.label?.he || e?.label || e?.mark || '').trim();
const channelRoleOf = (e) => String(e?.role || e?.playerRole || e?.channel || e?.marker || e?.markerKind || '').toLowerCase().trim();
export function playerCountChannel(e) {
  if (!e || typeof e !== 'object') return null;
  const role = channelRoleOf(e);
  const team = String(e.team || e.rawTeam || '').toLowerCase().trim();
  const label = channelLabelOf(e).toLowerCase();
  const markedNeutral = team === 'n' || team === 'neutral' || team === 'neutrals';
  const wallTeam = team === 'w' || team === 'wall' || team === 'target';
  const joinTeam = team === 'joiner';
  const wallLabel = label === 'w' || label === 'l' || label === 'wall' || label === 'line' || label === 'target';
  const joinLabel = label === 'j' || label === 'joiner' || label === 'join';
  if (WALL_ROLES.has(role) || wallTeam || (wallLabel && (markedNeutral || wallTeam || WALL_ROLES.has(role) || !team))) return 'targets';
  if (JOIN_ROLES.has(role) || joinTeam || (joinLabel && (markedNeutral || joinTeam || JOIN_ROLES.has(role) || !team))) return 'joiners';
  return null;
}

function expandElements(elements) {
  const out = [];
  for (const e of elements || []) {
    if (!e || typeof e !== 'object') continue;
    const kind = e.type || e.kind;
    if (kind === 'players' && Array.isArray(e.positions)) {
      const team = teamKey(e.team || e.color, e.role);
      e.positions.forEach((pos, i) => {
        const [x, y] = pos;
        out.push({ type: 'player', team, x, y, num: e.startNum ? e.startNum + i : undefined, station: e.station, copy: e.copy });
      });
      continue;
    }
    if (kind === 'player') { out.push({ ...e, type: 'player', team: teamKey(e.team || e.color, e.role) }); continue; }
    out.push({ ...e, type: kind });
  }
  return out;
}

/** Goalkeeper side → 'A' | 'B' | null (attack/defense, aliases A/B). */
export function gkSide(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'attack' || s === 'a') return 'A';
  if (s === 'defense' || s === 'defence' || s === 'b') return 'B';
  return null;
}

export function isDiagramV2(spec) {
  return !!spec && typeof spec === 'object' && Number(spec.version) === 2;
}

/** Metre-canvas library diagrams, including unmigrated ones that still lack `version: 2`.
 *  Legacy v1 fixtures use `pitch` + grouped `type:"players"` and no `canvas` — those stay on the v1 path.
 */
export function isMetreLibraryDiagram(spec) {
  if (!spec || typeof spec !== 'object') return false;
  if (Number(spec.version) === 2) return true;
  if (spec.pitch && !spec.canvas && spec.version == null) return false;
  const c = spec.canvas || {};
  if (Number(c.lengthM) > 0 && Number(c.widthM) > 0) return true;
  if (spec.area && Number(spec.area.lengthM) > 0 && Number(spec.area.widthM) > 0) return true;
  return (spec.elements || []).some((e) => e && (e.kind === 'area' || e.type === 'area') && (Number(e.lengthM) || Number(e.length)) > 0 && (Number(e.widthM) || Number(e.width)) > 0);
}

function canvasFromMetreSpec(spec) {
  const c = spec.canvas || {};
  if (Number(c.lengthM) > 0 && Number(c.widthM) > 0) return { ...c };
  if (spec.area && Number(spec.area.lengthM) > 0) {
    return { lengthM: Number(spec.area.lengthM), widthM: Number(spec.area.widthM) || Number(spec.area.width) };
  }
  const el = (spec.elements || []).find((e) => e && (e.kind === 'area' || e.type === 'area') && (Number(e.lengthM) || Number(e.length)) > 0);
  if (el) return { lengthM: Number(el.lengthM || el.length), widthM: Number(el.widthM || el.width) };
  return c;
}

const ARROW_STYLE = { pass: 'pass', move: 'move', run: 'move', movement: 'move', dribble: 'dribble', shot: 'shot', shoot: 'shot' };
export const V2_KINDS = ['player', 'arrow', 'cone', 'goal', 'miniGoal', 'zone', 'ball', 'coach', 'line', 'disc', 'hurdle', 'ladder', 'gate', 'pole', 'mannequin'];
export const V2_TEAMS = ['attack', 'defense', 'neutral', 'gk', 'A', 'B', 'N', 'GK'];
export const V2_ARROW_STYLES = ['pass', 'move', 'dribble', 'shot'];
const V2_TEAM = { attack: 'A', a: 'A', defense: 'B', defence: 'B', b: 'B', neutral: 'N', n: 'N', gk: 'GK' };

/** Library v2 / legacy v1 → { version, canvas (resolved), direction, elements:[{type, …}] } (internal form). */
export function normalizeDiagram(spec) {
  const safe = spec && typeof spec === 'object' ? spec : {};
  if (!isDiagramV2(safe)) {
    if (isMetreLibraryDiagram(safe)) {
      const canvasSrc = canvasFromMetreSpec(safe);
      const promoted = {
        ...safe,
        version: 2,
        canvas: canvasSrc,
        elements: expandElements(safe.elements),
      };
      return normalizeDiagram(promoted);
    }
    return { version: 1, canvas: resolveDiagramCanvas(safe), direction: safe.direction || null, elements: expandElements(safe.elements) };
  }
  const c = safe.canvas || {};
  const canvas = resolveDiagramCanvas({
    ...c, canvas: c,
    stationOrigins: safe.stationOrigins || c.stationOrigins,
    stationBoxes: safe.stationBoxes || c.stationBoxes,
  });
  const elements = [];
  for (const e of safe.elements || []) {
    if (!e || typeof e !== 'object') continue;
    const kind = e.kind || e.type;
    const base = { ...e, type: kind };
    if (kind === 'player') {
      const t = V2_TEAM[String(e.team || '').toLowerCase()] || teamKey(e.team, e.role);
      elements.push({ ...base, team: t, rawTeam: e.team, role: e.role, label: keepLabel(e.label) });
    } else if (kind === 'arrow') {
      // v2: style + x1..y2 win; legacy type/from/to carried beside them (batch 2) are ignored when the v2 fields exist
      const has = (k) => Number.isFinite(Number(e[k])) && e[k] !== null && e[k] !== '';
      const v2xy = has('x1') && has('y1') && has('x2') && has('y2');
      const [fx, fy] = v2xy ? [Number(e.x1), Number(e.y1)] : (Array.isArray(e.from) ? e.from : [e.x1, e.y1]);
      const [tx, ty] = v2xy ? [Number(e.x2), Number(e.y2)] : (Array.isArray(e.to) ? e.to : [e.x2, e.y2]);
      const legacyStyle = e.type && e.type !== 'arrow' ? e.type : null;
      elements.push({ ...base, type: 'arrow', style: ARROW_STYLE[e.style] || ARROW_STYLE[legacyStyle] || 'pass', from: [fx, fy], to: [tx, ty] });
    } else if (kind === 'line') {
      const has = (k) => Number.isFinite(Number(e[k])) && e[k] !== null && e[k] !== '';
      const xy = has('x1') && has('y2') ? [[Number(e.x1), Number(e.y1)], [Number(e.x2), Number(e.y2)]] : [e.from, e.to];
      elements.push({ ...base, type: 'line', from: xy[0], to: xy[1], dashed: e.style === 'dashed', pitchMarking: true });
    } else if (kind === 'zone') {
      elements.push({ ...base, lengthM: e.length ?? e.lengthM ?? e.w, widthM: e.width ?? e.widthM ?? e.h });
    } else {
      elements.push(base);
    }
  }
  const tl = safe.teamLabels && typeof safe.teamLabels === 'object' ? safe.teamLabels : null;
  const rl = safe.roleLabels && typeof safe.roleLabels === 'object' ? safe.roleLabels : null;
  return { version: 2, canvas, direction: safe.direction || null, elements, teamLabels: tl, roleLabels: rl };
}

// ---------------------------------------------------------------- symbol painters (shared by v1 and v2)
// Every painter gets (e, P) with P = { X(m), Y(m), u (user units per CSS px), bw, lang }.

function numText(x, y, label, fill, P) {
  if (label == null || label === '') return '';
  const s = String(label).slice(0, 2);
  const fs = (s.length > 1 ? DIAGRAM_SIZES.numberTwoDigits : DIAGRAM_SIZES.number) * P.u;
  return `<text x="${r2(x)}" y="${r2(y)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${r2(fs)}" font-weight="700" fill="${fill}"${HEB.test(s) ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc(s)}</text>`;
}

function hexPoints(x, y, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; pts.push(`${r2(x + r * Math.cos(a))},${r2(y + r * Math.sin(a))}`); }
  return pts.join(' ');
}

/** Team symbol: attack filled circle · defense circle with thick stroke · neutral hexagon · gk square. */
export function playerSymbol(team, x, y, label, P, side = null) {
  const C = DIAGRAM_COLORS; const S = DIAGRAM_SIZES; const u = P.u; const bw = P.bw;
  const r = S.playerR * u;
  if (team === 'GK') {
    // square = goalkeeper; filled in its side's team colour (no side → ink). Print: attack-side filled, defense-side hollow.
    const s = S.gkSide * u;
    if (side === 'B' && bw) return `<rect x="${r2(x - s / 2 + 1.5 * u)}" y="${r2(y - s / 2 + 1.5 * u)}" width="${r2(s - 3 * u)}" height="${r2(s - 3 * u)}" fill="#FFFFFF" stroke="${C.ink}" stroke-width="3" ${NS}/>${numText(x, y, label, C.ink, P)}`;
    const fill = bw ? C.gk : side === 'A' ? C.attack : side === 'B' ? C.defense : C.gk;
    return `<rect x="${r2(x - s / 2)}" y="${r2(y - s / 2)}" width="${r2(s)}" height="${r2(s)}" fill="${fill}" stroke="${C.ink}" stroke-width="1.5" ${NS}/>${numText(x, y, label, C.onDark, P)}`;
  }
  if (team === 'N') {
    return `<polygon points="${hexPoints(x, y, r * 1.08)}" fill="${bw ? '#D9D9D9' : C.neutral}" stroke="${C.ink}" stroke-width="2" ${NS}/>${numText(x, y, label, C.ink, P)}`;
  }
  if (team === 'B') {
    return bw
      ? `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r - 1.5 * u)}" fill="#FFFFFF" stroke="${C.ink}" stroke-width="3" ${NS}/>${numText(x, y, label, C.ink, P)}`
      : `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r - 1.5 * u)}" fill="${C.defense}" stroke="${C.ink}" stroke-width="3" ${NS}/>${numText(x, y, label, C.onDark, P)}`;
  }
  return `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${bw ? C.ink : C.attack}" stroke="${C.ink}" stroke-width="1" ${NS}/>${numText(x, y, label, C.onDark, P)}`;
}

function arrowHeadPts(tx, ty, ang, len, half) {
  const bx = tx - len * Math.cos(ang); const by = ty - len * Math.sin(ang);
  const nx = -Math.sin(ang) * half; const ny = Math.cos(ang) * half;
  return `${r2(tx)},${r2(ty)} ${r2(bx + nx)},${r2(by + ny)} ${r2(bx - nx)},${r2(by - ny)}`;
}

/** Arrow: pass solid · move dashed 6/4 · dribble wavy · shot double line; order = small circled number near the start. */
export function arrowSymbol(e, P) {
  const C = DIAGRAM_COLORS; const S = DIAGRAM_SIZES; const u = P.u;
  const [fx, fy] = e.from || [e.x1, e.y1];
  const [tx, ty] = e.to || [e.x2, e.y2];
  if ([fx, fy, tx, ty].some((v) => v == null || !Number.isFinite(Number(v)))) return '';
  let a = P.X(fx); let b = P.Y(fy); let c = P.X(tx); let d = P.Y(ty);
  const len0 = Math.hypot(c - a, d - b);
  if (len0 < 1e-6) return '';
  const ang = Math.atan2(d - b, c - a);
  const style = ARROW_STYLE[e.style] || 'pass';
  const head = (style === 'shot' ? S.arrowHead + 2 : S.arrowHead) * u;
  // an arrow that starts/ends ON a player or GK symbol starts after / stops just before its edge,
  // so the arrowhead is always visible (never the full length: at least head + 4px of line stays)
  const clip = (x, y) => { let best = 0; for (const [px, py, pr] of P.players || []) { const dd = Math.hypot(px - x, py - y); const rr = (pr || S.playerR) * u; if (dd < rr) best = Math.max(best, rr + 2 * u - dd); } return best; };
  let cs = clip(a, b); let ce = clip(c, d);
  const room = len0 - head - 4 * u;
  if (cs + ce > room) { const k = Math.max(0, room) / (cs + ce); cs *= k; ce *= k; }
  a += cs * Math.cos(ang); b += cs * Math.sin(ang); c -= ce * Math.cos(ang); d -= ce * Math.sin(ang);
  if (e.stackOff) { const o = e.stackOff * 4 * u; const nx = -Math.sin(ang) * o; const ny = Math.cos(ang) * o; a += nx; b += ny; c += nx; d += ny; }
  const len = Math.hypot(c - a, d - b);
  const ex = c - head * 0.85 * Math.cos(ang); const ey = d - head * 0.85 * Math.sin(ang);
  const sw = `stroke="${C.ink}" stroke-width="${S.arrow}" stroke-linecap="${style === 'move' ? 'butt' : 'round'}" fill="none" ${NS}`;
  let body = '';
  if (style === 'move') {
    body = `<line x1="${r2(a)}" y1="${r2(b)}" x2="${r2(ex)}" y2="${r2(ey)}" ${sw} stroke-dasharray="${S.dash.join(' ')}"/>`;
  } else if (style === 'dribble') {
    const L = Math.hypot(ex - a, ey - b); const wl = S.waveLength * u; const amp = S.waveAmp * u;
    const n = Math.max(8, Math.ceil(L / (u * 1.2)));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * L;
      const off = (i === 0 || i === n) ? 0 : amp * Math.sin((2 * Math.PI * t) / wl);
      pts.push(`${r2(a + t * Math.cos(ang) - off * Math.sin(ang))},${r2(b + t * Math.sin(ang) + off * Math.cos(ang))}`);
    }
    body = `<polyline points="${pts.join(' ')}" ${sw} stroke-linejoin="round"/>`;
  } else if (style === 'shot') {
    const g = (S.shotGap / 2) * u; const nx = -Math.sin(ang) * g; const ny = Math.cos(ang) * g;
    const s2 = `stroke="${C.ink}" stroke-width="${S.shotLine}" stroke-linecap="butt" fill="none" ${NS}`;
    body = `<line x1="${r2(a + nx)}" y1="${r2(b + ny)}" x2="${r2(ex + nx)}" y2="${r2(ey + ny)}" ${s2}/><line x1="${r2(a - nx)}" y1="${r2(b - ny)}" x2="${r2(ex - nx)}" y2="${r2(ey - ny)}" ${s2}/>`;
  } else {
    body = `<line x1="${r2(a)}" y1="${r2(b)}" x2="${r2(ex)}" y2="${r2(ey)}" ${sw}/>`;
  }
  const headSvg = `<polygon points="${arrowHeadPts(c, d, ang, head, head / 2)}" fill="${C.ink}"/>`;
  let order = '';
  if (e.order != null && e.order !== '') {
    // badge at the arrow midpoint, offset perpendicular so it never covers the line; nudged along the arrow
    // (and to the other side) when it would sit on a player symbol or another badge
    const br = S.orderR * u;
    const clearB = 2 * br + 2 * u;
    let best = null; let bestScore = Infinity;
    outer: for (const sideP of [11, 18]) {
      const side = sideP * u;
      for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) {
        for (const sg of e.stackOff ? [Math.sign(e.stackOff)] : [1, -1]) {
          const ox0 = a + t * len * Math.cos(ang) - sg * side * Math.sin(ang);
          const oy0 = b + t * len * Math.sin(ang) + sg * side * Math.cos(ang);
          let hit = 0;
          for (const [px, py, pr] of P.players || []) { const cp = ((pr || S.playerR) + 1) * u + br; const dd = Math.hypot(px - ox0, py - oy0); if (dd < cp) hit += 2 + (cp - dd) / cp; }
          for (const sg2 of P.segs || []) {
            if (sg2.e === e.src) continue;
            const [x1, y1, x2, y2] = sg2.xy; const vx = x2 - x1; const vy = y2 - y1; const L2 = vx * vx + vy * vy || 1;
            const tt = Math.max(0, Math.min(1, ((ox0 - x1) * vx + (oy0 - y1) * vy) / L2));
            const dd = Math.hypot(x1 + tt * vx - ox0, y1 + tt * vy - oy0); const cl = br + 2 * u;
            if (dd < cl) hit += 1.5 + (cl - dd) / cl;
            const dt = Math.hypot(x2 - ox0, y2 - oy0); const ch = br + (S.arrowHead + 2) * u;
            if (dt < ch) hit += 2 + (ch - dt) / ch;
          }
          for (const [qx, qy] of P.balls || []) { const cb = (S.ballR + 2) * u + br; const dd = Math.hypot(qx - ox0, qy - oy0); if (dd < cb) hit += 2 + (cb - dd) / cb; }
          for (const [qx, qy] of P.badges || []) { const dd = Math.hypot(qx - ox0, qy - oy0); if (dd < clearB) hit += 3 + (clearB - dd) / clearB; }
          const score = hit * 10 + Math.abs(t - 0.5) + (sg < 0 ? 0.05 : 0) + (sideP > 11 ? 0.3 : 0);
          if (score < bestScore) { bestScore = score; best = [ox0, oy0]; }
          if (!hit) break outer;
        }
      }
    }
    const [ox, oy] = best;
    if (P.badges) P.badges.push([ox, oy]);
    order = `<g data-order="${esc(e.order)}"><circle cx="${r2(ox)}" cy="${r2(oy)}" r="${r2(S.orderR * u)}" fill="#FFFFFF" stroke="${C.ink}" stroke-width="1.5" ${NS}/><text x="${r2(ox)}" y="${r2(oy)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${r2(S.order * u)}" font-weight="700" fill="${C.ink}">${esc(String(e.order).slice(0, 2))}</text></g>`;
  }
  const label = e.label && typeof e.label === 'string' && P.version === 1
    ? `<text x="${r2((a + c) / 2)}" y="${r2((b + d) / 2 - 5 * u)}" font-size="${r2(9 * u)}" text-anchor="middle" fill="${C.ink}"${/[\u0590-\u05FF]/.test(e.label) ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc(e.label)}</text>` : '';
  // order badges go on the top layer (never under a player, ball or another arrow)
  if (order && P.badgeLayer) { P.badgeLayer.push(order); order = ''; }
  return `<g data-kind="arrow" data-style="${style}">${body}${headSvg}${order}${label}</g>`;
}

function coneSymbol(x, y, P) {
  const s = DIAGRAM_SIZES.cone * P.u;
  return `<polygon points="${r2(x)},${r2(y - s * 0.6)} ${r2(x - s / 2)},${r2(y + s * 0.4)} ${r2(x + s / 2)},${r2(y + s * 0.4)}" fill="${P.bw ? '#FFFFFF' : DIAGRAM_COLORS.cone}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1.5" stroke-linejoin="round" ${NS}/>`;
}
function ballSymbol(x, y, P) {
  return `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(DIAGRAM_SIZES.ballR * P.u)}" fill="${DIAGRAM_COLORS.ball}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1.5" ${NS}/>`;
}
function coachSymbol(x, y, P) {
  const h = (DIAGRAM_SIZES.coach / 2) * P.u;
  return `<polygon points="${r2(x)},${r2(y - h)} ${r2(x + h)},${r2(y)} ${r2(x)},${r2(y + h)} ${r2(x - h)},${r2(y)}" fill="${DIAGRAM_COLORS.coach}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="2" ${NS}/>`;
}

const FACING = { up: 'up', n: 'up', north: 'up', down: 'down', s: 'down', south: 'down', left: 'left', w: 'left', west: 'left', right: 'right', e: 'right', east: 'right' };

/** Goal mouth width in metres: element `width` (contract) / widthM / w; defaults full 7.32, 5x2 = 5, mini 2 — never by pitch size. */
export function goalMouthM(e) {
  const given = Number(e.width ?? e.widthM ?? e.w);
  if (Number.isFinite(given) && given > 0) return given;
  if (e.type === 'miniGoal' || e.kind === 'miniGoal') return 2;
  return e.style === '5x2' ? 5 : 7.32;
}

/**
 * Goal geometry in metres: { x, y, f (facing = side the mouth opens to), mouth, depth, box:[x0,y0,x1,y1] }.
 * `outsideM` moves the goal that many metres out of the area edge (behind the goal line, away from play);
 * `offCentre` goals keep their x/y as given (the renderer never auto-centres a goal).
 */
export function goalGeometry(e, box) {
  const mini = e.type === 'miniGoal' || e.kind === 'miniGoal';
  const mouth = goalMouthM(e);
  const depth = Number(e.depthM || (mini ? 1 : 2));
  let f = FACING[String(e.facing || e.dir || '').toLowerCase()];
  if (!f) {
    const dl = e.x - box.x0; const dr = box.x0 + box.L - e.x; const dt = e.y - box.y0; const db = box.y0 + box.W - e.y;
    const m = Math.min(dl, dr, dt, db);
    f = m === dl ? 'right' : m === dr ? 'left' : m === dt ? 'down' : 'up';
  }
  const out = Number(e.outsideM) || 0;
  const back = { right: [-1, 0], left: [1, 0], down: [0, -1], up: [0, 1] }[f];
  const x = Number(e.x) + back[0] * out; const y = Number(e.y) + back[1] * out;
  const hm = mouth / 2;
  const bx = x + back[0] * depth; const by = y + back[1] * depth;
  const boxM = back[0] ? [Math.min(x, bx), y - hm, Math.max(x, bx), y + hm] : [x - hm, Math.min(y, by), x + hm, Math.max(y, by)];
  return { x, y, f, mouth, depth, back, box: boxM, outsideM: out, edge: [Number(e.x), Number(e.y)] };
}

function goalSymbol(e, P, box) {
  const mini = e.type === 'miniGoal';
  const g = goalGeometry(e, box);
  const k = P.X(1) - P.X(0);
  const x = P.X(g.x); const y = P.Y(g.y);
  // a mini goal is never drawn smaller than 16 × 6 px (a 1–2 m goal on a big pitch would vanish)
  const hm = Math.max((g.mouth / 2) * k, mini ? 8 * P.u : 0); const dp = Math.max(g.depth * k, mini ? 6 * P.u : 0);
  const [bx, by] = g.back;
  let d;
  if (bx) d = `M${r2(x)},${r2(y - hm)} L${r2(x + bx * dp)},${r2(y - hm)} L${r2(x + bx * dp)},${r2(y + hm)} L${r2(x)},${r2(y + hm)}`;
  else d = `M${r2(x - hm)},${r2(y)} L${r2(x - hm)},${r2(y + by * dp)} L${r2(x + hm)},${r2(y + by * dp)} L${r2(x + hm)},${r2(y)}`;
  const w = mini ? DIAGRAM_SIZES.goal : DIAGRAM_SIZES.goal + 0.5;
  // an outside goal gets a faint guide from the area edge so the coach sees where it stands
  const guide = g.outsideM > 0 ? `<line x1="${r2(P.X(g.edge[0]))}" y1="${r2(P.Y(g.edge[1]))}" x2="${r2(x)}" y2="${r2(y)}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1" stroke-dasharray="2 3" stroke-opacity="0.6" ${NS}/>` : '';
  return `<g data-kind="${mini ? 'miniGoal' : 'goal'}" data-facing="${g.f}" data-mouth="${g.mouth}"${g.outsideM ? ` data-outside="${g.outsideM}"` : ''}>${guide}<path d="${d} Z" fill="#FFFFFF" fill-opacity="0.85" stroke="none"/><path d="${d}" fill="none" stroke="${DIAGRAM_COLORS.ink}" stroke-width="${w}" stroke-linejoin="round" ${NS}/></g>`;
}

function zoneSymbol(e, P) {
  const x = P.X(e.x ?? 0); const y = P.Y(e.y ?? 0);
  const k = P.X(1) - P.X(0);
  const w = Number(e.lengthM ?? e.w ?? 10) * k; const h = Number(e.widthM ?? e.h ?? 10) * k;
  const he = P.lang === 'he';
  const txt = (v) => (v == null ? '' : typeof v === 'string' ? v : (he ? (v.he || v.en) : (v.en || v.he)) || '');
  const texts = [txt(e.label), txt(e.rule)].map((v) => forLang(v, P));
  let L = zoneLabelLayout(texts, x, y, w, h, P);
  let letter = null;
  if (L.lines.length && !L.clean && P.zoneNotes) {
    // no clean room inside: the zone gets a small letter (A, B …) on white; the full text goes to the legend
    letter = String.fromCharCode(65 + P.zoneNotes.length);
    P.zoneNotes.push({ letter, text: texts.filter(Boolean).join(': ') });
    L = zoneLabelLayout([letter], x, y, w, h, P);
  }
  const t = L.lines.map((ln, i) => `<text x="${r2(L.cx)}" y="${r2(L.y0 + (i + 0.8) * L.fs * 1.2)}" text-anchor="${L.anchor}" font-family="Arial, Helvetica, sans-serif" font-size="${r2(L.fs)}" font-weight="${ln.bold ? 700 : 400}" fill="${DIAGRAM_COLORS.ink}" stroke="#FFFFFF" stroke-width="${r2(3 * P.u)}" stroke-linejoin="round" paint-order="stroke" data-zone-label="1" data-fs="${r2(L.fs / P.u)}"${/[\u0590-\u05FF]/.test(ln.s) ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc(ln.s)}</text>`).join('');
  // white plate (85%) behind the label text: readable over lines and grass
  const plate = L.lines.length ? `<rect x="${r2(L.box[0] - 2 * P.u)}" y="${r2(L.box[1])}" width="${r2(L.box[2] - L.box[0] + 4 * P.u)}" height="${r2(L.box[3] - L.box[1])}" rx="${r2(2 * P.u)}" fill="#FFFFFF" fill-opacity="0.85" data-label-plate="1"/>` : '';
  return `<g data-kind="zone"${letter ? ` data-zone-letter="${letter}"` : ''}><rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${DIAGRAM_COLORS.ink}" fill-opacity="0.06" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1.5" stroke-dasharray="6 4" ${NS}/>${plate}${t}</g>`;
}

/** Free-text labels are authored in Hebrew: on English screens a Hebrew string is dropped (never shown). */
/** Word-wrap to at most `max` chars per line (a single over-long word stays whole: never truncated). */
function wrapWords(s, max) {
  const out = []; let cur = '';
  for (const wd of String(s).split(/\s+/).filter(Boolean)) {
    if (!cur) cur = wd; else if ((cur + ' ' + wd).length <= max) cur += ' ' + wd; else { out.push(cur); cur = wd; }
  }
  if (cur) out.push(cur);
  return out;
}
/**
 * Zone label + rule: never truncated, never under a player/GK/goal. Font shrinks (zoneLabel → 9px) until each text
 * fits in ≤2 lines of the zone width; then the freest of 6 spots (top/bottom × centre/left/right) is chosen.
 */
export function zoneLabelLayout(texts, x, y, w, h, P) {
  const u = P.u; const items = texts.map((s, i) => ({ s, bold: i === 0 })).filter((it) => it.s);
  const wPx = Math.max(40, w / u - 8);
  let fsPx = DIAGRAM_SIZES.zoneLabel; let lines = [];
  for (let f = DIAGRAM_SIZES.zoneLabel; f >= 9; f -= 0.5) {
    const max = Math.max(6, Math.floor(wPx / (0.56 * f)));
    lines = items.flatMap((it) => wrapWords(it.s, max).map((s) => ({ s, bold: it.bold })));
    fsPx = f;
    if (items.every((it) => wrapWords(it.s, max).length <= 2)) break;
  }
  const fs = fsPx * u; const bh = lines.length * fs * 1.2 + 2 * u;
  const bw = Math.min(w, Math.max(0, ...lines.map((l) => l.s.length * 0.56 * fs)) + 4 * u);
  const pad = 4 * u; const padY = 8 * u; // clear of the zone edge / halfway line
  const spots = [];
  for (const vy of [y + padY, y + h - padY - bh]) for (const hx of ['middle', 'start', 'end']) spots.push({ vy, hx });
  let best = null; let bestScore = Infinity;
  spots.forEach((sp, i) => {
    const bx0 = sp.hx === 'left' ? x - 3 * u - bw : sp.hx === 'right' ? x + w + 3 * u : sp.hx === 'middle' ? x + w / 2 - bw / 2 : sp.hx === 'start' ? x + pad : x + w - pad - bw;
    const box = [bx0, sp.vy, bx0 + bw, sp.vy + bh];
    let hit = 0;
    for (const [px, py, pr] of P.players || []) {
      const r = (pr || DIAGRAM_SIZES.playerR) * u;
      const dx = Math.max(box[0] - px, 0, px - box[2]); const dy = Math.max(box[1] - py, 0, py - box[3]);
      if (Math.hypot(dx, dy) < r) hit += 1;
    }
    for (const g of P.goalBoxes || []) if (g[0] < box[2] && g[2] > box[0] && g[1] < box[3] && g[3] > box[1]) hit += 1;
    for (const [qx, qy] of P.balls || []) { const r = (DIAGRAM_SIZES.ballR + 1) * u; const dx = Math.max(box[0] - qx, 0, qx - box[2]); const dy = Math.max(box[1] - qy, 0, qy - box[3]); if (Math.hypot(dx, dy) < r) hit += 1; }
    // arrows crossing the label count too (sampled along each arrow)
    for (const sg of P.segs || []) {
      const [x1, y1, x2, y2] = sg.xy;
      for (let k = 0; k <= 12; k++) { const qx = x1 + ((x2 - x1) * k) / 12; const qy = y1 + ((y2 - y1) * k) / 12; if (qx > box[0] && qx < box[2] && qy > box[1] && qy < box[3]) { hit += 0.6; break; } }
    }
    const score = hit * 10 + (sp.outside ? 5 : 0) + i * 0.01;
    if (score < bestScore) { bestScore = score; best = { box, sp }; }
  });
  const { box, sp } = best;
  // always centred in its box: RTL text with anchor 'start' would run out of the zone
  const cx = (box[0] + box[2]) / 2;
  // clean = the text fits inside the zone touching no player, GK, goal, ball or arrow
  const fitsInside = box[0] >= x - 0.01 && box[2] <= x + w + 0.01 && box[3] <= y + h + 0.01 && bh <= h;
  return { lines, fs, cx, anchor: 'middle', y0: box[1], box, overlaps: bestScore >= 10, clean: bestScore < 1 && fitsInside };
}

const HEB = /[\u0590-\u05FF]/;
function keepLabel(label) {
  if (label == null || label === '') return undefined;
  if (typeof label === 'object' && !Array.isArray(label)) return label;
  return String(label);
}
/** A diagram label (string or {en,he}) in the active language. */
export function pickLabel(label, lang) {
  if (label == null || label === '') return '';
  if (typeof label === 'object' && !Array.isArray(label)) {
    const v = lang === 'he' ? (label.he || label.en || '') : (label.en || label.he || '');
    return v == null ? '' : String(v);
  }
  return String(label);
}
function forLang(s, P) {
  const t = pickLabel(s, P.lang);
  return t && P.lang !== 'he' && HEB.test(t) ? '' : t;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** One internal element → SVG. `box` = the station / pitch rectangle in metres for goal inference. */
function paintElement(e, P, box, auto) {
  const x = P.X(Number(e.x)); const y = P.Y(Number(e.y));
  switch (e.type) {
    case 'player': {
      const team = e.team || 'A';
      let label = pickLabel(e.label, P.lang) || (e.num != null ? String(e.num) : undefined) || undefined;
      const gkTxt = P.lang === 'he' ? 'ש' : 'GK';
      if (!label && auto) { auto[team] = (auto[team] || 0) + 1; label = team === 'GK' ? gkTxt : String(auto[team]); }
      if (label && !forLang(label, P)) label = team === 'GK' ? 'GK' : undefined;
      if (team === 'GK' && (!label || (P.lang === 'he' && /^gk$/i.test(label)))) label = gkTxt;
      const side = team === 'GK' ? (gkSide(e.side) || e.inferredSide || null) : null;
      return `<g data-kind="player" data-team="${team}"${side ? ` data-side="${side}"` : ''}>${playerSymbol(team, x, y, label, P, side)}</g>`;
    }
    case 'arrow': return arrowSymbol(e, P);
    case 'cone': return `<g data-kind="cone">${coneSymbol(x, y, P)}</g>`;
    case 'ball': {
      // a ball on a player sits at his feet (symbol edge), never over his number
      let bx = x; let by = y;
      for (const [px0, py0, pr] of P.players || []) {
        const px = P.X(px0); const py = P.Y(py0);
        const rr = ((pr || DIAGRAM_SIZES.playerR) + DIAGRAM_SIZES.ballR - 1) * P.u;
        const dd = Math.hypot(bx - px, by - py);
        if (dd < rr) {
          const a = dd > 1e-6 ? Math.atan2(by - py, bx - px) : Math.PI / 4;
          bx = px + rr * Math.cos(a); by = py + rr * Math.sin(a);
        }
      }
      return `<g data-kind="ball">${ballSymbol(bx, by, P)}</g>`;
    }
    case 'coach': return `<g data-kind="coach">${coachSymbol(x, y, P)}</g>`;
    case 'goal':
    case 'miniGoal': return goalSymbol(e, P, box);
    case 'zone':
    case 'area': return zoneSymbol(e, P);
    case 'mannequin':
    case 'pole': return `<rect data-kind="pole" x="${r2(x - 2 * P.u)}" y="${r2(y - 8 * P.u)}" width="${r2(4 * P.u)}" height="${r2(16 * P.u)}" fill="${P.bw ? '#ccc' : '#789'}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1" ${NS}/>`;
    case 'line': {
      const [x1, y1] = e.from || [e.x1, e.y1];
      const [x2, y2] = e.to || [e.x2, e.y2];
      if (x1 == null || y1 == null || x2 == null || y2 == null) return '';
      if (e.pitchMarking) {
        // v2 kind 'line': pitch marking (halfway line …) in pitch-line colour, 1.5px, never in the legend
        const col = P.bw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine;
        const dash = e.dashed ? ' stroke-dasharray="6 4"' : '';
        const lab = forLang(typeof e.label === 'string' ? e.label : (e.label?.[P.lang] || e.label?.he || ''), P);
        const t = lab ? `<text x="${r2((P.X(x1) + P.X(x2)) / 2)}" y="${r2((P.Y(y1) + P.Y(y2)) / 2 - 4 * P.u)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${r2(9 * P.u)}" fill="${col}" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="${r2(3 * P.u)}" stroke-linejoin="round" paint-order="stroke"${/[\u0590-\u05FF]/.test(lab) ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc(lab.slice(0, 26))}</text>` : '';
        return `<g data-kind="line"><line x1="${r2(P.X(x1))}" y1="${r2(P.Y(y1))}" x2="${r2(P.X(x2))}" y2="${r2(P.Y(y2))}" stroke="${col}" stroke-width="1.5"${dash} ${NS}/>${t}</g>`;
      }
      const dash = e.dashed !== false ? 'stroke-dasharray="6 4"' : '';
      return `<line x1="${r2(P.X(x1))}" y1="${r2(P.Y(y1))}" x2="${r2(P.X(x2))}" y2="${r2(P.Y(y2))}" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1.5" ${dash} ${NS}/>`;
    }
    default: return '';
  }
}

// ---------------------------------------------------------------- legend (HTML, under the diagram)
const LEGEND = {
  'team-A': { he: 'תוקפים', en: 'Attack' },
  'team-B': { he: 'מגינים', en: 'Defence' },
  'team-N': { he: 'נייטרלים', en: 'Neutrals' },
  'team-GK': { he: 'שוער', en: 'Goalkeeper' },
  pitch: { he: 'מגרש', en: 'Pitch' },
  pass: { he: 'מסירה', en: 'Pass' },
  move: { he: 'תנועה בלי כדור', en: 'Run' },
  dribble: { he: 'כדרור', en: 'Dribble' },
  shot: { he: 'בעיטה', en: 'Shot' },
  cone: { he: 'קונוס', en: 'Cone' },
  goal: { he: 'שער', en: 'Goal' },
  miniGoal: { he: 'שער קטן', en: 'Mini goal' },
  ball: { he: 'כדור', en: 'Ball' },
  coach: { he: 'מאמן', en: 'Coach' },
  zone: { he: 'אזור', en: 'Zone' },
  direction: { he: 'כיוון ההתקפה', en: 'Attack direction' },
};
const LEGEND_ORDER = Object.keys(LEGEND);

/** Legend keys actually present in a (normalised) diagram, in a stable order. */
export function legendKeys(norm) {
  const set = new Set();
  for (const e of norm.elements || []) {
    if (e.type === 'player') set.add(`team-${e.team || 'A'}`);
    else if (e.type === 'arrow') set.add(ARROW_STYLE[e.style] || 'pass');
    else if (e.type === 'area') set.add('zone');
    else if (LEGEND[e.type]) set.add(e.type);
  }
  if (norm.version === 2 && showDirection(norm)) set.add('direction');
  return LEGEND_ORDER.filter((k) => set.has(k));
}

function gkLegendIcon(sides, bw) {
  const list = (sides || []).filter(Boolean).sort();
  if (!list.length) return legendIcon('team-GK', bw);
  const P = { X: (m) => m, Y: (m) => m, u: list.length > 1 ? 0.7 : 1, bw, lang: 'he', version: 2 };
  const inner = list.length > 1
    ? playerSymbol('GK', 7, 12, '', P, list[0]) + playerSymbol('GK', 19, 12, '', P, list[1])
    : playerSymbol('GK', 12, 12, '', P, list[0]);
  return `<svg viewBox="0 0 ${list.length > 1 ? 26 : 24} 24" width="${list.length > 1 ? 16 : 14}" height="14" aria-hidden="true" focusable="false" data-icon="team-GK" data-gk-sides="${list.join(' ')}" style="flex:none;overflow:visible">${inner}</svg>`;
}

function legendIcon(key, bw) {
  const P = { X: (m) => m, Y: (m) => m, u: 14 / 24, bw, lang: 'he', version: 2 };
  const box = { x0: 0, y0: 0, L: 24, W: 24 };
  let inner = '';
  if (key.startsWith('team-')) inner = playerSymbol(key.slice(5), 12, 12, '', { ...P, u: 1 });
  else if (['pass', 'move', 'dribble', 'shot'].includes(key)) {
    // arrows get a double-width swatch so solid / dashed / wavy / double stay distinguishable at 14px height
    const icon = arrowSymbol({ style: key, from: [2, 12], to: [46, 12] }, { ...P, u: 24 / 14 });
    return `<svg viewBox="0 0 48 24" width="28" height="14" aria-hidden="true" focusable="false" data-icon="${key}" style="flex:none;overflow:visible">${icon}</svg>`;
  }
  else if (key === 'cone') inner = coneSymbol(12, 13, { ...P, u: 1.8 });
  else if (key === 'ball') inner = ballSymbol(12, 12, { ...P, u: 2 });
  else if (key === 'coach') inner = coachSymbol(12, 12, { ...P, u: 1.3 });
  else if (key === 'goal' || key === 'miniGoal') inner = goalSymbol({ type: key, x: 18, y: 12, facing: 'left', widthM: key === 'goal' ? 18 : 11, depthM: key === 'goal' ? 10 : 7 }, { ...P, u: 1 }, box);
  else if (key === 'zone') inner = `<rect x="2" y="5" width="20" height="14" fill="${DIAGRAM_COLORS.ink}" fill-opacity="0.06" stroke="${DIAGRAM_COLORS.ink}" stroke-width="1.5" stroke-dasharray="4 3" ${NS}/>`;
  else if (key === 'pitch') inner = `<rect x="2" y="5" width="20" height="14" fill="${bw ? '#FFFFFF' : DIAGRAM_COLORS.grass}" stroke="${bw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine}" stroke-width="1.5" ${NS}/>`;
  else if (key === 'direction') inner = directionArrow(2, 12, 22, 12, false, { ...P, u: 0.7 });
  return `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" data-icon="${key}" style="flex:none;overflow:visible">${inner}</svg>`;
}

export function renderLegend(norm, { lang = 'he', printBw = false } = {}) {
  const found = legendKeys(norm);
  // the GK legend square matches the diagram: team colour per side present (two squares for two sides), ink only without side
  const gkSides = [...new Set(norm.elements.filter((e) => e.type === 'player' && e.team === 'GK').map((e) => gkSide(e.side) || e.inferredSide || null))];
  const legend = renderLegendKeys(found.length ? found : ['pitch'], { lang, printBw, labels: norm.teamLabels, gkSides }); // every diagram has a legend
  // optional roleLabels {'ח':'חלוץ', …}: one-letter player labels explained, only for labels actually drawn
  const used = new Set(norm.elements.filter((e) => e.type === 'player' && pickLabel(e.label, lang)).map((e) => pickLabel(e.label, lang)));
  const roles = Object.entries(norm.roleLabels || {}).filter(([k, v]) => used.has(k) && v).map(([k, v]) => {
    const t = typeof v === 'string' ? v : (lang === 'he' ? (v.he || '') : (v.en || ''));
    const fits = t && (lang === 'he' ? (HEB.test(t) || !/[A-Za-z]{3,}/.test(t)) : !HEB.test(k + t));
    return fits ? `<li data-legend="role" style="display:inline-flex;gap:4px;margin:0;padding:0"><b>${esc(k)}</b><span>${esc(String(t).slice(0, 20))}</span></li>` : '';
  }).join('');
  const notes = (norm.zoneNotes || []).map((z) => `<li data-legend="zone-note" data-zone-letter="${z.letter}" style="display:inline-flex;gap:4px;margin:0;padding:0"><b>${esc(z.letter)}</b><span>=</span><span>${esc(z.text)}</span></li>`).join('');
  return roles || notes ? legend.replace(/<\/ul>$/, `${roles}${notes}</ul>`) : legend;
}

const TEAM_LABEL_KEY = { attack: 'team-A', defense: 'team-B', neutral: 'team-N' };
/** teamLabels {attack?, defense?, neutral?} (string or {he,en}, ≤12 chars) override the legend's team names. */
function labelFor(k, he, labels) {
  for (const [f, key] of Object.entries(TEAM_LABEL_KEY)) {
    if (key !== k || !labels?.[f]) continue;
    const v = labels[f];
    const t = typeof v === 'string' ? v : (he ? (v.he || '') : (v.en || ''));
    if (t && (he ? HEB.test(t) : !HEB.test(t))) return String(t).slice(0, 12);
  }
  return LEGEND[k][he ? 'he' : 'en'];
}

export function renderLegendKeys(list, { lang = 'he', printBw = false, cls = 'dg-legend', testid = 'dg-legend', labels = null, gkSides = null } = {}) {
  const keys = LEGEND_ORDER.filter((k) => list.includes(k));
  const he = lang === 'he';
  const items = keys.map((k) => `<li data-legend="${k}" style="display:inline-flex;align-items:center;gap:4px;margin:0;padding:0">${k === 'team-GK' ? gkLegendIcon(gkSides, printBw) : legendIcon(k, printBw)}<span>${esc(labelFor(k, he, labels))}</span></li>`).join('');
  return `<ul class="${cls}" data-testid="${testid}" data-legend-keys="${keys.join(' ')}" dir="${he ? 'rtl' : 'ltr'}" style="list-style:none;display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 0 0;padding:0;font-size:13px;line-height:1.3;color:${DIAGRAM_COLORS.ink}">${items}</ul>`;
}

// ---------------------------------------------------------------- direction of play
const DIRECTIONS = ['up', 'down', 'left', 'right', 'both'];
/** Direction of play only means something with something to attack: no goal and no mini goal → no arrow. */
export function showDirection(norm) {
  return DIRECTIONS.includes(norm.direction) && (norm.elements || []).some((e) => e.type === 'goal' || e.type === 'miniGoal');
}
function directionArrow(x1, y1, x2, y2, both, P) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const h = 9 * P.u;
  const col = P.bw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine;
  const sx = both ? x1 + h * 0.8 * Math.cos(ang) : x1; const sy = both ? y1 + h * 0.8 * Math.sin(ang) : y1;
  const ex = x2 - h * 0.8 * Math.cos(ang); const ey = y2 - h * 0.8 * Math.sin(ang);
  let s = `<line x1="${r2(sx)}" y1="${r2(sy)}" x2="${r2(ex)}" y2="${r2(ey)}" stroke="${col}" stroke-width="3.5" ${NS}/>`;
  s += `<polygon points="${arrowHeadPts(x2, y2, ang, h, h * 0.6)}" fill="${col}"/>`;
  if (both) s += `<polygon points="${arrowHeadPts(x1, y1, ang + Math.PI, h, h * 0.6)}" fill="${col}"/>`;
  return s;
}

// ---------------------------------------------------------------- renderers
const DIAGRAM_REGISTRY = new Map();
let DIAGRAM_REG_SEQ = 0;
export function lookupDiagramSpec(id) { return DIAGRAM_REGISTRY.get(id) || null; }

export function renderDiagram(spec, { lang = 'he', printBw = false, stackNarrow = true, collapseIdentical = true, tier, widthPx, context = {}, title = '', phaseOrders, drillId } = {}) {
  const patched = applyDiagramCoordOverrides(spec, drillId);
  const fullscreen = !!(context && context.fullscreen);
  const fsBox = fullscreen ? fullscreenLayoutBox211(patched, null, { widthPx: widthPx || context.widthPx, heightPx: context.maxHPx || FULLSCREEN_HEIGHT_PX }) : null;
  const resolved = (tier && widthPx && !fullscreen) ? { tier, widthPx } : resolveTier({ widthPx, printClass: typeof document !== 'undefined' ? document.body?.className : '' });
  const useTier = fullscreen ? 'mobile' : (tier || resolved.tier);
  const useW = fullscreen ? (fsBox.widthPx) : (widthPx || resolved.widthPx);
  if (fullscreen) {
    context = { ...context, fullscreen: true, maxHPx: fsBox.maxHPx, minHPx: context.minHPx != null ? context.minHPx : 0 };
  }
  const source = Array.isArray(phaseOrders) ? filterDiagramByOrders212(patched, phaseOrders) : patched;
  const collapsed = collapseIdentical ? collapseIdenticalStations(source) : source;
  // After a signature collapse, representatives already sit one per row. stackNarrow still applies to uncollapsed 3-in-a-row pitches.
  const stacked = (collapsed && collapsed._collapsedIdentical) ? collapsed : (stackNarrow ? stackStationsVertically(collapsed) : collapsed);
  const areas = splitDistinctAreaSpecs(stacked);
  const id = `dg${++DIAGRAM_REG_SEQ}`;
  DIAGRAM_REGISTRY.set(id, { spec, opts: { lang, printBw, stackNarrow, collapseIdentical, tier, widthPx, context, title, phaseOrders, drillId } });

  const renderOne = (areaSpec) => {
    const norm = normalizeDiagram(areaSpec);
    if (areaSpec && areaSpec._pitchRepeats) {
      norm._pitchRepeats = areaSpec._pitchRepeats;
      if (norm.canvas && Array.isArray(norm.canvas.stationBoxes)) {
        for (const b of norm.canvas.stationBoxes) {
          const n = areaSpec._pitchRepeats[b.station] ?? areaSpec._pitchRepeats[String(b.station)];
          if (n >= 2) b.repeat = n;
        }
      }
    }
    if (spec && spec.pitch) norm.pitch = spec.pitch;
    if (spec && spec.area) norm.area = spec.area;
    if (spec && spec.repeat) norm.repeat = spec.repeat;
    const compactOrders = uniqueArrowOrders(areaSpec).length > 4;
    const drawn = renderSvgV211(norm, { lang, printBw, tier: useTier, widthPx: useW, context: { ...context, compactOrders }, title });
    if (drawn.zoneNotes) norm.zoneNotes = drawn.zoneNotes;
    if (drawn.elements) {
      for (const e of drawn.elements) {
        const match = (norm.elements || []).find((n) => n === e || (n.x === e.x && n.y === e.y && (n.kind || n.type) === (e.kind || e.type)));
        if (match && e.inferredSide) match.inferredSide = e.inferredSide;
        if (match && e._side) match.inferredSide = match.inferredSide || e._side;
      }
    }
    const svg = String(drawn.svg || '').replace('<svg ', `<svg data-diagram-id="${id}" `);
    return { norm, svg, steps: renderStepList216(areaSpec, lang), drawn };
  };

  if ((normalizeDiagram(stacked).version === 2) && areas.length > 1) {
    const rendered = areas.map((a) => ({ ...a, ...renderOne(a.spec) }));
    const sections = rendered.map((a) => `<section class="diagram-area" data-area="${a.letter}" data-testid="diagram-area-${a.letter}"><h4 class="diagram-area-heading" data-testid="diagram-area-heading-${a.letter}">${a.letter}</h4>${a.svg}${a.steps}</section>`).join('');
    const merged = { version: 2, elements: rendered.flatMap((a) => a.norm.elements || []), zoneNotes: rendered.flatMap((a) => a.norm.zoneNotes || []) };
    if (spec && spec.pitch) merged.pitch = spec.pitch;
    const keysExtra = { hasFacing: merged.elements.some((e) => e.facing != null || e.facingTo != null), hasRepeat: rendered.some((a) => a.spec?._pitchRepeats && Object.keys(a.spec._pitchRepeats).length) || !!spec?.repeat };
    return `<div class="diagram-areas">${sections}${renderLegend(merged, { lang, printBw, extraKeys: keysExtra })}</div>`;
  }

  const norm = normalizeDiagram(stacked);
  if (collapsed && collapsed._pitchRepeats) {
    norm._pitchRepeats = collapsed._pitchRepeats;
    if (norm.canvas && Array.isArray(norm.canvas.stationBoxes)) {
      for (const b of norm.canvas.stationBoxes) {
        const n = collapsed._pitchRepeats[b.station] ?? collapsed._pitchRepeats[String(b.station)];
        if (n >= 2) b.repeat = n;
      }
    }
  }
  if (spec && spec.pitch) norm.pitch = spec.pitch;
  if (spec && spec.area) norm.area = spec.area;
  if (spec && spec.repeat) norm.repeat = spec.repeat;
  if (norm.version === 2) {
    const one = renderOne(stacked);
    return `${one.svg}${one.steps}${renderLegend(one.norm, { lang, printBw, extraKeys: { hasFacing: (one.norm.elements || []).some((e) => e.facing != null || e.facingTo != null), hasRepeat: !!(collapsed && (collapsed._pitchRepeats && Object.keys(collapsed._pitchRepeats).length) || spec?.repeat) } })}`;
  }
  const svg = renderSvgV1(stacked && typeof stacked === 'object' ? stacked : {}, norm, { lang, printBw });
  return `${svg}${renderLegend(norm, { lang, printBw })}`;
}

function paintGrass(parts, x, y, w, h, bw, lineW = 1.5) {
  parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${bw ? '#FFFFFF' : DIAGRAM_COLORS.grass}" stroke="${bw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine}" stroke-width="${lineW}" ${NS} data-pitch="1"/>`);
}

/** v2: viewBox in metres; strokes are non-scaling CSS px; symbol sizes are px at the 343px design width. */
/**
 * Fixed-pixel sizing: symbols are designed in CSS px (DIAGRAM_SIZES) for a diagram at the 343px design width.
 * 1 px of the design = `u` metres of the viewBox, whatever the pitch size: a 22px player stays 22px on a
 * 10×10 rondo and on a 100×64 pitch when the SVG is shown at that design width. The SVG itself scales to
 * the container width (aspect ratio kept; CSS cap DIAGRAM_DISPLAY_MAX_PX on desktop). Tall canvases still
 * use MAX_H when computing `u`, so symbols do not inflate on a skinny stacked column.
 */
export const DIAGRAM_MAX_H = undefined; // removed in v2.11 (spec §0, §7)
export function fitDiagram(boundsW, boundsH, marginPxX, marginPxY, widthPx = 360) {
  const netW = Number(widthPx) || 360;
  const u = boundsW / Math.max(40, netW - (marginPxX || 0));
  return { netW: Math.round(netW), u };
}

/** Arrows along (nearly) the same segment (back-and-forth or repeated) get a perpendicular offset so they never stack. */
export function markStackedArrows(elements) {
  const arr = elements.filter((e) => e.type === 'arrow' && e.from && e.to);
  const near = (p, q) => Math.hypot(Number(p[0]) - Number(q[0]), Number(p[1]) - Number(q[1])) < 1.5;
  arr.forEach((e, i) => {
    const prev = arr.slice(0, i).filter((o) => (near(o.from, e.from) && near(o.to, e.to)) || (near(o.from, e.to) && near(o.to, e.from)));
    if (!prev.length) return;
    for (const o of prev) if (!o.stackOff) o.stackOff = 1;
    const same = prev.filter((o) => near(o.from, e.from)).length;
    // reversed arrow: its own normal points the other way → +1 already separates; repeats alternate further out
    e.stackOff = same ? (same % 2 ? -1 : 1) * (1 + Math.floor(same / 2)) : 1;
  });
}

/** direction 'both': the play axis follows the goals — vertical when they sit top/bottom. */
function playAxisVertical(norm, boxFor) {
  const gs = norm.elements.filter((e) => e.type === 'goal' || e.type === 'miniGoal').map((e) => goalGeometry(e, boxFor(e)));
  if (!gs.length) return false;
  const v = gs.filter((g) => g.f === 'up' || g.f === 'down').length; const h = gs.length - v;
  return v >= h;
}

/**
 * GK without `side`: the GK nearest the goal team attack attacks (per direction) defends → defense colour; the other
 * GK → attack. No direction (or 'both'): the goal nearest the defenders' (else attackers') centroid is the attacked one. No goals → ink.
 */
export function inferGkSides(norm, boxFor) {
  const gks = norm.elements.filter((e) => e.type === 'player' && e.team === 'GK');
  if (!gks.length || gks.every((g) => gkSide(g.side))) return;
  const goals = norm.elements.filter((e) => e.type === 'goal' || e.type === 'miniGoal').map((e) => goalGeometry(e, boxFor(e)));
  if (!goals.length) return;
  const key = { up: (g) => g.y, down: (g) => -g.y, left: (g) => g.x, right: (g) => -g.x }[norm.direction];
  let target;
  if (key) target = goals.reduce((p, q) => (key(q) < key(p) ? q : p));
  else {
    // defenders stand by the goal they protect (= the goal attack attacks); without defenders, attackers crowd it
    const def = norm.elements.filter((e) => e.type === 'player' && e.team === 'B');
    const att = def.length ? def : norm.elements.filter((e) => e.type === 'player' && e.team === 'A');
    if (!att.length) target = null;
    else {
      const cx = att.reduce((s, e) => s + Number(e.x), 0) / att.length; const cy = att.reduce((s, e) => s + Number(e.y), 0) / att.length;
      target = goals.reduce((p, q) => (Math.hypot(q.x - cx, q.y - cy) < Math.hypot(p.x - cx, p.y - cy) ? q : p));
    }
  }
  if (!target) {
    // one GK and nothing to tell direction: the GK stands in the goal the play goes to → defends
    if (gks.length === 1) gks[0].inferredSide = 'B';
    return;
  }
  // each GK belongs to its nearest goal: the attacked goal's keeper defends, any other keeper is attack's
  const nearest = (g) => goals.reduce((p, q) => (Math.hypot(Number(g.x) - q.x, Number(g.y) - q.y) < Math.hypot(Number(g.x) - p.x, Number(g.y) - p.y) ? q : p));
  for (const g of gks) if (!gkSide(g.side)) g.inferredSide = nearest(g) === target ? 'B' : 'A';
}

let CLIP_SEQ = 0;
const inBox = (bx, e) => Number(e.x) >= bx.x0 && Number(e.x) <= bx.x1 && Number(e.y) >= bx.y0 && Number(e.y) <= bx.y1;
/**
 * Auto zoom: when every player, ball and arrow sits in a small part of the pitch, show only that part (+ margin).
 * Goals near the view are kept (the view grows to them); far goals are dropped and the direction arrow points to them.
 * Returns null when the action covers most of the pitch.
 */
export function autoCrop(norm, L, W, boxFor) {
  const xs = []; const ys = [];
  for (const e of norm.elements) {
    if (e.type === 'arrow' && e.from && e.to) { xs.push(Number(e.from[0]), Number(e.to[0])); ys.push(Number(e.from[1]), Number(e.to[1])); }
    else if (['player', 'ball', 'coach'].includes(e.type) && Number.isFinite(Number(e.x))) { xs.push(Number(e.x)); ys.push(Number(e.y)); }
  }
  if (xs.length < 2) return null;
  const mx = Math.max(3, L * 0.08); const my = Math.max(3, W * 0.08);
  const box = { x0: Math.max(0, Math.min(...xs) - mx), y0: Math.max(0, Math.min(...ys) - my), x1: Math.min(L, Math.max(...xs) + mx), y1: Math.min(W, Math.max(...ys) + my) };
  const full = L * W;
  if ((box.x1 - box.x0) * (box.y1 - box.y0) > 0.5 * full) return null;
  const goals = new Set();
  for (const e of norm.elements) {
    if (e.type !== 'goal' && e.type !== 'miniGoal') continue;
    const g = goalGeometry(e, boxFor(e)).box;
    const grown = { x0: Math.min(box.x0, g[0]), y0: Math.min(box.y0, g[1]), x1: Math.max(box.x1, g[2]), y1: Math.max(box.y1, g[3]) };
    if ((grown.x1 - grown.x0) * (grown.y1 - grown.y0) <= 0.6 * full) { Object.assign(box, grown); goals.add(e); }
  }
  // a crop that saves little is not worth losing the full-pitch picture
  if ((box.x1 - box.x0) * (box.y1 - box.y0) > 0.6 * full) return null;
  return { box, goals };
}

/**
 * Grass rectangles for each station: prefer per-station `stationBoxes` (lengthM/widthM/x/y)
 * over the uniform `stationSizeM` used as a fallback. A smaller secondary station must be
 * painted at its own size, not the main pitch's.
 */
export function stationRects(norm) {
  const cv = norm.canvas || {};
  const L = Number(cv.lengthM) || 30;
  const W = Number(cv.widthM) || 20;
  const boxes = cv.stationBoxes || norm.stationBoxes || [];
  const by = new Map((boxes || []).map((b) => [Number(b.station), b]));
  const origins = cv.origins || [{ station: 1, x: 0, y: 0 }];
  const multi = (cv.stationCount || origins.length || 1) > 1 || boxes.length > 1;
  if (!multi && !boxes.length) return [{ x0: 0, y0: 0, L, W, station: 1 }];
  return origins.map((o) => {
    const box = by.get(Number(o.station));
    const x0 = Number(box?.x ?? o.x ?? 0);
    const y0 = Number(box?.y ?? o.y ?? 0);
    const sL = Number(box?.lengthM ?? o.lengthM ?? cv.stationSizeM?.lengthM) || L;
    const sW = Number(box?.widthM ?? o.widthM ?? cv.stationSizeM?.widthM) || W;
    const rect = { x0, y0, L: sL, W: sW, station: o.station };
    if (Number(box?.repeat) >= 2) rect.repeat = Number(box.repeat);
    return rect;
  });
}

function elementExtentPoints(e) {
  const pts = [];
  if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) {
    if (e.type === 'zone' || e.type === 'area' || e.kind === 'zone' || e.kind === 'area') {
      const l = Number(e.lengthM ?? e.length ?? e.w) || 0;
      const w = Number(e.widthM ?? e.width ?? e.h) || 0;
      pts.push([Number(e.x), Number(e.y)], [Number(e.x) + l, Number(e.y) + w]);
    } else {
      pts.push([Number(e.x), Number(e.y)]);
    }
  }
  const a = e.from || (e.x1 != null ? [e.x1, e.y1] : null);
  const b = e.to || (e.x2 != null ? [e.x2, e.y2] : null);
  if (Array.isArray(a) && Number.isFinite(Number(a[0])) && Number.isFinite(Number(a[1]))) pts.push([Number(a[0]), Number(a[1])]);
  if (Array.isArray(b) && Number.isFinite(Number(b[0])) && Number.isFinite(Number(b[1]))) pts.push([Number(b[0]), Number(b[1])]);
  return pts;
}

/**
 * View bounds, scale and viewBox for a normalised v2 diagram. Every station, area and
 * object is included, plus the usual symbol/dimension padding.
 */
export function diagramViewport(norm) {
  const cv = norm.canvas;
  const L = Number(cv.lengthM) || 30; const W = Number(cv.widthM) || 20;
  const multi = (cv.stationCount || 1) > 1;
  const dir = showDirection(norm) ? norm.direction : null;
  const stations = stationRects(norm);
  const s0 = stations[0];
  const boxFor = (e) => stations.find((s) => s.station === Number(e.station)) || stations.find((s) => e.x >= s.x0 && e.x <= s.x0 + s.L && e.y >= s.y0 && e.y <= s.y0 + s.W) || s0;
  const b = { x0: 0, y0: 0, x1: L, y1: W };
  for (const s of stations) {
    b.x0 = Math.min(b.x0, s.x0); b.y0 = Math.min(b.y0, s.y0);
    b.x1 = Math.max(b.x1, s.x0 + s.L); b.y1 = Math.max(b.y1, s.y0 + s.W);
  }
  const hasRepeats = (norm.canvas?.stationBoxes || []).some((s) => Number(s.repeat) >= 2) || (norm._pitchRepeats && Object.values(norm._pitchRepeats).some((n) => Number(n) >= 2));
  const crop = (multi || hasRepeats) ? null : autoCrop(norm, L, W, boxFor);
  if (crop) Object.assign(b, crop.box);
  const pts = [];
  for (const e of norm.elements || []) {
    if (e.type === 'goal' || e.type === 'miniGoal') {
      const g = goalGeometry(e, boxFor(e));
      if (crop && !crop.goals.has(e)) continue;
      b.x0 = Math.min(b.x0, g.box[0]); b.y0 = Math.min(b.y0, g.box[1]); b.x1 = Math.max(b.x1, g.box[2]); b.y1 = Math.max(b.y1, g.box[3]);
    } else if (crop && e.type === 'cone' && !inBox(crop.box, e)) continue;
    else {
      for (const pt of elementExtentPoints(e)) pts.push(pt);
    }
  }
  const vert = dir === 'up' || dir === 'down' || (dir === 'both' && playAxisVertical(norm, boxFor));
  const m = { l: 24, r: vert ? 30 : 14, t: dir && !vert ? 26 : 14, b: 22 };
  if ((norm.canvas?.stationBoxes || []).some((s) => Number(s.repeat) >= 2) || (norm._pitchRepeats && Object.values(norm._pitchRepeats).some((n) => Number(n) >= 2))) {
    m.t = Math.max(m.t, 30);
  }
  let fit = fitDiagram(b.x1 - b.x0, b.y1 - b.y0, m.l + m.r, m.t + m.b);
  const over = 12 * fit.u;
  for (const [x, y] of pts) { b.x0 = Math.min(b.x0, x - over); b.y0 = Math.min(b.y0, y - over); b.x1 = Math.max(b.x1, x + over); b.y1 = Math.max(b.y1, y + over); }
  fit = fitDiagram(b.x1 - b.x0, b.y1 - b.y0, m.l + m.r, m.t + m.b);
  const u = fit.u;
  const vx = b.x0 - m.l * u; const vy = b.y0 - m.t * u; const vw = (b.x1 - b.x0) + (m.l + m.r) * u; const vh = (b.y1 - b.y0) + (m.t + m.b) * u;
  return { L, W, multi, dir, vert, stations, s0, boxFor, b, crop, fit, u, vx, vy, vw, vh, m };
}

/** Phone-width fit: player-centre spacing and whether any object falls outside the viewBox. */
export function measureDiagramFit(spec, { cssWidth = 360, minCentrePx = 36, tier = 'mobile', context = {}, drillId } = {}) {
  spec = applyDiagramCoordOverrides(spec, drillId) || spec;
  if (spec && (Number(spec.version) === 2 || isDiagramV2(spec) || isMetreLibraryDiagram(spec))) {
    const collapsed = collapseIdenticalStations(spec);
    const stacked = (collapsed && collapsed._collapsedIdentical) ? collapsed : stackStationsVertically(collapsed);
    const norm2 = normalizeDiagram(stacked);
    if (spec.pitch) norm2.pitch = spec.pitch;
    if (spec.area) norm2.area = spec.area;
    if (spec.repeat) norm2.repeat = spec.repeat;
    if (collapsed && collapsed._pitchRepeats) norm2._pitchRepeats = collapsed._pitchRepeats;
    const drawn = renderSvgV211(norm2, { tier, widthPx: cssWidth, context });
    const issues = [];
    const s = drawn.layout.s;
    const players = (drawn.layout.elements || []).filter((e) => (e.type === 'player' || e.kind === 'player') && Number.isFinite(Number(e.x)));
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        if (players[i].station != null && players[j].station != null && Number(players[i].station) !== Number(players[j].station)) continue;
        const d = Math.hypot(Number(players[i].x) - Number(players[j].x), Number(players[i].y) - Number(players[j].y)) * s;
        if (d < minCentrePx - 0.05) issues.push({ kind: 'overlap', a: i, b: j, px: Math.round(d * 10) / 10, minCentrePx, stations: [players[i].station, players[j].station] });
      }
    }
    for (const fp of drawn.layout.failedPairs || []) {
      issues.push({ kind: 'spacing', a: fp.a, b: fp.b, px: Math.round(fp.dPx * 10) / 10, dM: fp.dM, minCentrePx, needM: (minCentrePx / s) - fp.dM });
    }
    const { vx, vy, vw, vh } = drawn.layout;
    const inside = (x, y, pad = 0) => x >= vx - pad && y >= vy - pad && x <= vx + vw + pad && y <= vy + vh + pad;
    for (const e of drawn.layout.elements || []) {
      const kind = e.type || e.kind;
      if (kind === 'zone' || kind === 'area') {
        const zx = Number(e.x) || 0;
        const zy = Number(e.y) || 0;
        const zL = Number(e.lengthM || e.length || e.w) || 0;
        const zW = Number(e.widthM || e.width || e.h) || 0;
        if (zL > 0 && zW > 0) {
          const overlaps = zx < vx + vw + 2 && zy < vy + vh + 2 && zx + zL > vx - 2 && zy + zW > vy - 2;
          if (overlaps) continue;
        }
      }
      const x = Number(e.x ?? e.x1 ?? e.from?.[0]);
      const y = Number(e.y ?? e.y1 ?? e.from?.[1]);
      if (Number.isFinite(x) && Number.isFinite(y) && !inside(x, y, 2)) issues.push({ kind: 'overflow', what: kind, x, y });
    }
    return { version: 2, netW: cssWidth, displayW: cssWidth, u: drawn.layout.u, viewBox: [vx, vy, vw, vh], issues, playerCount: players.length, nudged: drawn.layout.nudged || 0, s: drawn.layout.s };
  }
  const norm = normalizeDiagram(spec);
  const issues = [];
  if (norm.version !== 2) {
    const lay = v1Layout(norm, spec || {});
    const displayW = Math.min(lay.netW, cssWidth);
    const pxPerUser = displayW / lay.w;
    const players = (norm.elements || []).filter((e) => e.type === 'player' && Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y)));
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const dx = (Number(players[i].x) - Number(players[j].x)) * SCALE * pxPerUser;
        const dy = (Number(players[i].y) - Number(players[j].y)) * SCALE * pxPerUser;
        const d = Math.hypot(dx, dy);
        if (d < minCentrePx - 0.05) issues.push({ kind: 'overlap', a: i, b: j, px: Math.round(d * 10) / 10, minCentrePx });
      }
    }
    const inside = (px, py, pad = 0) => px >= -pad && py >= -pad && px <= lay.w + pad && py <= lay.h + pad;
    for (const st of lay.stations) {
      const rx = lay.x0 + st.x0 * SCALE, ry = lay.y0 + st.y0 * SCALE, rw = st.L * SCALE, rh = st.W * SCALE;
      if (!inside(rx, ry) || !inside(rx + rw, ry + rh)) issues.push({ kind: 'overflow', what: `station ${st.station}`, box: [rx, ry, rx + rw, ry + rh] });
    }
    for (const e of norm.elements || []) {
      for (const [x, y] of elementExtentPoints(e)) {
        const px = lay.x0 + x * SCALE, py = lay.y0 + y * SCALE;
        if (!inside(px, py, 12)) issues.push({ kind: 'overflow', what: e.type || e.kind, x, y });
      }
    }
    return { version: 1, netW: lay.netW, displayW, issues, playerCount: players.length };
  }
  const vp = diagramViewport(norm);
  const displayW = Math.min(vp.netW ?? vp.fit.netW, cssWidth);
  const netW = vp.fit.netW;
  const pxPerM = displayW / vp.vw;
  const players = (norm.elements || []).filter((e) => e.type === 'player' && Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y)));
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const d = Math.hypot(Number(players[i].x) - Number(players[j].x), Number(players[i].y) - Number(players[j].y)) * pxPerM;
      if (d < minCentrePx - 0.05) issues.push({ kind: 'overlap', a: i, b: j, px: Math.round(d * 10) / 10, minCentrePx, stations: [players[i].station, players[j].station] });
    }
  }
  const eps = 1e-4;
  const inside = (x, y, pad = 0) => x >= vp.vx - pad - eps && y >= vp.vy - pad - eps && x <= vp.vx + vp.vw + pad + eps && y <= vp.vy + vp.vh + pad + eps;
  // a zoomed (autoCrop) single-station view is smaller than the pitch by design: the full grass
  // and cones left outside the crop are not drawn, so they are not overflows.
  if (!vp.crop) {
    for (const s of vp.stations) {
      if (!inside(s.x0, s.y0) || !inside(s.x0 + s.L, s.y0 + s.W)) {
        issues.push({ kind: 'overflow', what: `station ${s.station}`, box: [s.x0, s.y0, s.x0 + s.L, s.y0 + s.W] });
      }
    }
  }
  for (const e of norm.elements || []) {
    if (e.type === 'goal' || e.type === 'miniGoal') {
      const g = goalGeometry(e, vp.boxFor(e));
      if (vp.crop && !vp.crop.goals.has(e)) continue;
      const [x0, y0, x1, y1] = g.box;
      if (!inside(x0, y0) || !inside(x1, y1)) issues.push({ kind: 'overflow', what: e.type, box: g.box });
      continue;
    }
    if (vp.crop && e.type === 'cone' && !inBox(vp.crop.box, e)) continue;
    const rad = (e.type === 'player' ? (e.team === 'GK' ? DIAGRAM_SIZES.gkSide * 0.6 : DIAGRAM_SIZES.playerR) : e.type === 'cone' ? DIAGRAM_SIZES.cone / 2 : e.type === 'ball' ? DIAGRAM_SIZES.ballR : 0) * vp.u;
    for (const [x, y] of elementExtentPoints(e)) {
      if (vp.crop && (e.type === 'zone' || e.type === 'area') && !inBox(vp.crop.box, { x, y })) continue;
      if (!inside(x, y, rad)) issues.push({ kind: 'overflow', what: e.type || e.kind, x, y });
    }
  }
  return { version: 2, netW, displayW, u: vp.u, viewBox: [vp.vx, vp.vy, vp.vw, vp.vh], issues, playerCount: players.length };
}

function renderSvgV2(norm, { lang, printBw }) {
  const he = lang === 'he';
  const { L, W, multi, dir, vert, stations, s0, boxFor, b, crop, fit, u, vx, vy, vw, vh, m } = diagramViewport(norm);
  inferGkSides(norm, boxFor);
  markStackedArrows(norm.elements);
  const P = { X: (v) => v, Y: (v) => v, u, bw: printBw, lang, version: 2, badges: [],
    players: norm.elements.filter((e) => e.type === 'player' || e.type === 'coach').map((e) => [Number(e.x), Number(e.y), e.team === 'GK' ? DIAGRAM_SIZES.gkSide * 0.6 : DIAGRAM_SIZES.playerR]),
    balls: norm.elements.filter((e) => e.type === 'ball').map((e) => [Number(e.x), Number(e.y)]),
    goalBoxes: norm.elements.filter((e) => e.type === 'goal' || e.type === 'miniGoal').map((e) => goalGeometry(e, boxFor(e)).box),
    segs: norm.elements.filter((e) => e.type === 'arrow' && e.from && e.to).map((e) => ({ e, xy: [...e.from, ...e.to].map(Number) })), badgeLayer: [],
    zoneNotes: (norm.zoneNotes = []) };
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r2(vx)} ${r2(vy)} ${r2(vw)} ${r2(vh)}" width="100%" direction="ltr" style="direction:ltr;display:block;width:100%;height:auto;margin:0 auto" role="img" aria-label="${he ? 'תרשים מגרש' : 'Pitch diagram'}" data-testid="diagram-svg" data-diagram-version="2" data-canvas="${L}x${W}" data-direction="${dir || ''}" data-net-width="${fit.netW}" data-m-per-px="${Math.round(u * 10000) / 10000}"${crop ? ` data-crop="${[b.x0, b.y0, b.x1, b.y1].map(r2).join(' ')}"` : ''}${printBw ? ' data-bw="1"' : ''}>`);
  if (crop) parts.push(`<defs><clipPath id="dgc${++CLIP_SEQ}"><rect x="${r2(vx)}" y="${r2(vy)}" width="${r2(vw)}" height="${r2(vh)}"/></clipPath></defs><g clip-path="url(#dgc${CLIP_SEQ})">`);
  for (const s of stations) paintGrass(parts, s.x0, s.y0, s.L, s.W, printBw);
  for (const s of stations) {
    const n = Number(s.repeat) || Number(norm._pitchRepeats?.[s.station]) || 0;
    if (n < 2) continue;
    const label = identicalPitchesLabel(n, lang);
    const lx = s.x0 + s.L / 2;
    const ly = s.y0 - 8 * u;
    parts.push(`<text x="${r2(lx)}" y="${r2(ly)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${r2(DIAGRAM_SIZES.label * u)}" font-weight="700" fill="${DIAGRAM_COLORS.ink}" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="${r2(3 * u)}" stroke-linejoin="round" paint-order="stroke" data-testid="pitch-repeat-label" data-pitch-repeat="${n}"${he ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc(label)}</text>`);
  }
  // dimensions on two edges (first station; every station shares its size), outside every goal
  const fs = DIAGRAM_SIZES.label * u;
  const unit = he ? 'מ׳' : 'm';
  const dimAttr = he ? ' direction="rtl" unicode-bidi="plaintext"' : '';
  const lastS = stations[stations.length - 1];
  const yLen = (multi ? s0.y0 + s0.W : b.y1) + 15 * u;
  const xWid = (multi ? s0.x0 : b.x0) - 9 * u;
  const halo = ` stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="${r2(3 * u)}" stroke-linejoin="round" paint-order="stroke"`;
  parts.push(`<g data-kind="dimensions" font-family="Arial, Helvetica, sans-serif" font-size="${r2(fs)}" fill="${DIAGRAM_COLORS.ink}"${halo}>`
    + (crop
      // zoomed: say so, with the full pitch size (the visible part is not the whole pitch)
      ? `<text x="${r2((b.x0 + b.x1) / 2)}" y="${r2(yLen)}" text-anchor="middle"${dimAttr} data-dim="length" data-dim-crop="1">${he ? `חלק ממגרש ${L}×${W} ${unit}` : `part of a ${L}×${W} ${unit} pitch`}</text>`
      : `<text x="${r2(s0.x0 + s0.L / 2)}" y="${r2(yLen)}" text-anchor="middle"${dimAttr} data-dim="length">${s0.L} ${unit}</text>`
      + `<text x="${r2(xWid)}" y="${r2(s0.y0 + s0.W / 2)}" text-anchor="middle"${dimAttr} transform="rotate(-90 ${r2(xWid)} ${r2(s0.y0 + s0.W / 2)})" data-dim="width">${s0.W} ${unit}</text>`)
    + `${multi ? `<text x="${r2(lastS.x0 + lastS.L / 2)}" y="${r2(lastS.y0 + lastS.W + 15 * u)}" text-anchor="middle"${dimAttr} data-dim="stations">${he ? `${stations.length} מגרשים` : `${stations.length} areas`}</text>` : ''}`
    + `</g>`);
  if (dir) {
    let a;
    if (vert) {
      const x = b.x1 + 15 * u; const top = b.y0 + (b.y1 - b.y0) * 0.25; const bot = b.y0 + (b.y1 - b.y0) * 0.75;
      a = dir === 'down' ? directionArrow(x, top, x, bot, false, P) : directionArrow(x, bot, x, top, dir === 'both', P);
    } else {
      const y = b.y0 - 13 * u; const lft = b.x0 + (b.x1 - b.x0) * 0.3; const rgt = b.x0 + (b.x1 - b.x0) * 0.7;
      a = dir === 'left' ? directionArrow(rgt, y, lft, y, false, P) : directionArrow(lft, y, rgt, y, dir === 'both', P);
    }
    parts.push(`<g data-kind="direction" data-direction="${dir}" data-axis="${vert ? 'vertical' : 'horizontal'}">${a}</g>`);
  }
  const auto = {};
  // draw order: zones → goals/cones → arrows → players/coach → balls (players never hide the ball)
  // mini goals above players: a player standing on the line never hides it
  const rank = { zone: 0, area: 0, line: 0, goal: 1, miniGoal: 3.5, cone: 1, pole: 1, mannequin: 1, arrow: 2, player: 3, coach: 3, ball: 4 };
  const els = norm.elements.map((e, i) => ({ e, i })).sort((p, q) => ((rank[p.e.type] ?? 2) - (rank[q.e.type] ?? 2)) || (p.i - q.i));
  let nextOrder = 0;
  for (const e of norm.elements) if (e.type === 'arrow' && Number.isFinite(Number(e.order))) nextOrder = Math.max(nextOrder, Number(e.order));
  for (const { e } of els) {
    if (crop && (e.type === 'goal' || e.type === 'miniGoal') && !crop.goals.has(e)) continue;
    const el = e.type === 'arrow' ? { ...e, src: e, ...((e.order == null || e.order === '') ? { order: ++nextOrder, autoOrder: true } : {}) } : e;
    parts.push(paintElement(el, P, boxFor(el), auto));
  }
  parts.push(...P.badgeLayer);
  if (crop) parts.push('</g>');
  parts.push('</svg>');
  return parts.join('');
}

function widthPxOfV1(w, h) {
  // v1 diagrams scale to the container; no 343px / 460px cap.
  return 360;
}

/** v1 layout: pixel viewBox grows to include every station and object, with padding. */
export function v1Layout(norm, safe = {}) {
  const canvas = norm.canvas || {};
  const p = safe.pitch || { lengthM: canvas.lengthM, widthM: canvas.widthM, showMarkings: false };
  const L = canvas.lengthM || 30;
  const W = canvas.widthM || 20;
  const multi = (canvas.stationCount || 1) > 1;
  const stations = stationRects(norm);
  let x0m = 0, y0m = 0, x1m = L, y1m = W;
  for (const st of stations) {
    x0m = Math.min(x0m, st.x0); y0m = Math.min(y0m, st.y0);
    x1m = Math.max(x1m, st.x0 + st.L); y1m = Math.max(y1m, st.y0 + st.W);
  }
  for (const e of norm.elements || []) {
    for (const [x, y] of elementExtentPoints(e)) {
      x0m = Math.min(x0m, x); y0m = Math.min(y0m, y);
      x1m = Math.max(x1m, x); y1m = Math.max(y1m, y);
    }
  }
  const padY = 12;
  const outMax = Math.max(0, ...(norm.elements || []).filter((e) => e.type === 'goal' || e.type === 'miniGoal').map((e) => Number(e.outsideM) || 0));
  const padX = 24 + outMax * SCALE;
  const bottomH = 20;
  const contentW = (x1m - x0m) * SCALE;
  const contentH = (y1m - y0m) * SCALE;
  const w = contentW + padX * 2;
  const h = contentH + padY * 2 + bottomH;
  const x0 = padX - x0m * SCALE; // pixel of metre 0
  const y0 = padY - y0m * SCALE;
  const netW = Math.round(widthPxOfV1(w, h));
  const u = w / Math.max(1, netW);
  return { L, W, p, multi, stations, padX, padY, bottomH, w, h, x0, y0, netW, u, x0m, y0m, x1m, y1m };
}

/** v1 (legacy) diagrams: pixel viewBox (8 px/m), same symbols, no legend inside the SVG. */
function renderSvgV1(safe, norm, { lang, printBw }) {
  const { L, W, p, multi, w, h, x0, y0, netW, u } = v1Layout(norm, safe);
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" direction="ltr" style="direction:ltr;display:block;width:100%;height:auto;margin:0 auto" role="img" aria-label="${lang==='he'?'תרשים מגרש':'Pitch diagram'}" data-testid="diagram-svg" data-diagram-version="1" data-canvas="${L}x${W}" data-net-width="${netW}"${printBw ? ' data-bw="1"' : ''}>`);
  const paintStation = (ox, oy, sL, sW) => {
    const rx = x0 + ox * SCALE, ry = y0 + oy * SCALE, rw = sL * SCALE, rh = sW * SCALE;
    parts.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${printBw ? '#FFFFFF' : DIAGRAM_COLORS.grass}"/>`);
    parts.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="none" stroke="${printBw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine}" stroke-width="2"/>`);
  };
  if (multi) {
    for (const s of stationRects(norm)) paintStation(s.x0, s.y0, s.L, s.W);
  } else {
    paintStation(0, 0, L, W);
  }
  const lineCol = printBw ? DIAGRAM_COLORS.ink : DIAGRAM_COLORS.pitchLine;
  if (!multi && (p.showMarkings || p.kind === 'full' || p.kind === 'half')) {
    const mx = x0 + (L * SCALE) / 2;
    parts.push(`<line x1="${mx}" y1="${y0}" x2="${mx}" y2="${y0 + W * SCALE}" stroke="${lineCol}" stroke-width="1.5" ${NS}/>`);
    const r = Math.min(L, W) * SCALE * 0.08;
    parts.push(`<circle cx="${mx}" cy="${y0 + (W * SCALE) / 2}" r="${r}" fill="none" stroke="${lineCol}" stroke-width="1.5" ${NS}/>`);
    parts.push(`<circle cx="${mx}" cy="${y0 + (W * SCALE) / 2}" r="2" fill="${lineCol}"/>`);
    const penW = Math.min(16, L * 0.16) * SCALE;
    const penH = Math.min(40, W * 0.6) * SCALE;
    const gy = y0 + (W * SCALE - penH) / 2;
    parts.push(`<rect x="${x0}" y="${gy}" width="${penW}" height="${penH}" fill="none" stroke="${lineCol}" stroke-width="1.5" ${NS}/>`);
    parts.push(`<rect x="${x0 + L * SCALE - penW}" y="${gy}" width="${penW}" height="${penH}" fill="none" stroke="${lineCol}" stroke-width="1.5" ${NS}/>`);
    const gWidthM = p.goalWidthM || (L >= 90 ? 7.32 : 5);
    const goalDepthM = Math.max(1.8, Math.min(2.5, L * 0.04));
    const goalW = goalDepthM * SCALE;
    const goalH = Math.min(gWidthM, W * 0.45) * SCALE;
    const ggy = y0 + (W * SCALE - goalH) / 2;
    parts.push(`<rect x="${x0 - goalW}" y="${ggy}" width="${goalW}" height="${goalH}" fill="none" stroke="${DIAGRAM_COLORS.ink}" stroke-width="2"/>`);
    parts.push(`<rect x="${x0 + L * SCALE}" y="${ggy}" width="${goalW}" height="${goalH}" fill="none" stroke="${DIAGRAM_COLORS.ink}" stroke-width="2"/>`);
  }
  // dimensions label BELOW the pitch (never inside the grass — avoids overlapping players)
  parts.push(`<text x="${x0 + 4}" y="${y0 + W * SCALE + 14}" font-size="${r2(Math.max(10, 11 * u))}" fill="${DIAGRAM_COLORS.ink}" text-anchor="start">${L}×${W}m</text>`);
  const P = { X: (m) => x0 + m * SCALE, Y: (m) => y0 + m * SCALE, u, bw: printBw, lang, version: 1, badges: [] };
  P.players = norm.elements.filter((e) => e.type === 'player').map((e) => [P.X(Number(e.x)), P.Y(Number(e.y))]);
  const box = { x0: 0, y0: 0, L, W };
  let arrowNo = 0; // v1 arrows carry no order: numbered in document order (Oran: every arrow has its number)
  for (const e0 of norm.elements) {
    const e = e0.type === 'arrow' && (e0.order == null || e0.order === '') ? { ...e0, order: ++arrowNo, autoOrder: true } : e0;
    if (e.type === 'area' && multi) continue;
    if (e.type === 'goal' || e.type === 'miniGoal') { parts.push(legacyGoal(e, P)); continue; }
    parts.push(paintElement(e, P, box, null));
  }
  parts.push('</svg>');
  return parts.join('');
}

/** v1 goals keep their legacy geometry (dir e/w, widthM/heightM) — only the ink colour changed. */
function legacyGoal(e, P) {
  const given = Number(e.width ?? e.widthM ?? e.heightM ?? e.w);
  const mouthM = Number.isFinite(given) && given > 0 ? given : goalMouthM(e);
  const big = e.type === 'goal' || mouthM >= 5;
  const depthM = e.depthM || (big ? 2 : 1.2);
  const dir = e.dir || (e.x <= 0.8 ? 'e' : 'w');
  const out = (Number(e.outsideM) || 0) * (dir === 'e' ? -1 : dir === 'w' ? 1 : 0); // offCentre: x/y kept as given
  const x = P.X(Number(e.x) + out), y = P.Y(e.y);
  const gh = mouthM * SCALE;
  const gw = depthM * SCALE;
  const xRect = dir === 'w' ? x : (dir === 'e' ? x - gw : x - gw / 2);
  return `<rect data-kind="${e.type}" x="${xRect}" y="${y - gh / 2}" width="${gw}" height="${gh}" fill="#FFFFFF" fill-opacity="0.85" stroke="${DIAGRAM_COLORS.ink}" stroke-width="${big ? 2.6 : 2}"/>`;
}

export function isValidSvg(svg) {
  return typeof svg === 'string' && svg.includes('<svg') && svg.includes('</svg>');
}

export function elementTypesRendered(spec) {
  return [...new Set((spec.elements || []).map((e) => e.type || e.kind))];
}
