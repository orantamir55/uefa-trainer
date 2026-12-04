/** Topic / theme matching so a defending request does not pick a passing drill. */
import { drillMatchesTaxonomy, taxonomyLabel, getTaxonomyIndex } from './taxonomy.js';

const RELATED_THEMES = {
  defending: ['defending', 'defending-1v1', 'pressing', 'compactness', 'transitions'],
  'defending-1v1': ['defending-1v1', 'defending', 'pressing'],
  pressing: ['pressing', 'transitions', 'defending', 'compactness'],
  transitions: ['transitions', 'defense-to-attack', 'attack-to-defense', 'pressing', 'defending'],
  passing: ['passing', 'receiving', 'possession', 'technique'],
  receiving: ['receiving', 'passing', 'technique'],
  building: ['building-up', 'attacking', 'possession', 'passing'],
  'building-up': ['building-up', 'attacking', 'possession'],
  attacking: ['attacking', 'creating-chances', 'shooting', 'scoring', 'building-up'],
  'creating-chances': ['creating-chances', 'attacking', 'combination-play', 'shooting'],
  shooting: ['shooting', 'scoring', 'creating-chances', 'finishing'],
  dribbling: ['dribbling', '1v1', 'attacking'],
  'set-pieces': ['set-pieces', 'corners', 'throw-ins'],
  possession: ['possession', 'passing', 'building-up'],
};

const PRINCIPLE_THEME = [
  [/tad-|attack-to-defen/i, 'transitions'],
  [/tda-|defen-to-attack|regain/i, 'transitions'],
  [/press/i, 'pressing'],
  [/compact|oop-keep|defend/i, 'defending'],
  [/build/i, 'building-up'],
  [/pass|receiv/i, 'passing'],
  [/dribbl|1v1/i, 'dribbling'],
  [/shoot|scor|finish/i, 'shooting'],
  [/chance|combin|third/i, 'creating-chances'],
  [/set.?piece|corner|throw/i, 'set-pieces'],
];

/** Schema / parser use British Defence; UI chips historically used American Defense. */
export const MOMENT_ALIASES = {
  transitionDefenseToAttack: 'transitionDefenceToAttack',
  transitionDefenceToAttack: 'transitionDefenceToAttack',
  transitionAttackToDefense: 'transitionAttackToDefence',
  transitionAttackToDefence: 'transitionAttackToDefence',
};

export function normalizeMoment(id) {
  if (id == null || id === '') return id;
  const raw = String(id).trim();
  if (!raw) return raw;
  if (MOMENT_ALIASES[raw]) return MOMENT_ALIASES[raw];
  const folded = raw.replace(/Defense/g, 'Defence').replace(/defense/g, 'defence');
  return MOMENT_ALIASES[folded] || folded;
}

const MOMENT_THEME = {
  outOfPossession: 'defending',
  inPossession: 'attacking',
  attacking: 'attacking',
  defending: 'defending',
  setPieces: 'set-pieces',
  transitionAttackToDefense: 'transitions',
  transitionDefenseToAttack: 'transitions',
  transitionAttackToDefence: 'transitions',
  transitionDefenceToAttack: 'transitions',
  general: null,
};

const GENERAL_MOMENTS = new Set(['general', 'general-game', 'generalgame', 'משחק כללי']);

export function isGeneralMoment(request = {}) {
  const m = String(request.gameMoment || request.moment || '').trim().toLowerCase();
  return GENERAL_MOMENTS.has(m);
}

const TOPIC_LABELS = {
  general: { he: 'משחק כללי', en: 'General game' },
  outOfPossession: { he: 'בלי כדור', en: 'Out of possession' },
  inPossession: { he: 'עם הכדור', en: 'In possession' },
  transitionDefenseToAttack: { he: 'מעבר מהגנה להתקפה', en: 'Transition to attack' },
  transitionDefenceToAttack: { he: 'מעבר מהגנה להתקפה', en: 'Transition to attack' },
  transitionAttackToDefense: { he: 'מעבר מהתקפה להגנה', en: 'Transition to defense' },
  transitionAttackToDefence: { he: 'מעבר מהתקפה להגנה', en: 'Transition to defense' },
  attacking: { he: 'התקפה', en: 'Attacking' },
  defending: { he: 'הגנה', en: 'Defending' },
  transitions: { he: 'מעברים', en: 'Transitions' },
  pressing: { he: 'לחץ', en: 'Pressing' },
  possession: { he: 'החזקה', en: 'Possession' },
};

