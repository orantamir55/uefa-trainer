import { parseIfaAgePhrase, categoryFromBirthYear, parseAgeRangePhrase, parseAgeYearsPhrase, parseUnderAgePhrase, allowedGameSizes } from './ages.js';
import { normalizeMoment } from './topic.js';
import { parseTaxonomyTopic, CAT_TO_MOMENT } from './taxonomy.js';
import { parsePlayersAndGoalkeepers, parseDurationPhrase, parseGameShapes } from './parse-numbers.js';
/** Local rule-based free-text parser. Vocabulary-first, weighted terms, Hebrew prefix strip. No LLM. */
import { canonicalPhaseId } from './format-aliases.js';

function applyTypos(text, typos) {
  let t = text;
  for (const [bad, good] of Object.entries(typos || {})) t = t.split(bad).join(good);
  return t;
}

/** Load parserRules from vocabulary.json — never hard-code strip lists in call sites. */
function getParserRules(vocabulary) {
  return vocabulary?.parserRules || {
    stripOrder: ['וה', 'שב', 'ול', 'בה', 'לה', 'ו', 'ה', 'ב', 'ל', 'ש', 'מ', 'כ'],
    prefixClusters: [],
    minStemLength: 3,
    exceptionsDoNotStrip: [],
  };
}

function isExceptionStem(stem, exceptions) {
  const s = String(stem || '');
  return (exceptions || []).some((ex) => {
    const e = typeof ex === 'string' ? ex : ex.stem;
    return e && (s === e || s.startsWith(e));
  });
}

/**
 * Strip Hebrew bound prefixes using vocabulary.parserRules.
 * Longest-first via stripOrder; rewrite-to clusters; never leave stem < minStemLength;
 * never strip when the result (or original) is an exceptionsDoNotStrip stem.
 */
