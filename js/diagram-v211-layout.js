/**
 * v2.11 layout: surface/area inference, zoom, token spacing (S_min), identical-pitch collapse.
 */
import { DIAGRAM_TIERS, PITCH_L, PITCH_W, resolveTier, Ctx } from './diagram-v211-draw.js';

export const SPREAD_MAX_M = 1.5;
export const ZOOM_MARGIN_MIN_M = 2.5;
/** FIFA-style floor for a full 11-a-side pitch (either orientation). By area, not by id. */
export const FULL_PITCH_LONG_MIN_M = 90;
export const FULL_PITCH_SHORT_MIN_M = 50;
/** Landscape fullscreen used by tap-to-enlarge and lint:token-spacing for full pitches. */
export const FULLSCREEN_WIDTH_PX = 740;
export const FULLSCREEN_HEIGHT_PX = 360;

export function declaredPitchSizeM211(spec = {}, area = null) {
  const c = spec?.canvas || {};
  const a = area || spec?.area || {};
  const L = Number(c.lengthM ?? a.lengthM ?? a.length);
  const W = Number(c.widthM ?? a.widthM ?? a.width);
  return { lengthM: L, widthM: W };
}

export function isFullPitchArea211(spec = {}, area = null) {
  const stations = Number(spec?.canvas?.stationCount || spec?.stationCount || 0);
  const stationSize = spec?.canvas?.stationSizeM || spec?.stationSizeM;
  // A multi-station sheet (e.g. 60×91 for two 60×64 pitches) is not a full 11-a-side pitch.
  const size = (stations >= 2 && stationSize)
    ? { lengthM: Number(stationSize.lengthM), widthM: Number(stationSize.widthM) }
    : declaredPitchSizeM211(spec, area);
  const surface = String(spec?.pitch?.surface || spec?.surface || '').toLowerCase();
  if (surface === 'full' && stations < 2) return true;
  const { lengthM, widthM } = size;
  if (!Number.isFinite(lengthM) || !Number.isFinite(widthM) || lengthM <= 0 || widthM <= 0) return false;
  return Math.max(lengthM, widthM) >= FULL_PITCH_LONG_MIN_M && Math.min(lengthM, widthM) >= FULL_PITCH_SHORT_MIN_M;
}

/** Landscape ~740×360, with the long canvas axis on the long screen axis (tall pitches layout at 360×740 and rotate in the dialog). */
export function fullscreenLayoutBox211(spec = {}, area = null, { widthPx = FULLSCREEN_WIDTH_PX, heightPx = FULLSCREEN_HEIGHT_PX } = {}) {
  const longPx = Math.max(Number(widthPx) || FULLSCREEN_WIDTH_PX, Number(heightPx) || FULLSCREEN_HEIGHT_PX);
  const shortPx = Math.min(Number(widthPx) || FULLSCREEN_WIDTH_PX, Number(heightPx) || FULLSCREEN_HEIGHT_PX);
  const { lengthM, widthM } = declaredPitchSizeM211(spec, area);
  const tall = Number(widthM) > Number(lengthM);
  if (tall) return { widthPx: shortPx, maxHPx: longPx, rotate: true };
  return { widthPx: longPx, maxHPx: shortPx, rotate: false };
}

export function teamOf(e) {
  const t = String(e.team || e.rawTeam || '').toLowerCase();
  if (t === 'gk' || e.role === 'GK') return 'gk';
  if (t === 'a' || t === 'attack') return 'attack';
  if (t === 'b' || t === 'defense' || t === 'defence') return 'defense';
  if (t === 'n' || t === 'neutral') return 'neutral';
  if (t === 'staff' || t === 'coach' || e.type === 'coach' || e.kind === 'coach') return 'staff';
  return t || '';
}

export function kindOf(e) {
  return e.kind || e.type || '';
}

export function stationSignature(elements, box) {
  const counts = {};
  const bump = (k) => { counts[k] = (counts[k] || 0) + 1; };
  for (const e of elements) {
    const k = kindOf(e);
    if (k === 'arrow') bump(`arrow:${e.style || 'pass'}`);
    else if (k === 'player' || k === 'coach') bump(`${k}:${teamOf(e)}`);
    else bump(k);
  }
  const size = `${Math.round(Number(box.lengthM) * 100) / 100}x${Math.round(Number(box.widthM) * 100) / 100}`;
  const body = Object.keys(counts).sort().map((k) => `${k}:${counts[k]}`).join(',');
  return `${size}|${body}`;
}

