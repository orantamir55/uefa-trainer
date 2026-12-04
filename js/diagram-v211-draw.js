/**
 * v2.11 drawing primitives — JS port of /workspace/team-handoff/v211-tools/v211lib.py
 * Sizes are CSS px of the tier; the SVG viewBox is in metres; strokes are non-scaling.
 * u = metres per px; s = px per metre = 1/u.
 */
export const INK = '#141414';
export const WHITE = '#FFFFFF';
export const MM = 96 / 25.4;
export const PT = 96 / 72;

export const C = {
  attack: '#C62828',
  defense: '#1E40AF',
  neutral: '#F2C200',
  gk: '#141414',
  cone: '#C45C12',
  coneY: '#F2C200',
  grassA: '#3F8A45',
  grassB: '#4A964E',
  grassAPale: '#A9D69B',
  grassBPale: '#B7DDAA',
  linePale: '#245A2E',
  line: '#FFFFFF',
  dim: '#0B1F10',
  ink: INK,
};

export const DIAGRAM_TIERS = {
  mobile: {
    fill: 12, ring: 2, num: 13, num2: 11, wedge: 3.5, half: 5,
    arrow: 2.5, head: 8, badge: 8, badgeFont: 11, cone: [14, 16], ball: 5,
    line: 2, label: 11, smin: 36, minH: 300, maxH: 560, widthDefault: 360,
  },
  desktop: {
    fill: 14, ring: 2, num: 15, num2: 12, wedge: 4, half: 5.5,
    arrow: 3, head: 9, badge: 9, badgeFont: 12, cone: [16, 18], ball: 6,
    line: 2, label: 12, smin: 41, minH: 360, maxH: 560, widthDefault: 720,
  },
  'print-full': {
    fill: 12, ring: 2, num: 9 * PT, num2: 7.5 * PT, wedge: 3.5, half: 5,
    arrow: 0.7 * MM, head: 2.4 * MM, badge: 8, badgeFont: 9 * PT, cone: [14, 16], ball: 2.6 * MM / 2,
    line: 0.4 * MM, label: 9 * PT, smin: 9.5 * MM, minH: 70 * MM, maxH: 120 * MM, widthDefault: 180 * MM,
  },
  'print-sheet': {
    fill: (5.6 * MM) / 2 - 1.5, ring: 1.5, num: 6.5 * PT, num2: 5.5 * PT, wedge: 3, half: 4,
    arrow: 0.5 * MM, head: 1.8 * MM, badge: 6.5, badgeFont: 6.5 * PT, cone: [11, 12], ball: 2.0 * MM / 2,
    line: 0.3 * MM, label: 6.5 * PT, smin: 7.2 * MM, minH: 45 * MM, maxH: 62 * MM, widthDefault: 90 * MM,
  },
};

export const STRIPE_M = 5.25;
export const PITCH_L = 105;
export const PITCH_W = 68;
export const NS211 = 'vector-effect="non-scaling-stroke"';

export function f(n, d = 3) {
  const s = Number(n).toFixed(d);
  return s.replace(/\.?0+$/, '');
}

export class Ctx {
  constructor(tier, u, { bw = false, pale = false } = {}) {
    this.tierName = DIAGRAM_TIERS[tier] ? tier : 'mobile';
    this.t = DIAGRAM_TIERS[this.tierName];
    this.u = u;
    this.bw = bw;
    this.pale = pale && !bw;
    this.Ro = this.t.fill + this.t.ring;
    this.Rtip = this.Ro + this.t.wedge;
  }
  px(v) { return v * this.u; }
}

export function resolveTier({ widthPx, printClass } = {}) {
  const cls = String(printClass || (typeof document !== 'undefined' ? document.body?.className : '') || '');
  if (/\bprint-full\b/.test(cls)) return { tier: 'print-full', widthPx: DIAGRAM_TIERS['print-full'].widthDefault };
  if (/\bprint-field\b/.test(cls) || /\bprint-sheet\b/.test(cls)) return { tier: 'print-sheet', widthPx: DIAGRAM_TIERS['print-sheet'].widthDefault };
  const w = Number(widthPx);
  const width = Number.isFinite(w) && w > 0 ? w : 360;
  if (width >= 600) return { tier: 'desktop', widthPx: Math.min(width, 720) };
  return { tier: 'mobile', widthPx: width };
}

