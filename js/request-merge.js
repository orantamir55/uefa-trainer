import { normalizeMoment } from './topic.js';
/** Merge defaults < parsed text < explicit chip selections. Never re-inject default birthYear. */

const CHIP_FIELDS = [
  'ageCategory', 'ageGroup', 'birthYear', 'players', 'goalkeepers', 'coaches',
  'durationMin', 'formatId', 'gameSize', 'gameMoment', 'principle', 'subPrinciple',
  'pitchType', 'detailDepth', 'prefer11v11', 'theme',
  'taxonomyCategory', 'taxonomySubCategory',
];

export function stripDefaultBirthYear(defaults = {}) {
  const d = { ...defaults };
  delete d.birthYear;
  return d;
}

export function explicitFromChipSources(request, chipSources = {}) {
  const out = {};
  if (!request) return out;
  for (const [k, src] of Object.entries(chipSources || {})) {
    if (src === 'selected' && request[k] != null) out[k] = request[k];
  }
  // age chip always writes both ids
  if (out.ageCategory && out.ageGroup == null) out.ageGroup = out.ageCategory;
  return out;
}

/**
 * defaults fill unfilled fields only.
 * parsed (free-text detections) override defaults.
 * explicit chip selections override parsed.
 */
export function mergeRequest({ defaults = {}, parsed = {}, request = {}, chipSources = {} } = {}) {
  const base = stripDefaultBirthYear(defaults);
  // Default topic fields would make every plan look "understood" (e.g. oop-keep-compact).
  // Only keep them when the parser or an explicit chip actually set them.
  const TOPIC_FIELDS = ['gameMoment', 'principle', 'subPrinciple', 'theme', 'taxonomyCategory', 'taxonomySubCategory'];
  const explicit = explicitFromChipSources(request, chipSources);
  for (const f of TOPIC_FIELDS) {
    if (parsed[f] == null && explicit[f] == null) delete base[f];
  }
  const merged = { ...base, ...parsed, ...explicit };
  // If age category changed away from the default and no explicit/parsed birthYear, drop default year
  if (merged.birthYear != null && defaults.birthYear != null
      && Number(merged.birthYear) === Number(defaults.birthYear)
      && parsed.birthYear == null && explicit.birthYear == null
      && merged.ageCategory && merged.ageCategory !== defaults.ageCategory) {
    delete merged.birthYear;
  }
  if (explicit.ageCategory && explicit.birthYear == null && parsed.birthYear == null) {
    delete merged.birthYear;
  }
  if (merged.gameMoment) merged.gameMoment = normalizeMoment(merged.gameMoment) || merged.gameMoment;
  return merged;
}

function ageAllowsFull11(detected = {}) {
  const y = Number(detected.ageYears);
  if (!Number.isNaN(y) && y > 0) return y >= 13;
  const cat = String(detected.ageCategory || detected.ageGroup || '');
  if (/U9(?:-U10)?$|U10|U11|U12|U11-U12/i.test(cat)) return false;
  if (/U1[3-9]|U15-U16|U17-U19|senior/i.test(cat)) return true;
  return false;
}

export function detectedHasObjective(detected = {}) {
  const explicit11 = !!(detected.prefer11v11 || detected.formatId === 'eleven-v-eleven' || detected.gameSize === '11v11');
  return !!(detected.gameMoment || detected.principle || detected.subPrinciple || detected.taxonomyCategory || (explicit11 && ageAllowsFull11(detected)));
}

/**
 * v2.4 binding rule: a request with no recognisable topic still returns a full session. It is built on the general
 * moment («general» → the in-possession family) and carries this honest note on top of the plan.
 */
export const DEFAULT_OBJECTIVE_MOMENT = 'general';
export const DEFAULT_OBJECTIVE_NOTE = Object.freeze({
  he: 'לא זיהינו נושא בבקשה, ולכן בנינו אימון כללי עם הכדור. אפשר לכתוב נושא (למשל «יציאה מלחץ» או «לחץ גבוה») ולקבל אימון בנושא הזה.',
  en: 'No topic was recognised in the request, so this is a general on-the-ball session. Name a topic (e.g. “playing out under pressure”) to get a session on it.',
});

export { CHIP_FIELDS };
