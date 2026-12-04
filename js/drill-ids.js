/** Resolve drill id aliases (old U13 11v11 names → phase-of-play ids). */

function asList(library) {
  if (Array.isArray(library)) return library;
  if (library?.drills) return library.drills;
  return [];
}

function looksLikeMap(obj) {
  return !!(obj && typeof obj === 'object' && !Array.isArray(obj) && !obj.drills && !obj.id);
}

export function buildAliasMap(drillsDoc = {}) {
  const map = { ...(drillsDoc._drillIdAliases || {}) };
  const list = drillsDoc.drills || (Array.isArray(drillsDoc) ? drillsDoc : []);
  for (const d of list) {
    for (const a of d.aliases || []) map[a] = d.id;
  }
  return map;
}

export function resolveDrillId(id, libraryOrMap = [], aliasMap = {}) {
  if (!id) return id;
  let list;
  let map;
  if (looksLikeMap(libraryOrMap)) {
    map = libraryOrMap;
    list = asList(aliasMap);
  } else {
    list = asList(libraryOrMap);
    map = looksLikeMap(aliasMap) ? aliasMap : {};
  }
  if (map[id]) {
    const mapped = map[id];
    if (!list.length || list.some((d) => d.id === mapped)) return mapped;
  }
  if (list.some((d) => d.id === id)) return id;
  const hit = list.find((d) => (d.aliases || []).includes(id));
  return hit?.id || map[id] || id;
}

/** Accepts findDrill(id, library, map) or findDrill(library, id, map). */
export function findDrill(a, b, c) {
  let id;
  let library;
  let aliasMap = {};
  if (typeof a === 'string') {
    id = a;
    library = b;
    aliasMap = c || {};
  } else if (typeof b === 'string') {
    library = a;
    id = b;
    aliasMap = c || {};
  } else {
    return null;
  }
  const list = asList(library);
  const merged = {
    ...buildAliasMap(Array.isArray(library) ? { drills: list } : (library || {})),
    ...(looksLikeMap(aliasMap) ? aliasMap : {}),
  };
  const resolved = resolveDrillId(id, list, merged);
  return list.find((d) => d.id === resolved) || null;
}

/** True when min/max on the drill include goalkeepers (e.g. 11v11 minPlayers 22 = 20+2). */
export function drillCountsGoalkeepers(drill) {
  if (!drill) return false;
  if (drill.isFull11v11 || drill.ssgFormat === '11v11' || drill.requiresFull11v11) return true;
  const org = drill.organisationNumbers || {};
  const gk = Number(org.gk || 0);
  if (gk <= 0) return false;
  const onPitch = org.totalOnPitch != null
    ? Number(org.totalOnPitch)
    : Number(org.attack || 0) + Number(org.defense || 0) + gk;
  const minP = Number(drill.minPlayers ?? 0);
  return onPitch > 0 && minP >= onPitch;
}

/** Consistent outfield/total bounds so 20 outfield + 2 GK satisfies minPlayers 22. */
export function drillPlayerBounds(drill) {
  const minP = Number(drill?.minPlayers ?? 0);
  const maxP = Number(drill?.maxPlayers ?? 99);
  const org = drill?.organisationNumbers || {};
  const gkInOrg = Number(org.gk || 0);
  const includesGk = drillCountsGoalkeepers(drill);
  const gk = includesGk ? (gkInOrg || Number(drill?.minGoalkeepers || drill?.minGK || 2)) : 0;
  const minOut = drill?.minOutfieldPlayers != null
    ? Number(drill.minOutfieldPlayers)
    : (includesGk ? Math.max(0, minP - gk) : minP);
  const maxOut = includesGk ? Math.max(minOut, maxP - gk) : maxP;
  return {
    minOutfield: minOut,
    maxOutfield: maxOut,
    minTotal: includesGk ? minP : minP,
    maxTotal: includesGk ? maxP : maxP,
    includesGk,
    gk,
  };
}

/** Outfield `players` vs drill min/max. 11v11-style minPlayers may include GKs (22 = 20+2). */
export function playersFitDrill(drill, request, { ignoreRange = false } = {}) {
  if (!drill || ignoreRange) return true;
  const n = Number(request?.players || 0);
  const gk = Number(request?.goalkeepers || 0);
  const b = drillPlayerBounds(drill);
  if (b.includesGk) {
    const total = n + gk;
    if (n >= b.minOutfield && gk >= (b.gk || 0) && total <= b.maxTotal) return true;
    if (total >= b.minTotal && total <= b.maxTotal) return true;
    return n >= b.minOutfield && n <= b.maxOutfield;
  }
  return n >= b.minOutfield && n <= b.maxOutfield;
}

export function isElevenGameDrill(drill) {
  if (!drill) return false;
  const shape = String(drill.organisationNumbers?.shape || drill.numericalRatio?.shape || drill.numbers?.numericalRatio?.shape || '');
  const total = Number(drill.organisationNumbers?.totalOnPitch || drill.numericalRatio?.totalOnPitch || drill.numbers?.referenceSquad || 0);
  const fullShape = /^(11v11|10v10\+2GK)$/i.test(shape) || (total === 22 && /10v10/.test(shape));
  return !!(drill.isFull11v11 || drill.requiresFull11v11 || drill.ssgFormat === '11v11'
    || drill.drillCategory === 'full-11v11'
    || drill.organisationNumbers?.shape === '11v11'
    || fullShape);
  // classified by the drill's own fields only — never by its id string
}

/** Full-pitch 11v11 tools (7.32 goals, penalty/corner areas) — not for U12 and below. */
export function isFullPitchElevenStyle(drill) {
  if (!drill) return false;
  if (isElevenGameDrill(drill) || drill.areaType === 'phase-of-play-11v11') return true;
  const gw = Number(drill.diagram?.pitch?.goalWidthM || drill.diagram?.goalWidthM || 0);
  if (gw >= 7) return true;
  // by the drill's own fields only — never by its id string
  const setup = `${drill.setupId || ''} ${drill.areaType || ''} ${drill.drillCategory || ''}`;
  if (/corner|penalty|cross-and-finish|rest-defence-large|phase-of-play/.test(setup)) return true;
  return false;
}

export function areaFitsField(area, field, diagram) {
  if (!area || !field) return true;
  const L = Number(area.length ?? area.lengthM) || 0;
  const W = Number(area.width ?? area.widthM) || 0;
  const fL = Number(field.lengthM ?? field.length) || 999;
  const fW = Number(field.widthM ?? field.width) || 999;
  if (L <= fL + 0.5 && W <= fW + 0.5) return true;
  if (W <= fL + 0.5 && L <= fW + 0.5) return true; // rotated
  const canvas = diagram?.canvas;
  if (canvas) {
    const cL = Number(canvas.lengthM) || 0;
    const cW = Number(canvas.widthM) || 0;
    if (cL <= fL + 0.5 && cW <= fW + 0.5) return true;
    if (cW <= fL + 0.5 && cL <= fW + 0.5) return true;
  }
  return false;
}