export function grassColors(X) {
  if (X.bw) return { a: '#FFFFFF', b: '#F2F2F2', line: INK, dim: '#E6E6E6' };
  if (X.pale) return { a: C.grassAPale, b: C.grassBPale, line: C.linePale, dim: C.dim };
  return { a: C.grassA, b: C.grassB, line: C.line, dim: C.dim };
}

function ringColor(X) {
  if (X.bw) return INK;
  if (X.pale) return INK;
  return WHITE;
}

export function boundary(kind, thetaDeg, Ro) {
  if (kind === 'gk') {
    const th = thetaDeg * Math.PI / 180;
    const c = Math.abs(Math.sin(th));
    const sn = Math.abs(Math.cos(th));
    return Ro / Math.max(c, sn, 1e-9);
  }
  return Ro;
}

export function wedgePoints(cx, cy, theta, kind, X) {
  const th = theta * Math.PI / 180;
  const dx = Math.sin(th);
  const dy = -Math.cos(th);
  const nx = -dy;
  const ny = dx;
  const b = boundary(kind, theta, X.Ro);
  const half = X.t.half;
  const base = kind !== 'gk' ? Math.sqrt(Math.max(b * b - half * half, 0)) : b - 0.5;
  const tip = b + X.t.wedge;
  const pts = [
    [cx + X.px(dx * tip), cy + X.px(dy * tip)],
    [cx + X.px(dx * base + nx * half), cy + X.px(dy * base + ny * half)],
    [cx + X.px(dx * base - nx * half), cy + X.px(dy * base - ny * half)],
  ];
  return pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
}

export function svgText(x, y, s, fs, fill, X, { weight = 700, anchor = 'middle', extra = '' } = {}) {
  const heb = /[\u0590-\u05FF]/.test(s);
  return `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${f(X.px(fs))}" font-weight="${weight}" fill="${fill}"${heb ? ' direction="rtl" unicode-bidi="plaintext"' : ''}${extra ? ` ${extra}` : ''}>${s}</text>`;
}

function hexpts(cx, cy, R, X) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + i * Math.PI / 3;
    pts.push(`${f(cx + X.px(R * Math.cos(a)))},${f(cy + X.px(R * Math.sin(a)))}`);
  }
  return pts.join(' ');
}