export function elementsInBox(elements, box, allBoxes) {
  return (elements || []).filter((e) => {
    const st = e.station;
    if (st != null) return Number(st) === Number(box.station);
    const x = Number(e.x ?? e.x1 ?? (Array.isArray(e.from) ? e.from[0] : NaN));
    const y = Number(e.y ?? e.y1 ?? (Array.isArray(e.from) ? e.from[1] : NaN));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const hit = (allBoxes || [box]).find((b) => x >= b.x - 0.01 && x <= b.x + b.lengthM + 0.01 && y >= b.y - 0.01 && y <= b.y + b.widthM + 0.01);
    return hit && Number(hit.station) === Number(box.station);
  });
}

export function identicalPitchesLabelV211(n, tokensPerPitch, lang = 'he') {
  const count = Math.max(0, Number(n) || 0);
  const k = Math.max(0, Number(tokensPerPitch) || 0);
  return lang === 'en'
    ? `×${count} pitches · ${k} per pitch`
    : `×${count} מגרשים · ${k} בכל מגרש`;
}

export function identicalPitchesAriaV211(n, tokensPerPitch, lang = 'he') {
  const count = Math.max(0, Number(n) || 0);
  const k = Math.max(0, Number(tokensPerPitch) || 0);
  return lang === 'en'
    ? `The drill repeats ${count} times: ${count} identical pitches, ${k} players per pitch`
    : `התרגיל חוזר ${count} פעמים: ${count} מגרשים זהים, ${k} שחקנים בכל מגרש`;
}

export function tokensPerPitch(elements) {
  return (elements || []).filter((e) => {
    const k = kindOf(e);
    return k === 'player' || k === 'coach';
  }).length;
}

function shiftEl(e, dx, dy) {
  if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) { e.x = Number(e.x) + dx; e.y = Number(e.y) + dy; }
  if (Number.isFinite(Number(e.x1)) && Number.isFinite(Number(e.y1))) { e.x1 = Number(e.x1) + dx; e.y1 = Number(e.y1) + dy; }
  if (Number.isFinite(Number(e.x2)) && Number.isFinite(Number(e.y2))) { e.x2 = Number(e.x2) + dx; e.y2 = Number(e.y2) + dy; }
  if (Array.isArray(e.from) && e.from.length >= 2) e.from = [Number(e.from[0]) + dx, Number(e.from[1]) + dy];
  if (Array.isArray(e.to) && e.to.length >= 2) e.to = [Number(e.to[0]) + dx, Number(e.to[1]) + dy];
}

/**
 * Count-based identity (spec §10א): station size + element counts by (kind, team)
 * and arrow counts by style. Positions are ignored (library stations jitter).
 */
export function groupIdenticalStationsBySignature(spec, boxes) {
  const groups = new Map();
  const order = [];
  for (const b of boxes) {
    const els = elementsInBox(spec.elements || [], b, boxes);
    const sig = stationSignature(els, b);
    if (!groups.has(sig)) { groups.set(sig, []); order.push(sig); }
    groups.get(sig).push(b);
  }
  return order.map((s) => groups.get(s));
}

export function collapseBySignature(spec, boxes) {
  if (!spec || boxes.length < 2) return spec;
  const groups = groupIdenticalStationsBySignature(spec, boxes);
  if (!groups.some((g) => g.length >= 2) && !spec.repeat?.count) return spec;
  const out = JSON.parse(JSON.stringify(spec));
  const live = boxes;
  const drop = new Set();
  const keepers = [];
  const repeats = {};
  for (const g of groups) {
    const ordered = g.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const keeper = ordered[0];
    if (ordered.length >= 2) {
      keeper.repeat = ordered.length;
      repeats[keeper.station] = ordered.length;
    }
    keepers.push(keeper);
    for (const d of ordered.slice(1)) drop.add(d.station);
  }
  out.elements = (out.elements || []).filter((e) => {
    const box = live.find((b) => Number(b.station) === Number(e.station))
      || live.find((b) => {
        const x = Number(e.x ?? e.x1 ?? (Array.isArray(e.from) ? e.from[0] : NaN));
        const y = Number(e.y ?? e.y1 ?? (Array.isArray(e.from) ? e.from[1] : NaN));
        return Number.isFinite(x) && x >= b.x - 0.01 && x <= b.x + b.lengthM + 0.01 && y >= b.y - 0.01 && y <= b.y + b.widthM + 0.01;
      });
    return !(box && drop.has(Number(box.station)));
  });
  // Each remaining representative gets its own row (spec §10א), also on desktop.
  const gap = Number(out.canvas?.gapM ?? out.gapM ?? 4) || 4;
  const map = new Map();
  const newBoxes = [];
  const newOrigins = [];
  let y = 0;
  let maxL = 0;
  for (const b of keepers) {
    map.set(b.station, { dx: 0 - b.x, dy: y - b.y });
    const packed = { station: b.station, x: 0, y, lengthM: b.lengthM, widthM: b.widthM };
    if (b.repeat >= 2) packed.repeat = b.repeat;
    newBoxes.push(packed);
    newOrigins.push({ station: b.station, x: 0, y });
    maxL = Math.max(maxL, b.lengthM);
    y += b.widthM + gap;
  }
  const height = y - gap;
  for (const e of out.elements) {
    const box = live.find((b) => Number(b.station) === Number(e.station))
      || live.find((b) => keepers.some((k) => k.station === b.station) && Number(e.x) >= b.x - 0.01);
    const m = box ? map.get(Number(box.station)) : map.get(keepers[0]?.station);
    if (m) shiftEl(e, m.dx, m.dy);
  }
  out.canvas = { ...(out.canvas || {}), lengthM: maxL, widthM: height, stationCount: newBoxes.length, gapM: gap, stationOrigins: newOrigins, stationBoxes: newBoxes };
  out.stationBoxes = newBoxes;
  out.stationOrigins = newOrigins;
  out.stationCount = newBoxes.length;
  out._collapsedIdentical = true;
  out._pitchRepeats = repeats;
  return out;
}

