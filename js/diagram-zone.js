/** Zone label layout — standalone copy of the v2.5 helper (no circular module dependency). */
const PLAYER_R = 14;
const BALL_R = 5;
const ZONE_FS = 11;

/** Word-wrap to at most `max` chars per line (a single over-long word stays whole: never truncated). */
function wrapWords211(s, max) {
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
export function zoneLabelLayout211(texts, x, y, w, h, P) {
  const u = P.u; const items = texts.map((s, i) => ({ s, bold: i === 0 })).filter((it) => it.s);
  const wPx = Math.max(40, w / u - 8);
  let fsPx = ZONE_FS; let lines = [];
  for (let f = ZONE_FS; f >= 9; f -= 0.5) {
    const max = Math.max(6, Math.floor(wPx / (0.56 * f)));
    lines = items.flatMap((it) => wrapWords211(it.s, max).map((s) => ({ s, bold: it.bold })));
    fsPx = f;
    if (items.every((it) => wrapWords211(it.s, max).length <= 2)) break;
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
      const r = (pr || PLAYER_R) * u;
      const dx = Math.max(box[0] - px, 0, px - box[2]); const dy = Math.max(box[1] - py, 0, py - box[3]);
      if (Math.hypot(dx, dy) < r) hit += 1;
    }
    for (const g of P.goalBoxes || []) if (g[0] < box[2] && g[2] > box[0] && g[1] < box[3] && g[3] > box[1]) hit += 1;
    for (const [qx, qy] of P.balls || []) { const r = (BALL_R + 1) * u; const dx = Math.max(box[0] - qx, 0, qx - box[2]); const dy = Math.max(box[1] - qy, 0, qy - box[3]); if (Math.hypot(dx, dy) < r) hit += 1; }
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