export function topicLabel(id, lang = 'he') {
  if (!id) return lang === 'he' ? 'הנושא' : 'the topic';
  const tax = taxonomyLabel(id, lang);
  if (tax) return tax;
  const canon = (typeof normalizeMoment === 'function' ? normalizeMoment(id) : id) || id;
  const hit = TOPIC_LABELS[canon] || TOPIC_LABELS[id] || TOPIC_LABELS[String(id).replace(/-/g, '')];
  if (hit) return hit[lang] || hit.he;
  // Never surface a raw topic/moment/principle id to a coach.
  if (/^[a-z]+(?:[A-Z][a-z]+)+$/.test(String(canon))
      || /^(oop|ip|tad|tda|sp)-/i.test(String(canon))
      || GENERAL_MOMENTS.has(String(id).toLowerCase())
      || GENERAL_MOMENTS.has(String(canon).toLowerCase())) {
    return lang === 'he' ? 'הנושא' : 'the topic';
  }
  return String(id);
}

export function inferTheme(request = {}) {
  if (request.theme) return request.theme;
  const p = String(request.principle || '');
  for (const [re, theme] of PRINCIPLE_THEME) {
    if (re.test(p)) return theme;
  }
  const raw = request.gameMoment || request.moment || '';
  const m = normalizeMoment(raw) || String(raw);
  if (Object.prototype.hasOwnProperty.call(MOMENT_THEME, m)) return MOMENT_THEME[m];
  // Check /transition/ BEFORE /attack|defend/ — British ids contain "Attack" / "Defence".
  if (/transition/i.test(m)) return 'transitions';
  if (/outOfPossession|defend|defence/i.test(m)) return 'defending';
  if (/inPossession|attack/i.test(m)) return 'attacking';
  if (/setPiece/i.test(m)) return 'set-pieces';
  return null;
}

export function relatedThemes(theme) {
  if (!theme) return [];
  return RELATED_THEMES[theme] || [theme];
}

function drillMoments(drill) {
  const out = [];
  if (Array.isArray(drill?.gameMoments)) out.push(...drill.gameMoments);
  if (drill?.gameMoment) out.push(drill.gameMoment);
  return out;
}

function bagOf(drill) {
  const parts = [
    ...(drill.themes || []),
    ...drillMoments(drill),
    ...(drill.principles || []),
    drill.ssgFormat,
    drill.areaType,
    drill.id,
    typeof drill.name === 'object' ? `${drill.name.he || ''} ${drill.name.en || ''}` : drill.name,
  ].filter(Boolean).map((x) => String(x).toLowerCase());
  return parts.join(' | ');
}

