/**
 * Harsh request bank — independent of the public suite, the unseen bank and the QA holdout.
 * Built from QA's published failure CATEGORIES (qa-plan §15.11) and the professor's taxonomy:
 * English / mixed-language phrasing, number words vs digits, only/mainly/without qualifiers,
 * attacking-vs-defending polarity, IFA names with every geresh variant, explicit counts and GKs,
 * NvN shapes, and every empty sub-category.
 * Each item carries the FULL-OUTPUT expectation (topic, parent, age, counts, shape, gap/no-gap).
 */
import { getTaxonomyIndex, coverageGaps, parentCategoryOf } from '../../js/taxonomy.js';

const GERESH = ['׳', "'", '’', ''];

// IFA 2026/27 (confirmed mapping) → product age category
export const IFA = [
  { he: 'טרום ג', cat: 'U9-U10', years: 9 },
  { he: 'טרום ב', cat: 'U9-U10', years: 10 },
  { he: 'טרום א', cat: 'U11', years: 11 },
  { he: 'ילדים ג', cat: 'U12', years: 12 }, // IFA table: ילדים ג׳ = U12 (ages 11–12), confirmed by Oran 20.11.2026
  { he: 'ילדים ב', cat: 'U13', years: 13 },
  { he: 'ילדים א', cat: 'U14', years: 14 },
  { he: 'נערים ג', cat: 'U15-U16', years: 15 },
  { he: 'נערים ב', cat: 'U15-U16', years: 16 },
  { he: 'נערים א', cat: 'U17-U19', years: 17 },
];

function ifaPhrase(row, g, prefix = '') {
  return `${prefix}${row.he}${g}`;
}

