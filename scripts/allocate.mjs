/**
 * allocate(drill, N, gk) — the ONE deterministic player allocation shared by the generator, the UI and the validators.
 * N = the coach's whole squad (outfield + goalkeepers), gk = goalkeepers in it (0–2).
 * With drill.scaling (the professor's numeric contract) the drill's own rules decide; without it the legacy
 * organisationNumbers / numericalRatio / stations shape is used. Never waiting, never rotation: everybody plays.
 * Returns { units:[{attack,defense,neutrals,gk,targets,areaM}], formatLabel:{he,en}, waiting:0, perArea, equipment }
 * or null when the drill cannot take these numbers (the generator then picks another drill).
 *
 * scaling = { unit:{attack|defense|neutrals|gk:{base,min,max}}, ratio:{attackMinusDefense}, unitSize:{min,max} (incl. GK),
 *   units:{min,max}, surplus:[addNeutral|addTargetPlayer|addToAttack|addToDefense|addUnit],
 *   shortage:[removeNeutral|removeFromAttack|removeFromDefense|removeUnit|useSmallerVariant],
 *   areaPerPlayerM2:{min,max}, gkPolicy: required|optional|none, noGkReplacement: smallGoals|fieldPlayer,
 *   equipmentFormula:{perUnit:{cones,bibs,goals,miniGoals}}, stations?:{count:{min,max}, perStation:{min,max}} }
 */
const allocInt = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);

export function shapeLabel(a, d, n, gk, t) {
  return `${a}v${d}${n ? `+${n}N` : ''}${gk ? `+${gk}GK` : ''}${t ? `+${t}T` : ''}`;
}

function allocLegacyBase(d) {
  const on = d?.organisationNumbers || {};
  const nr = d?.numericalRatio || {};
  const attack = Number(on.attack ?? nr.attack) || 0;
  const defense = Number(on.defense ?? nr.defense) || 0;
  const nv = on.neutrals ?? nr.neutrals ?? (typeof d?.neutral === 'number' ? d.neutral : d?.neutral?.count);
  const neutrals = Math.max(0, allocInt(nv));
  const gk = Number(on.gk ?? ((nr.gkAttack || 0) + (nr.gkDefense || 0))) || 0;
  return { attack: Math.max(1, attack || 3), defense: Math.max(1, defense || 3), neutrals, gk: Math.min(2, gk) };
}

/** Legacy allocation (no scaling): surplus → target player → extra neutral → both teams; zero waiting. */
export function allocatePlayers(total, goalkeepers, base, { maxAreas = 4, singleArea = false, directional = true } = {}) {
  const N = Math.max(1, Number(total) || 1);
  const G = Math.max(0, Math.min(N, Number(goalkeepers) || 0));
  const b = base.attack + base.defense + base.neutrals + base.gk;
  let k = singleArea ? 1 : Math.max(1, Math.round(N / Math.max(b, 4)));
  k = Math.min(k, maxAreas);
  while (k > 1 && N / k < Math.max(4, Math.ceil(b * 0.6))) k -= 1;
  const sizes = Array.from({ length: k }, (_, i) => Math.floor(N / k) + (i < N % k ? 1 : 0));
  let gkLeft = G;
  const used = new Set();
  const perArea = sizes.map((s, i) => {
    const wantGk = base.gk;
    const gk = Math.min(gkLeft, wantGk, s - 2 > 0 ? wantGk : 0);
    gkLeft -= gk;
    const field = s - gk;
    let a = base.attack; let d = base.defense; let n = base.neutrals;
    let t = 0; let extraN = 0; const waiting = 0;
    const f0 = a + d + n;
    if (field >= f0) {
      let surplus = field - f0;
      const tp = directional ? Math.min(2, surplus) : 0; t = tp; surplus -= tp; if (tp) used.add('targetPlayer');
      const en = Math.min(2, surplus); extraN = en; surplus -= en; if (en) used.add('extraNeutral');
      if (surplus > 0) {
        while (surplus >= 2) { a += 1; d += 1; surplus -= 2; }
        if (surplus > 0) { extraN += surplus; used.add('extraNeutral'); }
      }
    } else {
      let deficit = f0 - field;
      while (deficit > 0 && n > 0) { n -= 1; deficit -= 1; }
      while (deficit > 0 && (a > 1 || d > 1)) {
        if (a >= d && a > 1) a -= 1; else if (d > 1) d -= 1; else a -= 1;
        deficit -= 1;
      }
    }
    const neutralsAll = n + extraN;
    const players = a + d + neutralsAll + t + waiting + gk;
    return { areaId: `pitch-${i + 1}`, role: 'main', players, total: players, active: true, shape: shapeLabel(a, d, neutralsAll, gk, t), breakdown: { attack: a, defense: d, neutrals: neutralsAll, gk, targetPlayer: t, waiting } };
  });
  let sum = perArea.reduce((x, p) => x + p.players, 0);
  let i = 0;
  while (sum < N) { const p = perArea[i % perArea.length]; p.breakdown.attack += 1; p.players += 1; p.total += 1; sum += 1; i += 1; }
  while (sum > N) { const p = perArea.find((x) => x.breakdown.attack > 1) || perArea[0]; p.breakdown.attack -= 1; p.players -= 1; p.total -= 1; sum -= 1; }
  for (const p of perArea) { const bd = p.breakdown; p.shape = shapeLabel(bd.attack, bd.defense, bd.neutrals, bd.gk, bd.targetPlayer); }
  const surplusHandling = ['targetPlayer', 'extraNeutral'].find((x) => used.has(x)) || 'targetPlayer';
  return { perArea, surplusHandling, active: N, waiting: 0, gkUnused: gkLeft };
}

