/** Hard part-fit: each session part is filled only from drills tagged for that part. */
import { isElevenGameDrill } from './drill-ids.js';

export const PTP_PARTS = ['P1', 'P2', 'T1', 'T2', 'T3', 'P3', 'P4'];
export const ELEVEN_PARTS = ['activation', 'practice', 'mainTraining', 'finalGame'];

export const NO_SESSION_YET = {
  he: 'עדיין אין אימון כזה. אפשר לבחור נושא אחר או גיל אחר.',
  en: 'There is no such session yet. Please pick another topic or another age.',
};

let tagsDoc = null;
let tagMap = new Map();

export function setPartTags(doc) {
  tagsDoc = doc || null;
  tagMap = new Map((tagsDoc?.drills || []).map((r) => [r.id, r]));
  return tagsDoc;
}

export function ensurePartTags() {
  if (tagsDoc) return tagsDoc;
  try {
    if (globalThis.__INLINE_DATA__?.partTags) return setPartTags(globalThis.__INLINE_DATA__.partTags);
  } catch {}
  return tagsDoc;
}

export function getPartTags() {
  return ensurePartTags();
}

export function isFullPitchEleven(drill) {
  if (!drill) return false;
  const area = drill.areaM || drill.area || {};
  const len = Number(area.length ?? area.lengthM ?? 0);
  const wid = Number(area.width ?? area.widthM ?? 0);
  return isElevenGameDrill(drill) && len >= 100 && wid >= 60;
}

/** Derive fits for a drill that is not in the official tag list (fields only, never the id string). */
export function deriveFits(drill) {
  const fitsPTP = [];
  const fits11v11 = [];
  const role = drill?.slotRole || drill?.declaredSlotRole;
  if (role && PTP_PARTS.includes(role)) fitsPTP.push(role);
  if (role && ELEVEN_PARTS.includes(role)) fits11v11.push(role);
  // part-criteria F1: a full-pitch 11v11 conditioned game belongs in part 4
  if (isFullPitchEleven(drill) && !fits11v11.includes('finalGame')) fits11v11.push('finalGame');
  return { fitsPTP, fits11v11 };
}

export function tagRecord(drillOrId) {
  const id = typeof drillOrId === 'string' ? drillOrId : drillOrId?.id;
  return (id && tagMap.get(id)) || null;
}

export function fitsFor(drill, youth) {
  const rec = tagRecord(drill);
  if (rec) return youth ? (rec.fitsPTP || []) : (rec.fits11v11 || []);
  const d = deriveFits(drill);
  return youth ? d.fitsPTP : d.fits11v11;
}

export function drillFitsPart(drill, part, { youth } = {}) {
  if (!drill || !part) return false;
  ensurePartTags();
  return fitsFor(drill, youth).includes(part);
}

export function filterByPart(drills, part, { youth } = {}) {
  return (drills || []).filter((d) => drillFitsPart(d, part, { youth }));
}

export function noSessionResult(reason = 'part-fit') {
  return { noSession: true, reason, message: { ...NO_SESSION_YET } };
}

export function isNoSession(s) {
  return !s || s.noSession === true;
}