/** kind: attack|defense|neutral|gk|staff */
export function token(kind, cx, cy, label, facing, X, attrs = '') {
  const t = X.t;
  const r = t.fill;
  const ring = t.ring;
  const P = (v) => X.px(v);
  const bw = X.bw;
  const ringc = ringColor(X);
  const face = facing == null || facing === '' ? null : Number(facing);
  const TEAM_ATTR = { attack: 'A', defense: 'B', neutral: 'N', gk: 'GK', staff: 'staff', A: 'A', B: 'B', N: 'N', GK: 'GK' };
  const teamAttr = TEAM_ATTR[kind] || kind;
  const kindFromAttrs = (attrs.match(/data-kind="([^"]+)"/) || [])[1];
  const kindAttr = kindFromAttrs || 'player';
  const rest = String(attrs || '').replace(/\s*data-kind="[^"]+"/, '');
  const g = [`<g data-kind="${kindAttr}" data-team="${teamAttr}"${face != null && Number.isFinite(face) ? ` data-facing="${face}"` : ''}${rest}>`];
  if (face != null && Number.isFinite(face) && kind !== 'staff') {
    const k = kind === 'gk' ? 'gk' : 'c';
    const fill = bw ? INK : WHITE;
    g.push(`<polygon points="${wedgePoints(cx, cy, kind === 'gk' ? Math.round(face / 90) * 90 : face, k, X)}" fill="${fill}"/>`);
  }
  let numfill = WHITE;
  if (kind === 'attack') {
    g.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(r + ring / 2))}" fill="${bw ? INK : C.attack}" stroke="${ringc}" stroke-width="${ring}" ${NS211}/>`);
  } else if (kind === 'defense') {
    if (bw) {
      g.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(r - 0.5))}" fill="${WHITE}" stroke="${INK}" stroke-width="3" ${NS211}/>`);
      numfill = INK;
    } else {
      g.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(r + ring / 2))}" fill="${C.defense}" stroke="${WHITE}" stroke-width="${ring}" ${NS211}/>`);
    }
  } else if (kind === 'neutral') {
    g.push(`<polygon points="${hexpts(cx, cy, r + 0.4, X)}" fill="${bw ? '#D9D9D9' : C.neutral}" stroke="${INK}" stroke-width="2" ${NS211}/>`);
    numfill = INK;
  } else if (kind === 'gk') {
    const s = 2 * r;
    const side = (attrs.match(/data-side="(\w+)"/) || [])[1];
    if (bw && side === 'B') {
      g.push(`<rect x="${f(cx - P(s / 2))}" y="${f(cy - P(s / 2))}" width="${f(P(s))}" height="${f(P(s))}" fill="${WHITE}" stroke="${INK}" stroke-width="3" ${NS211}/>`);
      numfill = INK;
    } else {
      let fill = INK;
      if (!bw && side === 'A') fill = C.attack;
      else if (!bw && side === 'B') fill = C.defense;
      g.push(`<rect x="${f(cx - P(s / 2 + ring))}" y="${f(cy - P(s / 2 + ring))}" width="${f(P(s + 2 * ring))}" height="${f(P(s + 2 * ring))}" fill="${fill}" stroke="${ringc}" stroke-width="${ring}" ${NS211}/>`);
    }
  } else if (kind === 'staff') {
    const d = r + 2;
    g.push(`<polygon points="${f(cx)},${f(cy - P(d))} ${f(cx + P(d))},${f(cy)} ${f(cx)},${f(cy + P(d))} ${f(cx - P(d))},${f(cy)}" fill="${WHITE}" stroke="${INK}" stroke-width="2" ${NS211}/>`);
    numfill = INK;
  }
  if (label != null && label !== '') {
    const s = String(label).slice(0, 2);
    const fs = s.length > 1 ? t.num2 : t.num;
    g.push(svgText(cx, cy + P(0.4), s, fs, numfill, X));
  }
  g.push('</g>');
  return g.join('');
}

export function cone(cx, cy, X, color = 'orange') {
  const [w, h] = X.t.cone;
  const P = (v) => X.px(v);
  let col = color === 'yellow' ? C.coneY : C.cone;
  if (X.bw) col = WHITE;
  return `<g data-kind="cone"><ellipse cx="${f(cx)}" cy="${f(cy + P(h * 0.36))}" rx="${f(P(w * 0.5))}" ry="${f(P(h * 0.13))}" fill="${INK}" fill-opacity="0.35"/><polygon points="${f(cx)},${f(cy - P(h * 0.55))} ${f(cx + P(w * 0.46))},${f(cy + P(h * 0.36))} ${f(cx - P(w * 0.46))},${f(cy + P(h * 0.36))}" fill="${col}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" ${NS211}/><line x1="${f(cx - P(w * 0.2))}" y1="${f(cy - P(h * 0.02))}" x2="${f(cx + P(w * 0.2))}" y2="${f(cy - P(h * 0.02))}" stroke="${WHITE}" stroke-width="2" ${NS211}/></g>`;
}

export function ball(cx, cy, X) {
  const r = X.t.ball;
  const P = (v) => X.px(v);
  const pent = [];
  for (let i = 0; i < 5; i++) {
    pent.push(`${f(cx + P(r * 0.42 * Math.sin(i * 2 * Math.PI / 5)))},${f(cy - P(r * 0.42 * Math.cos(i * 2 * Math.PI / 5)))}`);
  }
  return `<g data-kind="ball"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(r))}" fill="${WHITE}" stroke="${INK}" stroke-width="1.5" ${NS211}/><polygon points="${pent.join(' ')}" fill="${INK}"/></g>`;
}

export function quadCtrl(p0, p1, bend = 0, ctrl = null) {
  if (ctrl) return ctrl;
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  return [(p0[0] + p1[0]) / 2 + nx * (bend || 0) * 2, (p0[1] + p1[1]) / 2 + ny * (bend || 0) * 2];
}

