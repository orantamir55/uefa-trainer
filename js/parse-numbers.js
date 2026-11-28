/** Number-word, player/GK and duration-phrase parsing (Hebrew + English). */

const HE_NUM = [
  ['עשרים ושתיים', 22], ['עשרים ושתים', 22], ['עשרים ושניים', 22], ['עשרים ושנים', 22], ['עשרים ושני', 22],
  ['עשרים ואחת', 21], ['עשרים ואחד', 21],
  ['שלושים', 30], ['עשרים', 20],
  ['תשע עשרה', 19], ['תשעה עשר', 19],
  ['שמונה עשרה', 18], ['שמונה עשר', 18],
  ['שבע עשרה', 17], ['שבעה עשר', 17],
  ['שש עשרה', 16], ['שישה עשר', 16],
  ['חמש עשרה', 15], ['חמישה עשר', 15],
  ['ארבע עשרה', 14], ['ארבעה עשר', 14],
  ['שלוש עשרה', 13], ['שלושה עשר', 13],
  ['שתים עשרה', 12], ['שתיים עשרה', 12], ['שנים עשר', 12], ['שניים עשר', 12],
  ['אחת עשרה', 11], ['אחד עשר', 11],
  ['עשרה', 10], ['עשר', 10],
  ['תשעה', 9], ['תשע', 9],
  ['שמונה', 8],
  ['שבעה', 7], ['שבע', 7],
  ['שישה', 6], ['שש', 6],
  ['חמישה', 5], ['חמש', 5],
  ['ארבעה', 4], ['ארבע', 4],
  ['שלושה', 3], ['שלוש', 3],
  ['שניים', 2], ['שנים', 2], ['שתיים', 2], ['שתים', 2], ['שני', 2], ['שתי', 2],
  ['אחת', 1], ['אחד', 1],
];

const EN_NUM = [
  ['twenty-two', 22], ['twenty two', 22], ['twenty-one', 21], ['twenty one', 21], ['twenty', 20],
  ['nineteen', 19], ['eighteen', 18], ['seventeen', 17], ['sixteen', 16], ['fifteen', 15],
  ['fourteen', 14], ['thirteen', 13], ['twelve', 12], ['eleven', 11], ['ten', 10],
  ['nine', 9], ['eight', 8], ['seven', 7], ['six', 6], ['five', 5], ['four', 4],
  ['three', 3], ['two', 2], ['one', 1], ['zero', 0], ['a dozen', 12],
];

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Replace Hebrew/English number words with digits, longest first. */
export function normalizeNumberWords(text) {
  let t = String(text || '');
  const pairs = [...HE_NUM, ...EN_NUM].sort((a, b) => b[0].length - a[0].length);
  for (const [word, n] of pairs) {
    const isHe = /[\u0590-\u05FF]/.test(word);
    const re = isHe
      ? new RegExp(escapeRe(word), 'g')
      : new RegExp(`(?<![A-Za-z])${escapeRe(word)}(?![A-Za-z])`, 'gi');
    t = t.replace(re, String(n));
  }
  return t;
}

const DURATION_PHRASES = [
  { re: /שעתיים|two\s+hours|2\s+hours/i, min: 120 },
  { re: /שעה\s+וחצי|hour\s+and\s+a\s+half|an\s+hour\s+and\s+a\s+half|one\s+and\s+a\s+half\s+hours/i, min: 90 },
  { re: /שעה\s+ורבע|hour\s+and\s+a\s+quarter/i, min: 75 },
  { re: /שלושת\s+רבעי\s+שעה|three\s+quarters?\s+of\s+an\s+hour/i, min: 45 },
  { re: /חצי\s+שעה|half\s+an\s+hour|a\s+half\s+hour|half\s+hour/i, min: 30 },
  { re: /רבע\s+שעה|a\s+quarter\s+(?:of\s+an?\s+)?hour|quarter\s+of\s+an\s+hour/i, min: 15 },
  { re: /(?:^|[^\u0590-\u05FF])שעה(?!\s+ו)(?![\u0590-\u05FF])/i, min: 60 },
  { re: /(?<![A-Za-z])(?:an|one)\s+hour(?!\s+and)(?![A-Za-z])/i, min: 60 },
];