export function youthAge(ctx = {}) {
  const a = String(ctx.age || ctx.ageGroup || ctx.category || ctx.ageBand || '').toLowerCase();
  const m = a.match(/u(\d+)/);
  if (m) return Number(m[1]);
  const n = Number(ctx.ageYears ?? ctx.age);
  if (Number.isFinite(n) && n >= 9 && n <= 19) return n;
  return null;
}

/** Spec §8.2 / §15 Q4: U9–U12 Train (rondo, 1v1–4v4, stations) never uses half. */
export function isYouthTrainPhase(ctx = {}, spec = {}) {
  const role = String(ctx.phaseRole || ctx.role || spec.phaseRole || '').toLowerCase().trim();
  if (!role) return false;
  if (role === 'train' || role === 'practice' || role === 'rondo' || role === 'activation') return true;
  if (role.startsWith('train') || role.startsWith('practice') || role.startsWith('rondo')) return true;
  return false;
}

/** Spec §8.2 / §15 Q4: half is allowed for U9–U12 only in PTP Play or isPhaseOfPlay (and never in Train). */
export function allowsYouthHalf(spec = {}, ctx = {}) {
  if (isYouthTrainPhase(ctx, spec)) return false;
  if (ctx.isPhaseOfPlay || ctx.phaseOfPlay || spec.isPhaseOfPlay) return true;
  const role = String(ctx.phaseRole || ctx.role || spec.phaseRole || '').toLowerCase().trim();
  if (role === 'play' || role === 'play-1' || role === 'play-2' || role === 'play1' || role === 'play2') return true;
  if (role.startsWith('play-') || role.startsWith('play_')) return true;
  return false;
}

export function resolveSurface(spec, area, ctx = {}) {
  const explicit = spec.pitch?.surface || spec.canvas?.pitch?.surface;
  if (explicit) return explicit;
  const areaM = (area?.lengthM || 0) * (area?.widthM || 0);
  const age = youthAge(ctx);
  const isPop = !!(ctx.isPhaseOfPlay || ctx.phaseOfPlay || spec.isPhaseOfPlay);
  const hasFullGoal = (spec.elements || []).some((e) => (e.kind || e.type) === 'goal');
  // No pitch and no age/phase context: keep the existing canvas in local coords (training).
  const hasPitch = !!(spec.pitch && (spec.pitch.surface || spec.pitch.lengthM || spec.pitch.theme));
  if (!hasPitch && age == null && !isPop && !ctx.isFull11v11 && !ctx.phaseRole) return 'training';
  if (age != null && age <= 12) {
    // U9–U12: no full (implicit). half only for Play / isPhaseOfPlay; Train → zoom (or training if large).
    if (allowsYouthHalf(spec, ctx)) return 'half';
    if (areaM > 1500) return 'training';
    return 'zoom';
  }
  if (ctx.isFull11v11 && (age == null || age >= 13) && (ctx.outfield || 0) >= 20 && (ctx.gk || 0) >= 2) return 'full';
  if (isPop || (areaM >= 1250 && hasPitch)) return 'half';
  if (hasFullGoal && hasPitch) return 'zoom';
  return 'training';
}

