/**
 * Product-side coordinate nudges for v2 diagrams. The professor's library is
 * not edited; render and measure apply this overlay by drill id.
 */
let OVERLAY = {};

export function setDiagramCoordOverrides(doc) {
  if (!doc || typeof doc !== 'object') {
    OVERLAY = {};
    return OVERLAY;
  }
  OVERLAY = doc.overrides && typeof doc.overrides === 'object' ? doc.overrides : doc;
  return OVERLAY;
}

export function getDiagramCoordOverrides() {
  return OVERLAY;
}

function elKind(e) {
  return e?.kind || e?.type || '';
}

function elNum(e) {
  const n = e?.n ?? e?.num ?? e?.number ?? e?.label;
  if (n && typeof n === 'object') return String(n.en || n.he || '').toLowerCase();
  return n == null ? '' : String(n).toLowerCase();
}

function elTeam(e) {
  return String(e?.team || e?.rawTeam || '').toLowerCase();
}

function sameNum(e, want) {
  if (want == null || want === '') return true;
  const a = elNum(e);
  const b = String(want).toLowerCase();
  if (a === b) return true;
  if ((a === 'gk' || a === 'ש') && (b === 'gk' || b === 'ש')) return true;
  return false;
}

function sameXY(e, move, eps = 0.05) {
  if (move.x == null && move.y == null) return true;
  const x = Number(e.x ?? e.x1 ?? e.from?.[0]);
  const y = Number(e.y ?? e.y1 ?? e.from?.[1]);
  if (move.x != null && !(Number.isFinite(x) && Math.abs(x - Number(move.x)) <= eps)) return false;
  if (move.y != null && !(Number.isFinite(y) && Math.abs(y - Number(move.y)) <= eps)) return false;
  return true;
}

function matchMove(e, move) {
  if (move.kind && elKind(e) !== move.kind) return false;
  if (move.id != null && String(e.id || '') !== String(move.id)) return false;
  if (move.station != null && Number(e.station) !== Number(move.station)) return false;
  if (move.order != null && Number(e.order) !== Number(move.order)) return false;
  if (move.team != null && elTeam(e) !== String(move.team).toLowerCase()) return false;
  if (!sameNum(e, move.n)) return false;
  return sameXY(e, move);
}


function applyMove(e, move) {
  const out = { ...e };
  if (Array.isArray(e.from)) out.from = e.from.slice();
  if (Array.isArray(e.to)) out.to = e.to.slice();
  if (Array.isArray(move.badgeOffsetM)) out.badgeOffsetM = move.badgeOffsetM.slice();
  if (Array.isArray(move.labelOffsetM)) out.labelOffsetM = move.labelOffsetM.slice();
  const dx = move.dx != null ? Number(move.dx) : (move.toX != null && move.x != null ? Number(move.toX) - Number(move.x) : 0);
  const dy = move.dy != null ? Number(move.dy) : (move.toY != null && move.y != null ? Number(move.toY) - Number(move.y) : 0);
  if (dx || dy) {
    if (Number.isFinite(Number(out.x))) out.x = Number(out.x) + dx;
    if (Number.isFinite(Number(out.y))) out.y = Number(out.y) + dy;
    if (Number.isFinite(Number(out.x1))) out.x1 = Number(out.x1) + dx;
    if (Number.isFinite(Number(out.y1))) out.y1 = Number(out.y1) + dy;
    if (Number.isFinite(Number(out.x2))) out.x2 = Number(out.x2) + dx;
    if (Number.isFinite(Number(out.y2))) out.y2 = Number(out.y2) + dy;
    if (Array.isArray(out.from) && out.from.length >= 2) out.from = [Number(out.from[0]) + dx, Number(out.from[1]) + dy];
    if (Array.isArray(out.to) && out.to.length >= 2) out.to = [Number(out.to[0]) + dx, Number(out.to[1]) + dy];
  }
  if (move.toX != null && move.dx == null && move.x == null) out.x = Number(move.toX);
  if (move.toY != null && move.dy == null && move.y == null) out.y = Number(move.toY);
  return out;
}

export function applyDiagramCoordOverrides(spec, drillId) {
  if (!spec || !drillId) return spec;
  const rec = OVERLAY[drillId];
  const moves = rec?.moves;
  if (!Array.isArray(moves) || !moves.length) return spec;
  const used = new Set();
  const elements = (spec.elements || []).map((e) => {
    const i = moves.findIndex((m, idx) => !used.has(idx) && matchMove(e, m));
    if (i < 0) return e;
    used.add(i);
    return applyMove(e, moves[i]);
  });
  return { ...spec, elements };
}
