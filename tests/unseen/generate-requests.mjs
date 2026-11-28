/** Independent unseen-request bank. Built from taxonomy synonyms × templates, not from the public suite. */

import { getTaxonomyIndex, coverageGaps } from '../../js/taxonomy.js';

export function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveUnseenSeed() {
  if (process.env.UNSEEN_SEED) return Number(process.env.UNSEEN_SEED);
  if (process.env.GITHUB_RUN_ID) return Number(process.env.GITHUB_RUN_ID) || Date.now();
  if (process.env.CI) return Date.now();
  return 20261111;
}

const AGE_PHRASES = [
  { phrase: { he: 'U13', en: 'U13' }, ageCategory: 'U13', ageYears: 13 },
  { phrase: { he: 'U12', en: 'U12' }, ageCategory: 'U12', ageYears: 12 },
  { phrase: { he: 'U11', en: 'U11' }, ageCategory: 'U11', ageYears: 11 },
  { phrase: { he: 'U9', en: 'U9' }, ageCategory: 'U9-U10', ageYears: 9 },
  { phrase: { he: 'U10', en: 'U10' }, ageCategory: 'U9-U10', ageYears: 10 },
  { phrase: { he: 'U14', en: 'U14' }, ageCategory: 'U14', ageYears: 14 },
  { phrase: { he: 'U16', en: 'U16' }, ageCategory: 'U15-U16', ageYears: 16 },
  { phrase: { he: 'U15', en: 'U15' }, ageCategory: 'U15-U16', ageYears: 15 },
  { phrase: { he: 'U17', en: 'U17' }, ageCategory: 'U17-U19', ageYears: 17 },
  { phrase: { he: 'U19', en: 'U19' }, ageCategory: 'U17-U19', ageYears: 19 },
  { phrase: { he: 'בוגרים', en: 'senior' }, ageCategory: 'senior', ageYears: 21 },
  { phrase: { he: 'טרום א׳', en: 'trom alef' }, ageCategory: 'U11', ageYears: 11 },
  { phrase: { he: 'ילדים ב׳', en: 'yeladim bet' }, ageCategory: 'U13', ageYears: 13 },
  { phrase: { he: 'U10-U11', en: 'U10-U11' }, ageCategory: 'U9-U10', ageYears: 10 },
  { phrase: { he: 'u8/u9', en: 'u8/u9' }, ageCategory: 'U9-U10', ageYears: 9, clampFrom: 'U8' },
];

const PLAYER_PHRASES = [
  { he: '14 שחקנים', en: '14 players', players: 14, goalkeepers: null },
  { he: '16 שחקנים', en: '16 players', players: 16, goalkeepers: null },
  { he: '18 שחקנים', en: '18 players', players: 18, goalkeepers: null },
  { he: '20 שדה ו-2 שוערים', en: '20 outfield and 2 goalkeepers', players: 20, goalkeepers: 2 },
  { he: '22 כולל שוערים', en: '22 players including keepers', players: 20, goalkeepers: 2 },
  { he: 'עשרים שחקני שדה ושני שוערים', en: 'twenty outfield and two keepers', players: 20, goalkeepers: 2 },
  { he: '16+1', en: '16+1', players: 16, goalkeepers: 1 },
  { he: '18+2', en: '18+2', players: 18, goalkeepers: 2 },
  { he: '12 שחקנים בלי שוערים', en: '12 players without keepers', players: 12, goalkeepers: 0 },
  { he: '14 שחקנים ושוער אחד', en: '14 players and one goalkeeper', players: 14, goalkeepers: 1 },
  { he: '10 שחקנים שני שוערים', en: '10 players, 2 GKs', players: 10, goalkeepers: 2 },
];

const DURATION_PHRASES = [
  { he: '75 דק׳', en: '75 minutes', durationMin: 75 },
  { he: 'שעה', en: 'an hour', durationMin: 60 },
  { he: 'שעה וחצי', en: 'hour and a half', durationMin: 90 },
  { he: 'שעתיים', en: 'two hours', durationMin: 120 },
  { he: '90 דקות', en: '90 min', durationMin: 90 },
  { he: 'שעה ורבע', en: '75 minutes', durationMin: 75 },
  { he: '45 דק', en: '45 minutes', durationMin: 45 },
  { he: 'רבע שעה', en: 'a quarter of an hour', durationMin: 45, raw: 15 }, // clamped
];

