/** Load the QA coach-request bank, falling back to the starter fixture. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURE_PATH = join(HERE, 'fixtures', 'coach-requests.json');
export const QA_DIR = '/workspace/qa';

export const QA_PREFERRED_PATHS = [
  join(QA_DIR, 'coach-requests.json'),
  join(QA_DIR, 'coach-requests-50.json'),
  join(QA_DIR, 'coach-requests-suite', 'requests.json'),
];

function extractList(raw, path) {
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.requests)) return raw.requests;
  if (raw && Array.isArray(raw.items)) return raw.items;
  throw new Error(`Coach-requests file is not a JSON array or {requests:[]}: ${path}`);
}

function isQaBankName(name) {
  return /^coach-requests.*\.json$/i.test(name) && !/result/i.test(name);
}

export function findQaRequestFile() {
  for (const p of QA_PREFERRED_PATHS) {
    if (existsSync(p)) return p;
  }
  if (existsSync(QA_DIR)) {
    const extra = readdirSync(QA_DIR)
      .filter(isQaBankName)
      .map((n) => join(QA_DIR, n))
      .sort();
    if (extra[0]) return extra[0];
  }
  return null;
}

export function normalizeRequest(raw = {}) {
  const expectIn = raw.expect && typeof raw.expect === 'object' ? raw.expect : {};
  const text = String(raw.text || raw.request || raw.q || '').trim();
  const lang = raw.lang || (/[\u0590-\u05FF]/.test(text) ? 'he' : 'en');
  const clarify = expectIn.clarify ?? raw.expectClarify ?? raw.clarify ?? false;
  return {
    id: String(raw.id || raw.slug || text.slice(0, 40) || 'unnamed'),
    text,
    lang,
    // Brief-format fields are explicit UI inputs. expected* are assertions only.
    age: raw.age || raw.ageCategory || raw.ageGroup || null,
    players: raw.players != null ? Number(raw.players) : null,
    goalkeepers: raw.goalkeepers != null ? Number(raw.goalkeepers)
      : raw.gk != null ? Number(raw.gk) : null,
    duration: raw.duration != null ? Number(raw.duration)
      : raw.durationMin != null ? Number(raw.durationMin) : null,
    expect: {
      moment: expectIn.moment || raw.expectedMoment || null,
      minDrills: expectIn.minDrills ?? raw.minDrills ?? null,
      clarify: !!clarify,
    },
  };
}

export function loadCoachRequests() {
  const qaPath = findQaRequestFile();
  if (qaPath) {
    const list = extractList(JSON.parse(readFileSync(qaPath, 'utf8')), qaPath)
      .filter((r) => r && (r.text || r.request))
      .map(normalizeRequest)
      .filter((r) => r.text);
    return { source: 'qa', path: qaPath, requests: list, warning: null };
  }
  const list = extractList(JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')), FIXTURE_PATH)
    .map(normalizeRequest)
    .filter((r) => r.text);
  const warning = `WARNING: QA coach-requests set not found under ${QA_DIR}/. `
    + `Running ${list.length} starter fixtures only (${FIXTURE_PATH}). `
    + `Place the 50-request set at ${QA_PREFERRED_PATHS[0]} `
    + `or ${QA_PREFERRED_PATHS[2]}.`;
  return { source: 'fixture', path: FIXTURE_PATH, requests: list, warning };
}
