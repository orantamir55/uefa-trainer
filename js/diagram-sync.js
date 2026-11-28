/**
 * Sync a library v2 diagram to the players the generator actually placed (Oran: «8 נגד 8 בתרשים, 8 נגד 7 בטקסט»).
 * Works on a COPY — the library diagram is never changed.
 *   syncV2Diagram(spec, areas) → { diagram, synced:boolean, note:{he,en}|null, drawn:[{A,B,N,GK}], want:[…] }
 * areas = playerAllocation.perArea (breakdown per pitch). With stations, station k follows area k; a one-station
 * diagram stands for area 1.
 * Per team (attack A · defense B · neutral N · goalkeeper GK):
 *   remove: highest label first; a player that starts or ends an arrow only when nobody else is left, and then the
 *           arrows tied to him go too (a ball at his feet moves to the nearest team-mate);
 *   add:    a free spot near the team's centre, inside its zone (or the pitch), clear of players, balls, goals and
 *           arrows, with the next label in the team's sequence; a goalkeeper goes to a goal without one.
 * Fallback (gap above 50% of the drawn base, or no free spot): the diagram stays as authored and the block gets the
 * note «התרשים מציג X נגד Y. אצלכם: A נגד B». lint:counts accepts the block only with that exact note.
 */
import { normalizeDiagram, isDiagramV2, resolveDiagramCanvas } from './diagram.js';

const DS_TEAM_OF = { attack: 'A', a: 'A', defense: 'B', defence: 'B', b: 'B', neutral: 'N', n: 'N', gk: 'GK', A: 'A', B: 'B', N: 'N', GK: 'GK' };
const DS_TEAM_NAME = { A: 'attack', B: 'defense', N: 'neutral', GK: 'gk' };
const DS_NOT_PLAYERS = new Set(['goals', 'miniGoals', 'balls', 'cones', 'waiting']);
const dsClone = (x) => JSON.parse(JSON.stringify(x));

/** Breakdown → the counts a diagram has to show. Target players, wall players, joiners… are drawn as neutrals. */
export function wantFromBreakdown(b = {}) {
  let extra = 0;
  for (const [k, v] of Object.entries(b)) {
    if (typeof v !== 'number' || DS_NOT_PLAYERS.has(k) || ['attack', 'defense', 'neutrals', 'gk'].includes(k)) continue;
    extra += k === 'pairs' ? 2 * v : v;
  }
  return { A: b.attack || 0, B: b.defense || 0, N: (b.neutrals || 0) + extra, GK: b.gk || 0 };
}

export function countStations(spec) {
  if (!isDiagramV2(spec)) return null;
  const norm = normalizeDiagram(spec);
  const by = new Map();
  for (const e of norm.elements) {
    if (e.type !== 'player') continue;
    const st = Number(e.station ?? 1);
    if (!by.has(st)) by.set(st, { A: 0, B: 0, N: 0, GK: 0 });
    by.get(st)[e.team] += 1;
  }
  if (!by.size) by.set(1, { A: 0, B: 0, N: 0, GK: 0 });
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([station, c]) => ({ station, ...c }));
}

export function shapeHe(c) {
  const bits = [`${c.A} נגד ${c.B}`];
  if (c.N) bits.push(c.N === 1 ? 'נייטרל' : `${c.N} נייטרלים`);
  if (c.GK) bits.push(c.GK === 1 ? 'שוער' : `${c.GK} שוערים`);
  return bits.join(' + ');
}
function dsShapeEn(c) { return `${c.A}v${c.B}${c.N ? `+${c.N}N` : ''}${c.GK ? `+${c.GK}GK` : ''}`; }
export function mismatchNote(drawn, want) {
  return { he: `התרשים מציג ${shapeHe(drawn)}. אצלכם: ${shapeHe(want)}.`, en: `The diagram shows ${dsShapeEn(drawn)}. Your numbers: ${dsShapeEn(want)}.` };
}

const dsNum = (v) => Number(v);
const dsDist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function dsSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1; const dy = y2 - y1; const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
  return dsDist(px, py, x1 + t * dx, y1 + t * dy);
}
function dsArrowXY(e) {
  if ([e.x1, e.y1, e.x2, e.y2].every((v) => v != null && Number.isFinite(Number(v)))) return [dsNum(e.x1), dsNum(e.y1), dsNum(e.x2), dsNum(e.y2)];
  if (Array.isArray(e.from) && Array.isArray(e.to)) return [dsNum(e.from[0]), dsNum(e.from[1]), dsNum(e.to[0]), dsNum(e.to[1])];
  return null;
}
const dsLabelNum = (e) => { const n = Number(e.label ?? e.num); return Number.isFinite(n) ? n : -1; };

function dsStationBox(canvas, station) {
  if (canvas.stationCount > 1) {
    const o = canvas.origins.find((x) => Number(x.station) === Number(station)) || canvas.origins[0];
    return { x0: o.x, y0: o.y, x1: o.x + canvas.stationSizeM.lengthM, y1: o.y + canvas.stationSizeM.widthM };
  }
  return { x0: 0, y0: 0, x1: canvas.lengthM, y1: canvas.widthM };
}