export function parseDurationPhrase(text) {
  const raw = String(text || '');
  const t = normalizeNumberWords(raw);
  for (const { re, min } of DURATION_PHRASES) {
    if (re.test(t) || re.test(raw)) return { durationMin: min, source: 'phrase' };
  }
  // "U15 mini tournament" is not 15 minutes: no letter before the number, none after the unit.
  const DUR_RE = /(?<![A-Za-z\d])(\d{2,3})\s*(?:דקות|דקה|דק[׳'`]?|minutes?|mins?)(?![A-Za-z])/i;
  const m = t.match(DUR_RE) || raw.match(DUR_RE);
  if (m) return { durationMin: Number(m[1]), source: 'digits' };
  return null;
}

const GK_WORD = '(?:שוערים|שוערות|שוערת|שוער|gks?|goalkeepers?|goal\\s*keepers?|keepers?|goalies?|keep)';
const OUTFIELD_WORD = '(?:שחקני\\s*שדה|שחקן\\s*שדה|שדה|outfield(?:ers?)?(?:\\s*players?)?|field\\s*players?|outfielders?)';
// Count nouns coaches use for a squad (not IFA names: «ילדים ב׳» stays an age when no number precedes it).
const IFA_LETTER_AHEAD = '(?!\\s*(?:טרום|[אבג][׳\'’"]?(?![\\u0590-\\u05FF])|אלף|בית|גימל))';
const PLAYER_WORD = '(?:שחקנים|שחקניות|שחקן|ילדים' + IFA_LETTER_AHEAD + '|ילדות|בנים|בנות|players?|kids|children|boys|girls|lads|youngsters)';

/**
 * Parse any wording of outfield players and goalkeepers.
 * Distinguishes "N שדה ו-M שוערים", "N כולל שוערים", "22 players, 2 gk, 11v11".
 */
export function parsePlayersAndGoalkeepers(text) {
  const raw = String(text || '');
  const t = normalizeNumberWords(raw);
  const out = {};

  if (/(?:בלי|ללא|אין(?:\s+לי)?|אין\s+לנו)\s+שוער|(?:without|no)\s+(?:a\s+|any\s+)?(?:gk|goal\s*keeper|keeper|goalie)s?\b|with(?:out)?\s+no\s+keepers?/i.test(t)) {
    out.goalkeepers = 0;
    out.gkSource = 'without';
  }

  // N שדה ו-M שוערים / N outfield and M keepers / N+M
  const plus = t.match(new RegExp(`(\\d{1,2})\\s*(?:${OUTFIELD_WORD})?\\s*(?:ו[-–]?|and\\s+|\\+|\\,)\\s*(\\d)\\s*${GK_WORD}`, 'i'))
    || t.match(/(\d{1,2})\s*\+\s*([0-2])(?!\d)/);
  const fieldThenGk = t.match(new RegExp(`(\\d{1,2})\\s*${OUTFIELD_WORD}\\s*(?:ו[-–]?|and\\s+|\\+|\\,)\\s*(\\d)\\s*${GK_WORD}`, 'i'));
  if (fieldThenGk) {
    out.players = Number(fieldThenGk[1]);
    out.goalkeepers = Number(fieldThenGk[2]);
    out.playersSource = 'outfield';
    out.gkSource = 'explicit';
  } else if (plus && /שדה|outfield|\+|כולל|including|total/i.test(plus[0] + t)) {
    // handled more carefully below
  }

  // N כולל שוערים / N including (M) keepers. Ignore U-ages ("U9 ... 22 כולל").
  const includingRe = new RegExp(
    `(?<![A-Za-zUu])(\\d{1,2})\\s*(?:${PLAYER_WORD})?\\s*(?:כולל|כוללים|including|incl\\.?|in\\s*total|\\btotal\\b)`,
    'gi'
  );
  const includingHits = [...t.matchAll(includingRe)];
  const including = includingHits.length ? includingHits[includingHits.length - 1] : null;
  const includingFlag = /כולל|including|incl\.?|in\s*total|\btotal\b|of\s+them|מתוכם|מתוכן/i.test(t);
  // «22 players (two of them keepers)» / «22 שחקנים, מתוכם 2 שוערים»
  const ofThem = t.match(new RegExp(`(\\d)\\s*of\\s+them\\s*(?:are\\s*)?(?:the\\s*)?${GK_WORD}|(?:מתוכם|מתוכן)\\s*(\\d)\\s*${GK_WORD}`, 'i'));
  if (ofThem && out.goalkeepers == null) {
    out.goalkeepers = Math.min(2, Number(ofThem[1] || ofThem[2]));
    out.gkSource = 'explicit';
  }
  if (including && out.players == null) {
    const n = Number(including[1]);
    const gk = out.goalkeepers != null ? out.goalkeepers : (n >= 18 ? 2 : 1);
    if (out.goalkeepers == null) out.goalkeepers = gk;
    out.players = Math.max(1, n - gk);
    out.playersSource = 'including';
    out.totalIncludingKeepers = n;
  }

  // explicit GK counts
  if (out.goalkeepers == null) {
    const gkTwo = t.match(new RegExp(`(?:^|[^\\d])(2|שני|two)\\s*${GK_WORD}`, 'i'));
    const gkOne = t.match(new RegExp(`(?:שוער\\s+אחד|(?:^|[^\\d])1\\s*${GK_WORD}|one\\s+(?:gk|goalkeeper|keeper)|with\\s+a\\s+goalkeeper|עם\\s+שוער(?!ים))`, 'i'));
    const gkNum = t.match(new RegExp(`(\\d)\\s*${GK_WORD}`, 'i'));
    if (gkTwo) { out.goalkeepers = 2; out.gkSource = 'explicit'; }
    else if (gkNum && Number(gkNum[1]) >= 0 && Number(gkNum[1]) <= 4) {
      out.goalkeepers = Math.min(2, Number(gkNum[1]));
      out.gkSource = 'explicit';
    } else if (gkOne) { out.goalkeepers = 1; out.gkSource = 'explicit'; }
    else if (/(?:עם|with)\s+(?:שוערים|keepers?|goalkeepers?|gks?)/i.test(t) || /with\s+keepers/i.test(t)) {
      out.goalkeepers = /11\s*(v|על|נגד)\s*11/i.test(t) ? 2 : 1;
      out.gkSource = 'with';
    }
  }

  // N+M already (18+2)
  const plusOnly = t.match(/(?:^|[^\d])(\d{1,2})\s*\+\s*([0-2])(?!\d)/);
  if (plusOnly && out.players == null) {
    out.players = Number(plusOnly[1]);
    if (out.goalkeepers == null) out.goalkeepers = Number(plusOnly[2]);
    out.playersSource = 'plus';
  }

  // "20 שדה ו-2 שוערים" already
  if (fieldThenGk) {
    return finalizePlayers(out, t);
  }

  // outfield explicit: "20 שחקני שדה" / "20 outfield"
  if (out.players == null) {
    const of = t.match(new RegExp(`(\\d{1,2})\\s*${OUTFIELD_WORD}`, 'i'));
    if (of) {
      out.players = Number(of[1]);
      out.playersSource = 'outfield';
    }
  }

  // generic "N שחקנים / N players"
  if (out.players == null) {
    const pl = t.match(new RegExp(`(\\d{1,2})\\s*${PLAYER_WORD}`, 'i'));
    if (pl) {
      let n = Number(pl[1]);
      const gk = out.goalkeepers;
      const eleven = /11\s*(v|על|נגד)\s*11/i.test(t);
      if (includingFlag) {
        const statedGk = gk != null ? gk : (n >= 18 ? 2 : (n >= 8 ? 1 : 0));
        if (out.goalkeepers == null) out.goalkeepers = statedGk;
        out.players = Math.max(1, n - (out.goalkeepers || 0));
        out.playersSource = 'including';
        out.totalIncludingKeepers = n;
      } else if (gk != null && eleven && n === 22 && gk === 2) {
        // "22 players, 2 gk, 11v11" → total 22
        out.players = 20;
        out.playersSource = 'total-22';
        out.totalIncludingKeepers = 22;
      } else if (gk != null && n === 22 && gk === 2) {
        out.players = 20;
        out.playersSource = 'total-22';
        out.totalIncludingKeepers = 22;
      } else {
        out.players = n;
        out.playersSource = 'players';
      }
    }
  }

  // "22 כולל שוערים" without the word שחקנים
  if (out.players == null && includingFlag) {
    const nOnly = t.match(/(?<![A-Za-zUu\d])(1?\d|2[0-6])(?!\d)/);
    if (nOnly) {
      const n = Number(nOnly[1]);
      if (n >= 8 && n <= 26) {
        if (out.goalkeepers == null) out.goalkeepers = n >= 18 ? 2 : 1;
        out.players = Math.max(1, n - out.goalkeepers);
        out.playersSource = 'including';
        out.totalIncludingKeepers = n;
      }
    }
  }

  return finalizePlayers(out, t);
}

function finalizePlayers(out) {
  const res = {};
  if (out.players != null && Number.isFinite(out.players)) res.players = out.players;
  if (out.goalkeepers != null && Number.isFinite(out.goalkeepers)) res.goalkeepers = out.goalkeepers;
  if (out.playersSource) res.playersSource = out.playersSource;
  if (out.gkSource) res.gkSource = out.gkSource;
  if (out.totalIncludingKeepers != null) res.totalIncludingKeepers = out.totalIncludingKeepers;
  return res;
}

/**
 * Game shapes named in the text: «5v5», «7 נגד 7», «11 a side», «eleven-a-side», «two 7v7 pitches».
 * Only symmetric N≥4 counts are shapes (2v1 / 3v2 are drill overloads, not a game size).
 */
export function parseGameShapes(text) {
  const t = normalizeNumberWords(String(text || ''));
  const sizes = new Set();
  const vs = /(?<![\d.:])(\d{1,2})\s*(?:v|vs\.?|x|×|on|against|נגד|על|מול)\s*(\d{1,2})(?![\d.:])/gi;
  let m;
  while ((m = vs.exec(t))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === b && a >= 4 && a <= 11) sizes.add(a);
  }
  const side = /(?<![\d.])(\d{1,2})\s*[-\s]?\s*a[-\s]?side|(?<![\d.])(\d{1,2})\s*aside/gi;
  while ((m = side.exec(t))) {
    const a = Number(m[1] || m[2]);
    if (a >= 4 && a <= 11) sizes.add(a);
  }
  if (/full[-\s]?sided|full\s+game|full\s+pitch\s+game|משחק\s+מלא|מגרש\s+מלא/i.test(t)) sizes.add(11);
  return [...sizes].sort((a, b) => a - b);
}

export { HE_NUM, EN_NUM, DURATION_PHRASES };