export function resolveArea(spec, boxes) {
  if (spec.area && Number.isFinite(Number(spec.area.lengthM))) {
    return { x: Number(spec.area.x) || 0, y: Number(spec.area.y) || 0, lengthM: Number(spec.area.lengthM), widthM: Number(spec.area.widthM) };
  }
  if (boxes && boxes.length) {
    const x0 = Math.min(...boxes.map((b) => b.x));
    const y0 = Math.min(...boxes.map((b) => b.y));
    const x1 = Math.max(...boxes.map((b) => b.x + b.lengthM));
    const y1 = Math.max(...boxes.map((b) => b.y + b.widthM));
    return { x: x0, y: y0, lengthM: x1 - x0, widthM: y1 - y0, local: true };
  }
  const c = spec.canvas || {};
  return { x: 0, y: 0, lengthM: Number(c.lengthM) || 30, widthM: Number(c.widthM) || 20, local: true };
}

export function placeAreaOnPitch(area, spec, ctx = {}) {
  if (spec.area && !area.local) return area;
  const L = area.lengthM;
  const W = area.widthM;
  const hasFullGoal = (spec.elements || []).some((e) => (e.kind || e.type) === 'goal');
  const placement = ctx.pitchPlacement || spec.pitchPlacement || 'auto';
  const moment = String(ctx.moment || spec.moment || '').toLowerCase();
  let x = (PITCH_L - L) / 2;
  let y = (PITCH_W - W) / 2;
  if (placement === 'auto') {
    if (hasFullGoal || /finish|penalty|goal|רחבה|סיום/.test(moment)) {
      x = 0;
      y = Math.max(0, (PITCH_W - W) / 2);
    } else if (/build|בני/.test(moment)) {
      x = 0;
      y = Math.max(0, (PITCH_W - W) / 2);
    } else if (placement === 'wide' || /wide|כנף/.test(moment)) {
      x = Math.max(0, (PITCH_L - L) / 2);
      y = 0;
    } else {
      // centre, around the centre circle (mock)
      x = Math.max(0, Math.min(PITCH_L - L, (PITCH_L - L) / 2));
      y = Math.max(0, Math.min(PITCH_W - W, (PITCH_W - L > 0 ? (PITCH_W - W) / 2 : 0)));
    }
  }
  return { x, y, lengthM: L, widthM: W, originX: area.x, originY: area.y };
}

export function tokenPlayers(elements) {
  return (elements || []).filter((e) => {
    const k = kindOf(e);
    return (k === 'player' || k === 'coach') && Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y));
  });
}

export function minCentreDistanceM(players, sameStationOnly = true) {
  let min = Infinity;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      if (sameStationOnly && players[i].station != null && players[j].station != null
        && Number(players[i].station) !== Number(players[j].station)) continue;
      const d = Math.hypot(Number(players[i].x) - Number(players[j].x), Number(players[i].y) - Number(players[j].y));
      if (d < min) min = d;
    }
  }
  return min;
}

/**
 * Push overlapping tokens apart, up to SPREAD_MAX_M from the original position, staying inside the area.
 * Returns { elements, nudged, failedPairs } where failedPairs need more than 1.5 m.
 */