export function formatLabelFor(units) {
  if (!units?.length) return { he: '', en: '' };
  const u = units[0];
  const same = units.every((x) => x.attack === u.attack && x.defense === u.defense && x.neutrals === u.neutrals && x.gk === u.gk && (x.targets || 0) === (u.targets || 0));
  const core = (x, he) => (x.station ? (he ? `תחנה של ${x.attack}` : `station of ${x.attack}`)
    : `${x.attack}${he ? ' נגד ' : 'v'}${x.defense}${x.neutrals ? (he ? ` + ${x.neutrals === 1 ? 'נייטרל' : `${x.neutrals} נייטרלים`}` : ` +${x.neutrals}N`) : ''}${x.targets ? (he ? ` + ${x.targets === 1 ? 'שחקן מטרה' : `${x.targets} שחקני מטרה`}` : ` +${x.targets}T`) : ''}${x.gk ? (he ? ` + ${x.gk === 1 ? 'שוער' : `${x.gk} שוערים`}` : ` +${x.gk}GK`) : ''}`);
  const one = (he) => (same ? `${units.length > 1 ? `${units.length} × ` : ''}${core(u, he)}` : units.map((x) => core(x, he)).join(' | '));
  return { he: one(true), en: one(false) };
}

function allocToPerArea(units) {
  return units.map((u, i) => {
    const players = u.attack + u.defense + u.neutrals + u.gk + (u.targets || 0);
    return { areaId: `pitch-${i + 1}`, role: u.station ? 'station' : 'main', players, total: players, active: true, shape: shapeLabel(u.attack, u.defense, u.neutrals, u.gk, u.targets || 0), areaM: u.areaM, breakdown: { attack: u.attack, defense: u.defense, neutrals: u.neutrals, gk: u.gk, targetPlayer: u.targets || 0, waiting: 0 } };
  });
}

function allocScaleArea(areaM, players, perM2) {
  const L0 = Number(areaM?.length ?? areaM?.lengthM) || 0; const W0 = Number(areaM?.width ?? areaM?.widthM) || 0;
  if (!(L0 > 0 && W0 > 0) || !perM2) return L0 && W0 ? { length: L0, width: W0 } : null;
  const per = (L0 * W0) / Math.max(1, players);
  const target = Math.min(Number(perM2.max) || per, Math.max(Number(perM2.min) || per, per));
  const f = Math.sqrt((target * players) / (L0 * W0));
  return { length: Math.round(L0 * f), width: Math.round(W0 * f) };
}