/** Sync one station in place on `els` (raw v2 elements). Returns false when a free spot is missing. */
function dsSyncStation(els, station, want, box, link) {
  const inSt = (e) => Number(e.station ?? 1) === Number(station);
  const teamOf = (e) => DS_TEAM_OF[String(e.team || '')] || DS_TEAM_OF[String(e.team || '').toLowerCase()] || (String(e.role || '').toUpperCase() === 'GK' ? 'GK' : 'A');
  const isPlayer = (e) => (e.kind || e.type) === 'player' && inSt(e);
  const span = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  const sep = Math.max(1.8, span * 0.065); // ≈ 2 symbol radii at the rendered scale
  const arrows = () => els.filter((e) => (e.kind || e.type) === 'arrow' && inSt(e)).map((e) => ({ e, xy: dsArrowXY(e) })).filter((a) => a.xy);
  const tied = (p) => arrows().filter(({ xy }) => dsDist(dsNum(p.x), dsNum(p.y), xy[0], xy[1]) <= link || dsDist(dsNum(p.x), dsNum(p.y), xy[2], xy[3]) <= link);

  for (const T of ['A', 'B', 'N', 'GK']) {
    let mine = els.filter((e) => isPlayer(e) && teamOf(e) === T);
    // ---- remove
    while (mine.length > want[T]) {
      const free = mine.filter((p) => !tied(p).length);
      const pool = (free.length ? free : mine).slice().sort((a, b) => dsLabelNum(b) - dsLabelNum(a) || dsNum(b.x) - dsNum(a.x));
      const p = pool[0];
      for (const { e } of tied(p)) els.splice(els.indexOf(e), 1);
      const rest = mine.filter((q) => q !== p);
      for (const ball of els.filter((e) => (e.kind || e.type) === 'ball' && inSt(e) && dsDist(dsNum(e.x), dsNum(e.y), dsNum(p.x), dsNum(p.y)) <= link)) {
        const all = els.filter((q) => isPlayer(q) && q !== p);
        const to = (rest.length ? rest : all).slice().sort((a, b) => dsDist(dsNum(a.x), dsNum(a.y), dsNum(p.x), dsNum(p.y)) - dsDist(dsNum(b.x), dsNum(b.y), dsNum(p.x), dsNum(p.y)))[0];
        if (to) { ball.x = Math.round((dsNum(to.x) + 1) * 10) / 10; ball.y = Math.round((dsNum(to.y) + 0.8) * 10) / 10; }
      }
      els.splice(els.indexOf(p), 1);
      mine = rest;
    }
    // ---- add
    if (mine.length < want[T]) {
      const labels = mine.map(dsLabelNum).filter((n) => n >= 0);
      const useLabels = T !== 'GK' && (labels.length === mine.length && mine.length > 0 || (!mine.length && els.some((e) => isPlayer(e) && e.label != null)));
      let nextLabel = labels.length ? Math.max(...labels) + 1 : 1;
      const others = els.filter((e) => isPlayer(e) && teamOf(e) !== 'GK');
      const ref = mine.length ? mine : (others.length ? others : []);
      const cx = ref.length ? ref.reduce((s, e) => s + dsNum(e.x), 0) / ref.length : (box.x0 + box.x1) / 2;
      const cy = ref.length ? ref.reduce((s, e) => s + dsNum(e.y), 0) / ref.length : (box.y0 + box.y1) / 2;
      // the team's zone: the smallest zone that holds its centre, else the pitch
      const zones = els.filter((e) => (e.kind || e.type) === 'zone' && inSt(e)).map((z) => ({ x0: dsNum(z.x), y0: dsNum(z.y), x1: dsNum(z.x) + dsNum(z.length ?? z.lengthM ?? z.w ?? 0), y1: dsNum(z.y) + dsNum(z.width ?? z.widthM ?? z.h ?? 0) }))
        .filter((z) => z.x1 > z.x0 && z.y1 > z.y0 && cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1)
        .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0));
      const area = T === 'GK' ? box : (zones[0] || box);
      while (mine.length < want[T]) {
        let spot = null;
        if (T === 'GK') {
          const gks = els.filter((e) => isPlayer(e) && teamOf(e) === 'GK');
          const goals = els.filter((e) => ['goal', 'miniGoal'].includes(e.kind || e.type) && inSt(e)).filter((g) => !gks.some((k) => dsDist(dsNum(k.x), dsNum(k.y), dsNum(g.x), dsNum(g.y)) <= sep * 1.5));
          const g = goals.sort((a, b) => ((b.kind || b.type) === 'goal') - ((a.kind || a.type) === 'goal'))[0];
          if (g) {
            const gx = Math.min(box.x1 - 0.8, Math.max(box.x0 + 0.8, dsNum(g.x) + (dsNum(g.x) <= (box.x0 + box.x1) / 2 ? 1 : -1)));
            spot = { x: gx, y: Math.min(box.y1 - 0.8, Math.max(box.y0 + 0.8, dsNum(g.y))) };
          } else {
            const used = gks.map((k) => dsNum(k.x));
            const left = box.x0 + 1; const right = box.x1 - 1;
            const x = used.some((u) => Math.abs(u - left) < sep) ? right : left;
            spot = { x, y: (box.y0 + box.y1) / 2 };
          }
          const side = gks.some((k) => k.side === 'defense') ? 'attack' : 'defense';
          if (spot) spot.side = gks.length ? side : undefined;
        } else {
          spot = dsFreeSpot(els, inSt, area, cx, cy, sep, mine);
          if (!spot && area !== box) spot = dsFreeSpot(els, inSt, box, cx, cy, sep, mine);
          if (!spot) spot = dsFreeSpot(els, inSt, box, cx, cy, sep * 0.7, mine);
        }
        if (!spot) return false;
        const p = { kind: 'player', team: DS_TEAM_NAME[T], x: Math.round(spot.x * 10) / 10, y: Math.round(spot.y * 10) / 10, station };
        if (useLabels) p.label = String(nextLabel++);
        if (spot.side) p.side = spot.side;
        els.push(p);
        mine.push(p);
      }
    }
  }
  return true;
}