export function flattenQuad(p0, c, p1, n = 80) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
      u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1],
    ]);
  }
  return out;
}

export function flattenCubic(p0, c1, c2, p1, n = 80) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1],
    ]);
  }
  return out;
}

export function flattenArrow(p0, p1, { bend = 0, via = null } = {}) {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const n = Math.max(24, Math.ceil((len * 12) / 6));
  if (Array.isArray(via) && via.length >= 2) return flattenCubic(p0, via[0], via[1], p1, n);
  if (Array.isArray(via) && via.length === 1) return flattenQuad(p0, via[0], p1, n);
  if (bend) return flattenQuad(p0, quadCtrl(p0, p1, bend), p1, n);
  return [p0, p1];
}

export function trimArc(pts, s, a, b) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) {
    L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * s);
  }
  const tot = L[L.length - 1] || 1;
  const ta = Math.min(a, tot * 0.45);
  const tb = Math.min(b, tot * 0.45);
  const at = (d) => {
    for (let i = 1; i < L.length; i++) {
      if (L[i] >= d) {
        const k = (d - L[i - 1]) / Math.max(L[i] - L[i - 1], 1e-9);
        return [pts[i - 1][0] + k * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + k * (pts[i][1] - pts[i - 1][1])];
      }
    }
    return pts[pts.length - 1];
  };
  const out = [at(ta)];
  for (let i = 0; i < pts.length; i++) {
    if (L[i] > ta && L[i] < tot - tb) out.push(pts[i]);
  }
  out.push(at(tot - tb));
  return out;
}

function pathD(poly) {
  return 'M' + poly.map(([x, y]) => `${f(x)},${f(y)}`).join(' L');
}

export const ARROW_STYLE_V211 = {
  pass: 'pass', pass_solid: 'pass',
  move: 'move', run: 'move', movement: 'move', motion: 'move',
  dribble: 'dribble',
  shot: 'shot', shoot: 'shot',
};

