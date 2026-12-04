import {
  C, Ctx, INK, WHITE, DIAGRAM_TIERS, PITCH_L, PITCH_W, f,
  token, cone, ball, arrow, badge, hatchDef, ARROW_STYLE_V211,
  goalFull, goalMini, disc, pole, mannequin, hurdle, ladder, gate,
  stripes, pitchMarkings, grassColors, NS211,
} from './diagram-v211-draw.js';
const drawArrow = arrow;
import {
  resolveArea, placeAreaOnPitch, resolveSurface, layoutDiagram,
  identicalPitchesLabelV211, identicalPitchesAriaV211, tokensPerPitch,
  kindOf, teamOf, isFullPitchArea211, FULLSCREEN_HEIGHT_PX,
} from './diagram-v211-layout.js';
import { zoneLabelLayout211 } from './diagram-zone.js';
import { placeLabels211, estimateTextWidthM211, leaderLine211, boxFromCenter211 } from './diagram-v211-labels.js';

const esc211 = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function mapTeam(t) {
  const s = String(t || '').toUpperCase();
  if (s === 'A' || s === 'ATTACK') return 'attack';
  if (s === 'B' || s === 'DEFENSE' || s === 'DEFENCE') return 'defense';
  if (s === 'N' || s === 'NEUTRAL') return 'neutral';
  if (s === 'GK') return 'gk';
  if (s === 'STAFF' || s === 'COACH') return 'staff';
  return 'attack';
}

function shift(e, dx, dy) {
  const o = { ...e };
  if (Number.isFinite(Number(o.x))) o.x = Number(o.x) + dx;
  if (Number.isFinite(Number(o.y))) o.y = Number(o.y) + dy;
  if (Number.isFinite(Number(o.x1))) { o.x1 = Number(o.x1) + dx; o.y1 = Number(o.y1) + dy; }
  if (Number.isFinite(Number(o.x2))) { o.x2 = Number(o.x2) + dx; o.y2 = Number(o.y2) + dy; }
  if (Array.isArray(o.from)) o.from = [Number(o.from[0]) + dx, Number(o.from[1]) + dy];
  if (Array.isArray(o.to)) o.to = [Number(o.to[0]) + dx, Number(o.to[1]) + dy];
  return o;
}

function facingOf(e, elements) {
  if (e.facing != null && e.facing !== '') {
    let a = Number(e.facing);
    if (!Number.isFinite(a)) return null;
    a = ((a % 360) + 360) % 360;
    if (mapTeam(e.team) === 'gk') a = Math.round(a / 90) * 90 % 360;
    return a;
  }
  if (e.facingTo === 'ball') {
    const b = (elements || []).find((x) => kindOf(x) === 'ball');
    if (!b) return null;
    const dx = Number(b.x) - Number(e.x);
    const dy = Number(b.y) - Number(e.y);
    // 0 = up, clockwise: atan2(dx, -dy) in degrees
    return ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
  }
  if (Array.isArray(e.facingTo) && e.facingTo.length >= 2) {
    const dx = Number(e.facingTo[0]) - Number(e.x);
    const dy = Number(e.facingTo[1]) - Number(e.y);
    return ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
  }
  return null;
}

function goalFacing(e) {
  const raw = String(e.facing || e.dir || '').toLowerCase();
  if (['up', 'down', 'left', 'right'].includes(raw)) return raw;
  if (raw === 'n' || raw === 'north') return 'up';
  if (raw === 's' || raw === 'south') return 'down';
  if (raw === 'e' || raw === 'east') return 'right';
  if (raw === 'w' || raw === 'west') return 'left';
  return 'up';
}


function localGoalGeometry(e, box) {
  const mini = (e.kind || e.type) === 'miniGoal';
  const given = Number(e.width ?? e.widthM ?? e.w);
  const mouth = (Number.isFinite(given) && given > 0) ? given : (mini ? 2 : (e.style === '5x2' ? 5 : 7.32));
  const depth = Number(e.depthM || (mini ? 1 : 2));
  let fac = goalFacing(e);
  const out = Number(e.outsideM) || 0;
  const back = { right: [-1, 0], left: [1, 0], down: [0, -1], up: [0, 1] }[fac] || [0, 1];
  const x = Number(e.x) + back[0] * out;
  const y = Number(e.y) + back[1] * out;
  return { x, y, f: fac, mouth, depth, back, outsideM: out, edge: [Number(e.x), Number(e.y)], mini };
}

function inferGkSides211(els, boxes) {
  const sideOf = (v) => {
    const t = String(v || '').toLowerCase();
    if (t === 'a' || t === 'attack') return 'A';
    if (t === 'b' || t === 'defense' || t === 'defence') return 'B';
    return null;
  };
  const gks = els.filter((e) => kindOf(e) === 'player' && mapTeam(e.team) === 'gk');
  if (!gks.length || gks.every((g) => sideOf(g.side))) {
    for (const g of gks) g._side = sideOf(g.side);
    return;
  }
  const area = boxes && boxes.length
    ? { x: Math.min(...boxes.map((b) => b.x)), y: Math.min(...boxes.map((b) => b.y)), lengthM: 0, widthM: 0 }
    : { x: 0, y: 0, lengthM: 40, widthM: 50 };
  const goalEls = els.filter((e) => kindOf(e) === 'goal' || kindOf(e) === 'miniGoal');
  const goals = goalEls.map((e) => localGoalGeometry(e, { x0: area.x, y0: area.y, L: area.lengthM, W: area.widthM }));
  if (!goals.length) {
    for (const g of gks) g._side = sideOf(g.side);
    return;
  }
  const dir = String((els.direction) || (inferGkSides211._direction) || '');
  const key = { up: (g) => g.y, down: (g) => -g.y, left: (g) => g.x, right: (g) => -g.x }[dir];
  let target;
  if (key) target = goals.reduce((p, q) => (key(q) < key(p) ? q : p));
  else {
    const def = els.filter((e) => kindOf(e) === 'player' && mapTeam(e.team) === 'defense');
    const att = def.length ? def : els.filter((e) => kindOf(e) === 'player' && mapTeam(e.team) === 'attack');
    if (att.length) {
      const cx = att.reduce((s, e) => s + Number(e.x), 0) / att.length;
      const cy = att.reduce((s, e) => s + Number(e.y), 0) / att.length;
      target = goals.reduce((p, q) => (Math.hypot(q.x - cx, q.y - cy) < Math.hypot(p.x - cx, p.y - cy) ? q : p));
    }
  }
  if (!target) {
    if (gks.length === 1) { gks[0].inferredSide = 'B'; gks[0]._side = 'B'; }
    for (const g of gks) if (!g._side) g._side = sideOf(g.side) || g.inferredSide || null;
    return;
  }
  const nearest = (g) => goals.reduce((p, q) => (Math.hypot(Number(g.x) - q.x, Number(g.y) - q.y) < Math.hypot(Number(g.x) - p.x, Number(g.y) - p.y) ? q : p));
  for (const g of gks) {
    if (!sideOf(g.side)) g.inferredSide = nearest(g) === target ? 'B' : 'A';
    g._side = sideOf(g.side) || g.inferredSide || null;
  }
}