const HE_TEMPLATES = [
  (topic, age, players, dur) => `אימון ${topic} ל${age}, ${players}, ${dur}`,
  (topic, age, players, dur) => `${topic} — ${age} ${players} ${dur}`,
  (topic, age, players, dur) => `אני רוצה אימון על ${topic} לגיל ${age}, ${players}, ${dur}`,
  (topic, age, players, dur) => `תבנה אימון ${topic} ${age} עם ${players} ל${dur}`,
  (topic, age, players, dur) => `${age} ${topic} ${players} ${dur}`,
];
const EN_TEMPLATES = [
  (topic, age, players, dur) => `${topic} session for ${age}, ${players}, ${dur}`,
  (topic, age, players, dur) => `I need a ${topic} training, ${age}, ${players}, ${dur}`,
  (topic, age, players, dur) => `${age} ${topic} ${players} ${dur}`,
  (topic, age, players, dur) => `Please build a session on ${topic} for ${age} with ${players}, ${dur}`,
  (topic, age, players, dur) => `Work on ${topic}. ${age}. ${players}. ${dur}.`,
];

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function addNoise(text, lang, rng) {
  let s = text;
  // Missing geresh is real coach input; keep digits, U-labels and counts intact (structural fields).
  if (rng() < 0.45 && lang === 'he') s = s.replace(/[׳’'״]/g, '');
  if (rng() < 0.15 && lang === 'he') s = `בבקשה ${s}`;
  if (rng() < 0.15 && lang === 'en') s = `please ${s}`;
  if (rng() < 0.3) {
    // typo only in filler words, never in the topic synonym, age, counts or duration
    const fillers = lang === 'he'
      ? ['בבקשה', 'תבנה', 'אימון', 'לגיל']
      : ['please', 'session', 'training', 'build'];
    for (const f of fillers) {
      if (s.includes(f) && rng() < 0.5) {
        const i = 1;
        s = s.replace(f, f.slice(0, i) + f.slice(i + 1));
        break;
      }
    }
  }
  return s;
}

function uniqueSyns(rec, lang) {
  const bag = [...((rec.synonyms && rec.synonyms[lang]) || [])];
  if (rec.label?.[lang]) bag.unshift(rec.label[lang]);
  const out = [];
  const seen = new Set();
  for (const s of bag) {
    const t = String(s || '').trim();
    if (t.length < 3) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/**
 * ≥ perCategory paraphrases for each of the 15 categories, Hebrew and English,
 * covering subs (and some category-level requests), ages, player/GK wording and durations.
 */
export function generateUnseenBank({ seed, perCategory = 50 } = {}) {
  const idx = getTaxonomyIndex();
  if (!idx) throw new Error('taxonomy index is not loaded');
  const rng = mulberry32(Number(seed) || 20261111);
  const gaps = new Set(coverageGaps());
  const items = [];
  let n = 0;
  for (const cat of idx.categories) {
    const subs = (idx.subCategories || []).filter((s) => s.categoryId === cat.id);
    const pool = [{ rec: cat, subId: null }, ...subs.map((s) => ({ rec: s, subId: s.id }))];
    for (let i = 0; i < perCategory; i++) {
      const lang = i % 2 === 0 ? 'he' : 'en';
      const target = pool[i % pool.length];
      const syns = uniqueSyns(target.rec, lang);
      const topic = syns.length ? pick(rng, syns) : (target.rec.label?.[lang] || cat.id);
      const age = AGE_PHRASES[i % AGE_PHRASES.length];
      const players = PLAYER_PHRASES[i % PLAYER_PHRASES.length];
      const dur = DURATION_PHRASES[i % DURATION_PHRASES.length];
      const tmpl = lang === 'he' ? HE_TEMPLATES[i % HE_TEMPLATES.length] : EN_TEMPLATES[i % EN_TEMPLATES.length];
      const raw = tmpl(topic, age.phrase[lang], players[lang], dur[lang]);
      const text = addNoise(raw, lang, rng);
      items.push({
        id: `unseen-${cat.id}-${String(i).padStart(2, '0')}`,
        text,
        lang,
        categoryId: cat.id,
        subCategoryId: target.subId,
        expectedAge: age.ageCategory,
        expectedAgeYears: age.ageYears,
        expectedClampFrom: age.clampFrom || null,
        expectedPlayers: players.players,
        expectedGoalkeepers: players.goalkeepers,
        expectedDuration: dur.durationMin,
        subIsGap: !!(target.subId && gaps.has(target.subId)),
        seedIndex: i,
      });
      n += 1;
    }
  }
  return items;
}

/** Per-category split into even (dev) and odd (held-out) halves after a seeded shuffle within the category. */
export function splitDevHeldOut(items, seed) {
  const rng = mulberry32((Number(seed) || 20261111) ^ 0x9e3779b9);
  const byCat = new Map();
  for (const it of items) {
    if (!byCat.has(it.categoryId)) byCat.set(it.categoryId, []);
    byCat.get(it.categoryId).push(it);
  }
  const dev = [];
  const held = [];
  for (const [, arr] of byCat) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const mid = Math.ceil(copy.length / 2);
    dev.push(...copy.slice(0, mid));
    held.push(...copy.slice(mid));
  }
  return { dev, held };
}

export { AGE_PHRASES, PLAYER_PHRASES, DURATION_PHRASES };