export function arrow(style, p0, p1, X, s, { bend = 0, via = null, tokFrom = true, tokTo = true } = {}) {
  // Q6 / professor 28.11: pass = solid, movement = dashed.
  style = ARROW_STYLE_V211[style] || ARROW_STYLE_V211[String(style || '').toLowerCase()] || style;

  const t = X.t;
  const P = (v) => X.px(v);
  const head = t.head + (style === 'shot' ? 2 : 0);
  const pts0 = flattenArrow(p0, p1, { bend, via });
  const cs = tokFrom === true ? (X.Ro + 2) : (Number(tokFrom) || 0);
  const ce = tokTo === true ? (X.Ro + 2) : (Number(tokTo) || 0);
  let pts = trimArc(pts0, s, cs, ce);
  if (pts.length < 2) pts = pts0;
  const back = (poly, dPx) => {
    let acc = 0;
    for (let i = poly.length - 1; i > 0; i--) {
      acc += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]) * s;
      if (acc >= dPx) return poly[i - 1];
    }
    return poly[0];
  };
  const tip = pts[pts.length - 1];
  const bk = back(pts, 3);
  const ang = Math.atan2(tip[1] - bk[1], tip[0] - bk[0]);
  let lineend = trimArc(pts, s, 0, head * 0.85);
  if (lineend.length < 2) lineend = pts;
  const col = INK;
  const straight = !bend && !via && lineend.length <= 2;
  const a0 = lineend[0], a1 = lineend[lineend.length - 1];
  const lineTag = (dash, w = t.arrow) => straight
    ? `<line x1="${f(a0[0])}" y1="${f(a0[1])}" x2="${f(a1[0])}" y2="${f(a1[1])}" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ' stroke-dasharray="6 4"' : ''} stroke-linecap="round" ${NS211}/>`
    : `<path d="${pathD(lineend)}" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ' stroke-dasharray="6 4"' : ''} stroke-linecap="round" stroke-linejoin="round" ${NS211}/>`;
  let body = '';
  if (style === 'pass') {
    body = lineTag(false);
  } else if (style === 'move') {
    body = lineTag(true);
  } else if (style === 'dribble') {
    const L = [0];
    for (let i = 1; i < lineend.length; i++) L.push(L[i - 1] + Math.hypot(lineend[i][0] - lineend[i - 1][0], lineend[i][1] - lineend[i - 1][1]) * s);
    const tot = L[L.length - 1] || 1;
    const n = Math.max(8, Math.floor(tot / 1.5));
    const wl = 8;
    const amp = 3;
    const at = (d) => {
      for (let i = 1; i < L.length; i++) {
        if (L[i] >= d) {
          const k = (d - L[i - 1]) / Math.max(L[i] - L[i - 1], 1e-9);
          const a = lineend[i - 1];
          const b = lineend[i];
          return [[a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])], Math.atan2(b[1] - a[1], b[0] - a[0])];
        }
      }
      return [lineend[lineend.length - 1], 0];
    };
    const w = [];
    for (let i = 0; i <= n; i++) {
      const d = tot * i / n;
      const [[x, y], an] = at(d);
      const off = (i === 0 || i === n) ? 0 : amp * Math.sin(2 * Math.PI * d / wl);
      w.push([x - P(off) * Math.sin(an), y + P(off) * Math.cos(an)]);
    }
    body = `<polyline points="${w.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="none" stroke="${col}" stroke-width="${t.arrow}" stroke-linejoin="round" ${NS211}/>`;
  } else if (style === 'shot') {
    const gOff = 2;
    const ws = [[], []];
    for (let i = 0; i < lineend.length; i++) {
      const j = Math.min(i + 1, lineend.length - 1);
      const k = Math.max(i - 1, 0);
      const an = Math.atan2(lineend[j][1] - lineend[k][1], lineend[j][0] - lineend[k][0]);
      const [x, y] = lineend[i];
      ws[0].push([x - P(gOff) * Math.sin(an), y + P(gOff) * Math.cos(an)]);
      ws[1].push([x + P(gOff) * Math.sin(an), y - P(gOff) * Math.cos(an)]);
    }
    body = ws.map((w) => straight
      ? `<line x1="${f(w[0][0])}" y1="${f(w[0][1])}" x2="${f(w[w.length-1][0])}" y2="${f(w[w.length-1][1])}" fill="none" stroke="${col}" stroke-width="2.2" ${NS211}/>`
      : `<path d="${pathD(w)}" fill="none" stroke="${col}" stroke-width="2.2" ${NS211}/>`).join('');
  } else {
    body = `<path d="${pathD(lineend)}" fill="none" stroke="${col}" stroke-width="${t.arrow}" stroke-linecap="round" ${NS211}/>`;
  }
  const hb = [tip[0] - P(head) * Math.cos(ang), tip[1] - P(head) * Math.sin(ang)];
  const nx = -Math.sin(ang) * P(head / 2);
  const ny = Math.cos(ang) * P(head / 2);
  const headp = `<polygon points="${f(tip[0])},${f(tip[1])} ${f(hb[0] + nx)},${f(hb[1] + ny)} ${f(hb[0] - nx)},${f(hb[1] - ny)}" fill="${col}"/>`;
  const midI = Math.floor(pts.length / 2);
  const mid = pts[midI];
  const mb = pts[Math.max(0, midI - 1)];
  const ma = pts[Math.min(pts.length - 1, midI + 1)];
  const tang = Math.atan2(ma[1] - mb[1], ma[0] - mb[0]);
  return { svg: `<g data-kind="arrow" data-style="${style}">${body}${headp}</g>`, mid, tang, pts };
}

export function badge(x, y, n, X, { compact = false } = {}) {
  const P = (v) => X.px(v);
  const scale = compact ? 0.55 : 1;
  const r = P(X.t.badge) * scale;
  const font = X.t.badgeFont * (compact ? 0.7 : 1);
  return `<g data-order="${n}"${compact ? ' data-compact="1"' : ''}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${WHITE}" stroke="${INK}" stroke-width="${compact ? 1 : 1.5}" ${NS211}/>${svgText(x, y + P(0.3) * scale, String(n), font, INK, X)}</g>`;
}

