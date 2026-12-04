/** Coach-facing text helpers: no internal keys, no misleading age labels. */

export const INTERNAL_VISIBLE_PATTERNS = [
  [/\bminPlayers\b/, 'minPlayers'],
  [/\bmaxPlayers\b/, 'maxPlayers'],
  [/\bareaType\b/, 'areaType'],
  [/\bsetupId\b/, 'setupId'],
  [/\bphaseRole\b/, 'phaseRole'],
  [/\bformatId\b/, 'formatId'],
  [/\btotalOnPitch\b/, 'totalOnPitch'],
  [/\bworkRest\b/, 'workRest'],
  [/\bfallbackDrillId\b/, 'fallbackDrillId'],
  [/\bsmallerVariant\b/, 'smallerVariant'],
  [/\bisFull11v11\b/, 'isFull11v11'],
  [/\bssgFormat\b/, 'ssgFormat'],
  [/\borganisationNumbers\b/, 'organisationNumbers'],
  [/\bplayersInRange\b/, 'playersInRange'],
  [/\b[a-z]{2,}[A-Z][A-Za-z]{2,}\b/, 'camelCase-key'],
  [/\bhalf7\b/, 'half7'],
  [/לסכמת המחולל/, 'generator-schema'],
  [/U\.S\.\s*Soccer\s*PPP/i, 'us-soccer-ppp'],
  [/seed URL:/i, 'seed-url'],
  [/\bgeneral\b/, 'topic-id-general'],
  [/\boutOfPossession\b/, 'topic-id-outOfPossession'],
  [/\binPossession\b/, 'topic-id-inPossession'],
  [/\btransitionDefenseToAttack\b/, 'topic-id-tda'],
  [/\btransitionDefenceToAttack\b/, 'topic-id-tda-uk'],
  [/\btransitionAttackToDefense\b/, 'topic-id-tad'],
  [/\btransitionAttackToDefence\b/, 'topic-id-tad-uk'],
  [/set-pieces/, 'set-pieces'],
  [/פריסט/, 'prist-translit'],
  [/\(goals\)/, 'equip-key-goals'],
  [/\(bibs\)/, 'equip-key-bibs'],
  [/\(miniGoals\)/, 'equip-key-miniGoals'],
  [/phase-of-play/, 'phase-of-play'],
  [/\bfallback\b/i, 'fallback'],
  [/ceil\s*\(/, 'ceil'],
  [/\bSeed\b/, 'seed-label'],
  [/\bJSON\b/, 'json-export'],
];

export function scrubInternalText(text) {
  if (text == null) return '';
  let s = String(text);
  s = s.replace(/\(\s*minPlayers\s*\d+\s*\)/gi, '');
  s = s.replace(/minPlayers\s*\d+\s*=\s*/gi, '');
  s = s.replace(/\b(?:minPlayers|maxPlayers)\s*\d+/gi, '');
  s = s.replace(/\b(?:minPlayers|maxPlayers|areaType|setupId|phaseRole|phaseId|formatId|gameSize|totalOnPitch|workRest|fallbackDrillId|smallerVariant|isFull11v11|ssgFormat|organisationNumbers|playersInRange)\b/g, '');
  s = s.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  return s;
}

export function scanInternalVisible(text) {
  const hits = [];
  const s = String(text || '');
  for (const [re, name] of INTERNAL_VISIBLE_PATTERNS) {
    if (re.test(s)) hits.push(name);
    re.lastIndex = 0;
  }
  return hits;
}

export function displayDrillName(d, lang = 'he', ageYears = null) {
  if (!d) return lang === 'he' ? 'תרגיל' : 'Drill';
  const raw = pickLocalized(d.name, lang) || pickLocalized(d.title, lang) || '';
  let n = scrubInternalText(raw);
  if (ageYears == null || Number(ageYears) !== 13) {
    n = n
      .replace(/\s*לגיל\s*13/g, '')
      .replace(/\bDirectional\s+U13\b/ig, 'Directional')
      .replace(/\bU13\s+phase\s+of\s+play:/ig, 'Phase of play:')
      .replace(/\bU13\b/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+:/g, ':')
      .trim();
  }
  const shape = d.adaptedShape || (d.adaptedFrom11v11 && d.organisationNumbers) || null;
  if (shape && (shape.attack != null || /^\d+v\d+/.test(String(shape.shape || shape.gameSize || '')))) {
    const attack = shape.attack ?? Number(String(shape.shape || shape.gameSize).split('v')[0]);
    const defense = shape.defense ?? Number(String(shape.shape || shape.gameSize).split('v')[1]);
    if (lang === 'he') n = n.replace(/11\s*נגד\s*11/g, `${attack} נגד ${defense}`).replace(/11v11/gi, `${attack} נגד ${defense}`);
    else n = n.replace(/\b11v11\b/gi, `${attack}v${defense}`).replace(/11\s*v\s*11/gi, `${attack}v${defense}`);
  }
  if (lang === 'he' && /[A-Za-z]/.test(n)) n = scrubCoachTerms(n, { lang: 'he' });
  if (!n || n === d.id) return lang === 'he' ? 'תרגיל' : 'Drill';
  return n;
}

export function organisationForNumbers(text, { players, goalkeepers } = {}) {
  if (text == null) return '';
  let s = String(text);
  if (goalkeepers === 1) {
    s = s.replace(/\+\s*2\s*שוערים/g, '+ 1 שוער');
    s = s.replace(/ו־2\s*שוערים/g, 'ושוער אחד');
    s = s.replace(/ו-2\s*שוערים/g, 'ושוער אחד');
    s = s.replace(/, ו־2 שוערים בדיוק/g, ', ושוער אחד');
    s = s.replace(/\+\s*2\s*goalkeepers/gi, '+ 1 goalkeeper');
    s = s.replace(/and exactly 2 goalkeepers/gi, 'and 1 goalkeeper');
    s = s.replace(/and 2 goalkeepers/gi, 'and 1 goalkeeper');
  } else if (goalkeepers === 0) {
    s = s.replace(/\+\s*2\s*שוערים/g, 'בלי שוערים');
    s = s.replace(/ו־2\s*שוערים/g, 'ובלי שוערים');
    s = s.replace(/\+\s*2\s*goalkeepers/gi, 'with no goalkeepers');
    s = s.replace(/and exactly 2 goalkeepers/gi, 'and no goalkeepers');
    s = s.replace(/and 2 goalkeepers/gi, 'and no goalkeepers');
  }
  return s;
}

/** Rewrite every ball-size mention in coach-facing copy to the age-correct size (4 through U13, 5 from U14). */
export function applyAgeBallSize(text, ballSize) {
  if (text == null || text === '') return text == null ? '' : text;
  if (ballSize == null || ballSize === '') return String(text);
  const n = Number(ballSize);
  if (!n) return String(text);
  let s = String(text);
  // Comparative age lines collapse to the session ball.
  s = s.replace(/כדור\s*[345]\s*בגיל\s*13\s*,\s*כדור\s*[345]\s*מגיל\s*14/g, `כדור ${n}`);
  s = s.replace(/size\s*[345]\s*ball\s*at\s*U?13.*?size\s*[345][^.]*/gi, `size ${n} ball`);
  s = s.replace(/כדור(?:\s*מס(?:פר|['׳])?)?\s*#?\s*[345]/g, `כדור ${n}`);
  s = s.replace(/כדור\s*#\s*[345]/g, `כדור ${n}`);
  s = s.replace(/\bsize\s*[345]\s*ball/gi, `size ${n} ball`);
  s = s.replace(/\bball\s*size\s*[345]\b/gi, `ball size ${n}`);
  s = s.replace(/\bthe ball is size\s*[345]\b/gi, `the ball is size ${n}`);
  s = s.replace(/\bsize\s*[345]\b/gi, `size ${n}`);
  return s;
}


/** Coach-facing label for a game-size id. Microcopy: «שלב משחק» / "phase of play". */
export function humanGameSize(size, lang = 'he') {
  if (!size) return '';
  if (size === 'phase-of-play') return lang === 'he' ? 'שלב משחק' : 'Phase of play';
  return String(size);
}

/** Replace internal English in organisation/copy: phase-of-play, fallback, ceil(n/2). */
export function scrubCoachTerms(text, opts = {}) {
  if (text == null || text === '') return text == null ? '' : text;
  const { players, goalkeepers } = opts;
  let s = String(text);
  const lang = opts.lang || (/[\u0590-\u05FF]/.test(s) ? 'he' : 'en');
  const n = (Number(players) || 0) + (Number(goalkeepers) || 0);
  const half = n > 0 ? Math.ceil(n / 2) : null;
  const ceilHe = half != null ? `${half} כדורים` : 'חצי מהשחקנים, מעוגל כלפי מעלה';
  const ceilEn = half != null ? `${half} balls` : 'half the players, rounded up';
  s = s.replace(/ceil\(\s*n\s*\/\s*2\s*\)(?:\s*\([^)]*\))?/g, lang === 'he' ? ceilHe : ceilEn);
  s = s.replace(/phase-of-play/g, lang === 'he' ? 'שלב משחק' : 'phase of play');
  s = s.replace(/\bfallback\b/gi, lang === 'he' ? 'חלופה' : 'alternative');
  s = s.replace(/set-pieces/g, lang === 'he' ? 'מצבים נייחים' : 'set pieces');
  s = s.replace(/פריסט\s*half/g, 'חצי מגרש');
  s = s.replace(/פריסט/g, 'חצי מגרש');
  if (lang === 'he') {
    s = s.replace(/\bthrower\b/gi, 'זורק');
    s = s.replace(/FA\s+Future\s+Fit/gi, 'גילאי המשחק המוקטן');
    s = s.replace(/(^|[·,\s])Senior(?=\s|$|[·,])/g, '$1בוגרים');
    s = s.replace(/\b(\d+)\s*GKs\b/g, '$1 שוערים');
    s = s.replace(/\bGKs\b/g, 'שוערים');
    s = s.replace(/\bGK\b/g, 'שוער');
    s = s.replace(/Play[–—-]Practice[–—-]Play/gi, 'משחק–אימון–משחק');
    s = s.replace(/Play[–—-]Train[–—-]Play/gi, 'משחק–אימון–משחק');
    s = s.replace(/Phase of Play/gi, 'שלב משחק');
    s = s.replace(/\bPTP\b/g, 'משחק–אימון–משחק');
    s = s.replace(/\(\s*PTP\s*\)/g, '');
    s = s.replace(/\(\s*Train\s*\)/g, '');
    s = s.replace(/\bTrain\b/g, 'אימון');
    s = s.replace(/\bSSG\b/g, 'משחקונים');
    s = s.replace(/\bWPW\b/g, 'משחק–אימון–משחק');
    s = s.replace(/Play[–—-]Practice[–—-]Play/gi, 'משחק–תרגול–משחק');
    s = s.replace(/Play[–—-]Train[–—-]Play/gi, 'משחק–אימון–משחק');
    s = s.replace(/\bU\.?S\.?\s*Soccer\b/gi, 'ההתאחדות האמריקאית');
    s = s.replace(/\bPPP\b/g, 'משחק–תרגול–משחק');
    s = s.replace(/לסכמת המחולל/g, 'למבנה האימון');
    s = s.replace(/המחולל/g, 'התוכנית');
    s = s.replace(/\bUEFA\s*A\s*\/\s*Pro\b/gi, 'אופ״א דרג א׳/פרו');
    s = s.replace(/\bUEFA\s*A\b/gi, 'אופ״א דרג א׳');
    s = s.replace(/\bUEFA\b/g, 'אופ״א');
    s = s.replace(/\bFIFA\b/g, 'פיפ״א');
    s = s.replace(/whole-?1/gi, 'משחק גדול 1');
    s = s.replace(/whole-?2/gi, 'משחק גדול 2');
    s = s.replace(/ר(?:י)?שיון\s*B/g, 'תעודת מאמן דרגה ב׳');
    s = s.replace(/(ב|ה)?ר(?:י)?שיון(?:\s+(?:ה)?מאמנים)?/g, (m, p) => `${p || ''}תעודת מאמן`); // a coaching certificate (תעודת מאמן)
    s = s.replace(/([בהלשל])[־\-]FA\b/g, '$1התאחדות האנגלית');
    s = s.replace(/\bFA\b/g, 'ההתאחדות האנגלית');
    s = s.replace(/\boverlap\b/gi, 'חפיפה');
    s = s.replace(/\bwing\b/gi, 'אגף');
    s = s.replace(/\b(\d+)\s*[vV]\s*(\d+)\s*\+\s*(\d+)\s*N\b/gi, '$1 נגד $2 ועוד $3 נייטרלים');
    s = s.replace(/\b(\d+)\s*[vV]\s*(\d+)\b/g, '$1 נגד $2');
    s = s.replace(/\+\s*(\d+)\s*N\b/gi, ' ועוד $1 נייטרלים');
    s = s.replace(/\b(\d+)N\b/g, '$1 נייטרלים');
    s = s.replace(/\+\s*1\s*GKs?\b/gi, ' ועוד שוער');
    s = s.replace(/\+\s*(\d+)\s*GKs?\b/gi, ' ועוד $1 שוערים');
    s = s.replace(/\+\s*walls?\b/gi, ' ועוד שחקן קיר');
    s = s.replace(/\+\s*line(?:s|\s*players?|players?)?\b/gi, ' ועוד שחקן קו');
    s = s.replace(/\b(\d+)\s*GKs?\b/gi, '$1 שוערים');
    s = s.replace(/\bGKs?\b/g, 'שוער');
    s = s.replace(/\(\s*Seniors?\s*\)/g, '(בוגרים)');
    s = s.replace(/\bSeniors?\b/g, 'בוגרים');
    s = s.replace(/\bDFB\b/g, 'ההתאחדות הגרמנית');
    s = s.replace(/\bKNVB\b/g, 'ההתאחדות ההולנדית');
    s = s.replace(/\bfallback\b/gi, 'חלופה');
    s = s.replace(/\s*\(\s*transitionMin\s*\)/g, '').replace(/\btransitionMin\b/g, 'זמן המעבר');
    // block codes from the professor's text (T2, P4…) → the Hebrew block names the coach sees
    const BLK = { T1: 'אימון 1', T2: 'אימון 2', T3: 'אימון 3', P1: 'משחק הפתיחה', P2: 'משחק 2', P3: 'משחק גדול', P4: 'משחק סיום' };
    s = s.replace(/(^|[^A-Za-z0-9\u0590-\u05FF])([ובלמכשה]{0,3})[־\-]?(T[1-3]|P[1-4])(?![A-Za-z0-9])/g, (m, pre, pfx, code) => `${pre}${pfx}${BLK[code]}`);
  } else {
    s = s.replace(/\bthrower\b/gi, 'thrower');
  }
  return s;
}

function faceCopy(text, opts = {}) {
  return scrubCoachTerms(applyAgeBallSize(text, opts.ballSize), opts);
}

export function organisationForSession(text, { players, goalkeepers, ballSize, lang } = {}) {
  let s = organisationForNumbers(text, { players, goalkeepers });
  s = applyAgeBallSize(s, ballSize);
  return scrubCoachTerms(s, { players, goalkeepers, lang });
}

function pushVisible(parts, v, opts = {}) {
  if (v == null || v === '') return;
  if (typeof v === 'string') {
    if (opts.lang && !scriptFitsLang(v, opts.lang)) return;
    parts.push(faceCopy(v, opts));
    return;
  }
  if (Array.isArray(v)) {
    for (const item of v) pushVisible(parts, item, opts);
    return;
  }
  if (typeof v === 'object') {
    const lang = opts.lang;
    const he = v.he;
    const en = v.en;
    if (lang === 'he') {
      // Official batches sometimes copy the English link-to-11v11 into `he`.
      // Do not invent a Hebrew sentence; skip script-mismatched strings in the Hebrew UI.
      if (typeof he === 'string' && scriptFitsLang(he, 'he')) parts.push(faceCopy(he, opts));
      if (Array.isArray(he)) pushVisible(parts, he, opts);
      return;
    }
    if (lang === 'en') {
      if (en && scriptFitsLang(en, 'en')) parts.push(faceCopy(en, opts));
      if (Array.isArray(en)) pushVisible(parts, en, opts);
      return;
    }
    if (he) parts.push(faceCopy(he, opts));
    if (en) parts.push(faceCopy(en, opts));
    if (Array.isArray(he) || Array.isArray(en)) {
      pushVisible(parts, he, opts);
      pushVisible(parts, en, opts);
    }
  }
}

/** Coach-visible plan/print text with age-correct ball size already applied.
 *  Second argument may be a lang string ('he' | 'en') or an options object. */
export function visibleSessionText(session, maybeOpts = {}) {
  const extra = typeof maybeOpts === 'string' ? { lang: maybeOpts } : (maybeOpts || {});
  const { includeValidation = true, lang } = extra;
  const req = session?.request || {};
  const opts = {
    ballSize: session?.ballSize?.size ?? req.ballSize?.size ?? req.ballSize,
    players: req.players ?? session?.fewerPlayersApplied,
    goalkeepers: req.goalkeepers,
    lang,
  };
  const parts = [];
  pushVisible(parts, session?.formatLabel, opts);
  pushVisible(parts, session?.gameSizeNote, opts);
  pushVisible(parts, session?.phaseOfPlayRedirect, opts);
  pushVisible(parts, session?.topicGap?.message, opts);
  pushVisible(parts, session?.contentNote, opts);
  pushVisible(parts, session?.ageClampNote, opts);
  for (const p of session?.phases || []) {
    pushVisible(parts, p.label, opts);
    pushVisible(parts, p.purpose, opts);
    const drills = [p.drill, ...(p.trainBlocks || []).map((b) => b.drill), ...(p.alternatives || []).map((a) => a.drill)].filter(Boolean);
    for (const d of drills) {
      pushVisible(parts, d.name, opts);
      pushVisible(parts, d.organisation, opts);
      pushVisible(parts, d.howItWorks || d.description, opts);
      pushVisible(parts, d.purpose, opts);
      pushVisible(parts, d.whatToLookFor, opts);
      pushVisible(parts, d.coachingPoints, opts);
      pushVisible(parts, d.variations?.easier, opts);
      pushVisible(parts, d.variations?.harder, opts);
      pushVisible(parts, d.linkTo11v11Text || d.linkTo11v11, opts);
      pushVisible(parts, d.linkTo11v11He, opts);
      pushVisible(parts, d.questionsForPlayersHe, opts);
    }
    pushVisible(parts, p.numbersAdaptation, opts);
    pushVisible(parts, p.drillSwitchNote, opts);
    pushVisible(parts, p.organisationLive?.note, opts);
  }
  if (includeValidation) {
    const v = session.validation;
    for (const issue of [...(v?.hard || []), ...(v?.warnings || [])]) {
      if (lang === 'en') pushVisible(parts, issue.en || issue.message, opts);
      else if (lang === 'he') pushVisible(parts, issue.he || issue.message, opts);
      else {
        pushVisible(parts, issue.he || issue.message, opts);
        pushVisible(parts, issue.en, opts);
      }
    }
  }
  return parts.filter(Boolean).join('\n');
}



const SCRIPT_HE = /[\u0590-\u05FF]/;
const SCRIPT_LATIN_WORD = /[A-Za-z]{3,}/;

/** Glossary v1.2 keepEnglish terms. Allowed as-is in the Hebrew UI (wrapped in <bdi> at render). */
export const KEEP_ENGLISH_PHRASES = ['rest defence', 'cut-back'];

function stripKeepEnglish(s) {
  let t = String(s || '');
  for (const phrase of KEEP_ENGLISH_PHRASES) {
    const rx = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    t = t.replace(rx, ' ');
  }
  return t;
}

/** True when a string belongs on a Hebrew or English coach-facing screen. keepEnglish phrases may stand alone in Hebrew. */
export function scriptFitsLang(s, lang) {
  const t = String(s || '');
  if (!t) return false;
  if (lang === 'he') return SCRIPT_HE.test(t) || !SCRIPT_LATIN_WORD.test(stripKeepEnglish(t));
  if (lang === 'en') return !SCRIPT_HE.test(t);
  return true;
}

/**
 * Pick a visible string for the active UI language. Never cross scripts:
 * a Hebrew-only library string is not shown in English (the caller supplies a default),
 * and an English-only string is not shown in the Hebrew UI.
 */
export function pickLocalized(v, lang = 'he') {
  if (v == null || v === '') return '';
  if (typeof v === 'string') return scriptFitsLang(v, lang) ? v : '';
  if (typeof v !== 'object' || Array.isArray(v)) return '';
  const preferred = v[lang];
  if (typeof preferred === 'string' && preferred && scriptFitsLang(preferred, lang)) return preferred;
  if (lang === 'he' && typeof v.he === 'string' && scriptFitsLang(v.he, 'he')) return v.he;
  if (lang === 'en' && typeof v.en === 'string' && scriptFitsLang(v.en, 'en')) return v.en;
  return '';
}

/** Latin tokens allowed in the Hebrew UI: units (m) and age labels (U11). keepEnglish phrases are stripped first. */
export const HEBREW_LATIN_WHITELIST = [
  /^m$/,
  /^m²$/,
  /^m2$/,
  /^U\d{1,2}$/i,
  /^U\d{1,2}[–—-]U?\d{1,2}$/i,
  /^(P[1-4]|T[1-3])$/,  // v2.15 PTP headings (same in HE and EN; never P5)
  /^[A-Z]$/,            // area headings (A–G) and letter shapes in Hebrew copy (W hands, L runs)
  /^MD(?:-?\d)?$/i,    // match-day minus (MD-1, MD3) — same abbreviation in HE and EN
];

export function scanHebrewLatin(text) {
  const hits = [];
  const s = stripKeepEnglish(text);
  const re = /[A-Za-z][A-Za-z0-9]*/g;
  let m;
  while ((m = re.exec(s))) {
    const tok = m[0];
    if (HEBREW_LATIN_WHITELIST.some((rx) => rx.test(tok))) continue;
    hits.push(tok);
  }
  return hits;
}