export function relaxTokens(elements, { sminPx, s, area, maxM = SPREAD_MAX_M, tier = 'mobile' } = {}) {
  const out = elements.map((e) => ({ ...e }));
  const players = tokenPlayers(out);
  const origin = new Map(players.map((p, i) => [p, { x: Number(p.x), y: Number(p.y), i }]));
  const idxs = out.map((e, i) => ((kindOf(e) === 'player' || kindOf(e) === 'coach') && Number.isFinite(Number(e.x)) ? i : -1)).filter((i) => i >= 0);
  const orig = idxs.map((i) => ({ x: Number(out[i].x), y: Number(out[i].y), fixed: !!out[i].fixed || (teamOf(out[i]) === 'gk' /* not automatically fixed */) }));
  for (const i of idxs) {
    if (out[i].fixed) orig[idxs.indexOf(i)].fixed = true;
  }
  const dMinM = sminPx / s;
  const T = DIAGRAM_TIERS[tier] || DIAGRAM_TIERS.mobile;
  const tokHalf = ((T.fill + T.ring) + 1.0) / s;
  const box = 2 * tokHalf; // AABB centre-to-centre on one axis
  const [coneW, coneH] = T.cone;
  const coneHalfW = (coneW * 0.46 + 1.5) / s;
  const coneUp = (coneH * 0.55 + 1.5) / s;
  const coneDown = (coneH * 0.49 + 1.5) / s;
  const coneIdxs = out.map((e, i) => (kindOf(e) === 'cone' && Number.isFinite(Number(e.x)) ? i : -1)).filter((i) => i >= 0);
  let nudged = 0;
  const failed = [];
  const minPlayerDist = (ia, skipIb) => {
    const pa = out[ia];
    let best = Infinity;
    for (const ib of idxs) {
      if (ib === ia || ib === skipIb) continue;
      const pb = out[ib];
      if (pa.station != null && pb.station != null && Number(pa.station) !== Number(pb.station)) continue;
      const d = Math.hypot(Number(pa.x) - Number(pb.x), Number(pa.y) - Number(pb.y));
      if (d < best) best = d;
    }
    return best;
  };
  const applyNudge = (idx, origI, nx0, ny0) => {
    if (out[idx].fixed) return 0;
    const ox = orig[origI].x;
    const oy = orig[origI].y;
    let nx = nx0, ny = ny0;
    if (area) {
      nx = Math.min(area.x + area.lengthM, Math.max(area.x, nx));
      ny = Math.min(area.y + area.widthM, Math.max(area.y, ny));
    }
    const cap = Math.hypot(nx - ox, ny - oy);
    if (cap > maxM) {
      const k = maxM / cap;
      nx = ox + (nx - ox) * k;
      ny = oy + (ny - oy) * k;
    }
    const dist = Math.hypot(nx - Number(out[idx].x), ny - Number(out[idx].y));
    if (dist <= 1e-6) return 0;
    const px0 = Number(out[idx].x);
    const py0 = Number(out[idx].y);
    out[idx].x = nx;
    out[idx].y = ny;
    const rad = 1.5;
    for (const e of out) {
      if (kindOf(e) !== 'arrow') continue;
      const x1 = Number(e.x1 ?? e.from?.[0]);
      const y1 = Number(e.y1 ?? e.from?.[1]);
      const x2 = Number(e.x2 ?? e.to?.[0]);
      const y2 = Number(e.y2 ?? e.to?.[1]);
      if (Math.hypot(x1 - px0, y1 - py0) <= rad) {
        if (e.x1 != null) { e.x1 = nx; e.y1 = ny; } else if (e.from) e.from = [nx, ny];
      }
      if (Math.hypot(x2 - px0, y2 - py0) <= rad) {
        if (e.x2 != null) { e.x2 = nx; e.y2 = ny; } else if (e.to) e.to = [nx, ny];
      }
    }
    return dist;
  };
  for (let iter = 0; iter < 40; iter++) {
    let moved = false;
    for (let a = 0; a < idxs.length; a++) {
      for (let b = a + 1; b < idxs.length; b++) {
        const ia = idxs[a];
        const ib = idxs[b];
        const pa = out[ia];
        const pb = out[ib];
        if (pa.station != null && pb.station != null && Number(pa.station) !== Number(pb.station)) continue;
        let dx = Number(pb.x) - Number(pa.x);
        let dy = Number(pb.y) - Number(pa.y);
        let d = Math.hypot(dx, dy);
        const aabbHit = Math.abs(dx) < box && Math.abs(dy) < box;
        // S_min always. AABB (diagonal boxes) only if the extra spread fits in the 1.5 m cap
        // so we do not create new leftover 11v11 pairs.
        if (d < 1e-6) {
          const ang = (a * 2.39996);
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1e-6;
        }
        const ux = dx / d;
        const uy = dy / d;
        let targetD = dMinM;
        if (aabbHit && d + 1e-9 >= dMinM) {
          const targetAabb = box / Math.max(Math.abs(ux), Math.abs(uy), 1e-6);
          const remA = maxM - Math.hypot(Number(pa.x) - orig[a].x, Number(pa.y) - orig[a].y);
          const remB = maxM - Math.hypot(Number(pb.x) - orig[b].x, Number(pb.y) - orig[b].y);
          const need = (targetAabb - d) / 2;
          if (need > 1e-9 && need <= remA + 1e-9 && need <= remB + 1e-9) targetD = targetAabb;
          else continue;
        } else if (d + 1e-9 >= dMinM) {
          continue;
        }
        const need = (targetD - d) / 2;
        if (need <= 1e-9) continue;
        const da = applyNudge(ia, a, Number(pa.x) - need * ux, Number(pa.y) - need * uy);
        const db = applyNudge(ib, b, Number(pb.x) + need * ux, Number(pb.y) + need * uy);
        if (da || db) { moved = true; nudged++; }
      }
    }
    for (const ia of idxs) {
      const pa = out[ia];
      const origI = idxs.indexOf(ia);
      for (const ic of coneIdxs) {
        const pc = out[ic];
        if (pa.station != null && pc.station != null && Number(pa.station) !== Number(pc.station)) continue;
        const px0 = Number(pa.x) - tokHalf, px1 = Number(pa.x) + tokHalf;
        const py0 = Number(pa.y) - tokHalf, py1 = Number(pa.y) + tokHalf;
        const cx0 = Number(pc.x) - coneHalfW, cx1 = Number(pc.x) + coneHalfW;
        const cy0 = Number(pc.y) - coneUp, cy1 = Number(pc.y) + coneDown;
        const ox = Math.min(px1, cx1) - Math.max(px0, cx0);
        const oy = Math.min(py1, cy1) - Math.max(py0, cy0);
        if (ox <= 0 || oy <= 0) continue;
        const gap = 1 / s;
        let nx = Number(pa.x), ny = Number(pa.y);
        if (ox < oy) {
          const dir = ((px0 + px1) / 2 < (cx0 + cx1) / 2) ? -1 : 1;
          nx += dir * (ox + gap);
        } else {
          const dir = ((py0 + py1) / 2 < (cy0 + cy1) / 2) ? -1 : 1;
          ny += dir * (oy + gap);
        }
        // Probe move: reject if this would drop another player below S_min or exceed the cap.
        const save = { x: Number(pa.x), y: Number(pa.y) };
        const beforeMin = minPlayerDist(ia, -1);
        if (!applyNudge(ia, origI, nx, ny)) continue;
        const afterMin = minPlayerDist(ia, -1);
        if (afterMin + 1e-9 < dMinM && afterMin + 1e-9 < beforeMin) {
          out[ia].x = save.x;
          out[ia].y = save.y;
          continue;
        }
        moved = true;
        nudged++;
      }
    }
    if (!moved) break;
  }
  for (let a = 0; a < idxs.length; a++) {
    for (let b = a + 1; b < idxs.length; b++) {
      const pa = out[idxs[a]];
      const pb = out[idxs[b]];
      if (pa.station != null && pb.station != null && Number(pa.station) !== Number(pb.station)) continue;
      const d = Math.hypot(Number(pa.x) - Number(pb.x), Number(pa.y) - Number(pb.y));
      if (d * s < sminPx - 0.05) {
        failed.push({ a: idxs[a], b: idxs[b], dM: d, dPx: d * s, minPx: sminPx });
      }
    }
  }
  for (const i of idxs) {
    const o = orig[idxs.indexOf(i)];
    if (Math.hypot(Number(out[i].x) - o.x, Number(out[i].y) - o.y) > 1e-4) out[i]._nudged = 1;
  }
  return { elements: out, nudged: out.filter((e) => e._nudged).length, failedPairs: failed };
}