function allocFillUnit(sc, size, gkHere, ratio) {
  // Deterministic search over the allowed moves; the cheapest by the professor's ordered lists wins
  // (earlier op = cheaper). Attack/defense move in pairs so attackMinusDefense is preserved.
  const u = sc.unit || {};
  const lim = (k) => ({ base: allocInt(u[k]?.base), min: allocInt(u[k]?.min ?? u[k]?.base), max: allocInt(u[k]?.max ?? u[k]?.base) });
  const A = lim('attack'); const D = lim('defense'); const Nn = lim('neutrals');
  const sur = sc.surplus || []; const sho = sc.shortage || [];
  const rank = (list, ops) => { const i = Math.min(...ops.map((o) => list.indexOf(o)).filter((x) => x >= 0)); return Number.isFinite(i) ? i + 1 : null; };
  const rN = rank(sur, ['addNeutral']); const rT = rank(sur, ['addTargetPlayer']); const rUp = rank(sur, ['addToAttack', 'addToDefense']);
  const rNd = rank(sho, ['removeNeutral']); const rDn = rank(sho, ['removeFromAttack', 'removeFromDefense']); const rSm = rank(sho, ['useSmallerVariant']);
  const field = size - gkHere;
  let best = null;
  for (let k = -12; k <= 12; k++) {
    if (k > 0 && !rUp) continue;
    if (k < 0 && !rDn && !rSm) continue;
    const a = A.base + k; const d = D.base + k;
    if (a > A.max || d > D.max) continue;
    const small = a < A.min || d < D.min;
    if (a < 1 || d < 1 || (small && !rSm)) continue;
    for (let t = 0; t <= (rT ? 2 : 0); t++) {
      const n = field - a - d - t;
      if (n < 0 || n > Nn.max || (n < Nn.min && !rSm)) continue;
      if (n > Nn.base && !rN) continue;
      if (n < Nn.base && !rNd && !rSm) continue;
      const cost = (n > Nn.base ? rN * (n - Nn.base) : n < Nn.base ? (rNd || rSm) * (Nn.base - n) : 0)
        + t * (rT || 0) + (k > 0 ? rUp * 2 * k : k < 0 ? (small ? rSm : (rDn || rSm)) * -2 * k : 0);
      if (!best || cost < best.cost || (cost === best.cost && Math.abs(k) < Math.abs(best.k))) best = { cost, k, x: { attack: a, defense: d, neutrals: n, gk: gkHere, targets: t } };
    }
  }
  if (!best) return null;
  if (ratio != null && best.x.attack - best.x.defense !== ratio) return null;
  return best.x;
}

function allocScaled(drill, N, G, maxSide = null) {
  const sc = drill.scaling;
  if (sc.stations) {
    const c = sc.stations.count || {}; const per = sc.stations.perStation || {};
    for (let k = allocInt(c.min, 1); k <= allocInt(c.max, 8); k++) {
      const lo = Math.floor(N / k); const hi = Math.ceil(N / k);
      if (lo < allocInt(per.min, 1) || hi > allocInt(per.max, 99)) continue;
      const units = Array.from({ length: k }, (_, i) => ({ station: true, attack: lo + (i < N % k ? 1 : 0), defense: 0, neutrals: 0, gk: 0, targets: 0 }));
      return allocFinish(drill, units);
    }
    return null;
  }
  const u = sc.unit || {};
  const ratio = sc.ratio?.attackMinusDefense != null ? allocInt(sc.ratio.attackMinusDefense) : null;
  const gkBase = allocInt(u.gk?.base);
  const policy = sc.gkPolicy || (gkBase ? 'optional' : 'none');
  const sizeMin = allocInt(sc.unitSize?.min, 1); const sizeMax = allocInt(sc.unitSize?.max, 99);
  const kMin = Math.max(1, allocInt(sc.units?.min, 1));
  let kMax = Math.max(kMin, allocInt(sc.units?.max, 1));
  const canAddUnit = (sc.surplus || []).includes('addUnit');
  const canRemoveUnit = (sc.shortage || []).includes('removeUnit');
  const baseSize = allocInt(u.attack?.base) + allocInt(u.defense?.base) + allocInt(u.neutrals?.base) + gkBase;
  const kIdeal = Math.max(kMin, Math.min(kMax, Math.round(N / Math.max(1, baseSize))));
  // deterministic order: the ideal unit count first, then fewer (if removeUnit) / more (if addUnit)
  const order = [kIdeal];
  for (let dk = 1; dk <= 8; dk++) {
    if (canRemoveUnit || kIdeal - dk >= kMin) order.push(kIdeal - dk);
    if (canAddUnit || kIdeal + dk <= kMax) order.push(kIdeal + dk);
  }
  for (const k of order) {
    if (k < 1 || (!canRemoveUnit && k < kMin) || (!canAddUnit && k > kMax)) continue;
    const sizes = Array.from({ length: k }, (_, i) => Math.floor(N / k) + (i < N % k ? 1 : 0));
    if (sizes.some((s) => s < sizeMin || s > sizeMax)) continue;
    let gkLeft = G; const units = [];
    for (const s of sizes) {
      let gkHere = 0;
      if (policy !== 'none' && gkBase) {
        gkHere = Math.min(gkBase, gkLeft); gkLeft -= gkHere;
        // a missing keeper: small goals (no keeper) or a field player goes in goal
        if (gkHere < gkBase && policy === 'required' && sc.noGkReplacement === 'fieldPlayer') gkHere = gkBase;
        if (gkHere < gkBase && policy === 'required' && sc.noGkReplacement !== 'smallGoals' && sc.noGkReplacement !== 'fieldPlayer') { units.length = 0; break; }
      }
      const x = allocFillUnit(sc, s, gkHere, ratio);
      if (!x) { units.length = 0; break; }
      units.push(x);
    }
    // opts.maxSide: the largest team allowed on one pitch incl. its keeper (youth: 7 for U9–U10, 9 for U11–U12)
    if (units.length === k && maxSide && units.some((x) => Math.max(x.attack, x.defense) + (x.gk ? 1 : 0) > maxSide)) continue;
    if (units.length === k) return allocFinish(drill, units);
  }
  return null;
}