export function hatchDef(X, hid = 'net') {
  const p = X.px(5);
  return `<pattern id="${hid}" width="${f(p)}" height="${f(p)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${f(p)}" height="${f(p)}" fill="${WHITE}" fill-opacity="0.16"/><line x1="0" y1="0" x2="0" y2="${f(p)}" stroke="${WHITE}" stroke-opacity="0.75" stroke-width="1" ${NS211}/></pattern>`;
}

export function goalFull(cx, cy, facing, X, { mouth = 7.32, depth = 2.0, hatchId = 'net' } = {}) {
  const P = (v) => X.px(v);
  const back = { right: [-1, 0], left: [1, 0], down: [0, -1], up: [0, 1] }[facing] || [0, 1];
  const ax = -back[1];
  const ay = back[0];
  const hm = mouth / 2;
  const pt = (a, b) => [cx + ax * a + back[0] * b, cy + ay * a + back[1] * b];
  const c1 = pt(-hm, 0);
  const c2 = pt(hm, 0);
  const c3 = pt(hm, depth);
  const c4 = pt(-hm, depth);
  const net = [c1, c2, c3, c4].map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
  const pr = P(3.2);
  const stroke = X.bw ? INK : WHITE;
  return `<g data-kind="goal" data-facing="${facing}" data-mouth="${mouth}"><polygon points="${net}" fill="url(#${hatchId})" stroke="${stroke}" stroke-width="1.5" ${NS211}/><line x1="${f(c1[0])}" y1="${f(c1[1])}" x2="${f(c2[0])}" y2="${f(c2[1])}" stroke="${stroke}" stroke-width="3" ${NS211}/><circle cx="${f(c1[0])}" cy="${f(c1[1])}" r="${f(pr)}" fill="${WHITE}" stroke="${INK}" stroke-width="1.5" ${NS211}/><circle cx="${f(c2[0])}" cy="${f(c2[1])}" r="${f(pr)}" fill="${WHITE}" stroke="${INK}" stroke-width="1.5" ${NS211}/></g>`;
}

export function goalMini(cx, cy, facing, X, s, { mouth = 2, depth = 1.2 } = {}) {
  const P = (v) => X.px(v);
  const back = { right: [-1, 0], left: [1, 0], down: [0, -1], up: [0, 1] }[facing] || [0, 1];
  const ax = -back[1];
  const ay = back[0];
  const mpx = Math.max(mouth * s, 30);
  const dpx = Math.max(depth * s, 12);
  const hm = P(mpx / 2) / 1;
  const D = P(dpx);
  const pt = (a, b) => [cx + ax * a + back[0] * b, cy + ay * a + back[1] * b];
  const c = [pt(-hm, 0), pt(hm, 0), pt(hm, D), pt(-hm, D)];
  const poly = c.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
  const q = P(2.5);
  const posts = c.slice(0, 2).map((p) => `<rect x="${f(p[0] - q)}" y="${f(p[1] - q)}" width="${f(2 * q)}" height="${f(2 * q)}" fill="${INK}"/>`).join('');
  const d = `M${f(c[0][0])},${f(c[0][1])} L${f(c[1][0])},${f(c[1][1])} L${f(c[2][0])},${f(c[2][1])} L${f(c[3][0])},${f(c[3][1])}`;
  return `<g data-kind="miniGoal" data-facing="${facing}" data-mouth="${mouth}"><polygon points="${poly}" fill="${WHITE}" fill-opacity="0.92" stroke="none"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" ${NS211}/>${posts}</g>`;
}

export function disc(cx, cy, X, color = 'orange') {
  const P = (v) => X.px(v);
  const col = X.bw ? WHITE : (color === 'yellow' ? C.coneY : C.cone);
  return `<g data-kind="disc"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(6))}" fill="${col}" stroke="${INK}" stroke-width="1.5" ${NS211}/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(P(2.5))}" fill="none" stroke="${INK}" stroke-width="1.5" ${NS211}/></g>`;
}