export function zoomMargins(tier) {
  // Spec minimum around the area is 2.5 m; keep desktop a touch larger.
  if (tier === 'mobile') return { x: 2.5, y: 2.5, topForLabel: 4.5 };
  return { x: 3, y: 3, topForLabel: 5 };
}

/**
 * Compute the view crop, scale s (px per metre), and relaxed elements.
 * Never shrinks tokens. If a pair still needs >1.5 m of spread, failedPairs is non-empty.
 */
export function layoutDiagram(spec, { tier = 'mobile', widthPx = 360, hasRepeatLabel = false, area, surface = 'zoom', maxHPx, minHPx } = {}) {
  const T = DIAGRAM_TIERS[tier] || DIAGRAM_TIERS.mobile;
  const smin = T.smin;
  const wPx = widthPx || T.widthDefault;
  const players0 = tokenPlayers(spec.elements || []);
  const dMin = minCentreDistanceM(players0);
  const margins = zoomMargins(tier);
  const topExtra = hasRepeatLabel ? Math.max(margins.y, 46 * 0 /* filled after s known */) : margins.y;

  const seed0 = area || resolveArea(spec);
  let sx0 = seed0.x, sy0 = seed0.y, sx1 = seed0.x + seed0.lengthM, sy1 = seed0.y + seed0.widthM;
  for (const e of spec.elements || []) {
    const kind = e.kind || e.type || '';
    const xs = [], ys = [];
    for (const k of ['x', 'x1', 'x2']) if (Number.isFinite(Number(e[k]))) xs.push(Number(e[k]));
    for (const k of ['y', 'y1', 'y2']) if (Number.isFinite(Number(e[k]))) ys.push(Number(e[k]));
    if (Array.isArray(e.from) && e.from.length >= 2) { xs.push(Number(e.from[0])); ys.push(Number(e.from[1])); }
    if (Array.isArray(e.to) && e.to.length >= 2) { xs.push(Number(e.to[0])); ys.push(Number(e.to[1])); }
    if ((kind === 'goal' || kind === 'miniGoal') && Number(e.outsideM) > 0) {
      const out = Number(e.outsideM) || 0;
      const depth = Number(e.depthM) || (kind === 'miniGoal' ? 1 : 2);
      const pad = out + depth + 0.2;
      if (Number.isFinite(Number(e.x))) { xs.push(Number(e.x) - pad, Number(e.x) + pad); ys.push(Number(e.y) - pad, Number(e.y) + pad); }
    }
    if (xs.length && ys.length) {
      sx0 = Math.min(sx0, ...xs); sy0 = Math.min(sy0, ...ys);
      sx1 = Math.max(sx1, ...xs); sy1 = Math.max(sy1, ...ys);
    }
  }
  const canvas0 = area || resolveArea(spec);
  // If the action (players/balls/arrows/equipment) sits in a small corner of a large canvas,
  // crop to the action + margins; far full goals become a direction arrow, not part of the crop.
  // Goals on the area (including mini-goals) stay in the crop (spec §8.3).
  // A far unused full-size goal is still included only when it sits in the seed from the first pass;
  // action-crop below does not drop associated goals.
  const actionKinds = new Set(['player', 'coach', 'ball', 'arrow', 'cone', 'disc', 'pole', 'mannequin', 'hurdle', 'ladder', 'gate', 'zone', 'miniGoal', 'goal']);
  let ax0 = Infinity, ay0 = Infinity, ax1 = -Infinity, ay1 = -Infinity;
  for (const e of spec.elements || []) {
    const kind = e.kind || e.type || '';
    if (!actionKinds.has(kind)) continue;
    const xs = [], ys = [];
    for (const k of ['x', 'x1', 'x2']) if (Number.isFinite(Number(e[k]))) xs.push(Number(e[k]));
    for (const k of ['y', 'y1', 'y2']) if (Number.isFinite(Number(e[k]))) ys.push(Number(e[k]));
    if (Array.isArray(e.from) && e.from.length >= 2) { xs.push(Number(e.from[0])); ys.push(Number(e.from[1])); }
    if (Array.isArray(e.to) && e.to.length >= 2) { xs.push(Number(e.to[0])); ys.push(Number(e.to[1])); }
    if (xs.length && ys.length) {
      ax0 = Math.min(ax0, ...xs); ay0 = Math.min(ay0, ...ys);
      ax1 = Math.max(ax1, ...xs); ay1 = Math.max(ay1, ...ys);
    }
  }
  if (Number.isFinite(ax0)) {
    const actionW = Math.max(0.5, ax1 - ax0), actionH = Math.max(0.5, ay1 - ay0);
    const canvasA = Math.max(1, canvas0.lengthM * canvas0.widthM);
    if (actionW * actionH < 0.45 * canvasA && (canvas0.lengthM >= 30 || canvas0.widthM >= 30)) {
      sx0 = ax0; sy0 = ay0; sx1 = ax1; sy1 = ay1;
    }
  }
  const seed = { x: sx0, y: sy0, lengthM: sx1 - sx0, widthM: sy1 - sy0 };
  let crop = {
    x0: seed.x - margins.x,
    y0: seed.y - (hasRepeatLabel ? Math.max(margins.y, 4.5) : margins.y),
    x1: seed.x + seed.lengthM + margins.x,
    y1: seed.y + seed.widthM + margins.y,
  };
  // half/full/zoom: start from the drill area + margins (not the entire half), so tokens stay readable.
  if (surface === 'full' && (seed.lengthM >= PITCH_L - 1 && seed.widthM >= PITCH_W - 1)) {
    crop = { x0: -3, y0: -3, x1: PITCH_L + 3, y1: PITCH_W + 3 };
  }

  const fitOnPitch = (c, surf) => {
    if (surf === 'training') return c;
    const maxX = PITCH_L + (surf === 'full' || surf === 'half' ? 3 : 0);
    const maxY = PITCH_W + (surf === 'full' || surf === 'half' ? 3 : 0);
    const minX = (surf === 'full' || surf === 'half') ? -3 : 0;
    const minY = (surf === 'full' || surf === 'half') ? -3 : 0;
    let { x0, y0, x1, y1 } = c;
    const w = x1 - x0;
    const h = y1 - y0;
    if (w > maxX - minX) { /* keep width; will sit as-is */ }
    else {
      if (x0 < minX) { x1 += minX - x0; x0 = minX; }
      if (x1 > maxX) { x0 -= x1 - maxX; x1 = maxX; }
      if (x0 < minX) x0 = minX;
    }
    if (h <= maxY - minY) {
      if (y0 < minY) { y1 += minY - y0; y0 = minY; }
      if (y1 > maxY) { y0 -= y1 - maxY; y1 = maxY; }
      if (y0 < minY) y0 = minY;
    }
    return { x0, y0, x1, y1 };
  };

  crop = fitOnPitch(crop, surface);
  let cropW = Math.max(0.5, crop.x1 - crop.x0);
  let s = wPx / cropW;
  const sReq = Number.isFinite(dMin) && dMin > 0 && players0.length >= 2 ? smin / dMin : 0;

  // Step 4: shrink crop (zoom in) so s grows. Floor is the declared area (not area + margins);
  // element bbox keeps a ≥ 2.5 m margin unless that would go below the area.
  if (sReq && s < sReq) {
    const needW = wPx / sReq;
    // Floor is the declared area (canvas), not area + 2.5 m margins. Margins shrink first
    // when spacing is tight; tokens and the area stay fully in view.
    const areaW = Number(canvas0.lengthM) || seed.lengthM;
    const minW = Math.max(0.5, areaW);
    const targetW = Math.max(needW, minW);
    if (targetW < cropW - 1e-9) {
      const cx = (crop.x0 + crop.x1) / 2;
      crop.x0 = cx - targetW / 2;
      crop.x1 = cx + targetW / 2;
      const aspect = (crop.y1 - crop.y0) / cropW;
      const targetH = Math.max(seed.widthM, (sy1 - sy0) + 2 * ZOOM_MARGIN_MIN_M, targetW * aspect);
      const cy = (crop.y0 + crop.y1) / 2;
      crop.y0 = cy - targetH / 2;
      crop.y1 = cy + targetH / 2;
      crop = fitOnPitch(crop, surface);
      cropW = Math.max(0.5, crop.x1 - crop.x0);
      s = wPx / cropW;
    }
  }

  // Height clamp: expand crop vertically if too short, without changing s.
  let cropH = Math.max(0.5, crop.y1 - crop.y0);
  let hPx = cropH * s;
  const maxH = Number.isFinite(Number(maxHPx)) && Number(maxHPx) > 0
    ? Number(maxHPx)
    : (tier === 'desktop' ? Math.max(T.maxH, 720) : T.maxH);
  const minH = Number.isFinite(Number(minHPx)) ? Number(minHPx) : T.minH;
  if (hPx < minH) {
    const needH = minH / s;
    const cy = (crop.y0 + crop.y1) / 2;
    crop.y0 = cy - needH / 2;
    crop.y1 = cy + needH / 2;
    crop = fitOnPitch(crop, surface);
    // s unchanged (width unchanged)
    cropH = Math.max(0.5, crop.y1 - crop.y0);
    hPx = cropH * s;
  }
  if (hPx > maxH) {
    // Prefer lowering s (widening the crop) so every element stays in the viewBox,
    // rather than clipping top/bottom cones or zones. Never shrink tokens.
    const needH = Math.max(sy1 - sy0, seed.widthM, cropH);
    const sFit = maxH / needH;
    if (sFit + 1e-9 < s) {
      s = sFit;
      const cx = (crop.x0 + crop.x1) / 2;
      cropW = wPx / s;
      crop.x0 = cx - cropW / 2;
      crop.x1 = cx + cropW / 2;
      const cy = (crop.y0 + crop.y1) / 2;
      crop.y0 = cy - needH / 2;
      crop.y1 = cy + needH / 2;
      cropH = Math.max(0.5, crop.y1 - crop.y0);
      hPx = cropH * s;
    } else {
      const allowH = maxH / s;
      if (cropH > allowH) {
        const cy = (crop.y0 + crop.y1) / 2;
        crop.y0 = cy - allowH / 2;
        crop.y1 = cy + allowH / 2;
        cropH = Math.max(0.5, crop.y1 - crop.y0);
        hPx = cropH * s;
      }
    }
  }

  let elements = spec.elements || [];
  let nudged = 0;
  let failedPairs = [];
  const shortAtS = () => {
    const players = tokenPlayers(elements);
    const d0 = minCentreDistanceM(players);
    return Number.isFinite(d0) && d0 * s < smin - 0.05;
  };
  if ((sReq && s + 1e-9 < sReq) || shortAtS()) {
    const areaBox = { x: seed.x, y: seed.y, lengthM: seed.lengthM, widthM: seed.widthM };
    const rel = relaxTokens(elements, { sminPx: smin, s, area: areaBox, tier });
    elements = rel.elements;
    nudged = rel.nudged;
    failedPairs = rel.failedPairs;
  }

  const u = 1 / s;
  return {
    crop, s, u, widthPx: wPx, heightPx: hPx, sReq, smin,
    elements, nudged, failedPairs,
    vx: crop.x0, vy: crop.y0, vw: crop.x1 - crop.x0, vh: crop.y1 - crop.y0,
  };
}

export { resolveTier, Ctx, DIAGRAM_TIERS };
