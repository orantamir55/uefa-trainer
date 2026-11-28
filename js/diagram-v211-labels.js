/**
 * v2.11 generic label placement: candidate positions around an anchor, a leader
 * line when the label has to move, avoid tokens / cones / other labels, stay
 * inside the viewBox. Shared by dimension, repeat, order, zone and line labels.
 */

export function estimateTextWidthM211(text, fontPx, u) {
  const s = String(text || '');
  const em = /[\u0590-\u05FF]/.test(s) ? 0.72 : 0.58;
  return Math.max(s.length, 1) * fontPx * em * u;
}

export function boxesOverlap211(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x
    && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

export function boxFromCenter211(cx, cy, w, h, rotate = 0) {
  if (rotate === -90 || rotate === 90) return { x: cx - h / 2, y: cy - w / 2, w: h, h: w };
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function circleHitsBox(cx, cy, r, b, pad) {
  const px = Math.max(b.x, Math.min(cx, b.x + b.w));
  const py = Math.max(b.y, Math.min(cy, b.y + b.h));
  const d = Math.hypot(cx - px, cy - py);
  return d < r + pad;
}

/**
 * jobs: { id, priority, anchor:{x,y}, preferred:{x,y}, w, h, rotate, leaderMinM }
 * obstacles: {x,y,r} circles or {x,y,w,h} boxes, in metres.
 * view: {x,y,w,h} of the viewBox.
 * Returns jobs with {x,y,box,leader}.
 */
export function placeLabels211(jobs, { obstacles = [], view, padM = 0, labelPadM = 0 } = {}) {
  const boxes = obstacles.map((o) => ({ ...o }));
  const inside = (b) => (
    b.x >= view.x - 1e-6 && b.y >= view.y - 1e-6
    && b.x + b.w <= view.x + view.w + 1e-6 && b.y + b.h <= view.y + view.h + 1e-6
  );
  const hits = (b) => {
    let score = 0;
    for (const o of boxes) {
      if (o.r != null && Number.isFinite(o.r)) {
        if (circleHitsBox(o.x, o.y, o.r, b, labelPadM)) score += 12 + (o.r + labelPadM);
      } else if (o.w != null && boxesOverlap211(b, o, labelPadM)) {
        const ow = Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x);
        const oh = Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y);
        score += 10 + Math.max(0, ow) + Math.max(0, oh);
      }
    }
    return score;
  };

  const angles = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
  const radii = [0, 0.5, 1, 1.6, 2.2, 3, 4, 5.5, 7, 9, 12];
  const placed = [];

  for (const job of jobs.slice().sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5))) {
    const cands = [];
    cands.push({ x: job.preferred.x, y: job.preferred.y });
    for (const rad of radii) {
      for (const ang of angles) {
        if (rad === 0) continue;
        cands.push({ x: job.anchor.x + rad * Math.cos(ang), y: job.anchor.y + rad * Math.sin(ang) });
        cands.push({ x: job.preferred.x + rad * Math.cos(ang), y: job.preferred.y + rad * Math.sin(ang) });
      }
    }
    let best = null;
    for (const p of cands) {
      const box = boxFromCenter211(p.x, p.y, job.w, job.h, job.rotate || 0);
      if (!inside(box)) continue;
      const score = hits(box);
      const dist = Math.hypot(p.x - job.preferred.x, p.y - job.preferred.y);
      const total = score * 80 + dist;
      if (!best || total < best.total) best = { x: p.x, y: p.y, box, score, dist, total };
      if (score === 0 && dist < 1e-6) break;
    }
    if (!best) {
      const hw = (job.rotate === -90 || job.rotate === 90) ? job.h / 2 : job.w / 2;
      const hh = (job.rotate === -90 || job.rotate === 90) ? job.w / 2 : job.h / 2;
      const cx = Math.min(view.x + view.w - hw, Math.max(view.x + hw, job.preferred.x));
      const cy = Math.min(view.y + view.h - hh, Math.max(view.y + hh, job.preferred.y));
      const box = boxFromCenter211(cx, cy, job.w, job.h, job.rotate || 0);
      best = { x: cx, y: cy, box, score: hits(box), dist: Math.hypot(cx - job.preferred.x, cy - job.preferred.y), total: 0 };
    }
    const fromAnchor = Math.hypot(best.x - job.anchor.x, best.y - job.anchor.y);
    const needLeader = fromAnchor > Math.max(job.leaderMinM ?? 1.4, Math.max(job.w, job.h) * 0.7);
    const done = { ...job, x: best.x, y: best.y, box: best.box, leader: needLeader };
    placed.push(done);
    boxes.push({ ...best.box, id: job.id, kind: 'label' });
  }
  return placed;
}

export function leaderLine211(ax, ay, box) {
  const px = Math.max(box.x, Math.min(ax, box.x + box.w));
  const py = Math.max(box.y, Math.min(ay, box.y + box.h));
  if (Math.hypot(px - ax, py - ay) < 1e-4) return '';
  const f = (n) => (Math.round(Number(n) * 1000) / 1000);
  return `<line data-kind="label-leader" x1="${f(ax)}" y1="${f(ay)}" x2="${f(px)}" y2="${f(py)}" fill="none" stroke="#141414" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
}