export function pole(cx, cy, X) {
  const P = (v) => X.px(v);
  return `<g data-kind="pole"><ellipse cx="${f(cx)}" cy="${f(cy + P(10))}" rx="${f(P(5))}" ry="${f(P(2))}" fill="${INK}" fill-opacity="0.4"/><rect x="${f(cx - P(2))}" y="${f(cy - P(11))}" width="${f(P(4))}" height="${f(P(22))}" rx="${f(P(1))}" fill="${WHITE}" stroke="${INK}" stroke-width="1.5" ${NS211}/><rect x="${f(cx - P(2))}" y="${f(cy - P(11))}" width="${f(P(4))}" height="${f(P(7))}" fill="${X.bw ? INK : C.cone}" stroke="${INK}" stroke-width="1.5" ${NS211}/></g>`;
}

export function mannequin(cx, cy, X, team = null) {
  const P = (v) => X.px(v);
  let fill = WHITE;
  if (team === 'defense') fill = X.bw ? WHITE : C.defense;
  else if (team === 'attack') fill = X.bw ? WHITE : C.attack;
  const body = `M${f(cx - P(7))},${f(cy + P(12))} L${f(cx - P(6))},${f(cy - P(4))} Q${f(cx)},${f(cy - P(7))} ${f(cx + P(6))},${f(cy - P(4))} L${f(cx + P(7))},${f(cy + P(12))} Z`;
  return `<g data-kind="mannequin"><path d="${body}" fill="${fill}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" ${NS211}/><circle cx="${f(cx)}" cy="${f(cy - P(9.5))}" r="${f(P(4.5))}" fill="${fill}" stroke="${INK}" stroke-width="1.5" ${NS211}/></g>`;
}

export function hurdle(cx, cy, X, angle = 0, color = 'yellow') {
  const P = (v) => X.px(v);
  const col = X.bw ? WHITE : (color === 'yellow' ? C.coneY : C.cone);
  return `<g data-kind="hurdle" transform="rotate(${angle} ${f(cx)} ${f(cy)})"><rect x="${f(cx - P(11))}" y="${f(cy - P(2))}" width="${f(P(22))}" height="${f(P(4))}" rx="${f(P(1))}" fill="${col}" stroke="${INK}" stroke-width="1.5" ${NS211}/><circle cx="${f(cx - P(10))}" cy="${f(cy)}" r="${f(P(2.2))}" fill="${INK}"/><circle cx="${f(cx + P(10))}" cy="${f(cy)}" r="${f(P(2.2))}" fill="${INK}"/></g>`;
}

export function ladder(cx, cy, X, s, { lengthM = 4.5, angle = 0 } = {}) {
  const P = (v) => X.px(v);
  const Lpx = Math.max(lengthM * s, 44);
  const Wpx = Math.max(0.5 * s, 10);
  const n = Math.max(4, Math.floor(Lpx / 9));
  const L = P(Lpx);
  const W = P(Wpx);
  const g = [`<g data-kind="ladder" transform="rotate(${angle} ${f(cx)} ${f(cy)})"><rect x="${f(cx - W / 2)}" y="${f(cy - L / 2)}" width="${f(W)}" height="${f(L)}" fill="${WHITE}" fill-opacity="0.25" stroke="none"/>`];
  for (let i = 0; i <= n; i++) {
    const y = cy - L / 2 + L * i / n;
    g.push(`<line x1="${f(cx - W / 2)}" y1="${f(y)}" x2="${f(cx + W / 2)}" y2="${f(y)}" stroke="${X.bw ? INK : C.coneY}" stroke-width="3" ${NS211}/>`);
  }
  g.push(`<line x1="${f(cx - W / 2)}" y1="${f(cy - L / 2)}" x2="${f(cx - W / 2)}" y2="${f(cy + L / 2)}" stroke="${INK}" stroke-width="1.5" ${NS211}/><line x1="${f(cx + W / 2)}" y1="${f(cy - L / 2)}" x2="${f(cx + W / 2)}" y2="${f(cy + L / 2)}" stroke="${INK}" stroke-width="1.5" ${NS211}/></g>`);
  return g.join('');
}

export function bib(cx, cy, X, color) {
  const P = (v) => X.px(v);
  const pts = [[-5, -7], [-2, -7], [0, -3], [2, -7], [5, -7], [7, -3], [5, -1], [5, 7], [-5, 7], [-5, -1], [-7, -3]];
  return `<polygon data-kind="bib" points="${pts.map(([a, b]) => `${f(cx + P(a))},${f(cy + P(b))}`).join(' ')}" fill="${color}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" ${NS211}/>`;
}