function dsFreeSpot(els, inSt, area, cx, cy, sep, team = []) {
  const m = 1.2;
  const obstacles = els.filter((e) => inSt(e) && ['player', 'ball', 'coach', 'cone', 'goal', 'miniGoal'].includes(e.kind || e.type)).map((e) => [dsNum(e.x), dsNum(e.y), (e.kind || e.type) === 'cone' ? sep * 0.6 : sep]);
  const segs = els.filter((e) => inSt(e) && (e.kind || e.type) === 'arrow').map(dsArrowXY).filter(Boolean);
  // keep the team's shape: stay on its line (the axis it is least spread on) and prefer open space
  const sx = team.length > 1 ? Math.max(...team.map((e) => dsNum(e.x))) - Math.min(...team.map((e) => dsNum(e.x))) : 0;
  const sy = team.length > 1 ? Math.max(...team.map((e) => dsNum(e.y))) - Math.min(...team.map((e) => dsNum(e.y))) : 0;
  const lineAxis = team.length > 1 ? (sx < sy ? 'x' : 'y') : null;
  let best = null; let bestC = Infinity;
  for (let x = area.x0 + m; x <= area.x1 - m + 1e-9; x += 0.5) {
    for (let y = area.y0 + m; y <= area.y1 - m + 1e-9; y += 0.5) {
      let clear = Infinity;
      for (const [ox, oy, r] of obstacles) { const d = dsDist(x, y, ox, oy); if (d < r) { clear = -1; break; } clear = Math.min(clear, d - r); }
      if (clear < 0) continue;
      if (segs.some((sg) => dsSegDist(x, y, ...sg) < sep * 0.45)) continue;
      const off = lineAxis === 'x' ? Math.abs(x - cx) : lineAxis === 'y' ? Math.abs(y - cy) : 0;
      const c = 0.35 * dsDist(x, y, cx, cy) + 1.2 * off - Math.min(clear, 2 * sep);
      if (c < bestC) { bestC = c; best = { x, y }; }
    }
  }
  return best;
}

export function syncV2Diagram(spec, areas) {
  if (!isDiagramV2(spec) || !Array.isArray(areas) || !areas.length) return { diagram: spec, synced: true, note: null };
  const out = dsClone(spec);
  const canvas = resolveDiagramCanvas({ ...(out.canvas || {}), canvas: out.canvas, stationOrigins: out.stationOrigins || out.canvas?.stationOrigins });
  const drawn = countStations(out);
  const stations = drawn.map((d) => d.station);
  const want = stations.map((st, i) => wantFromBreakdown((areas[i] || areas[0]).breakdown));
  const before = drawn.map(({ station, ...c }) => c);
  const same = before.every((c, i) => ['A', 'B', 'N', 'GK'].every((k) => c[k] === want[i][k]));
  if (same) return { diagram: out, synced: true, note: null, drawn: before, want };
  const gap = before.reduce((s, c, i) => s + ['A', 'B', 'N', 'GK'].reduce((t, k) => t + Math.abs(c[k] - want[i][k]), 0), 0);
  const base = before.reduce((s, c) => s + c.A + c.B + c.N + c.GK, 0);
  const fallback = () => ({ diagram: dsClone(spec), synced: false, note: mismatchNote(before[0], want[0]), drawn: before, want });
  if (gap > 0.5 * Math.max(1, base)) return fallback();
  const span = Math.max(canvas.lengthM, canvas.widthM);
  const link = Math.max(1.5, span * 0.045);
  for (let i = 0; i < stations.length; i++) {
    if (!dsSyncStation(out.elements, stations[i], want[i], dsStationBox(canvas, stations[i]), link)) return fallback();
  }
  return { diagram: out, synced: true, note: null, drawn: want, want };
}
