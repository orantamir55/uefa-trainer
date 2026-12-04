/**
 * Overlay a merged HE+EN batch onto a library session_framework document.
 *
 * Root cause of the v2.7 gap: the load path copied a whitelist of text/diagram
 * fields and some flattened `numbers.*` keys, but it dropped `progressions`,
 * left `equipmentCounts` at the 1e top-level values (the merge stores them
 * under `numbers.equipmentCounts`), omitted `numbers.referenceSquad` /
 * `allActiveAt22` / `perStation`, and collapsed `stations.playersPerStation`
 * lists to the first number.
 *
 * This helper copies EVERY field of every merged drill onto the library drill
 * (or appends a new one). Keys nested under `numbers` or `library` are also
 * flattened to the library top level, without collapsing arrays.
 * Does not write or read the 1e live file.
 */
export function deepClone(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}


/** Array of {he,en} strings (batch coachingPoints) → library { he: [], en: [] }. */
export function isBilingualPair(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const keys = Object.keys(x);
  return keys.length > 0 && keys.every((k) => k === 'he' || k === 'en');
}
export function bilingualListToLangLists(v) {
  if (!Array.isArray(v) || !v.length || !v.every(isBilingualPair)) return v;
  return { he: v.map((x) => x.he ?? x.en ?? ''), en: v.map((x) => x.en ?? x.he ?? '') };
}
export function langListsToBilingualList(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  if (!Array.isArray(v.he) && !Array.isArray(v.en)) return v;
  const he = v.he || [];
  const en = v.en || [];
  const n = Math.max(he.length, en.length);
  return Array.from({ length: n }, (_, i) => ({ he: he[i] ?? en[i] ?? '', en: en[i] ?? he[i] ?? '' }));
}
function normalizeComparable(v) {
  const lists = bilingualListToLangLists(v);
  if (lists !== v) return lists;
  const fromLang = langListsToBilingualList(v);
  if (fromLang !== v) return bilingualListToLangLists(fromLang);
  return v;
}