export function gate(c1, c2, X, color = 'orange') {
  return `<g data-kind="gate"><line x1="${f(c1[0])}" y1="${f(c1[1])}" x2="${f(c2[0])}" y2="${f(c2[1])}" stroke="${X.bw ? INK : WHITE}" stroke-width="1.5" stroke-dasharray="2 3" ${NS211}/>${cone(c1[0], c1[1], X, color)}${cone(c2[0], c2[1], X, color)}</g>`;
}

export function stripes(x0, y0, x1, y1, X, { orient = 'v', originX = 0 } = {}) {
  const { a, b } = grassColors(X);
  const out = [];
  let i = Math.floor((x0 - originX) / STRIPE_M);
  while (originX + i * STRIPE_M < x1) {
    const left = Math.max(originX + i * STRIPE_M, x0);
    const right = Math.min(originX + (i + 1) * STRIPE_M, x1);
    if (right > left) {
      const fill = i % 2 === 0 ? a : b;
      if (orient === 'v') out.push(`<rect x="${f(left)}" y="${f(y0)}" width="${f(right - left)}" height="${f(y1 - y0)}" fill="${fill}"/>`);
    }
    i++;
  }
  return out.join('');
}

export function pitchMarkings(X, { Lp = PITCH_L, Wp = PITCH_W, color, lw, which = ['outline', 'half', 'circle', 'pa', 'ga', 'spot', 'arcs', 'corners'] } = {}) {
  const col = color || grassColors(X).line;
  const width = lw ?? X.t.line;
  const cy = Wp / 2;
  const o = [];
  const st = `fill="none" stroke="${col}" stroke-width="${width}" ${NS211}`;
  if (which.includes('outline')) o.push(`<rect x="0" y="0" width="${Lp}" height="${Wp}" ${st}/>`);
  if (which.includes('half')) o.push(`<line x1="${Lp / 2}" y1="0" x2="${Lp / 2}" y2="${Wp}" ${st}/>`);
  if (which.includes('circle')) {
    o.push(`<circle cx="${Lp / 2}" cy="${cy}" r="9.15" ${st}/><circle cx="${Lp / 2}" cy="${cy}" r="0.3" fill="${col}" stroke="none"/>`);
  }
  for (const side of [0, 1]) {
    const sx = (d) => (side === 0 ? d : Lp - d);
    if (which.includes('pa')) o.push(`<rect x="${Math.min(sx(0), sx(16.5))}" y="${cy - 20.16}" width="16.5" height="40.32" ${st}/>`);
    if (which.includes('ga')) o.push(`<rect x="${Math.min(sx(0), sx(5.5))}" y="${cy - 9.16}" width="5.5" height="18.32" ${st}/>`);
    if (which.includes('spot')) o.push(`<circle cx="${sx(11)}" cy="${cy}" r="0.3" fill="${col}" stroke="none"/>`);
    if (which.includes('arcs')) {
      const dy = Math.sqrt(9.15 ** 2 - 5.5 ** 2);
      const sw = side === 0 ? 1 : 0;
      o.push(`<path d="M${sx(16.5)},${f(cy - dy)} A9.15,9.15 0 0 ${sw} ${sx(16.5)},${f(cy + dy)}" ${st}/>`);
    }
    if (which.includes('corners')) {
      for (const [yy, sgn] of [[0, 1], [Wp, -1]]) {
        const xEnd = sx(0) + (side === 0 ? 1 : -1);
        const sweep = (side === 0) === (sgn === 1) ? 1 : 0;
        o.push(`<path d="M${xEnd},${yy} A1,1 0 0 ${sweep} ${sx(0)},${yy + sgn}" ${st}/>`);
      }
    }
  }
  return o.join('');
}

export function applyGoalEnd(x, y, goalEnd, Lp = PITCH_L, Wp = PITCH_W) {
  switch (goalEnd) {
    case 'top': return [y, x];
    case 'right': return [Lp - x, y];
    case 'bottom': return [y, Lp - x];
    default: return [x, y]; // left / identity
  }
}