/** True when the drill belongs to the requested moment/principle/theme. Cool-down always matches. */
export function drillMatchesTopic(drill, request = {}, { loose = false, role = '' } = {}) {
  if (!drill) return false;
  if (request.taxonomyCategory || request.taxonomySubCategory) {
    const tax = drillMatchesTaxonomy(drill, request, { role, loose });
    if (tax != null) return tax;
  }
  const roleHint = (drill.phaseTypes || []).concat(drill.phaseRoles || []).join(' ') + ' ' + String(role || '');
  const isCoolRole = /cool/.test(String(role || ''));
  const isCoolDrill = /cool-?down/i.test(roleHint) || drill.drillCategory === 'cooldown';
  if (isCoolDrill && isCoolRole) return true;
  if (isCoolDrill && !isCoolRole) return false;
  if (isGeneralMoment(request)) return true;
  const theme = inferTheme(request);
  const principle = request.principle;
  const moment = request.gameMoment;
  if (!theme && !principle && !moment) return true;
  if (principle && (drill.principles || []).includes(principle)) return true;
  if (moment && drillMoments(drill).some((x) => normalizeMoment(x) === normalizeMoment(moment))) return true;
  const canon = normalizeMoment(moment);
  const themes = drill.themes || [];
  const bag = bagOf(drill);
  if (canon === 'transitionDefenceToAttack') {
    if (themes.includes('attack-to-defense') && !themes.includes('defense-to-attack')) return false;
    return themes.includes('defense-to-attack')
      || /counter|regain|tda-|defense-to-attack|התקפת נגד|קונטרה/i.test(bag);
  }
  if (canon === 'transitionAttackToDefence') {
    if (themes.includes('defense-to-attack') && !themes.includes('attack-to-defense')) return false;
    return themes.includes('attack-to-defense')
      || /press-after|recover|counter-?press|tad-|attack-to-defense|לחץ נגדי|אחרי איבוד/i.test(bag);
  }
  if (canon === 'setPieces' || canon === 'set-pieces') {
    return themes.some((x) => /set-?pieces|corners|throw-ins|free-kicks/i.test(String(x)))
      || /corner|throw-?in|set-?piece|free.?kick|קרן|זרק|חופש|נייח/i.test(bag);
  }
  if (canon === 'outOfPossession' || theme === 'defending' || theme === 'pressing') {
    if (themes.some((x) => /set-?pieces|corners|throw-ins|free-kicks/i.test(String(x)))) return false;
    return themes.some((x) => /^(defending|pressing|compactness|defending-as-unit|out-of-possession|rest-defence)$/i.test(String(x)))
      || /oop-|pressing|compactness|defending-as-unit|rest-defence|לחיצה|קומפקט/.test(bag);
  }
  if (canon === 'inPossession' || ['attacking', 'possession', 'building-up', 'creating-chances', 'shooting', 'passing', 'dribbling'].includes(theme)) {
    if (themes.includes('attack-to-defense') && !themes.some((x) => /attacking|possession|creating|shooting|passing|building|scoring|dribbling|1v1/i.test(String(x)))) return false;
    if (themes.includes('defense-to-attack') && !themes.some((x) => /attacking|possession|creating|shooting|passing|building|scoring|dribbling|1v1/i.test(String(x)))) return false;
    if (themes.some((x) => /set-?pieces|corners|throw-ins|free-kicks/i.test(String(x))) && !themes.some((x) => /attacking|possession|creating|shooting|passing|building/i.test(String(x)))) return false;
    return themes.some((x) => /attacking|possession|creating-chances|shooting|scoring|passing|receiving|building-up|dribbling|1v1|combination-play/i.test(String(x)))
      || /ip-|possess|rondo|build|shoot|finish|overload|combin|dribbl|בהחזקה|בנייה|מסירה/.test(bag);
  }
  if (principle && bag.includes(String(principle).toLowerCase())) return true;
  if (!theme) return loose;
  const related = relatedThemes(theme);
  if (related.some((t) => (drill.themes || []).includes(t))) return true;
  // lexical fallback
  const keys = {
    defending: /defend|press|compact|oop-|rest-defen/i,
    pressing: /press|compact|oop-/i,
    transitions: /transition|press-after|recover|counter|regain|tad-|tda-/i,
    passing: /pass|receiv|gate|rondo|possess/i,
    'building-up': /build|play.?out|possess/i,
    attacking: /attack|shoot|finish|cross|overload|combin|ssg|directional/i,
    shooting: /shoot|finish|overload|cross/i,
    'creating-chances': /chance|overload|combin|third|finish/i,
    dribbling: /dribbl|1v1|channel|2v2/i,
    'set-pieces': /corner|throw|set-piece/i,
    possession: /rondo|possess|pass/i,
  };
  const re = keys[theme];
  if (re && re.test(bag)) return true;
  if (loose) {
    // opening play games can serve many themes as a warm-up/play
    if (drill.drillCategory === 'cooldown' || ((drill.phaseTypes || []).includes('warm-up') && (drill.phaseTypes || []).includes('play'))) return true;
  }
  return false;
}

export function topicMismatchMessage(drill, request, lang = 'he') {
  const label = topicLabel(inferTheme(request) || request.principle || request.gameMoment, lang);
  if (lang === 'he') {
    return `התרגיל לא מתאים לנושא שביקשתם (${label}).`;
  }
  return `Drill does not match the requested topic (${label}).`;
}