function allocFinish(drill, units) {
  const sc = drill.scaling || {};
  for (const x of units) {
    const p = x.attack + x.defense + x.neutrals + x.gk + (x.targets || 0);
    x.areaM = allocScaleArea(drill.areaM, p, sc.areaPerPlayerM2);
  }
  const per = sc.equipmentFormula?.perUnit || null;
  const equipment = per ? Object.fromEntries(Object.entries(per).map(([k, v]) => [k, allocInt(v) * units.length])) : null;
  return { units, formatLabel: formatLabelFor(units), waiting: 0, perArea: allocToPerArea(units), equipment, surplusHandling: units.some((x) => x.targets) ? 'targetPlayer' : 'extraNeutral', active: units.reduce((s, x) => s + x.attack + x.defense + x.neutrals + x.gk + (x.targets || 0), 0), source: 'scaling' };
}

export function allocate(drill, N, gk = 0, opts = {}) {
  const total = Math.max(1, allocInt(N, 1));
  const G = Math.max(0, Math.min(2, allocInt(gk)));
  if (drill?.scaling) return allocScaled(drill, total, G, opts.maxSide || null);
  const base = opts.base || allocLegacyBase(drill);
  const a = allocatePlayers(total, G, base, opts);
  const units = a.perArea.map((p) => ({ attack: p.breakdown.attack, defense: p.breakdown.defense, neutrals: p.breakdown.neutrals, gk: p.breakdown.gk, targets: p.breakdown.targetPlayer || 0, areaM: null }));
  return { ...a, units, formatLabel: formatLabelFor(units), waiting: 0, source: 'legacy' };
}

/**
 * allocateRelaxed — never null. Used when the coach's N does not fit a drill's own scaling contract and the
 * generator must still build a block (v2.4: never message-only). Relaxation order, each step stays zero-waiting:
 *   level 0  the drill's own scaling (exactly allocate())
 *   level 1  more / fewer units allowed (addUnit, removeUnit, useSmallerVariant, addNeutral)
 *   level 2  the nearest unit-size variant: unitSize and neutral limits widened (units of 2+ players)
 *   level 3  best fit with the legacy base shape: everybody plays, surplus → target player / extra neutral / both teams
 * Returns { alloc, level }.
 */
export function allocateRelaxed(drill, N, gk = 0, opts = {}) {
  const exact = allocate(drill, N, gk, opts);
  if (exact) return { alloc: exact, level: 0 };
  const sc = drill?.scaling;
  if (sc && !sc.stations) {
    const uniq = (a) => [...new Set(a)];
    const l1 = { ...sc,
      surplus: uniq([...(sc.surplus || []), 'addNeutral', 'addUnit']),
      shortage: uniq([...(sc.shortage || []), 'removeNeutral', 'removeUnit', 'useSmallerVariant']),
      units: { min: 1, max: Math.max(allocInt(sc.units?.max, 1), 8) } };
    const a1 = allocate({ ...drill, scaling: l1 }, N, gk, opts);
    if (a1) return { alloc: a1, level: 1 };
    const u = sc.unit || {};
    const wide = (k) => (u[k] ? { ...u[k], min: 0, max: Math.max(allocInt(u[k].max), allocInt(u[k].base) + 6) } : u[k]);
    const l2 = { ...l1, unitSize: { min: 2, max: 99 },
      unit: { ...u, attack: u.attack ? { ...u.attack, min: 1, max: Math.max(allocInt(u.attack.max), allocInt(u.attack.base) + 6) } : u.attack,
        defense: u.defense ? { ...u.defense, min: 1, max: Math.max(allocInt(u.defense.max), allocInt(u.defense.base) + 6) } : u.defense,
        neutrals: wide('neutrals') },
      gkPolicy: sc.gkPolicy === 'required' ? 'optional' : sc.gkPolicy,
      ratio: undefined };
    const a2 = allocate({ ...drill, scaling: l2 }, N, gk, opts);
    if (a2) return { alloc: a2, level: 2 };
  }
  return { alloc: allocate({ ...drill, scaling: undefined }, N, gk, opts), level: 3 };
}