function stripHebrewPrefixes(token, wordSet, parserRules) {
  const rules = parserRules || getParserRules();
  const minLen = rules.minStemLength ?? 3;
  const exceptions = rules.exceptionsDoNotStrip || [];
  const clusters = Object.fromEntries((rules.prefixClusters || []).map((c) => [c.form, c]));
  let t = String(token || '');
  if (!t || isExceptionStem(t, exceptions)) return t;

  // Iterate stripOrder once (longest-first as listed)
  for (const pref of rules.stripOrder || []) {
    if (!t.startsWith(pref) || t.length <= pref.length) continue;
    const cluster = clusters[pref];
    let candidate;
    if (cluster?.action === 'rewrite-to') {
      // בה/לה: if stripping only the outer letter yields an ה-exception stem, do that
      // Example: בהתקפה → ב + התקפה (not בה + תקפה)
      const afterOne = t.slice(1);
      if (isExceptionStem(afterOne, exceptions)) {
        candidate = afterOne;
      } else {
        const rest = t.slice(pref.length);
        candidate = (cluster.rewritesTo || '') + rest;
      }
    } else {
      candidate = t.slice(pref.length);
    }
    if (candidate.length < minLen) continue;
    if (isExceptionStem(t, exceptions) && pref.length === 1 && t.startsWith(pref) && isExceptionStem(t, exceptions)) {
      // don't strip article/preposition that is part of exception word itself
      continue;
    }
    // Accept if in wordSet OR stem long enough (vocabulary may match later)
    if (wordSet?.has(candidate) || wordSet?.has(candidate.toLowerCase()) || candidate.length >= minLen) {
      // Final guard: if original token is exact exception, keep it
      if (isExceptionStem(t, exceptions) && exceptions.some((ex) => (ex.stem || ex) === t)) return t;
      t = candidate;
      break; // one strip pass per token (rules: strip attached prefix once)
    }
  }
  return t;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

/** Normalize a vocabulary term entry into { text, weight, primary } */
function normalizeTerm(term) {
  if (typeof term === 'string') return { text: term, weight: 1, primary: false };
  if (term && typeof term === 'object') {
    return {
      text: String(term.text || term.term || term.value || ''),
      weight: Number(term.weight ?? (term.primary ? 2 : 1)),
      primary: !!term.primary,
    };
  }
  return null;
}

function buildTermIndex(vocabulary) {
  const index = []; // { textLower, id, type, weight, primary, mapsTo* }
  const wordSet = new Set();
  for (const [key, entry] of Object.entries(vocabulary || {})) {
    if (key.startsWith('_') || !entry || typeof entry !== 'object') continue;
    const id = entry.id || key;
    const type = entry.type || 'unknown';
    const terms = entry.terms || {};
    const bags = [];
    if (Array.isArray(terms)) bags.push(terms);
    else if (typeof terms === 'object') {
      for (const arr of Object.values(terms)) if (Array.isArray(arr)) bags.push(arr);
    }
    // also label
    if (entry.label?.he) bags.push([entry.label.he]);
    if (entry.label?.en) bags.push([entry.label.en]);
    for (const bag of bags) {
      for (const raw of bag) {
        const n = normalizeTerm(raw);
        if (!n?.text) continue;
        const textLower = n.text.toLowerCase();
        index.push({
          text: n.text,
          textLower,
          id,
          type,
          weight: n.weight,
          primary: n.primary,
          mapsToFormat: entry.mapsToFormat,
          mapsToMoment: entry.mapsToMoment,
          parentId: entry.parentId,
        });
        for (const w of textLower.split(/\s+/)) if (w.length > 1) wordSet.add(w);
        wordSet.add(textLower);
      }
    }
  }
  // longest first for matching
  index.sort((a, b) => b.textLower.length - a.textLower.length || b.weight - a.weight);
  return { index, wordSet };
}

function tokenizeHeEn(text) {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function pickBestHit(hits) {
  if (!hits.length) return null;
  const texts = hits.map((h) => String(h.textLower || ''));
  // Drop shorter terms contained in a longer hit so a primary «התקפה» cannot beat «מעבר התקפה-הגנה».
  const specific = hits.filter((h) => {
    const t0 = String(h.textLower || '');
    return !texts.some((u) => u !== t0 && u.includes(t0) && u.length > t0.length);
  });
  const pool = specific.length ? specific : hits;
  pool.sort((a, b) => b.weight - a.weight || ((b.primary ? 1 : 0) - (a.primary ? 1 : 0)) || String(b.textLower || '').length - String(a.textLower || '').length);
  const topW = pool[0].weight;
  const top = pool.filter((h) => h.weight === topW);
  const primary = top.find((h) => h.primary);
  return primary || top[0];
}

export function parseFreeText(text, { lexicon, vocabulary, defaults, rules, ageCategories, agesDoc } = {}) {
  ageCategories = ageCategories || agesDoc;
  const raw = String(text || '').trim();
  const confidence = {};
  const partial = {};
  const defaultsApplied = [];
  const warnings = [];
  const clamps = [];
  const ranges = {
    players: [rules?.playerCountMin ?? 6, rules?.playerCountMax ?? 26],
    goalkeepers: [rules?.goalkeepersMin ?? 0, rules?.goalkeepersMax ?? 2],
    coaches: [rules?.coachesMin ?? 1, rules?.coachesMax ?? 4],
  };
  const durationOpts = rules?.durationOptionsMin || [45, 60, 75, 90, 105, 120];

  if (!raw) {
    return { partial: { ...defaults }, detected: {}, confidence: {}, defaultsApplied: Object.keys(defaults || {}), warnings: ['empty'], clamps: [], needsClarification: true, clarificationCode: 'AC-FT-GATE', nluCode: 'AC-NLU-05', ambiguous: [], constraints: {} };
  }

  let t = applyTypos(raw, lexicon?.typos);
  const lower = t.toLowerCase();
  const { index, wordSet } = buildTermIndex(vocabulary);
  const parserRules = getParserRules(vocabulary);

  // Token-level prefix strip → rejoin for matching helpers
  const tokens = tokenizeHeEn(t);
  const strippedTokens = tokens.map((tok) => stripHebrewPrefixes(tok.toLowerCase(), wordSet, parserRules));
  const strippedText = strippedTokens.join(' ');

  // Collect hits from vocabulary (original + stripped)
  const hitBuckets = new Map(); // fieldKey -> hits[]
  function addHit(field, hit) {
    if (!hitBuckets.has(field)) hitBuckets.set(field, []);
    hitBuckets.get(field).push(hit);
  }

  function hayContainsTerm(hay, term) {
    if (!hay || !term) return false;
    const h = String(hay);
    const t0 = String(term);
    // "1v1" / "1 נגד 1" must not match inside "11v11" / "11 נגד 11"
    if (/^\d+\s*(v|על|נגד)\s*\d+$/i.test(t0) || /^\d+v\d+$/i.test(t0.replace(/\s+/g, ''))) {
      const escaped = t0.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
      return new RegExp('(?<![\\d])' + escaped + '(?![\\d])', 'i').test(h);
    }
    // Latin tokens use word boundaries so "attack" / "press" / "counter" do not
    // hit inside a hyphenated compound ("counter-attack", "counter-press").
    if (/^[a-z][a-z0-9'-]*$/i.test(t0)) {
      const escaped = t0.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-\\s]?');
      return new RegExp('(?<![A-Za-z-])' + escaped + '(?![A-Za-z-])', 'i').test(h);
    }
    return h.includes(t0);
  }

  const searchHaystacks = [lower, strippedText];
  for (const item of index) {
    for (const hay of searchHaystacks) {
      if (hayContainsTerm(hay, item.textLower)) {
        const field =
          item.type === 'moment' ? 'gameMoment'
            : item.type === 'principle' ? 'principle'
              : item.type === 'subPrinciple' ? 'subPrinciple'
                : item.type === 'format' ? 'formatId'
                  : item.type === 'age' || item.type === 'ageCategory' ? 'ageCategory'
                    : null;
        if (!field) {
          // infer from id prefixes
          if (item.id.startsWith('ip-') || item.id.startsWith('oop-') || item.id.startsWith('tad-') || item.id.startsWith('tda-') || item.id.startsWith('sp-')) {
            addHit(item.type === 'subPrinciple' || item.id.split('-').length > 3 ? 'subPrinciple' : 'principle', item);
          }
          break;
        }
        let mapped = { ...item };
        if (field === 'formatId') {
          mapped.mappedId = item.mapsToFormat || (item.id === 'format-ptp' ? 'ptp' : item.id.replace(/^format-/, ''));
          if (mapped.mappedId === 'practice') mapped.mappedId = 'ptp'; // safety
        }
        if (field === 'gameMoment') mapped.mappedId = item.mapsToMoment || item.id;
        if (field === 'principle' || field === 'subPrinciple') mapped.mappedId = item.id;
        if (field === 'ageCategory') mapped.mappedId = item.id;
        addHit(field, mapped);
        break;
      }
    }
  }

  for (const [field, hits] of hitBuckets) {
    const best = pickBestHit(hits);
    if (!best) continue;
    const val = best.mappedId || best.id;
    if (field === 'formatId') {
      if (/^(?:5v5|7v7|9v9)$/.test(String(val))) {
        // A small-sided shape is a game size, not a session format (handled with age + count below).
        continue;
      }
      partial.formatId = val === 'eleven-v-eleven' || val === '11v11' ? 'eleven-v-eleven' : (val === 'ptp' || val === 'play-train-play' ? 'ptp' : val);
      if (partial.formatId === 'eleven-v-eleven') partial.prefer11v11 = true;
      confidence.formatId = Math.min(0.95, 0.7 + best.weight * 0.1);
    } else if (field === 'gameMoment') {
      partial.gameMoment = normalizeMoment(val) || val; confidence.gameMoment = 0.9;
    } else if (field === 'principle') {
      partial.principle = val; confidence.principle = 0.85;
    } else if (field === 'subPrinciple') {
      partial.subPrinciple = val; confidence.subPrinciple = 0.8;
    } else if (field === 'ageCategory') {
      partial.ageCategory = val; partial.ageGroup = val; confidence.ageCategory = 0.9;
    }
  }

  // If only a principle/sub-principle was recognized, inherit its moment family.
  if (!partial.gameMoment) {
    const donor = [hitBuckets.get('subPrinciple'), hitBuckets.get('principle')]
      .map((hits) => hits && pickBestHit(hits))
      .find((h) => h && (h.mapsToMoment || /^(ip|oop|tda|tad|sp)-/i.test(h.id || h.mappedId || '')));
    if (donor) {
      const id = donor.id || donor.mappedId || '';
      const inferred = donor.mapsToMoment
        || (/^ip-/.test(id) ? 'inPossession'
          : /^oop-/.test(id) ? 'outOfPossession'
          : /^tda-/.test(id) ? 'transitionDefenceToAttack'
          : /^tad-/.test(id) ? 'transitionAttackToDefence'
          : /^sp-/.test(id) ? 'setPieces'
          : null);
      if (inferred) partial.gameMoment = normalizeMoment(inferred) || inferred;
    }
  }

  // If a longer term contains a shorter conflicting term ("counter-press" vs "press"),
  // keep the family of the longer term and drop the contained one.
  function topicFamily(id) {
    const n = String(id || '');
    if (/^tad-|transitionAttackToDefen/i.test(n)) return 'tad';
    if (/^tda-|transitionDefenceToAttack|transitionDefenseToAttack/i.test(n)) return 'tda';
    if (/^oop-|outOfPossession/i.test(n)) return 'oop';
    if (/^ip-|inPossession/i.test(n)) return 'ip';
    if (/^sp-|setPiece/i.test(n)) return 'sp';
    return '';
  }
  function familyMoment(f) {
    return { ip: 'inPossession', oop: 'outOfPossession', tda: 'transitionDefenceToAttack', tad: 'transitionAttackToDefence', sp: 'setPieces' }[f] || null;
  }
  const scored = [];
  for (const field of ['principle', 'subPrinciple', 'gameMoment']) {
    const best = pickBestHit(hitBuckets.get(field) || []);
    if (!best) continue;
    const id = best.mappedId || best.id || '';
    const f = topicFamily(id) || topicFamily(best.mapsToMoment);
    const term = String(best.textLower || best.term || best.text || '').toLowerCase();
    if (f) scored.push({ field, id, f, term, len: term.length });
  }
  if (scored.length) {
    scored.sort((a, b) => b.len - a.len);
    const win = scored[0];
    const contained = scored.filter((s) => s.f !== win.f && win.term && s.term && win.term.includes(s.term) && win.len > s.len);
    if (contained.length) {
      const want = familyMoment(win.f);
      if (want && topicFamily(partial.gameMoment) !== win.f) partial.gameMoment = normalizeMoment(want) || want;
      if (partial.principle && contained.some((s) => s.field === 'principle' || s.id === partial.principle)) delete partial.principle;
      if (partial.subPrinciple && contained.some((s) => s.field === 'subPrinciple' || s.id === partial.subPrinciple)) delete partial.subPrinciple;
    }
  }

  // Taxonomy topic (professor's 15×76) is the source of truth. Vocabulary hits fill gaps only.
  {
    const tax = parseTaxonomyTopic(t) || parseTaxonomyTopic(raw);
    if (tax?.categoryId) {
      partial.taxonomyCategory = tax.categoryId;
      if (tax.subCategoryId) partial.taxonomySubCategory = tax.subCategoryId;
      else delete partial.taxonomySubCategory;
      if (tax.emptyRequestedSub) partial.taxonomyEmptySub = tax.emptyRequestedSub;
      else delete partial.taxonomyEmptySub;
      if (tax.subjectCategory) partial.taxonomySubject = tax.subjectCategory;
      else delete partial.taxonomySubject;
      // Other topics the coach also named (ranked): the plan may use one of them when the chosen topic has no content.
      // A term already consumed by the chosen topic's own phrase («תחרות סיום» ⊃ «סיום») is not a second topic.
      const chosenHits = (tax.scores || []).filter((x) => x.id === tax.subCategoryId || x.id === tax.categoryId).flatMap((x) => x.hits || []).map((h) => String(h).toLowerCase());
      const hebStem = (s) => String(s || '').toLowerCase().replace(/^[והבלמשכ]+/, '').replace(/[ותהיםיךןם]+$/g, '');
      const ownHit = (h) => {
        const x = String(h).toLowerCase();
        return chosenHits.some((c) => {
          if (c.includes(x) || x.includes(c)) return true;
          const sc = hebStem(c), sx = hebStem(x);
          return sc.length >= 3 && sx.length >= 3 && (sc === sx || sc.startsWith(sx) || sx.startsWith(sc));
        });
      };
      // A bare side word («הגנה», «בהתקפה», "defending") qualifies the chosen topic («הגנה על חופשית»); it is not a second topic.
      // A generic «on the ball» / «על הכדור» hit is not itself a request for in-possession.
      const SIDE_WORD = /^(?:[והבל])?(?:הגנה|הגנתי|הגנתית|התקפה|התקפי|התקפית|מעבר)$|^(?:defen[cs]e|defending|defensive|attack|attacking|offen[cs]e|transition)$/i;
      const GENERIC_HIT = /^(?:on|with|to)\s+the\s+ball$|^(?:the\s+)?ball$|^(?:על|עם|ל)\s*הכדור$|^כדור$/i;
      const weakHit = (h) => SIDE_WORD.test(String(h).trim()) || GENERIC_HIT.test(String(h).trim());
      const chosenScore = Math.max(0, ...(tax.scores || []).filter((x) => x.id === tax.subCategoryId || x.id === tax.categoryId).map((x) => Number(x.score) || 0));
      const alts = (tax.scores || []).filter((x) => x.score >= 5 && (chosenScore ? x.score >= chosenScore * 0.2 : true) && (x.hits || []).length && x.id !== tax.subCategoryId && x.id !== tax.categoryId
        && !(x.hits || []).every(ownHit) && !(x.hits || []).every(weakHit)).map((x) => x.id);
      if (alts.length) partial.taxonomyAlternates = alts.slice(0, 6);
      else delete partial.taxonomyAlternates;
      if (tax.gameMoment) partial.gameMoment = normalizeMoment(tax.gameMoment) || tax.gameMoment;
      confidence.taxonomyCategory = tax.confidence || 0.85;
      confidence.gameMoment = Math.max(confidence.gameMoment || 0, tax.confidence || 0.85);
      if (tax.needsClarification) {
        partial.taxonomyNeedsClarification = true;
        partial.taxonomyClarificationChips = tax.clarificationChips || [];
      }
    }
  }

  // IFA league names (טרום/ילדים/נערים/נוער/בוגרים) and «ילידי 2014»
  if (!partial.ageCategory) {
    const ifa = parseIfaAgePhrase(t, ageCategories);
    if (ifa?.ageCategory) {
      partial.ageCategory = ifa.ageCategory;
      partial.ageGroup = ifa.ageGroup || ifa.ageCategory;
      if (ifa.birthYear) partial.birthYear = ifa.birthYear;
      confidence.ageCategory = 0.93;
    }
  }

  // Age ranges: youngest in the product range; U8 clamps to U9 with an explanation.
  {
    const ranged = parseAgeRangePhrase(t, ageCategories);
    if (ranged?.ageCategory) {
      partial.ageCategory = ranged.ageCategory;
      partial.ageGroup = ranged.ageGroup || ranged.ageCategory;
      if (ranged.birthYear) partial.birthYear = ranged.birthYear;
      if (ranged.ageYears) partial.ageYears = ranged.ageYears;
      if (ranged.clampNote) {
        partial.ageClampNote = ranged.clampNote;
        partial.clampedFrom = ranged.clampedFrom;
        warnings.push(ranged.clampNote.he);
        clamps.push({ field: 'ageCategory', from: ranged.clampedFrom, to: ranged.ageCategory });
      }
      confidence.ageCategory = 0.92;
    }
  }

  // "under 12s" / «U-12» / «עד גיל 12» / «מתחת ל-12» → U-N (same rule as «בני N»)
  if (!partial.ageCategory) {
    const und = parseUnderAgePhrase(t, ageCategories) || parseUnderAgePhrase(raw, ageCategories);
    if (und?.ageCategory) {
      partial.ageCategory = und.ageCategory; partial.ageGroup = und.ageGroup; partial.birthYear = und.birthYear; partial.ageYears = und.ageYears;
      if (und.clampNote) {
        partial.ageClampNote = und.clampNote; partial.clampedFrom = und.clampedFrom;
        warnings.push(und.clampNote.he); clamps.push({ field: 'ageCategory', from: und.clampedFrom, to: und.ageCategory });
      }
      confidence.ageCategory = 0.9;
    }
  }

  // Lexicon / builtin age Uxx
  for (const pat of lexicon?.age?.patterns || []) {
    try {
      const re = new RegExp(pat.re, 'i');
      const m = t.match(re);
      if (!m) continue;
      if (pat.type === 'u' && !partial.ageCategory) {
        const u = Number(m[1]);
        const map = { 9: 'U9-U10', 10: 'U9-U10', 11: 'U11', 12: 'U12', 13: 'U13', 14: 'U14', 15: 'U15-U16', 16: 'U15-U16', 17: 'U17-U19', 18: 'U17-U19', 19: 'U17-U19' };
        partial.ageCategory = map[u] || (u >= 20 ? 'senior' : `U${u}`); // U20+ is בוגרים in the IFA 2026/27 table
        partial.ageGroup = partial.ageCategory;
        confidence.ageCategory = 0.88;
        const seasonYear = ageCategories?.seasonStartYear || 2026;
        partial.birthYear = seasonYear - u + 1;
      } else if (pat.type === 'birthYear') {
        const y = Number(m[1]);
        const seasonYear = ageCategories?.seasonStartYear || 2026;
        if (y >= 1990 && y < seasonYear) {
          if (!partial.birthYear) { partial.birthYear = y; confidence.birthYear = 0.95; }
          if (!partial.ageCategory) {
            const cat = categoryFromBirthYear(y, ageCategories);
            if (cat && !String(cat).startsWith('U8')) {
              partial.ageCategory = cat;
              partial.ageGroup = cat;
              confidence.ageCategory = Math.max(confidence.ageCategory || 0, 0.86);
            }
          }
        }
      } else if (pat.type === 'cat' && !partial.ageCategory) {
        partial.ageCategory = pat.id; partial.ageGroup = pat.id; confidence.ageCategory = 0.9;
      }
    } catch { /* ignore */ }
  }

  // Ages in years («בני 12», «בגיל 15», "12-year-olds", "aged 12"): the U-group whose players turn N in the season.
  if (!partial.ageCategory) {
    const yrs = parseAgeYearsPhrase(t, ageCategories) || parseAgeYearsPhrase(raw, ageCategories);
    if (yrs?.ageCategory) {
      partial.ageCategory = yrs.ageCategory;
      partial.ageGroup = yrs.ageGroup;
      partial.birthYear = yrs.birthYear;
      partial.ageYears = yrs.ageYears;
      if (yrs.clampNote) {
        partial.ageClampNote = yrs.clampNote;
        partial.clampedFrom = yrs.clampedFrom;
        warnings.push(yrs.clampNote.he);
        clamps.push({ field: 'ageCategory', from: yrs.clampedFrom, to: yrs.ageCategory });
      }
      confidence.ageCategory = 0.9;
    }
  }

  // Duration words then digit patterns; clamp to allowed options.
  {
    const parsedDur = parseDurationPhrase(t) || parseDurationPhrase(raw);
    if (parsedDur?.durationMin != null) {
      let dur = Number(parsedDur.durationMin);
      if (!durationOpts.includes(dur)) {
        const nearest = durationOpts.reduce((a, b) => Math.abs(b - dur) < Math.abs(a - dur) ? b : a);
        clamps.push({ field: 'durationMin', from: dur, to: nearest });
        warnings.push(`duration clamped ${dur}→${nearest}`);
        if (dur < durationOpts[0]) {
          partial.durationClampNote = {
            he: `«${dur} דק׳» קצר מהמינימום במוצר, לכן האימון הוא ${nearest} דק׳.`,
            en: `${dur} minutes is below the product minimum, so the session is ${nearest} minutes.`,
          };
        }
        dur = nearest;
      }
      partial.durationMin = dur; confidence.durationMin = 0.92;
    }
  }
  {
    const pg = parsePlayersAndGoalkeepers(t);
    if (pg.players != null) {
      let n = Number(pg.players);
      const [lo, hi] = ranges.players;
      if (n < lo || n > hi) {
        const c = clamp(n, lo, hi);
        clamps.push({ field: 'players', from: n, to: c });
        warnings.push(`players clamped ${n}→${c}`);
        n = c;
      }
      partial.players = n; confidence.players = 0.92;
      if (pg.playersSource) partial.playersSource = pg.playersSource;
      if (pg.totalIncludingKeepers != null) partial.totalIncludingKeepers = pg.totalIncludingKeepers;
    }
    if (pg.goalkeepers != null) {
      partial.goalkeepers = clamp(Number(pg.goalkeepers), ranges.goalkeepers[0], ranges.goalkeepers[1]);
      confidence.goalkeepers = 0.9;
    }
  }

  // Game shape and the 20+2 rule. A shape the coach names wins over the default for the age,
  // as long as the age allows it and the outfield count can fill it.
  {
    const seasonYear = ageCategories?.seasonStartYear || 2026;
    const catId = partial.ageCategory || defaults?.ageCategory || '';
    const ageYearsForShape = partial.birthYear
      ? seasonYear - Number(partial.birthYear) + 1
      : (/senior/i.test(catId) ? 21 : Number((String(catId).match(/(\d+)/) || [])[1] || 13));
    const sizes = parseGameShapes(t);
    if (sizes.includes(11)) {
      partial.formatId = 'eleven-v-eleven';
      partial.prefer11v11 = true;
      confidence.formatId = Math.max(confidence.formatId || 0, 0.9);
    }
    const small = sizes.filter((n) => n < 11);
    if (small.length && !sizes.includes(11)) {
      // Youth caps the MAXIMUM game size; older groups may always play a smaller game they asked for.
      const allowed = allowedGameSizes(ageYearsForShape, rules)
        .concat(ageYearsForShape >= 13 ? ['5v5', '7v7', '9v9'] : []);
      const req = rules?.ssgSizeRequirements || {};
      const n = Number(partial.players ?? defaults?.players ?? 14);
      const fits = small.map((k) => `${k}v${k}`).filter((g) => allowed.includes(g));
      const filled = fits.filter((g) => n >= Number(req[g]?.minOutfieldPlayers ?? 0));
      const pick = filled.length ? filled[filled.length - 1] : fits[0];
      if (pick) {
        partial.gameSize = pick;
        partial.gameSizeExplicit = true;
        confidence.gameSize = 0.9;
      }
    }
    // 20 outfield + 2 keepers stated explicitly at U13+ → full 11v11 (unless a smaller shape or PTP was named).
    const stated2 = partial.goalkeepers != null && Number(partial.goalkeepers) >= 2;
    const min11 = Number(rules?.full11v11MinAge?.value ?? rules?.full11v11MinAge ?? 13);
    const minOut = Number(rules?.full11v11MinOutfield ?? rules?.full11v11Requirements?.minOutfieldPlayers ?? 20);
    if (partial.players != null && Number(partial.players) >= minOut && stated2
        && ageYearsForShape >= min11 && !partial.gameSize && partial.formatId !== 'ptp'
        && !/phase\s*of\s*play|שלב\s*משחק|\bPTP\b|play[-\s]?train[-\s]?play/i.test(t)) {
      partial.formatId = 'eleven-v-eleven';
      partial.prefer11v11 = true;
      confidence.formatId = Math.max(confidence.formatId || 0, 0.85);
    }
  }

  // defending basics
  if (/יסודות\s*הגנה|defending\s+basics/i.test(t)) {
    partial.gameMoment = partial.gameMoment || 'outOfPossession';
    partial.principle = partial.principle || 'oop-keep-compact';
    confidence.gameMoment = Math.max(confidence.gameMoment || 0, 0.9);
  }

  // Age gate 11v11
  const ageNum = (() => {
    const id = partial.ageCategory || defaults?.ageCategory || '';
    const m = String(id).match(/(\d+)/);
    return m ? Number(m[1]) : null;
  })();
  if (partial.formatId === 'eleven-v-eleven' && ageNum != null && ageNum <= (rules?.forbidFull11v11MaxAge ?? 12)) {
    warnings.push('11v11 not allowed under U13 — using PTP/SSG + phases of play');
    partial.prefer11v11 = true;
    partial.formatId = 'ptp';
    clamps.push({ field: 'formatId', from: 'eleven-v-eleven', to: 'ptp' });
  }


    // ambiguousTerms AC-VOCAB-02: requiresClarification (default true) → ALWAYS clarifying chip; never silent by weight
  const ambiguous = [];
  for (const amb of vocabulary?.ambiguousTerms || []) {
    // Age names follow the confirmed IFA 2026/27 mapping — never ask the coach to pick an internal id.
    if (/^(?:ifa|age)-/i.test(String(amb.primary || ''))) continue;
    const term = String(amb.normalized || amb.term || '').toLowerCase();
    if (!term || term.length < 2) continue;
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}(?:$|[^\\p{L}\\p{N}])`, 'i');
    const hit = re.test(lower) || re.test(strippedText) || lower.includes(term);
    if (!hit) continue;
    const needsClarify = amb.requiresClarification !== false; // default true
    const primary = amb.primary;
    const secondaryIds = (amb.secondary || []).map((s) => s.id);
    // Never resolve silently by secondary weight — primary is suggested default only
    if (needsClarify) {
      if (partial.principle && secondaryIds.includes(partial.principle) && partial.principle !== primary) {
        partial.principle = primary;
      } else if (!partial.principle && !partial.subPrinciple) {
        partial.principle = primary; // suggested default, not a silent final choice
      }
      confidence.principle = Math.min(confidence.principle || 0.55, 0.55);
      ambiguous.push({
        term: amb.term,
        primary,
        secondary: secondaryIds,
        reason: amb.reason,
        requiresClarification: true,
        code: 'AC-VOCAB-02',
      });
      warnings.push(`AC-VOCAB-02 ambiguous term "${amb.term}" — clarify chip (suggested: ${primary})`);
    }
  }

// contextTerms → sessionConstraints (indoor, soloCoach, …)
  const constraints = {};
  for (const ctx of vocabulary?.contextTerms || []) {
    const bags = [];
    const terms = ctx.terms || {};
    if (Array.isArray(terms)) bags.push(...terms);
    else Object.values(terms).forEach((arr) => Array.isArray(arr) && bags.push(...arr));
    const hit = bags.some((term) => {
      const tl = String(term).toLowerCase();
      return lower.includes(tl) || strippedText.includes(tl);
    });
    if (!hit) continue;
    const m = ctx.mapsTo || {};
    if (m.constraint && m.value) {
      constraints[m.constraint] = m.value;
      confidence[`constraint.${m.constraint}`] = 0.9;
    }
  }
  if (Object.keys(constraints).length) {
    partial.constraints = constraints;
    // Apply known effects onto request fields for generator
    const sc = rules?.sessionConstraints || {};
    if (constraints.environment === 'indoor' && sc.environment?.indoor) {
      partial.pitchType = sc.environment.indoor.pitchType || 'indoor';
      const preset = rules?.pitchPresetsM?.indoor || rules?.pitchChips?.indoor;
      if (preset) {
        partial.field = {
          lengthM: preset.lengthM || preset.length || 40,
          widthM: preset.widthM || preset.width || 20,
        };
      }
    }
    if (constraints.staffing === 'soloCoach') {
      partial.coaches = 1;
      partial.soloCoach = true;
      confidence.coaches = Math.max(confidence.coaches || 0, 0.9);
    }
  }

  // Fields actually found in the text (before defaults) — used by AC-FT-GATE
  const detected = { ...partial };
  const hasObjective = !!(detected.gameMoment || detected.principle || detected.subPrinciple || detected.taxonomyCategory);
  const needsClarification = !!raw && !hasObjective;
  if (needsClarification) {
    warnings.push('AC-NLU-05 no confident objective/moment — AC-FT-GATE');
  }

  // Binding defaults
  const merged = {
    ...defaults,
    players: defaults?.players ?? 14,
    durationMin: defaults?.durationMin ?? 75,
    goalkeepers: defaults?.goalkeepers ?? 1,
    ...partial,
  };
  // ensure gk in 0–2
  merged.goalkeepers = clamp(Number(merged.goalkeepers ?? 1), 0, 2);

  for (const k of Object.keys(defaults || {})) {
    if (!(k in partial)) defaultsApplied.push(k);
  }
  return { partial: merged, detected, confidence, defaultsApplied, warnings, clamps, raw, strippedText, ambiguous, constraints: merged.constraints || constraints || {}, needsClarification, clarificationCode: needsClarification ? 'AC-FT-GATE' : undefined, nluCode: needsClarification ? 'AC-NLU-05' : undefined };
}

export { stripHebrewPrefixes, buildTermIndex, pickBestHit, normalizeTerm, getParserRules };