function offsetOpposingArrows(els) {
  const arrows = els.filter((e) => kindOf(e) === 'arrow');
  for (let i = 0; i < arrows.length; i++) {
    for (let j = i + 1; j < arrows.length; j++) {
      const a = arrows[i], b = arrows[j];
      const a1 = [Number(a.x1 ?? a.from?.[0]), Number(a.y1 ?? a.from?.[1])];
      const a2 = [Number(a.x2 ?? a.to?.[0]), Number(a.y2 ?? a.to?.[1])];
      const b1 = [Number(b.x1 ?? b.from?.[0]), Number(b.y1 ?? b.from?.[1])];
      const b2 = [Number(b.x2 ?? b.to?.[0]), Number(b.y2 ?? b.to?.[1])];
      const rev = Math.hypot(a1[0] - b2[0], a1[1] - b2[1]) < 1.2 && Math.hypot(a2[0] - b1[0], a2[1] - b1[1]) < 1.2;
      if (!rev) continue;
      const ang = Math.atan2(a2[1] - a1[1], a2[0] - a1[0]);
      const nx = -Math.sin(ang) * 0.45, ny = Math.cos(ang) * 0.45;
      const bump = (e, s) => {
        if (e.x1 != null) { e.x1 = Number(e.x1) + s * nx; e.y1 = Number(e.y1) + s * ny; e.x2 = Number(e.x2) + s * nx; e.y2 = Number(e.y2) + s * ny; }
        if (Array.isArray(e.from)) { e.from = [e.from[0] + s * nx, e.from[1] + s * ny]; e.to = [e.to[0] + s * nx, e.to[1] + s * ny]; }
      };
      bump(a, 1); bump(b, -1);
    }
  }
}


function boxList(norm) {
  const boxes = (norm.canvas?.stationBoxes || norm.stationBoxes || []).filter((b) => b && Number.isFinite(Number(b.lengthM)));
  if (boxes.length) return boxes.map((b) => ({ station: Number(b.station) || 1, x: Number(b.x) || 0, y: Number(b.y) || 0, lengthM: Number(b.lengthM), widthM: Number(b.widthM), repeat: b.repeat }));
  const c = norm.canvas || {};
  const n = Number(c.stationCount) || 1;
  const sL = Number(c.stationSizeM?.lengthM) || Number(c.lengthM) || 30;
  const sW = Number(c.stationSizeM?.widthM) || Number(c.widthM) || 20;
  const gap = Number(c.gapM) || 4;
  const origins = c.stationOrigins || c.origins || [];
  if (n >= 2) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const o = origins[i];
      if (o && Number.isFinite(Number(o.x))) out.push({ station: Number(o.station) || i + 1, x: Number(o.x), y: Number(o.y) || 0, lengthM: sL, widthM: sW });
      else if (c.layout === 'along-width') out.push({ station: i + 1, x: 0, y: i * (sW + gap), lengthM: sL, widthM: sW });
      else out.push({ station: i + 1, x: i * (sL + gap), y: 0, lengthM: sL, widthM: sW });
    }
    return out;
  }
  return [{ station: 1, x: 0, y: 0, lengthM: Number(c.lengthM) || sL, widthM: Number(c.widthM) || sW }];
}

function buildDesc(norm, { lang, surface, area, nRepeat, tokens, ariaRepeat }) {
  const he = lang === 'he';
  const parts = [];
  if (ariaRepeat) parts.push(ariaRepeat);
  if (area) {
    const place = surface === 'training'
      ? (he ? 'על משטח אימון' : 'on a training pitch')
      : (he ? 'באמצע המגרש האמיתי' : 'in the middle of a full-size pitch');
    parts.push(he ? `אזור ${area.lengthM}×${area.widthM} מ׳ ${place}` : `a ${area.lengthM}×${area.widthM}m area ${place}`);
  }
  const teams = { attack: 0, defense: 0, neutral: 0, gk: 0, staff: 0 };
  for (const e of tokens) teams[mapTeam(e.team)] = (teams[mapTeam(e.team)] || 0) + 1;
  const names = he
    ? { attack: 'התקפה (אדום, עיגול מלא)', defense: 'הגנה (כחול, עיגול מלא)', neutral: 'נייטרל (צהוב, משושה)', gk: 'שוער (ריבוע)', staff: 'צוות (מעוין)' }
    : { attack: 'attack (red filled circle)', defense: 'defence (blue filled circle)', neutral: 'neutral (yellow hexagon)', gk: 'goalkeeper (square)', staff: 'staff (diamond)' };
  const counts = Object.entries(teams).filter(([, n]) => n).map(([k, n]) => `${names[k]} ${n}`).join(he ? ', ' : ', ');
  if (counts) parts.push(counts);
  const arrows = (norm.elements || []).filter((e) => kindOf(e) === 'arrow');
  if (arrows.length) {
    const shown = arrows.slice(0, 6).map((e, i) => `${e.order || i + 1}:${e.style || 'pass'}`).join(', ');
    const extra = arrows.length > 6 ? (he ? ` ועוד ${arrows.length - 6}` : ` and ${arrows.length - 6} more`) : '';
    parts.push((he ? 'חצים ' : 'arrows ') + shown + extra);
  }
  return parts.filter(Boolean).join('. ');
}

function pickLabel211(label, lang) {
  if (label == null) return '';
  if (typeof label === 'string' || typeof label === 'number') return String(label);
  return lang === 'he' ? (label.he || label.en || '') : (label.en || '');
}