/** Library-shaped drill: flatten `numbers` / `library` wrappers, keep the wrappers too. */
export function flattenMergedDrill(d) {
  const out = deepClone(d) || {};
  if (out.numbers && typeof out.numbers === 'object' && !Array.isArray(out.numbers)) {
    for (const [k, v] of Object.entries(out.numbers)) {
      if (out[k] === undefined) out[k] = deepClone(v);
    }
    if (out.numbers.equipmentCounts) out.equipmentCounts = deepClone(out.numbers.equipmentCounts);
    if (out.numbers.stations) out.stations = deepClone(out.numbers.stations);
    if (out.numbers.perStation !== undefined) out.perStation = deepClone(out.numbers.perStation);
    if (out.numbers.referenceSquad !== undefined) out.referenceSquad = deepClone(out.numbers.referenceSquad);
    if (out.numbers.allActiveAt22 !== undefined) out.allActiveAt22 = deepClone(out.numbers.allActiveAt22);
  }
  if (out.library && typeof out.library === 'object' && !Array.isArray(out.library)) {
    for (const [k, v] of Object.entries(out.library)) {
      if (out[k] === undefined) out[k] = deepClone(v);
    }
  }
  if (out.objective != null && out.objectives === undefined) out.objectives = deepClone(out.objective);
  if (out.source == null && out.sourceType) out.source = out.sourceType;
  if (out.source == null && Array.isArray(out.references) && out.references.length) out.source = 'original';
  // Official batches store §11.2 intervals under `timings` (same shape as library workRest).
  if (out.workRest == null && out.timings && typeof out.timings === 'object') out.workRest = deepClone(out.timings);
  for (const k of Object.keys(out)) out[k] = bilingualListToLangLists(out[k]);
  return out;
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Deep-merge plain objects. Arrays and scalars from `b` win. */
export function deepMergeObjects(a, b) {
  if (b === undefined) return deepClone(a);
  if (!isPlainObject(a) || !isPlainObject(b)) return deepClone(b);
  const out = deepClone(a);
  for (const [k, v] of Object.entries(b)) {
    out[k] = (isPlainObject(out[k]) && isPlainObject(v)) ? deepMergeObjects(out[k], v) : deepClone(v);
  }
  return out;
}

/** If the override's rules is a string, store it in rules.text and keep library rules.scoring. */
export function mergeRulesField(libraryRules, incoming) {
  if (typeof incoming === 'string') {
    const base = isPlainObject(libraryRules) ? deepClone(libraryRules) : {};
    base.text = incoming;
    return base;
  }
  if (incoming == null) return libraryRules == null ? incoming : deepClone(libraryRules);
  if (isPlainObject(libraryRules) && isPlainObject(incoming)) return deepMergeObjects(libraryRules, incoming);
  return deepClone(incoming);
}

/** Merge fields win. Library-only keys (phaseRoles, _source, …) are kept when the merge has no value. */
export function applyMergedDrill(libDrill, mergedDrill) {
  const inc = flattenMergedDrill(mergedDrill);
  const out = libDrill ? deepClone(libDrill) : {};
  for (const [k, v] of Object.entries(inc)) {
    if (k === 'rules') out.rules = mergeRulesField(out.rules, v);
    else if (isPlainObject(out[k]) && isPlainObject(v)) out[k] = deepMergeObjects(out[k], v);
    else out[k] = deepClone(v);
  }
  if (mergedDrill.numbers) {
    out.numbers = isPlainObject(out.numbers)
      ? deepMergeObjects(out.numbers, mergedDrill.numbers)
      : deepClone(mergedDrill.numbers);
  }
  if (inc.stations) out.stations = deepClone(inc.stations);
  if (inc.progressions) out.progressions = deepClone(inc.progressions);
  if (inc.equipmentCounts) out.equipmentCounts = deepClone(inc.equipmentCounts);
  return out;
}

export function overlayBatches(baseDoc, batches, { applyDiagramOverrides = true } = {}) {
  const lib = deepClone(baseDoc);
  if (!Array.isArray(lib.drills)) lib.drills = [];
  const by = new Map(lib.drills.map((d, i) => [d.id, i]));
  const applied = [];
  for (const batch of batches) {
    for (const d of batch.drills || []) {
      if (!d?.id) continue;
      const i = by.get(d.id);
      if (i == null) {
        lib.drills.push(applyMergedDrill({}, d));
        by.set(d.id, lib.drills.length - 1);
        applied.push({ id: d.id, action: 'add' });
      } else {
        lib.drills[i] = applyMergedDrill(lib.drills[i], d);
        applied.push({ id: d.id, action: 'replace-fields' });
      }
    }
    if (applyDiagramOverrides && batch.diagramOverrides) {
      for (const [id, ov] of Object.entries(batch.diagramOverrides)) {
        const i = by.get(id);
        const dg = ov && (ov.diagram || ov);
        if (i != null && dg && typeof dg === 'object') {
          lib.drills[i].diagram = deepClone(dg);
          // A version:2 diagram requires essence for pin. Overrides do not include
          // new wording; if the live drill has no essence, reuse its official name.
          if (lib.drills[i].essence == null && lib.drills[i].name) {
            lib.drills[i].essence = deepClone(lib.drills[i].name);
          }
          applied.push({ id, action: 'diagram-override' });
        }
      }
    }
  }
  return { library: lib, applied };
}

export function walkFieldPaths(obj, prefix = '') {
  const out = [];
  if (obj == null || typeof obj !== 'object') {
    if (prefix) out.push([prefix, obj]);
    return out;
  }
  if (Array.isArray(obj)) {
    // Compare arrays as a whole (coachingPoints, playersPerStation, perStation).
    out.push([prefix, obj]);
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v != null && typeof v === 'object' && !Array.isArray(v)) out.push(...walkFieldPaths(v, p));
    else out.push([p, v]);
  }
  return out;
}

export function getPath(obj, path) {
  let cur = obj;
  for (const part of String(path).split('.')) {
    if (cur == null || typeof cur !== 'object' || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Value of a merged field on a loaded library/standalone drill, allowing numbers.* flattening. */
export function loadedValue(loaded, path) {
  const direct = getPath(loaded, path);
  if (direct !== undefined) return direct;
  if (path.startsWith('numbers.')) return getPath(loaded, path.slice('numbers.'.length));
  if (path.startsWith('library.')) return getPath(loaded, path.slice('library.'.length));
  if (path === 'objective') {
    const o = loaded?.objectives ?? loaded?.objective;
    return o;
  }
  if (path === 'nameEn') return loaded?.name?.en ?? loaded?.nameEn;
  return undefined;
}

export function sameJson(a, b) {
  return JSON.stringify(normalizeComparable(a)) === JSON.stringify(normalizeComparable(b));
}