export function generateHarshBank() {
  const items = [];
  const add = (id, lang, text, expect) => items.push({ id, lang, text, expect });

  // ── 1. Set-piece polarity and qualifiers ─────────────────────────────────────────
  const fkAtt = [
    ['en', 'Direct and indirect free kicks, attacking, with a wall to beat. U15, 16 players, 75 min'],
    ['en', 'Our free kicks around the wall — routines for U16, 18 players'],
    ['en', 'attacking free kicks: get the ball over or around the wall, U17 18 outfield 2 gk 90 minutes'],
    ['en', 'free kick routines in attack, shooting past the wall, U14, 16 players'],
    ['he', 'בעיטות חופשיות בהתקפה מול חומה, נערים ג׳, 16 שחקנים, 75 דקות'],
    ['he', 'חופשיות שלנו — לעבור את החומה, U15, 18 שחקנים'],
    ['he', 'אימון חופשיות ישירות ועקיפות להתקפה עם חומה, U16, 16+1'],
    ['mix', 'free kicks בהתקפה, לבעוט מעל החומה, U17 18 players'],
  ];
  fkAtt.forEach(([lang, text], i) => add(`sp-fk-att-${i}`, lang === 'mix' ? 'he' : lang, text, { sub: 'free-kicks-attacking', plan: true }));

  const fkDef = [
    ['en', 'Defending free kicks: set the wall and mark the box, U16, 16 players'],
    ['en', 'their free kicks — how we defend them, U15 18 players'],
    ['he', 'הגנה על בעיטות חופשיות של היריב, לבנות חומה, U16, 16 שחקנים'],
    ['he', 'חופשיות נגדנו: חומה וסימון ברחבה, נערים א׳, 18 שחקנים'],
  ];
  fkDef.forEach(([lang, text], i) => add(`sp-fk-def-${i}`, lang, text, { gap: 'free-kicks-defending' }));

  const cornersAtt = [
    ['he', 'היום רק קרנות, U14, 16 שחקנים'],
    ['he', 'רק קרנות בבקשה, נערים ב׳, 18 שחקנים'],
    ['he', 'קרנות בלבד, U15 16 שחקנים 60 דקות'],
    ['he', 'בעיקר קרנות וקצת הוצאות חוץ, U16, 16 שחקנים'],
    ['he', 'קרנות ולא הוצאות חוץ, U15, 16 שחקנים'],
    ['en', 'only corners today, U15, 16 players'],
    ['en', 'just corners please — U16, 18 players, 75 min'],
    ['en', 'mainly corners and a few throw-ins, U16, 16 players'],
    ['en', 'mostly corners, a little bit of throw ins at the end. U17, 18 players'],
    ['en', 'corners, not throw-ins, U14 16 players'],
    ['en', 'set pieces: corners only, no throw-ins. U15 16 players'],
    ['mix', 'corners בעיקר, U15, 16 שחקנים'],
  ];
  cornersAtt.forEach(([lang, text], i) => add(`sp-corner-att-${i}`, lang === 'mix' ? 'he' : lang, text, { sub: 'corners-attacking', plan: true }));

  const cornersDef = [
    ['en', 'defending corners — zonal and man marking, U16 16 players'],
    ['he', 'הגנה על קרנות של היריב, U15, 16 שחקנים'],
    ['he', 'קרנות בהגנה בלבד, נערים ג׳, 16 שחקנים'],
  ];
  cornersDef.forEach(([lang, text], i) => add(`sp-corner-def-${i}`, lang, text, { gap: 'corners-defending' }));

  const throwIns = [
    ['en', 'only throw-ins, U12, 14 players'],
    ['he', 'בעיקר הוצאות חוץ, ילדים ג׳, 14 שחקנים'],
  ];
  throwIns.forEach(([lang, text], i) => add(`sp-throw-${i}`, lang, text, { sub: 'throw-ins', plan: true }));

  // ── 2. 20+2 → full 11v11 (English, Hebrew, mixed, number words) ──────────────────
  const twentyTwo = [
    '20 outfield and two keepers, 11 a side',
    '22 players including 2 GKs, eleven-a-side',
    'twenty outfield players plus two goalies',
    '11 against 11 — 20 field players and 2 GKs',
    '20+2, full game',
    '22 players, two goalkeepers, 11v11',
    'two keepers and 20 outfielders, 11 vs 11',
    '22 שחקנים כולל 2 שוערים',
    'עשרים שחקני שדה ושני שוערים, 11 על 11',
    '20 שחקני שדה ו-2 שוערים, משחק 11 נגד 11',
    '20 שחקנים + two keepers, 11 a side',
    '22 players (two of them keepers)',
  ];
  const elevenTopics = [
    { text: { en: 'high press', he: 'לחיצה גבוהה' }, sub: 'high-press' },
    { text: { en: 'build-up from the back', he: 'יציאה מאחור' }, sub: 'build-up-from-the-back' },
    { text: { en: 'counter-attack after winning the ball', he: 'קונטרה אחרי חטיפה' }, sub: 'counter-attack' },
    { text: { en: 'mid-block', he: 'בלוק אמצעי' }, sub: 'mid-block' },
  ];
  const elevenAges = [
    { en: 'senior', he: 'בוגרים', cat: 'senior' },
    { en: 'U17', he: 'נערים א׳', cat: 'U17-U19' },
    { en: 'U15', he: 'נערים ג׳', cat: 'U15-U16' },
    { en: 'U13', he: 'ילדים ב׳', cat: 'U13' },
    { en: 'U19', he: 'נוער', cat: 'U17-U19' },
  ];
  twentyTwo.forEach((p, i) => {
    const he = /[\u0590-\u05FF]/.test(p);
    const topic = elevenTopics[i % elevenTopics.length];
    const age = elevenAges[i % elevenAges.length];
    const lang = he ? 'he' : 'en';
    add(`n-20p2-${i}`, lang, `${age[lang]} ${topic.text[lang]}, ${p}, 90 min`, {
      sub: topic.sub, plan: true, age: age.cat, players: 20, goalkeepers: 2, gameSize: '11v11',
    });
  });
  // Not 11v11: too young, or not enough players/keepers
  add('n-20p2-young', 'en', 'U12 high press, 20 outfield and 2 keepers, 11 a side', { players: 20, goalkeepers: 2, notGameSize: '11v11', age: 'U12', plan: true });
  add('n-18p2', 'en', 'U16 build-up, 18 outfield and two keepers, 11v11', { players: 18, goalkeepers: 2, notGameSize: '11v11', plan: true });
  add('n-20p1', 'he', 'בוגרים לחיצה גבוהה, 20 שחקני שדה ושוער אחד, 11 נגד 11', { players: 20, goalkeepers: 1, notGameSize: '11v11', plan: true });

  // ── 3. Explicit small counts never revert to the default 14 ──────────────────────
  const counts = [
    ['he', '9 ילדים בטרום א׳, הגנה 1 נגד 1', 9, null, 'U11', 'defending-1v1'],
    ['he', 'שמונה ילדים, טרום ב׳, כדרור', 8, null, 'U9-U10', 'dribbling-and-1v1'],
    ['he', 'יש לי 10 ילדים ושוער, ילדים ג׳, מסירות', 10, 1, 'U12', 'passing-and-receiving'],
    ['he', '12 בנות, U13, החזקה', 12, null, 'U13', 'possession-and-tempo'],
    ['he', 'שתים עשרה שחקניות בלי שוער, U14, לחיצה גבוהה', 12, 0, 'U14', 'high-press'],
    ['en', '10 kids, U9, dribbling and 1v1', 10, null, 'U9-U10', 'dribbling-and-1v1'],
    ['en', 'nine players and a keeper, U11, defending 1v1', 9, 1, 'U11', 'defending-1v1'],
    ['en', 'twelve boys, U12, passing and receiving', 12, null, 'U12', 'passing-and-receiving'],
    ['en', 'I have 11 girls and no goalkeeper, U13, possession', 11, 0, 'U13', 'possession-and-tempo'],
    ['en', 'U10, 8 children, ball mastery', 8, null, 'U9-U10', 'ball-mastery'],
    ['en', 'U15 counter-press, 16 lads + 1 GK', 16, 1, 'U15-U16', 'counter-press'],
    ['mix', 'U11 10 ילדים, dribbling 1v1', 10, null, 'U11', 'dribbling-and-1v1'],
    ['he', 'עשרה ילדים בטרום א, 1 נגד 1 בהתקפה', 10, null, 'U11', 'dribbling-and-1v1'],
  ];
  counts.forEach(([lang, text, players, gk, age, sub], i) => {
    const exp = { players, age, sub, plan: true };
    if (gk != null) exp.goalkeepers = gk;
    add(`n-count-${i}`, lang === 'mix' ? 'he' : lang, text, exp);
  });

  // ── 4. IFA names × geresh variants × prefixes ────────────────────────────────────
  const prefixes = ['', 'ל', 'ב', 'של '];
  let k = 0;
  for (const row of IFA) {
    for (const g of GERESH) {
      const pre = prefixes[k % prefixes.length];
      k += 1;
      const topic = row.years <= 10 ? 'כדרור ו-1 נגד 1' : 'החזקה ושליטה בקצב';
      const sub = row.years <= 10 ? 'dribbling-and-1v1' : 'possession-and-tempo';
      add(`age-ifa-${row.he.replace(/\s+/g, '_')}-${GERESH.indexOf(g)}`, 'he',
        `אימון ${topic} ${ifaPhrase(row, g, pre)}, 14 שחקנים, 75 דקות`, { age: row.cat, sub, plan: true, players: 14 });
    }
  }
  add('age-noar', 'he', 'קבוצת נוער, לחיצה גבוהה, 18 שחקנים', { age: 'U17-U19', sub: 'high-press', plan: true, noClarify: true });
  add('age-noar-2', 'he', 'נוער — בלוק אמצעי ולחיצה מאוחרת, 18 שחקני שדה ו-2 שוערים', { age: 'U17-U19', sub: 'mid-block', plan: true, noClarify: true });
  add('age-bogrim', 'he', 'בוגרים, יציאה מאחור, 16 שחקנים', { age: 'senior', sub: 'build-up-from-the-back', plan: true });

  // ── 5. Contrastive topics, negation, English/mixed ───────────────────────────────
  const topics = [
    ['en', 'U16, a mid block, not a high press. 18 players', 'mid-block'],
    ['en', 'we defend in a mid-block rather than pressing high, U15 16 players', 'mid-block'],
    ['he', 'בלוק אמצעי, לא לחיצה גבוהה, U17, 18 שחקנים', 'mid-block'],
    ['he', 'לא ללחוץ גבוה — להגן בבלוק אמצעי, נערים ב׳ 16 שחקנים', 'mid-block'],
    ['en', 'high press, not a low block, U17 18 players', 'high-press'],
    ['he', 'לחיצה גבוהה על הבנייה שלהם, U16, 16 שחקנים', 'high-press'],
    ['en', 'sit deep in a low block, do not press high. U15 16 players', 'low-block-defending'],
    ['he', 'אחרי חטיפה — עד שלושה מגעים וקדימה, U14 16 שחקנים', ['play-forward-on-regain', 'counter-attack']],
    ['he', 'שלוש מסירות וקדימה אחרי שזוכים בכדור, U15', ['play-forward-on-regain', 'counter-attack']],
    ['en', 'win it back and go forward within three passes, U15 16 players', ['play-forward-on-regain', 'counter-attack']],
    ['en', 'nearest player jumps on the ball straight after we lose it, U16 16 players', 'counter-press'],
    ['he', 'השחקן הכי קרוב קופץ על הכדור מיד אחרי איבוד, U15 16 שחקנים', 'counter-press'],
    ['en', 'crossing session for U14, 16 players', ['wide-play-and-crossing', 'crossing-and-finishing']],
    ['en', 'crosses from wide areas and attacking the box, U16 16 players', ['wide-play-and-crossing', 'crossing-and-finishing']],
    ['he', 'הרמות מהאגף וכניסות לרחבה, U15 16 שחקנים', ['wide-play-and-crossing', 'crossing-and-finishing']],
    ['he', 'בנייה מהשוער, U13, 14 שחקנים', ['build-up-from-the-back', 'distribution-and-build-up']],
    ['he', 'בניה מהשוער ויציאה מסודרת מאחור, U12 14 שחקנים', ['build-up-from-the-back', 'distribution-and-build-up']],
    ['en', 'build up from the goalkeeper, playing out under pressure, U14 16 players', ['build-up-from-the-back', 'distribution-and-build-up']],
    ['en', 'U15 possession 5v5 boxes, keep the ball, 16 players', 'possession-and-tempo'],
    ['he', 'החזקה בכדור 5 נגד 5, U13 14 שחקנים', 'possession-and-tempo'],
    ['en', 'switching play to the weak side, U15 16 players', 'GAP:switching-play'],
    ['en', 'playing between the lines, U16, 16 players', 'GAP:play-between-the-lines'],
    ['en', 'goalkeeper: dealing with crosses and coming for the ball, U15', 'GAP:crosses-and-area-command'],
    ['en', 'goalkeeper 1v1 against the striker, coming off the line, U16', 'GAP:one-v-one-and-sweeper'],
    ['he', 'שוער מול חלוץ 1 נגד 1 ויציאות, U15', 'GAP:one-v-one-and-sweeper'],
    ['he', 'שוערים — יציאה להרמות ושליטה ברחבה, U16', 'GAP:crosses-and-area-command'],
    ['en', 'keepers: crosses and 1v1 with the striker, U17', 'GAP:crosses-and-area-command|one-v-one-and-sweeper'],
  ];
  topics.forEach(([lang, text, sub], i) => {
    if (typeof sub === 'string' && sub.startsWith('GAP:')) {
      add(`topic-c${i}`, lang, text, { gap: sub.slice(4) });
    } else {
      add(`topic-c${i}`, lang, text, { sub, plan: true });
    }
  });

  // ── 6. NvN shape requested ────────────────────────────────────────────────────────
  const shapes = [
    ['en', 'U10 possession, 5v5, 10 players', '5v5', 10],
    ['he', 'טרום ב׳, 7 נגד 7 כדרור, 14 שחקנים', '7v7', 14],
    ['en', 'U12 conditioned 9v9 game, counter-press after losing it, 18 players', '9v9', 18],
    ['en', 'U11 two 7v7 pitches, possession and tempo, 14 players', '7v7', 14],
    ['he', 'ילדים ג׳ משחקון 7 על 7, החזקה, 14 שחקנים', '7v7', 14],
    ['en', 'U15 9 a side conditioned game, mid-block, 18 players', '9v9', 18],
  ];
  shapes.forEach(([lang, text, gs, players], i) => add(`shape-c${i}`, lang, text, { gameSize: gs, players, plan: true }));

  // ── 7. Every empty sub-category: honest message, never a silent generic session ──
  const idx = getTaxonomyIndex();
  const gaps = coverageGaps();
  const ages = [['U15', 'נערים ג׳'], ['U13', 'ילדים ב׳'], ['U17', 'נערים א׳'], ['senior', 'בוגרים'], ['U14', 'ילדים א׳']];
  gaps.forEach((gid, i) => {
    const rec = (idx.subCategories || []).find((s) => s.id === gid);
    if (!rec) return;
    const [enAge, heAge] = ages[i % ages.length];
    add(`gap-he-${gid}`, 'he', `אימון ${rec.label.he}, ${heAge}, 16 שחקנים`, { gap: gid });
    add(`gap-en-${gid}`, 'en', `${rec.label.en} session, ${enAge}, 16 players, 75 min`, { gap: gid });
  });
  // Natural phrasings for the sub-categories QA saw falling back silently
  const natural = [
    ['en', 'pressure, cover and balance — first and second defender, U14 16 players', 'pressure-cover-balance'],
    ['he', 'לחץ, כיסוי ואיזון בהגנה, U15 16 שחקנים', 'pressure-cover-balance'],
    ['en', 'session for my full-backs: overlapping and defending wide, U16', 'by-position-full-back'],
    ['he', 'אימון למגנים, U15, 8 שחקנים', 'by-position-full-back'],
    ['en', 'wingers session, beating the full-back, U16 12 players', 'by-position-winger'],
    ['he', 'אימון לקיצוניים, נערים ב׳', 'by-position-winger'],
    ['en', 'striker session — movement and finishing for my number 9s, U17', 'by-position-striker'],
    ['he', 'אימון חלוצים, U16', 'by-position-striker'],
    ['en', 'recovery session two days after the game, seniors', 'recovery'],
    ['he', 'אימון התאוששות, בוגרים, 16 שחקנים', 'recovery'],
    ['en', 'centre-backs session: defending crosses and duels, U17', 'by-position-centre-back'],
    ['en', 'heading practice, U15 16 players', 'heading'],
    ['en', 'switching play, U14 16 players', 'switching-play'],
  ];
  // v2.4: professor batch 1 has pressure-cover-balance drills (U9–U12) → within V2_MAX_AGE_DIST (U14) it is a plan on
  // the topic with the honest «written for younger ages, adapted» note, no longer a gap; further away (U15) still a gap.
  const NOW_CONTENT = new Set(['gap-nat-0']);
  natural.forEach(([lang, text, gid], i) => add(`gap-nat-${i}`, lang, text, NOW_CONTENT.has(`gap-nat-${i}`) ? { sub: gid, plan: true } : { gap: gid }));

  return items.map((it) => {
    const e = it.expect;
    if (e.sub && !Array.isArray(e.sub)) e.parent = parentCategoryOf(e.sub);
    if (Array.isArray(e.sub)) e.parent = [...new Set(e.sub.map(parentCategoryOf))];
    return it;
  });
}