function forLang211(s, lang) {
  if (!s) return s;
  if (lang !== 'en') return s;
  return /[\u0590-\u05FF]/.test(s) ? '' : s;
}

export function renderSvgV211(norm, { lang = 'he', printBw = false, tier = 'mobile', widthPx, context = {}, title = '' } = {}) {
  const he = lang === 'he';
  const boxes0 = boxList(norm);
  const area0 = resolveArea(norm, boxes0);
  const surface = resolveSurface(norm, area0, context);
  const placed = (surface === 'training') ? { ...area0, originX: area0.x, originY: area0.y } : placeAreaOnPitch(area0, norm, context);
  const dx = surface === 'training' ? 0 : placed.x - (area0.originX ?? area0.x);
  const dy = surface === 'training' ? 0 : placed.y - (area0.originY ?? area0.y);
  const elements0 = (norm.elements || []).map((e) => shift(e, dx, dy));
  const boxes = boxes0.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  const area = { x: placed.x, y: placed.y, lengthM: placed.lengthM, widthM: placed.widthM };
  const repeats = norm._pitchRepeats || {};
  for (const b of boxes) {
    if (!b.repeat && repeats[b.station]) b.repeat = repeats[b.station];
  }
  const hasRepeatLabel = boxes.some((b) => Number(b.repeat) >= 2) || Number(norm.repeat?.count) >= 2;
  const fullscreen = !!(context && context.fullscreen);
  const laid = layoutDiagram({ ...norm, elements: elements0, canvas: { ...(norm.canvas || {}), stationBoxes: boxes } }, {
    tier, widthPx: widthPx || DIAGRAM_TIERS[tier]?.widthDefault || 360,
    hasRepeatLabel, area, surface,
    maxHPx: fullscreen ? (Number(context.maxHPx) || FULLSCREEN_HEIGHT_PX) : context.maxHPx,
    minHPx: fullscreen ? (context.minHPx != null ? Number(context.minHPx) : 0) : context.minHPx,
  });
  const X = new Ctx(tier, laid.u, { bw: printBw, pale: (norm.pitch?.theme || context.theme) === 'pale' });
  const colors = grassColors(X);
  const s = laid.s;
  const els = laid.elements;
  inferGkSides211._direction = norm.direction; inferGkSides211(els, boxes);
  offsetOpposingArrows(els);
  const zoneNotes = [];
  const auto = {};
  const titleId = 'dt';
  const descId = 'dd';
  const nRepeat = Number(boxes.find((b) => b.repeat >= 2)?.repeat) || Number(norm.repeat?.count) || 0;
  const tokensOnPitch = tokensPerPitch(els.filter((e) => {
    const st = e.station;
    const keeper = boxes.find((b) => b.repeat >= 2) || boxes[0];
    return st == null || Number(st) === Number(keeper?.station);
  }));
  let labelText = '';
  let ariaRepeat = '';
  if (nRepeat >= 2) {
    if (norm.repeat?.label) labelText = pickLabel211(norm.repeat.label, lang) || identicalPitchesLabelV211(nRepeat, tokensOnPitch, lang);
    else labelText = identicalPitchesLabelV211(nRepeat, tokensOnPitch, lang);
    ariaRepeat = identicalPitchesAriaV211(nRepeat, tokensOnPitch, lang);
  }
  const desc = buildDesc({ ...norm, elements: els }, { lang, surface, area, nRepeat, tokens: els.filter((e) => kindOf(e) === 'player' || kindOf(e) === 'coach'), ariaRepeat });
  const parts = [];
  const sourceCanvasW = Number(norm.canvas?.lengthM) || Number(norm.canvas?.L) || area.lengthM;
  const sourceCanvasH = Number(norm.canvas?.widthM) || Number(norm.canvas?.W) || area.widthM;
  const cropped = laid.vw < sourceCanvasW * 0.9 || laid.vh < sourceCanvasH * 0.9;
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(laid.vx)} ${f(laid.vy)} ${f(laid.vw)} ${f(laid.vh)}" width="100%" direction="ltr" style="direction:ltr;display:block;width:100%;height:auto;margin:0 auto" role="img" aria-labelledby="${titleId} ${descId}" data-testid="diagram-svg" data-diagram-version="2" data-tier="${tier}" data-width-px="${Math.round(laid.widthPx)}" data-net-width="${Math.round(laid.widthPx)}" data-s="${Math.round(s * 1000) / 1000}" data-nudged-count="${laid.nudged || 0}" data-surface="${surface}" data-m-per-px="${Math.round(laid.u * 10000) / 10000}" data-canvas="${area.lengthM}x${area.widthM}" data-full-pitch="${isFullPitchArea211(norm, area) ? '1' : '0'}" data-fullscreen="${fullscreen ? '1' : '0'}" data-smin="${laid.smin}"${cropped ? ` data-crop="${[laid.vx, laid.vy, laid.vx + laid.vw, laid.vy + laid.vh].map((n) => Math.round(n * 100) / 100).join(' ')}"` : ''}>`);
  parts.push(`<title id="${titleId}">${esc211(title || (he ? 'תרשים מגרש' : 'Pitch diagram'))}</title>`);
  parts.push(`<desc id="${descId}">${esc211(desc)}</desc>`);
  parts.push('<defs>');
  parts.push(hatchDef(X, 'net'));
  parts.push('</defs>');

  // surface
  parts.push(`<g data-kind="surface">`);
  parts.push(stripes(laid.vx, laid.vy, laid.vx + laid.vw, laid.vy + laid.vh, X, { originX: surface === 'training' ? laid.vx : 0 }));
  if (surface === 'training' && boxes.length) {
    for (const b of boxes) {
      parts.push(`<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.lengthM)}" height="${f(b.widthM)}" fill="none" stroke="${X.bw ? INK : colors.line}" stroke-width="2" ${NS211} data-pitch="1"/>`);
    }
  }
  if (surface !== 'training') {
    // markings at 100% outside the area, 55% inside
    const clipId = 'dga';
    parts.push(`<clipPath id="${clipId}"><rect x="${f(area.x)}" y="${f(area.y)}" width="${f(area.lengthM)}" height="${f(area.widthM)}"/></clipPath>`);
    const marks = pitchMarkings(X, { color: colors.line, lw: X.t.line });
    parts.push(`<g data-kind="markings-out">${marks}</g>`);
    parts.push(`<g data-kind="markings-in" clip-path="url(#${clipId})" opacity="0.55">${marks}</g>`);
  }
  // dim outside the area (evenodd)
  if (surface !== 'training') {
    const dimFill = X.bw ? '#E6E6E6' : colors.dim;
    const dimOp = X.bw ? 1 : 0.22;
    const d = `M${f(laid.vx)},${f(laid.vy)} H${f(laid.vx + laid.vw)} V${f(laid.vy + laid.vh)} H${f(laid.vx)} Z M${f(area.x)},${f(area.y)} H${f(area.x + area.lengthM)} V${f(area.y + area.widthM)} H${f(area.x)} Z`;
    parts.push(`<path data-kind="dim" fill="${dimFill}" fill-opacity="${dimOp}" fill-rule="evenodd" d="${d}"/>`);
  }
  const border = X.bw ? INK : WHITE;
  const borderW = X.bw ? 1.2 * (96 / 25.4) / 3.78 : 3; // ~1.2mm in print already via tier? use 3px / print ink
  parts.push(`<rect data-kind="drill-area" data-legend="drillArea" x="${f(area.x)}" y="${f(area.y)}" width="${f(area.lengthM)}" height="${f(area.widthM)}" fill="none" stroke="${border}" stroke-width="${X.bw ? 4.5 : 3}" ${NS211}/>`);
  parts.push('</g>');

  const labelJobs = [];
  const obstacles = [];
  const tokR = (X.Ro + 3) * laid.u;
  for (const e of els) {
    const kk = kindOf(e);
    const x = Number(e.x), y = Number(e.y);
    if ((kk === 'player' || kk === 'coach') && Number.isFinite(x)) obstacles.push({ x, y, r: tokR, kind: 'token' });
    else if (kk === 'ball' && Number.isFinite(x)) obstacles.push({ x, y, r: (X.t.ball + 3) * laid.u, kind: 'ball' });
    else if ((kk === 'cone' || kk === 'disc' || kk === 'pole' || kk === 'mannequin') && Number.isFinite(x)) {
      obstacles.push({ x, y, r: 10 * laid.u, kind: 'equip' });
    } else if (kk === 'goal' || kk === 'miniGoal') {
      const g = localGoalGeometry(e, { x0: area.x, y0: area.y, L: area.lengthM, W: area.widthM });
      const x0 = Math.min(g.x - Math.abs(g.back[1]) * g.mouth / 2, g.x + g.back[0] * g.depth);
      const x1 = Math.max(g.x + Math.abs(g.back[1]) * g.mouth / 2, g.x + g.back[0] * g.depth);
      const y0 = Math.min(g.y - Math.abs(g.back[0]) * g.mouth / 2, g.y + g.back[1] * g.depth);
      const y1 = Math.max(g.y + Math.abs(g.back[0]) * g.mouth / 2, g.y + g.back[1] * g.depth);
      obstacles.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, kind: 'goal' });
    }
  }
  const viewM = { x: laid.vx, y: laid.vy, w: laid.vw, h: laid.vh };
  const padM = 4 * laid.u;

  // dimensions + repeat + later badges/zones/lines go through placeLabels211
  const unit = he ? 'מ׳' : 'm';
  const fs = X.t.label;
  const sameStation = boxes.length >= 1 && boxes.every((b) => Math.abs(b.lengthM - boxes[0].lengthM) < 0.05 && Math.abs(b.widthM - boxes[0].widthM) < 0.05);
  const dimL = (boxes.length >= 2 && sameStation) ? boxes[0].lengthM : area.lengthM;
  const dimW = (boxes.length >= 2 && sameStation) ? boxes[0].widthM : area.widthM;
  let dimY = area.y + area.widthM + ((X.Ro || 14) + fs + 16) * laid.u;
  for (const e of els) {
    if (kindOf(e) !== 'goal' && kindOf(e) !== 'miniGoal') continue;
    const g = localGoalGeometry(e, { x0: area.x, y0: area.y, L: area.lengthM, W: area.widthM });
    const y1 = Math.max(g.y + Math.abs(g.back[0]) * g.mouth / 2, g.y + g.back[1] * g.depth);
    const x0 = Math.min(g.x - Math.abs(g.back[1]) * g.mouth / 2, g.x + g.back[0] * g.depth);
    if (y1 + 1 > dimY - 10 * laid.u) dimY = Math.max(dimY, y1 + (fs + 16) * laid.u);
  }
  const dimX = area.x - 3.2;
  const halo = `stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="${f(3 * laid.u)}" stroke-linejoin="round" paint-order="stroke"`;
  const dimFsPx = X.px ? X.px(fs) : fs * laid.u;
  const dimFont = `font-family="Arial, Helvetica, sans-serif" font-size="${f(dimFsPx)}" fill="${INK}" ${halo}`;
  const rtl = he ? ' direction="rtl" unicode-bidi="plaintext"' : '';
  const lengthTxt = `${dimL} ${unit}`;
  const widthTxt = `${dimW} ${unit}`;
  labelJobs.push({
    id: 'dim-length', kind: 'dim', priority: 2,
    anchor: { x: area.x + area.lengthM / 2, y: area.y + area.widthM },
    preferred: { x: area.x + area.lengthM / 2, y: dimY },
    w: estimateTextWidthM211(lengthTxt, dimFsPx / laid.u, laid.u) + 4 * laid.u,
    h: (dimFsPx / laid.u + 4) * laid.u,
    text: lengthTxt,
    render: (x, y) => `<text x="${f(x)}" y="${f(y)}" text-anchor="middle"${rtl} ${dimFont} data-dim="length">${esc211(lengthTxt)}</text>`,
  });
  labelJobs.push({
    id: 'dim-width', kind: 'dim', priority: 2, rotate: -90,
    anchor: { x: area.x, y: area.y + 3.2 },
    preferred: { x: dimX, y: area.y + 3.2 },
    w: estimateTextWidthM211(widthTxt, dimFsPx / laid.u, laid.u) + 4 * laid.u,
    h: (dimFsPx / laid.u + 4) * laid.u,
    text: widthTxt,
    render: (x, y) => `<text x="${f(x)}" y="${f(y)}" text-anchor="middle"${rtl} transform="rotate(-90 ${f(x)} ${f(y)})" ${dimFont} data-dim="width">${esc211(widthTxt)}</text>`,
  });
  if (boxes.length >= 2 && !(nRepeat >= 2 && labelText)) {
    // skip the "N pitches" dim when the ×N pill already says the same thing
    const word = he ? 'מגרשים' : 'pitches';
    const stTxt = `${boxes.length} ${word}`;
    labelJobs.push({
      id: 'dim-stations', kind: 'dim', priority: 2,
      anchor: { x: area.x + area.lengthM / 2, y: area.y },
      preferred: { x: area.x + area.lengthM / 2, y: area.y - 2.2 },
      w: estimateTextWidthM211(stTxt, dimFsPx / laid.u, laid.u) + 4 * laid.u,
      h: (dimFsPx / laid.u + 4) * laid.u,
      text: stTxt,
      render: (x, y) => `<text x="${f(x)}" y="${f(y)}" text-anchor="middle"${rtl} ${dimFont} data-dim="stations">${esc211(stTxt)}</text>`,
    });
  }
  if (cropped) {
    const cropLabel = he ? `חלק ממגרש ${sourceCanvasW}×${sourceCanvasH} מ׳` : `part of a ${sourceCanvasW}×${sourceCanvasH} m pitch`;
    const cFs = dimFsPx / laid.u;
    labelJobs.push({
      id: 'dim-crop', kind: 'dim', priority: 2,
      anchor: { x: laid.vx + 1.2, y: laid.vy + 16 * laid.u },
      preferred: { x: laid.vx + 1.2, y: laid.vy + 16 * laid.u },
      w: estimateTextWidthM211(cropLabel, cFs, laid.u) + 4 * laid.u,
      h: (cFs + 4) * laid.u,
      text: cropLabel,
      render: (x, y) => `<text x="${f(x)}" y="${f(y)}" text-anchor="start"${rtl} ${dimFont} data-dim-crop="1">${esc211(cropLabel)}</text>`,
    });
  }

  // direction of play
  const dir = String(norm.direction || '');
  const hasGoal = els.some((e) => kindOf(e) === 'goal' || kindOf(e) === 'miniGoal');
  if (['up', 'down', 'left', 'right', 'both'].includes(dir) && hasGoal) {
    const both = dir === 'both';
    const vert = both || dir === 'up' || dir === 'down';
    const x = area.x + area.lengthM + 2.4;
    const y1 = area.y + 2;
    const y2 = area.y + area.widthM - 2;
    const col = X.bw ? INK : WHITE;
    const h = 9 * laid.u;
    const axis = vert ? 'vertical' : 'horizontal';
    const mid = (a, b) => (a + b) / 2;
    parts.push(`<g data-kind="direction" data-direction="${dir}" data-axis="${axis}">`);
    if (vert) {
      parts.push(`<line x1="${f(x)}" y1="${f(y1 + (both ? h * 0.8 : 0))}" x2="${f(x)}" y2="${f(y2 - h * 0.8)}" stroke="${col}" stroke-width="3.5" ${NS211}/>`);
      parts.push(`<polygon points="${f(x)},${f(y2)} ${f(x - 0.3 * h)},${f(y2 - h)} ${f(x + 0.3 * h)},${f(y2 - h)}" fill="${col}"/>`);
      if (both) parts.push(`<polygon points="${f(x)},${f(y1)} ${f(x - 0.3 * h)},${f(y1 + h)} ${f(x + 0.3 * h)},${f(y1 + h)}" fill="${col}"/>`);
    } else {
      const x1 = area.x + 2, x2 = area.x + area.lengthM - 2, y = area.y - 2.2;
      const goingRight = dir === 'right';
      const a = goingRight ? x1 : x2, b = goingRight ? x2 : x1;
      parts.push(`<line x1="${f(a)}" y1="${f(y)}" x2="${f(b)}" y2="${f(y)}" stroke="${col}" stroke-width="3.5" ${NS211}/>`);
      parts.push(`<polygon points="${f(b)},${f(y)} ${f(b - (goingRight ? 1 : -1) * h)},${f(y - 0.3 * h)} ${f(b - (goingRight ? 1 : -1) * h)},${f(y + 0.3 * h)}" fill="${col}"/>`);
    }
    parts.push('</g>');
  }

  // repeat pill — width follows the text (not 55% of the area, which collided with the centre dim)
  if (nRepeat >= 2 && labelText) {
    const readingRight = he;
    const pillH = (tier === 'desktop' ? 30 : 26) * laid.u;
    const fsPill = (tier === 'desktop' ? 14.5 : 13);
    const textW = estimateTextWidthM211(labelText, fsPill, laid.u);
    const pillW = textW + (6 + 14 + 8 + 8) * laid.u;
    const px0 = readingRight ? (area.x + area.lengthM - pillW) : area.x;
    const py0 = area.y - 10 * laid.u - pillH;
    const cx = px0 + pillW / 2;
    const cy = py0 + pillH / 2;
    labelJobs.push({
      id: 'repeat', kind: 'repeat', priority: 1,
      anchor: { x: area.x + area.lengthM / 2, y: area.y },
      preferred: { x: cx, y: cy },
      w: pillW, h: pillH,
      text: labelText,
      render: (x, y) => {
        const px = x - pillW / 2, py = y - pillH / 2;
        const r = pillH / 2;
        const ix = px + 6 * laid.u;
        const iy = y;
        const icon = [0, 1, 2].map((i) => `<rect x="${f(ix)}" y="${f(iy - 6 * laid.u + i * 4 * laid.u)}" width="${f(14 * laid.u)}" height="${f(3 * laid.u)}" fill="${C.grassB}" stroke="${WHITE}" stroke-width="1" ${NS211}/>`).join('');
        return `<g data-kind="repeat-label" data-testid="pitch-repeat-label" data-pitch-repeat="${nRepeat}" aria-label="${esc211(ariaRepeat)}"><rect x="${f(px)}" y="${f(py)}" width="${f(pillW)}" height="${f(pillH)}" rx="${f(r)}" fill="${INK}" stroke="${WHITE}" stroke-width="1.5" ${NS211}/>${icon}<text x="${f(ix + 18 * laid.u)}" y="${f(iy)}" text-anchor="start" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${f(fsPill * laid.u)}" font-weight="700" fill="${WHITE}"${he ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc211(labelText)}</text></g>`;
      },
    });
  }

  // elements: zones and lines first, then cones/equipment, players, arrows, mini goals last
  const orderOf = (e) => {
    const k = kindOf(e);
    if (k === 'zone' || k === 'area' || k === 'line') return 0;
    if (k === 'goal') return 1;
    if (k === 'cone' || k === 'disc' || k === 'pole' || k === 'mannequin' || k === 'hurdle' || k === 'ladder' || k === 'gate' || k === 'ball') return 2;
    if (k === 'player' || k === 'coach') return 3;
    if (k === 'arrow') return 4;
    if (k === 'miniGoal') return 5;
    return 3;
  };
  const sorted = els.slice().sort((a, b) => orderOf(a) - orderOf(b));
  const badgeAnchors = [];

  const nearToken = (x, y) => els.some((p) => (kindOf(p) === 'player' || kindOf(p) === 'coach') && Math.hypot(Number(p.x) - x, Number(p.y) - y) <= (X.Ro + 2) * laid.u + 0.2);

  for (const e of sorted) {
    const k = kindOf(e);
    if (k === 'player') {
      const team = mapTeam(e.team);
      let label = pickLabel211(e.label, lang) || (e.num != null ? String(e.num) : '');
      const gkTxt = he ? 'ש' : 'GK';
      if (!label) {
        auto[team] = (auto[team] || 0) + 1;
        label = team === 'gk' ? gkTxt : String(auto[team]);
      }
      if (lang === 'en' && /[\u0590-\u05FF]/.test(label)) label = team === 'gk' ? 'GK' : '';
      if (team === 'gk' && (!label || (he && /^gk$/i.test(label)))) label = gkTxt;
      const face = facingOf(e, els);
      const side = team === 'gk' ? (e._side || null) : null;
      const nudged = `${e._nudged ? ' data-nudged="1"' : ''}${side ? ` data-side="${side}"` : ''}`;
      parts.push(token(team, Number(e.x), Number(e.y), label, face, X, nudged));
    } else if (k === 'coach') {
      parts.push(token('staff', Number(e.x), Number(e.y), pickLabel211(e.label, lang), null, X, ` data-kind="coach"${e._nudged ? ' data-nudged="1"' : ''}`));
    } else if (k === 'ball') {
      let bx = Number(e.x);
      let by = Number(e.y);
      const minR = (X.Ro + 4) * laid.u;
      for (const p of els) {
        if (kindOf(p) !== 'player') continue;
        const dd = Math.hypot(bx - Number(p.x), by - Number(p.y));
        if (dd < minR) {
          const a = dd > 1e-6 ? Math.atan2(by - Number(p.y), bx - Number(p.x)) : Math.PI / 4;
          bx = Number(p.x) + minR * Math.cos(a);
          by = Number(p.y) + minR * Math.sin(a);
        }
      }
      parts.push(ball(bx, by, X));
    } else if (k === 'cone') {
      parts.push(cone(Number(e.x), Number(e.y), X, e.color || 'orange'));
    } else if (k === 'disc') {
      parts.push(disc(Number(e.x), Number(e.y), X, e.color || 'orange'));
    } else if (k === 'pole') {
      parts.push(pole(Number(e.x), Number(e.y), X));
    } else if (k === 'mannequin') {
      parts.push(mannequin(Number(e.x), Number(e.y), X, e.team ? mapTeam(e.team) : null));
    } else if (k === 'hurdle') {
      parts.push(hurdle(Number(e.x), Number(e.y), X, Number(e.angle) || 0, e.color || 'yellow'));
    } else if (k === 'ladder') {
      parts.push(ladder(Number(e.x), Number(e.y), X, s, { lengthM: Number(e.lengthM) || 4.5, angle: Number(e.angle) || 0 }));
    } else if (k === 'gate') {
      const x1 = Number(e.x1 ?? e.from?.[0]);
      const y1 = Number(e.y1 ?? e.from?.[1]);
      const x2 = Number(e.x2 ?? e.to?.[0]);
      const y2 = Number(e.y2 ?? e.to?.[1]);
      parts.push(gate([x1, y1], [x2, y2], X, e.color || 'orange'));
    } else if (k === 'goal' || k === 'miniGoal') {
      const box = { x0: area.x, y0: area.y, L: area.lengthM, W: area.widthM };
      const g = localGoalGeometry(e, box);
      let gsvg = k === 'miniGoal'
        ? goalMini(g.x, g.y, g.f, X, s, { mouth: g.mouth, depth: g.depth })
        : goalFull(g.x, g.y, g.f, X, { mouth: g.mouth, depth: g.depth });
      if (g.outsideM) {
        const guide = `<line x1="${f(g.edge[0])}" y1="${f(g.edge[1])}" x2="${f(g.x)}" y2="${f(g.y)}" stroke="${INK}" stroke-width="1" stroke-dasharray="2 3" stroke-opacity="0.6" ${NS211}/>`;
        gsvg = gsvg.replace('>', ` data-outside="${g.outsideM}">` + guide, 1);
      }
      parts.push(gsvg);
    } else if (k === 'arrow') {
      const x1 = Number(e.x1 ?? e.from?.[0]);
      const y1 = Number(e.y1 ?? e.from?.[1]);
      const x2 = Number(e.x2 ?? e.to?.[0]);
      const y2 = Number(e.y2 ?? e.to?.[1]);
      const style = ARROW_STYLE_V211[e.style] || ARROW_STYLE_V211[String(e.style || '').toLowerCase()] || e.style || 'pass';
      const via = Array.isArray(e.via) ? e.via : null;
      const radAt = (x, y) => {
        const p = els.find((t) => (kindOf(t) === 'player' || kindOf(t) === 'coach') && Math.hypot(Number(t.x) - x, Number(t.y) - y) <= (X.Ro + 8) * laid.u + 0.4);
        if (!p) return 0;
        return (mapTeam(p.team) === 'gk' ? (X.t.fill + X.t.ring + 3) : (X.Ro + 2));
      };
      const drawn = drawArrow(style, [x1, y1], [x2, y2], X, s, {
        bend: Number(e.bend) || 0,
        via,
        tokFrom: radAt(x1, y1),
        tokTo: radAt(x2, y2),
      });
      parts.push(drawn.svg);
      if (e.order != null && e.order !== '') {
        const mid = [(x1 + x2) / 2, (y1 + y2) / 2];
        const nrmx = -Math.sin(drawn.tang);
        const nrmy = Math.cos(drawn.tang);
        const compact = !!context.compactOrders;
        const br = (X.t.badge + 2) * laid.u * (compact ? 0.55 : 1);
        const standOff = (compact ? 6 : 13) * laid.u;
        let bx0 = mid[0] + nrmx * standOff;
        let by0 = mid[1] + nrmy * standOff;
        const off = e.badgeOffsetM;
        if (Array.isArray(off) && off.length >= 2) {
          bx0 += Number(off[0]) || 0;
          by0 += Number(off[1]) || 0;
        }
        const ord = e.order;
        labelJobs.push({
          id: `badge-${ord}-${x1}-${y1}`, kind: 'badge', priority: 3,
          anchor: { x: mid[0], y: mid[1] },
          preferred: { x: bx0, y: by0 },
          w: br * 2, h: br * 2,
          text: String(ord),
          render: (x, y) => badge(x, y, ord, X, { compact }),
        });
      }
    } else if (k === 'zone' || k === 'area') {
      const x = Number(e.x);
      const y = Number(e.y);
      const w = Number(e.lengthM ?? e.length ?? e.w) || 0;
      const h = Number(e.widthM ?? e.width ?? e.h) || 0;
      const labelTxt = forLang211(pickLabel211(e.label, lang), lang);
      const ruleTxt = forLang211(pickLabel211(e.rule, lang), lang);
      const Pz = {
        u: laid.u,
        lang,
        players: els.filter((p) => kindOf(p) === 'player' || kindOf(p) === 'coach').map((p) => [Number(p.x), Number(p.y), 14]),
        balls: els.filter((p) => kindOf(p) === 'ball').map((p) => [Number(p.x), Number(p.y)]),
        segs: els.filter((p) => kindOf(p) === 'arrow').map((p) => ({ xy: [Number(p.x1 ?? p.from?.[0]), Number(p.y1 ?? p.from?.[1]), Number(p.x2 ?? p.to?.[0]), Number(p.y2 ?? p.to?.[1])] })),
        goalBoxes: [],
        zoneNotes,
      };
      const texts = [labelTxt, ruleTxt];
      let L = zoneLabelLayout211(texts, x, y, w, h, Pz);
      let letter = null;
      if (L.lines.length && !L.clean && Pz.zoneNotes) {
        letter = String.fromCharCode(65 + Pz.zoneNotes.length);
        Pz.zoneNotes.push({ letter, text: texts.filter(Boolean).join(': ') });
        L = zoneLabelLayout211([letter], x, y, w, h, Pz);
      }
      const r2 = (n) => (Math.round(Number(n) * 1000) / 1000);
      const fillOp = X.bw ? 0.06 : 0.12;
      const stroke = X.bw ? INK : WHITE;
      parts.push(`<g data-kind="zone"${letter ? ` data-zone-letter="${letter}"` : ''}><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${X.bw ? '#000' : WHITE}" fill-opacity="${fillOp}" stroke="${stroke}" stroke-width="2" stroke-dasharray="6 4" ${NS211}/></g>`);
      if (L.lines.length) {
        const box = L.box || [L.cx - 4 * laid.u, L.y0, L.cx + 4 * laid.u, L.y0 + L.fs * 1.2 * L.lines.length];
        const zW = Math.max((box[2] - box[0]) + 4 * laid.u, 8 * laid.u);
        const zH = Math.max((box[3] - box[1]), L.fs * 1.2 * L.lines.length);
        const zCx = L.cx;
        const zCy = (L.y0 ?? box[1]) + zH / 2;
        const linesSnap = L.lines.map((ln) => ({ ...ln }));
        const fsSnap = L.fs;
        const y0Snap = L.y0;
        const cxSnap = L.cx;
        const lo = e.labelOffsetM;
        labelJobs.push({
          id: `zone-${x}-${y}`, kind: 'zone', priority: 4,
          anchor: { x: x + w / 2, y: y + h / 2 },
          preferred: { x: zCx, y: zCy },
          postOffsetM: Array.isArray(lo) && lo.length >= 2 ? [Number(lo[0]) || 0, Number(lo[1]) || 0] : null,
          w: zW, h: zH,
          render: (nx, ny) => {
            const dx = nx - zCx, dy = ny - zCy;
            const t = linesSnap.map((ln, i) => `<text x="${r2(cxSnap + dx)}" y="${r2(y0Snap + dy + (i + 0.8) * fsSnap * 1.2)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${r2(fsSnap)}" font-weight="${ln.bold ? 700 : 400}" fill="${INK}" stroke="#FFFFFF" stroke-width="${r2(3 * laid.u)}" stroke-linejoin="round" paint-order="stroke" data-zone-label="1" data-fs="${r2(fsSnap / laid.u)}"${/[֐-׿]/.test(ln.s) ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${esc211(ln.s)}</text>`).join('');
            const plate = `<rect x="${r2(nx - zW / 2)}" y="${r2(ny - zH / 2)}" width="${r2(zW)}" height="${r2(zH)}" rx="${r2(2 * laid.u)}" fill="#FFFFFF" fill-opacity="0.85" data-label-plate="1"/>`;
            return `<g data-zone-label="1">${plate}${t}</g>`;
          },
        });
      }
        } else if (k === 'line') {
      const x1 = Number(e.x1 ?? e.from?.[0]);
      const y1 = Number(e.y1 ?? e.from?.[1]);
      const x2 = Number(e.x2 ?? e.to?.[0]);
      const y2 = Number(e.y2 ?? e.to?.[1]);
      if ([x1, y1, x2, y2].every(Number.isFinite)) {
        const dash = (e.dashed || e.style === 'dashed') ? ' stroke-dasharray="6 4"' : '';
        const lab = forLang211(pickLabel211(e.label, lang), lang);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        parts.push(`<g data-kind="line"><line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" fill="none" stroke="${colors.line}" stroke-width="1.5"${dash} ${NS211}/></g>`);
        if (lab) {
          const lw = estimateTextWidthM211(lab, 11, laid.u) + 4 * laid.u;
          const lh = 14 * laid.u;
          labelJobs.push({
            id: `line-${x1}-${y1}`, kind: 'line', priority: 4,
            anchor: { x: mx, y: my },
            preferred: { x: mx, y: my - 0.8 },
            w: lw, h: lh,
            text: lab,
            render: (x, y) => `<text x="${f(x)}" y="${f(y)}" text-anchor="middle"${/[֐-׿]/.test(lab) ? ' direction="rtl" unicode-bidi="plaintext"' : ''} font-size="${f(11 * laid.u)}" fill="${INK}">${esc211(lab)}</text>`,
          });
        }
      }
    }
  }

  let vx0 = viewM.x, vy0 = viewM.y, vx1 = viewM.x + viewM.w, vy1 = viewM.y + viewM.h;
  for (const job of labelJobs) {
    const b = boxFromCenter211(job.preferred.x, job.preferred.y, job.w, job.h, job.rotate || 0);
    vx0 = Math.min(vx0, b.x - padM);
    vy0 = Math.min(vy0, b.y - padM);
    vx1 = Math.max(vx1, b.x + b.w + padM);
    vy1 = Math.max(vy1, b.y + b.h + padM);
  }
  // CSS caps .diagram > svg at X.t.maxH (560px mobile). Growing past that shrinks the
  // whole SVG (max-height + preserved aspect) and drops centre-to-centre below 36 px.
  const maxHpx = Number(X.t?.maxH) || 560;
  const maxVh = maxHpx / s;
  const growTop0 = Math.max(0, viewM.y - vy0);
  const growBot0 = Math.max(0, vy1 - (viewM.y + viewM.h));
  const maxGrow = Math.max(0, maxVh - viewM.h);
  if (growTop0 + growBot0 > maxGrow + 1e-9) {
    const takeTop = Math.min(growTop0, maxGrow * (growTop0 / ((growTop0 + growBot0) || 1)));
    const takeBot = Math.min(growBot0, maxGrow - takeTop);
    vy0 = viewM.y - takeTop;
    vy1 = viewM.y + viewM.h + takeBot;
  }
  const viewPlace = { x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0 };
  const placedLabels = placeLabels211(labelJobs, { obstacles, view: viewPlace, padM, labelPadM: padM });
  // v2.16: keep labels inside the width of the frame so scale (and 36px tokens) stay put.
  const insetX = padM;
  for (const job of placedLabels) {
    if (!job.box) continue;
    let dx = 0;
    if (job.box.x < laid.vx + insetX) dx = laid.vx + insetX - job.box.x;
    if (job.box.x + job.box.w + dx > laid.vx + laid.vw - insetX) {
      dx = laid.vx + laid.vw - insetX - (job.box.x + job.box.w);
    }
    if (Math.abs(dx) > 1e-6) {
      job.x = Number(job.x) + dx;
      job.box.x += dx;
    }
  }
  // Overlay labelOffsetM: applied after auto-placement so v2.17 layouts stay put.
  for (const job of placedLabels) {
    const off = job.postOffsetM;
    if (!Array.isArray(off) || off.length < 2) continue;
    const ox = Number(off[0]) || 0;
    const oy = Number(off[1]) || 0;
    if (!ox && !oy) continue;
    job.x = Number(job.x) + ox;
    job.y = Number(job.y) + oy;
    if (job.box) { job.box.x += ox; job.box.y += oy; }
  }
  const dimBits = [];
  for (const job of placedLabels) {
    const lead = (job.leader && job.box) ? leaderLine211(job.anchor.x, job.anchor.y, job.box) : '';
    const body = typeof job.render === 'function' ? job.render(job.x, job.y) : '';
    if (job.kind === 'dim') dimBits.push(lead + body);
    else { if (lead) parts.push(lead); parts.push(body); }
  }
  if (dimBits.length) {
    parts.push(`<g data-kind="dimensions" font-family="Arial, Helvetica, sans-serif" font-size="${f(dimFsPx)}" fill="${INK}" ${halo}>${dimBits.join('')}</g>`);
  }
  parts.push('</svg>');

  // Grow the viewBox vertically only (s = widthPx / vw stays put, so tokens stay 28 px),
  // but never past the CSS max-height.
  let by0 = laid.vy, by1 = laid.vy + laid.vh;
  for (const job of placedLabels) {
    if (!job.box) continue;
    by0 = Math.min(by0, job.box.y - padM);
    by1 = Math.max(by1, job.box.y + job.box.h + padM);
  }
  const growTop = Math.max(0, laid.vy - by0);
  const growBot = Math.max(0, by1 - (laid.vy + laid.vh));
  const maxGrowVb = Math.max(0, maxVh - laid.vh);
  if (growTop + growBot > maxGrowVb + 1e-9) {
    const takeTop = Math.min(growTop, maxGrowVb * (growTop / ((growTop + growBot) || 1)));
    const takeBot = Math.min(growBot, maxGrowVb - takeTop);
    by0 = laid.vy - takeTop;
    by1 = laid.vy + laid.vh + takeBot;
  }
  if (by0 < laid.vy - 1e-6 || by1 > laid.vy + laid.vh + 1e-6) {
    parts[0] = parts[0].replace(/viewBox="[^"]+"/, `viewBox="${f(laid.vx)} ${f(by0)} ${f(laid.vw)} ${f(by1 - by0)}"`);
  }

  return { svg: parts.join(''), layout: laid, surface, area, nRepeat, labelText, X, zoneNotes, elements: els };

}

export function legendKeysV211(norm, { hasFacing = false, hasRepeat = false } = {}) {
  const keys = [];
  const seen = new Set();
  const add = (k) => { if (k && !seen.has(k)) { seen.add(k); keys.push(k); } };
  for (const e of norm.elements || []) {
    const k = kindOf(e);
    if (k === 'player') add(`team-${e.team === 'N' || e.team === 'neutral' ? 'N' : e.team === 'B' || e.team === 'defense' ? 'B' : e.team === 'GK' || e.team === 'gk' ? 'GK' : 'A'}`);
    else if (k === 'coach') add('coach');
    else if (k === 'arrow') add(e.style || 'pass');
    else if (['cone', 'disc', 'pole', 'mannequin', 'hurdle', 'ladder', 'gate', 'ball', 'goal', 'miniGoal'].includes(k)) add(k);
  }
  if (hasFacing) add('facing');
  if (hasRepeat) add('repeat');
  add('drillArea');
  return keys;
}
