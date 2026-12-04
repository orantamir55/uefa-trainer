import { initI18n, t, getLang, setLang, bilingual } from './i18n.js';
import { bindDiagramHosts } from './diagram-observe.js';
import { loadAllData, collectPrincipleIds } from './load.js';
import { parseFreeText } from './parser.js';
import { generateSession, swapPhaseDrill, recalculateForFewerPlayers, rebalancePhaseDuration, unusualNumbersAdaptation, hashSeed, resolveAgeYears, elevenV11FallbackNote, workRestForDuration, drillIsComplete, ensureCompleteDrill } from './generator.js';
import { mergeRequest, stripDefaultBirthYear, detectedHasObjective, explicitFromChipSources, DEFAULT_OBJECTIVE_MOMENT } from './request-merge.js';
import { normalizeMoment, topicLabel } from './topic.js';
import { taxonomyLabel, CAT_TO_MOMENT } from './taxonomy.js';
import { formatTimelineLine } from './timeline.js';
import { parseAgeYearsPhrase, formatAgeLabel, selectableAgeCategories, ballSizeForRequest, approxAgeFromCategory, allowedGameSizes, defaultGameSize, resolveYouthSsg } from './ages.js';
import { validateSession } from './validator.js';
import { renderDiagram, lookupDiagramSpec } from './diagram.js';
import { renderDiagramPhases212, wrapDiagramHost212, bindDiagramPhaseTabs, setDiagramPhasesOverlay } from './diagram-phases.js';
import { wrapDiagramFs213, bindDiagramFullscreen } from './diagram-fs.js';
import { setDiagramCoordOverrides } from './diagram-coord-overrides.js';
import { saveLastPlan, loadLastPlan } from './last-plan.js';
import { rebalanceV2, attachV2Doc, ptpHeadingLine } from './generator-v2.js';
import { renderV2Plan, makeV2Face, v2ItemAsDrill, blockLabel, renderV2TopicNotice, bidiIsolateHtml, interpretationLine, renderEssence } from './render-v2.js';
import { displayDrillName, organisationForNumbers, organisationForSession, scrubInternalText, humanGameSize } from './coach-text.js';

const state = {
  data: null,
  view: 'home', // home | plan | field
  request: null,
  session: null,
  parseMeta: null,
  chipSources: {},
  fieldIdx: 0,
  timerSec: 0,
  timerId: null,
  wakeLock: null,
  printMode: 'field',
  refineOpen: false,
  seed: null,
};

const el = (sel, root = document) => root.querySelector(sel);
const app = () => el('#app');

function qsSeed() {
  const u = new URL(location.href);
  const s = u.searchParams.get('seed');
  return s != null ? Number(s) : null;
}

function isDebug() {
  try { return new URL(location.href).searchParams.get('debug') === '1'; } catch { return false; }
}

function saveDraft() {
  try { localStorage.setItem('soccer-trainer-draft', JSON.stringify({ request: state.request, chipSources: state.chipSources })); } catch {}
}
function loadDraft() {
  try { return JSON.parse(localStorage.getItem('soccer-trainer-draft') || 'null'); } catch { return null; }
}

function buildRequestFromChips(base) {
  const d = stripDefaultBirthYear(state.data.defaults || {});
  for (const f of ['gameMoment', 'principle', 'subPrinciple', 'theme']) {
    if (base?.[f] == null) delete d[f];
  }
  const r = { ...d, ...(base || {}) };
  if (r.birthYear != null && state.data.defaults?.birthYear != null
      && Number(r.birthYear) === Number(state.data.defaults.birthYear)
      && r.ageCategory && r.ageCategory !== state.data.defaults.ageCategory
      && !(base && base.birthYear)) {
    delete r.birthYear;
  }
  const chip = state.data.rules.pitchChips?.[r.pitchType];
  if (chip?.lengthM) r.field = { lengthM: chip.lengthM, widthM: chip.widthM };
  r.language = getLang();
  return r;
}

function issueText(issue) {
  if (!issue) return '';
  if (getLang() === 'he') return issue.he || issue.message || '';
  if (issue.en) return issue.en;
  if (issue.message && !/[\u0590-\u05FF]/.test(issue.message)) return issue.message;
  return '';
}

function coachFace(value) {
  if (value == null || value === '') return '';
  const req = state.session?.request || state.request || {};
  const ball = ballSizeForRequest(req, state.data?.ages)?.size ?? state.session?.ballSize?.size;
  const opts = { players: req.players, goalkeepers: req.goalkeepers, ballSize: ball, lang: getLang() };
  if (Array.isArray(value)) return value.map((x) => coachFace(x)).filter(Boolean).join(' · ');
  const raw = bilingual(value);
  return raw ? organisationForSession(raw, opts) : '';
}

function shapeNoteText(note) {
  if (!note) return '';
  const raw = getLang() === 'he' ? (note.he || '') : (note.en || '');
  return coachFace(raw);
}

function shapeNoteBanner(s) {
  const note = s?.gameSizeNote || state.request?.gameSizeNote;
  const text = shapeNoteText(note);
  if (!text) return '';
  return `<p class="banner" data-testid="game-shape-note">${text}</p>`;
}

/** Schema v2: build the v2 document for the engine's normalised request (null on an honest topic gap). */
function attachV2(session) {
  if (!session) return session;
  try {
    attachV2Doc(session, { drillsDoc: state.data.drills, templatesDoc: state.data.templates });
  } catch (err) {
    console.error(err);
    session.v2 = null;
  }
  return session;
}

function v2Face() {
  return makeV2Face(coachFace, getLang());
}

function runGenerate(partial, meta = {}) {
  try {
  const request = buildRequestFromChips(partial);
  request.requestText = meta?.raw || state.pendingText || ''; // v2.4: best-matching whole session template
  if (request.gameMoment) request.gameMoment = normalizeMoment(request.gameMoment) || request.gameMoment;
  request.ageYears = resolveAgeYears(request, state.data.ages);
  const min11 = state.data.rules.full11v11MinAge?.value ?? state.data.rules.full11v11MinAge ?? 13;
  const asked11 = !!(request.prefer11v11 || request.formatId === 'eleven-v-eleven' || request.gameSize === '11v11');
  if (asked11 && request.ageYears >= min11 && !request.gameMoment && !request.principle && !request.subPrinciple && !request.taxonomyCategory) {
    request.gameMoment = 'general';
    state.chipSources = { ...(state.chipSources || {}), gameMoment: state.chipSources?.gameMoment || 'default' };
  }
  // v2.4: a request without a recognisable topic still gets a full session (general topic + an honest note), never a question alone.
  if (!detectedHasObjective(request)) {
    request.gameMoment = DEFAULT_OBJECTIVE_MOMENT;
    request.objectiveDefaulted = true;
  }
  if (request.ageYears < min11) request.formatId = 'ptp';

  const seed = state.seed ?? qsSeed() ?? hashSeed(JSON.stringify({
    a: request.ageCategory, p: request.players, m: request.gameMoment, pr: request.principle, d: request.durationMin
  }));
  state.seed = seed;

  const ids = collectPrincipleIds(state.data.principles);
  let session = generateSession(request, {
    drillsDoc: state.data.drills,
    formatsDoc: state.data.formats,
    agesDoc: state.data.ages,
    rules: state.data.rules,
    principlesDoc: state.data.principles,
    templatesDoc: state.data.templates,
  }, { seed });

  let validation = validateSession(session, request, state.data.rules, { principlesIds: ids.all });
  // If hard fail on equipment, relax equipment for prototype fallback once
  if (!validation.ok && validation.hard.some((h) => h.code === 'AC-COACH-03')) {
    const richEq = { balls: 20, cones: 40, bibs: 20, miniGoals: 4, goals: 2 };
    session = generateSession({ ...request, equipment: richEq }, {
      drillsDoc: state.data.drills, formatsDoc: state.data.formats, agesDoc: state.data.ages, rules: state.data.rules, principlesDoc: state.data.principles, templatesDoc: state.data.templates,
    }, { seed });
    session.request.equipment = request.equipment; // keep displayed request
    validation = validateSession(session, { ...request, equipment: richEq }, state.data.rules, { principlesIds: ids.all });
  }

  session.validation = validation;
  attachV2(session);
  if (session?.noSessionYet || session?.topicGap?.reason === 'part-fit') {
    const msg = getLang() === 'he'
      ? (session.topicGap?.message?.he || t('error.noSessionYet'))
      : (session.topicGap?.message?.en || t('error.noSessionYet'));
    state.generateError = msg;
    state.view = 'home';
    state.session = null;
    state.request = request;
    render();
    return;
  }
  state.request = request;
  state.session = session;
  state.parseMeta = meta;
  state.view = 'plan';
  window.__LAST_SESSION__ = session;
  window.__exportSession = () => state.session;
  saveLastPlan(session);
  saveDraft();
  try { localStorage.setItem('soccer-trainer-last', JSON.stringify({ request, seed })); } catch {}
  state.generateError = null;
  render();
  } catch (err) {
    console.error(err);
    state.generateError = t('error.generateFailed');
    state.view = 'home';
    state.session = null;
    try { render(); } catch (e2) { console.error(e2); }
  }
}

function exportJson() {
  const data = state.session?.v2 ? { ...state.session.v2, request: state.session.request } : state.session;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `session-${data.seed}.json`;
  a.click();
}

async function sharePlan() {
  const s = state.session;
  const v2 = s.v2;
  if (!v2) return;
  const items = v2.blocks || v2.parts || [];
  const text = `${bilingual(v2.formatLabel)} | ${bilingual(v2.title)}\n` +
    items.map((it, i) => `${v2.blocks ? ptpHeadingLine(i, it.id, getLang(), it.durationMin) : `${blockLabel(it.id, getLang())} (${it.durationMin}′)`}: ${bilingual(it.name)}`).join('\n');
  if (navigator.share) {
    try {
      await navigator.share({ title: t('plan.title'), text });
      return;
    } catch {}
  }
  await navigator.clipboard?.writeText(text);
  alert(getLang() === 'he' ? 'הטקסט הועתק' : 'Copied');
}

function fitPrintToOnePage() {
  document.body.style.removeProperty('--print-scale');
  const root = document.getElementById('app');
  if (!root) return 1;
  const maxH = 273 * 3.779527559; // A4 height minus ~12mm margins, CSS px
  const h = Math.max(root.scrollHeight, root.getBoundingClientRect().height);
  if (h > maxH + 8) {
    const scale = Math.max(0.52, Math.min(1, maxH / h));
    document.body.style.setProperty('--print-scale', String(scale));
    return scale;
  }
  return 1;
}

function prepareFieldPrint() {
  document.body.classList.add('print-sheet', 'print-field');
  document.body.classList.remove('print-full');
  return fitPrintToOnePage();
}

function clearPrintClasses() {
  document.body.classList.remove('print-sheet', 'print-field', 'print-full');
  document.body.style.removeProperty('--print-scale');
}

function printPlan(mode) {
  state.printMode = mode;
  const sheet = mode === 'field' || mode === 'sheet';
  document.body.classList.toggle('print-sheet', sheet);
  document.body.classList.toggle('print-field', sheet);
  document.body.classList.toggle('print-full', mode === 'full');
  if (sheet) fitPrintToOnePage();
  window.print();
}

if (typeof window !== 'undefined') {
  window.addEventListener('afterprint', clearPrintClasses);
  window.__prepareFieldPrint = prepareFieldPrint;
  window.__clearPrintClasses = clearPrintClasses;
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) state.wakeLock = await navigator.wakeLock.request('screen');
  } catch {}
}
function releaseWakeLock() {
  state.wakeLock?.release?.();
  state.wakeLock = null;
}

function playTimeUpAlert() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g); g.connect(ctx.destination);
      g.gain.value = 0.08;
      o.start();
      setTimeout(() => { o.stop(); ctx.close?.(); }, 450);
    }
  } catch {}
  try { navigator.vibrate?.(400); } catch {}
  document.body.classList.add('time-up-flash');
  setTimeout(() => document.body.classList.remove('time-up-flash'), 800);
  const banner = el('[data-testid="field-timer-done"]');
  if (banner) banner.hidden = false;
}

function listFieldSteps(session) {
  const steps = [];
  if (session?.v2) {
    const items = session.v2.blocks || session.v2.parts || [];
    items.forEach((it, i) => {
      // v2: transitionMin is INSIDE the block — the timer runs the activity part, then the block's own transition.
      const trans = Math.max(0, Math.min(it.transitionMin || 0, it.durationMin - 1));
      const phase = { phaseId: it.id, phaseRole: it.id, durationMin: it.durationMin, transitionMinAfter: i < items.length - 1 ? trans : 0, label: { he: session.v2.blocks ? ptpHeadingLine(i, it.id, 'he', it.durationMin) : blockLabel(it.id, 'he', { index: i }), en: session.v2.blocks ? ptpHeadingLine(i, it.id, 'en', it.durationMin) : blockLabel(it.id, 'en', { index: i }) }, v2: true };
      const activity = i < items.length - 1 ? it.durationMin - trans : it.durationMin;
      steps.push({ phase, drill: v2ItemAsDrill(it), durationMin: activity, blockIdx: 0, blockCount: 1, v2Item: it, v2Idx: i });
    });
    return steps;
  }
  for (const p of session?.phases || []) {
    const blocks = (p.trainBlocks || []).filter((b) => b?.drill);
    if (blocks.length > 1) {
      blocks.forEach((b, i) => steps.push({
        phase: p, drill: b.drill, durationMin: b.durationMin, blockIdx: i, blockCount: blocks.length,
      }));
    } else {
      steps.push({ phase: p, drill: p.drill, durationMin: p.durationMin, blockIdx: 0, blockCount: 1 });
    }
  }
  return steps;
}

function currentFieldStep() {
  const steps = listFieldSteps(state.session);
  const idx = Math.max(0, Math.min(state.fieldStepIdx || 0, Math.max(0, steps.length - 1)));
  return { steps, idx, step: steps[idx] };
}

function trainSegments(step) {
  const d = step?.drill;
  const role = step?.phase?.phaseRole || step?.phase?.phaseId || step?.phaseRole || step?.phaseId;
  const wr = workRestForDuration(d?.workRest, step?.durationMin) || d?.workRest;
  if ((role === 'train' || role === 'practice') && wr?.reps > 1 && wr.workSec) {
    const segs = [];
    for (let i = 0; i < wr.reps; i++) {
      segs.push({ label: `${i + 1}/${wr.reps}`, sec: wr.workSec, kind: 'work' });
      if (wr.restSec && i < wr.reps - 1) segs.push({ label: `rest`, sec: wr.restSec, kind: 'rest' });
    }
    return segs;
  }
  return [{ label: 'phase', sec: (step?.durationMin || 1) * 60, kind: 'phase' }];
}

function loadFieldTimerForCurrent() {
  const { step, idx } = currentFieldStep();
  const phase = step?.phase || state.session?.phases?.[state.fieldIdx];
  state.fieldIdx = step && state.session ? state.session.phases.indexOf(step.phase) : (state.fieldIdx || 0);
  state.fieldStepIdx = idx;
  state.fieldSegments = trainSegments(step || phase);
  state.fieldSegIdx = 0;
  state.timerSec = state.fieldSegments[0]?.sec || 60;
  state.timerRunning = false;
  state.timerDone = false;
}

function tickFieldTimer() {
  if (!state.timerRunning) return;
  state.timerSec = Math.max(0, state.timerSec - 1);
  const node = el('[data-testid="field-timer"]');
  if (node) node.textContent = formatTimer(state.timerSec);
  if (state.timerSec === 0) {
    clearInterval(state.timerId);
    state.timerId = null;
    state.timerRunning = false;
    // advance train segment if any
    if (state.fieldSegIdx < (state.fieldSegments?.length || 1) - 1) {
      state.fieldSegIdx += 1;
      state.timerSec = state.fieldSegments[state.fieldSegIdx].sec;
      playTimeUpAlert();
      render();
      return;
    }
    state.timerDone = true;
    playTimeUpAlert();
    render();
  }
}

function startField(stepIdx = 0) {
  const steps = listFieldSteps(state.session);
  state.fieldStepIdx = Math.max(0, Math.min(stepIdx, Math.max(0, steps.length - 1)));
  state.fieldIdx = steps[state.fieldStepIdx] && state.session
    ? state.session.phases.indexOf(steps[state.fieldStepIdx].phase)
    : 0;
  state.view = 'field';
  state.fieldEndConfirm = false;
  state.fieldTransition = false;
  clearInterval(state.timerId);
  state.timerId = null;
  loadFieldTimerForCurrent();
  requestWakeLock();
  render();
}

function timerStartLabel() {
  if (state.timerRunning) return t('field.timerPause');
  const orig = state.fieldSegments?.[state.fieldSegIdx]?.sec;
  if (orig != null && state.timerSec < orig && !state.timerDone) return t('field.resume');
  return t('field.timerStart');
}

function startFieldClock() {
  if (state.timerRunning) { stopFieldClock(); return; }
  state.timerRunning = true;
  state.timerDone = false;
  state.timerStarted = true;
  clearInterval(state.timerId);
  state.timerId = setInterval(tickFieldTimer, 1000);
  render();
}

function stopFieldClock() {
  state.timerRunning = false;
  clearInterval(state.timerId);
  state.timerId = null;
  render();
}

function plusOneFieldMinute() {
  state.timerSec += 60;
  state.timerDone = false;
  const node = el('[data-testid="field-timer"]');
  if (node) node.textContent = formatTimer(state.timerSec);
  render();
}

function resetFieldClock() {
  const orig = state.fieldSegments?.[state.fieldSegIdx]?.sec
    || ((currentFieldStep().step?.durationMin || state.session?.phases?.[state.fieldIdx]?.durationMin || 1) * 60);
  state.timerSec = orig;
  state.timerDone = false;
  state.timerRunning = false;
  clearInterval(state.timerId);
  state.timerId = null;
  render();
}

function exitField() {
  clearInterval(state.timerId);
  releaseWakeLock();
  state.view = 'plan';
  render();
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function langToggle() {
  return `<button class="btn no-print" data-testid="lang-switch" type="button">${getLang() === 'he' ? t('common.langToEn') : t('common.langToHe')}</button>`;
}

function equipLabel(k) {
  const v = t(`equip.${k}`);
  if (v) return v;
  return k;
}

function equipLine(counts) {
  return Object.entries(counts || {}).filter(([, v]) => v > 0).map(([k, v]) => `${equipLabel(k)} ${v}`).join(', ');
}

function humanTopic(id) {
  if (!id) return '';
  const tax = taxonomyLabel(id, getLang());
  if (tax) return tax;
  const canon = normalizeMoment(id) || id;
  const keyed = t(`moment.${canon}`) || t(`moment.${id}`) || t(`principle.${id}`);
  if (keyed) return keyed;
  const labeled = topicLabel(canon, getLang());
  const rawId = /^(oop|ip|tad|tda|sp)-/i.test(String(labeled))
    || /^[a-z]+(?:[A-Z][a-z]+)+$/.test(String(labeled));
  if (labeled && labeled !== 'הנושא' && labeled !== 'the topic' && !rawId) return labeled;
  if (/^(oop|ip|tad|tda|sp)-/i.test(id) || /[_/]/.test(id) || /^[a-z]+(?:[A-Z][a-z]+)+$/.test(id)) return '';
  return id;
}

function durationChipGroup(prefix = 'duration') {
  const r = state.request || state.data.defaults;
  const cur = Number(r.durationMin ?? 75);
  return `<p>${t('field.duration')}</p>
    <div class="chip-row" role="radiogroup" aria-label="${t('field.duration')}" data-testid="${prefix}-chips">
      ${[45, 60, 75, 90, 105, 120].map((n) => {
        const on = cur === n;
        return `<button type="button" class="chip ${on ? 'selected' : ''}" role="radio" aria-checked="${on}"
          data-testid="${prefix}-opt-${n}" data-duration-chip="${n}">${n} ${t('duration.unit')}</button>`;
      }).join('')}
    </div>`;
}


function renderTopicGap(s) {
  const gap = s?.topicGap;
  if (!gap) return '';
  const lang = getLang();
  const msg = lang === 'he' ? (gap.message?.he || '') : (gap.message?.en || '');
  const chips = gap.chips || [];
  const chipHtml = chips.map((c) => {
    const label = (c.label && (c.label[lang] || (lang === 'he' ? c.label.he : c.label.en))) || taxonomyLabel(c.subCategoryId || c.categoryId, lang) || (lang === 'en' ? String(c.id || '').replace(/-/g, ' ') : '');
    const sub = c.subCategoryId || '';
    const cat = c.categoryId || '';
    return `<button type="button" class="chip" data-testid="taxonomy-chip-${c.id}" data-taxonomy-cat="${cat}" data-taxonomy-sub="${sub}">${label}</button>`;
  }).join('');
  return `<div class="banner warn" data-testid="topic-gap">
    <p>${msg}</p>
    ${chips.length ? `<div class="chip-row" data-testid="topic-gap-chips">${chipHtml}</div>` : ''}
  </div>`;
}

function renderSessionNotes(s) {
  const lang = getLang();
  const parts = [];
  if (s?.contentNote) {
    const text = lang === 'he' ? (s.contentNote.he || '') : (s.contentNote.en || '');
    if (text) parts.push(`<p class="banner" data-testid="content-note">${text}</p>`);
  }
  if (s?.ageClampNote) {
    const text = lang === 'he' ? (s.ageClampNote.he || '') : (s.ageClampNote.en || '');
    if (text) parts.push(`<p class="banner" data-testid="age-clamp-note">${text}</p>`);
  }
  return parts.join('');
}

function renderHome() {
  // Last generated session, only for its topic-gap / content notes on the home screen.
  const s = state.session || null;
  const he = getLang() === 'he';
  const r = state.request || state.data.defaults;
  const players = Number(r.players ?? state.data.defaults.players ?? 14);
  const gk = Number(r.goalkeepers ?? 1);
  const dur = Number(r.durationMin ?? 75);
  const curAge = r.ageCategory || state.data.defaults.ageCategory;
  const custom = ![45, 60, 75, 90].includes(dur);
  return `
  <div class="topbar no-print">${langToggle()}<span class="muted" data-testid="offline-local-home">${t('offline.local')}</span></div>
  <h1 data-testid="home-headline">${t('home.headline')}</h1>
  <p class="sub">${t('home.sub')}</p>
  <section class="q-card" data-testid="q-topic">
    <label class="q-title" for="free-text"><span class="q-num">1</span>${t('home.qTopic')}</label>
    <textarea id="free-text" class="request-box" data-testid="free-text-input" placeholder="${t('request.placeholder')}">${state.pendingText||''}</textarea>
  </section>
  <section class="q-card" data-testid="q-players">
    <p class="q-title"><span class="q-num">2</span>${t('home.qPlayers')}</p>
    <div class="stepper stepper-big" data-testid="home-players-stepper">
      <button type="button" data-testid="home-players-dec" aria-label="${he ? 'פחות' : 'Fewer'}">−</button>
      <span class="val" data-testid="home-players-val" aria-live="polite">${players}</span>
      <button type="button" data-testid="home-players-inc" aria-label="${he ? 'יותר' : 'More'}">+</button>
    </div>
    <div class="chip-row gk-mini" role="radiogroup" aria-label="${t('field.gks')}" data-testid="home-gk-chips">
      <span class="muted">${t('field.gks')}:</span>
      ${[0, 1, 2].map((n) => `<button type="button" class="chip chip-sm ${gk === n ? 'selected' : ''}" role="radio" aria-checked="${gk === n}" data-testid="home-gk-opt-${n}" data-value="${n}" data-gk-chip="home-gk">${n}</button>`).join('')}
    </div>
  </section>
  <section class="q-card" data-testid="q-age">
    <p class="q-title"><span class="q-num">3</span>${t('home.qAge')}</p>
    <div class="chip-row" data-testid="home-age-chips">
      ${selectableAgeCategories(state.data.ages).map((c) => {
        const sel = curAge === c.id;
        const src = sel ? (state.chipSources?.ageCategory || 'default') : '';
        return chip(ageChipLabel(c), sel, src, `home-age-${c.id}`, c.id);
      }).join('')}
    </div>
    <label class="inline-input">${t('home.ageYears')}
      <input type="number" inputmode="numeric" min="6" max="45" data-testid="home-age-years" value="${state.homeAgeYears ?? ''}" placeholder="12">
    </label>
  </section>
  <section class="q-card" data-testid="q-duration">
    <p class="q-title"><span class="q-num">4</span>${t('home.qDuration')}</p>
    <div class="chip-row" role="radiogroup" aria-label="${t('field.duration')}" data-testid="home-duration-chips">
      ${[45, 60, 75, 90].map((n) => `<button type="button" class="chip ${dur === n ? 'selected' : ''}" role="radio" aria-checked="${dur === n}" data-testid="home-duration-opt-${n}" data-duration-chip="${n}">${n} ${t('duration.unit')}</button>`).join('')}
      <label class="inline-input">${t('home.durationOther')}
        <input type="number" inputmode="numeric" min="30" max="150" step="5" data-testid="home-duration-custom" value="${custom ? dur : ''}" placeholder="105">
      </label>
    </div>
  </section>
  ${renderTopicGap(s)}
  ${renderSessionNotes(s)}
  ${state.generateError ? `<div class="banner error" data-testid="generate-error">${state.generateError}</div>` : ''}
  <button class="btn-primary btn btn-hero" data-testid="create-plan-btn" type="button">${state.pendingAmbiguous ? t('home.continueChoice') : t('request.submit')}</button>
  <details class="more-options no-print" data-testid="more-options">
    <summary>${t('home.more')}</summary>
    <div class="chip-row" data-testid="quick-picks">
      <button class="chip" data-testid="quick-defending" type="button" data-q="${t('home.quickDefendingQ')}">${t('home.quickDefending')}</button>
      <button class="chip" data-testid="quick-u12" type="button" data-q="${t('home.quickU12Q')}">${t('home.quickU12')}</button>
      <button class="chip" data-testid="quick-ptp" type="button" data-q="PTP U13 14 שחקנים 75 דקות בהחזקה">${t('home.quickPtp')}</button>
      <button class="chip" data-testid="quick-11v11" type="button" data-q="U13 11v11 pressing 20 outfield players and 2 goalkeepers 90 min">${t('home.quick11')}</button>
      <button class="chip" data-testid="quick-press" type="button" data-q="U15 pressing triggers 18 players 90 min">${t('home.quickPress')}</button>
    </div>
    <button class="btn btn-secondary" data-testid="repeat-last-btn" type="button">${t('request.repeat')}</button>
    <p class="muted">${t('request.draft')}</p>
  </details>
  ${isDebug() ? '<p class="dev-seed no-print">seed URL: ?seed=123</p>' : ''}`;
}

function ageChipLabel(c) {
  const key = `age.${c.id.toLowerCase?.() === c.id ? c.id : ''}`;
  // prefer microcopy keys age.u11 / age.u12 / age.u13 …
  const single = c.id.match(/^U(\d+)$/i);
  if (single) {
    const k = `age.u${single[1]}`;
    const v = t(k);
    if (v && v !== k) return v;
  }
  const band = t(`age.${c.id}`);
  if (band && band !== `age.${c.id}`) return band;
  return formatAgeLabel(c.id, state.data.ages, getLang());
}

function chip(label, selected, source, testid, value) {
  const src = selected ? (source || 'selected') : (source || '');
  const tag = !selected ? ''
    : src === 'text' ? t('chip.fromText')
    : src === 'selected' ? t('chip.selected')
    : src === 'default' ? t('chip.default')
    : '';
  const cls = ['chip', selected ? 'selected' : '', (selected && src === 'default') ? 'default-chip' : ''].filter(Boolean).join(' ');
  const tagHtml = tag ? `<span class="tag">${tag}</span>` : '';
  return `<button type="button" class="${cls}" role="radio" aria-checked="${selected}" data-testid="${testid}" data-value="${value}">${tagHtml}${label}</button>`;
}

function phaseLabel(p) {
  if (p?.v2 && p.label) return bilingual(p.label);
  const role = p.phaseRole || p.phaseId || '';
  const id = p.phaseId || '';
  if (role === 'play-1' || id === 'play-1') return t('phase.play1');
  if (role === 'train' || role === 'practice' || id === 'practice' || id === 'train') return t('phase.train');
  if (role === 'play-2' || id === 'play-2') return t('phase.play2');
  if (role === 'cooldown' || role === 'cool-down' || id === 'cooldown' || id === 'cool-down') return t('phase.cooldown');
  const labeled = bilingual(p.label);
  if (labeled && labeled !== id && labeled !== role) return labeled;
  return t('phase.train'); // never surface raw ids
}

/** Visible drill title — never an internal id. */
function drillName(d) {
  const age = state.request?.ageYears ?? state.session?.ageYears ?? null;
  return displayDrillName(d, getLang(), age);
}

// v2: the coach view renders only the v2 document (render-v2.js); the old-format phase cards were removed.
function renderFewerSheet() {
  if (!state.fewerOpen) return '';
  const cur = state.fewerPlayers ?? state.request?.players ?? 14;
  return `
  <div class="overlay no-print" data-testid="fewer-overlay"></div>
  <div class="sheet no-print" data-testid="fewer-sheet">
    <h2>${t('field.fewerTitle')}</h2>
    <p>${t('field.arrived')}</p>
    <div class="stepper" data-testid="fewer-players-stepper">
      <button type="button" data-testid="fewer-players-dec">−</button>
      <span class="val" data-testid="fewer-players-val">${cur}</span>
      <button type="button" data-testid="fewer-players-inc">+</button>
    </div>
    ${gkChipGroup('fewer-gk')}
    <button class="btn btn-primary" data-testid="fewer-apply" type="button">${t('field.applyGroups')}</button>
    <button class="btn" data-testid="fewer-close" type="button">${t('refine.close')}</button>
  </div>`;
}

function renderCoachNotes(s, v) {
  const notes = [];
  if (s.phaseOfPlayRedirect) {
    const txt = (s.phaseOfPlayRedirect.autoPhase || s.phaseOfPlayRedirect.reason === 'numbers')
      ? t('game.autoPhase')
      : (getLang() === 'he' ? s.phaseOfPlayRedirect.he : s.phaseOfPlayRedirect.en);
    notes.push({ testid: 'pop-downgrade-note', text: coachFace(txt) });
  } else if (state.request?.shapeNote === 'autoPhase') {
    notes.push({ testid: 'game-auto-phase', text: t('game.autoPhase') });
  }
  for (const w of (v.warnings || [])) {
    const text = issueText(w);
    if (text) notes.push({ text: coachFace(text) });
  }
  if (!notes.length) return '';
  return `<details class="banner warn coach-notes print-full-only" data-testid="coach-notes">
    <summary>${t('plan.coachNotes')} · ${notes.length}</summary>
    <div data-testid="validation-warn">
      <ul>${notes.map((n) => `<li${n.testid ? ` data-testid="${n.testid}"` : ''}>${n.text}</li>`).join('')}</ul>
      <p class="muted">${t('plan.ruleOfThumb')}</p>
    </div>
  </details>`;
}

function renderPlan() {
  const s = state.session;
  const depth = s.detailDepth || state.request.detailDepth || 'brief';
  const v = s.validation || { ok: true, hard: [], warnings: [] };
  return `
  <div class="topbar no-print">${langToggle()}
    <button class="btn" data-testid="depth-toggle" type="button">${depth==='brief'?t('depth.full'):t('depth.brief')}</button>
  </div>
  <h1 data-testid="plan-title">${t('plan.title')}</h1>
  ${s.v2 ? `<p class="banner" data-testid="time-total"><strong>${t('time.total')}:</strong> ${s.v2.time?.totalCheck ?? ''} / ${state.request.durationMin} ${getLang()==='he'?'דק׳':'min'}</p>` : ''}
  <p class="muted" data-testid="offline-local">${t('offline.local')} · ${t('field.offline')}</p>
  ${isDebug() ? `<p class="dev-seed" data-testid="plan-seed">${t('plan.seed')}: ${s.seed}</p>` : ''}
  ${(() => { const bs=s.v2 ? ballSizeForRequest(state.request, state.data.ages) : null; return bs?.size ? `<p class="muted" data-testid="ball-size">${getLang()==='he'?'כדור':'Ball'} #${bs.size}</p>` : ''; })()}
  ${(!v.ok && isDebug()) ? `<div class="banner error print-full-only" data-testid="validation-hard">${v.hard.map(issueText).join('<br>')}</div>` : ''}
  ${(() => {
    const note = s.gameSizeNote || state.request?.gameSizeNote;
    if (!note) return '';
    const text = shapeNoteText(note);
    if (!text) return '';
    return `<p class="banner" data-testid="game-shape-note">${text}</p>`;
  })()}
  ${renderTopicGap(s)}
  ${s.v2 ? interpretationLine(s.v2, state.request, state.parseMeta, { lang: getLang(), face: v2Face() }) : ''}
  ${s.v2 ? renderV2TopicNotice(s.v2Topic, { lang: getLang() }) : ''}
  ${s.v2 && s.ageClampNote ? renderSessionNotes({ ageClampNote: s.ageClampNote }) : ''}
  ${isDebug() ? renderCoachNotes(s, v) : ''}
  ${s.v2 ? `<p class="print-notes" data-testid="print-notes">${t('print.notes')|| (getLang()==='he'?'הערות מהמגרש: ________________':'Notes from the pitch: ________________')}</p>
  ${renderV2Plan(s.v2, { lang: getLang(), face: v2Face(), renderDiagram, depth, readOnly: !!state.readOnly, debug: isDebug() })}` : ''}
  ${s.v2 ? `<div class="chip-row no-print">
    <button class="btn btn-primary" data-testid="field-mode-btn" type="button">${t('plan.fieldMode')}</button>
  </div>` : ''}
  <div class="chip-row no-print">
    ${s.v2 ? `<button class="btn" data-testid="fewer-players-btn" type="button">${t('field.fewer')}</button>
    ${isDebug() ? `<button class="btn" data-testid="export-json-btn" type="button">${t('plan.exportJson')}</button>` : ''}
    <button class="btn" data-testid="share-btn" type="button">${t('plan.share')}</button>
    <button class="btn" data-testid="print-field-btn" type="button">${t('plan.printField')}</button>
    <button class="btn" data-testid="print-full-btn" type="button">${t('plan.printFull')}</button>` : ''}
    <button class="btn" data-testid="refine-btn" type="button">${t('refine.open')}</button>
    <button class="btn" data-testid="new-request-btn" type="button">${t('plan.again')}</button>
  </div>`;
}

function renderField() {
  const s = state.session;
  const { steps, idx: stepIdx, step } = currentFieldStep();
  const p = step?.phase || s.phases[state.fieldIdx];
  const d = step?.drill || p.drill;
  const end = new Date(Date.now() + state.timerSec * 1000);
  const until = end.toLocaleTimeString(getLang()==='he'?'he-IL':'en-GB', { hour: '2-digit', minute: '2-digit' });
  const last = stepIdx >= steps.length - 1;
  const confirm = state.fieldEndConfirm;
  const seg = (state.fieldSegments || [])[state.fieldSegIdx || 0];
  const isTrain = p.phaseRole === 'train' || p.phaseId === 'train' || (step?.blockCount || 0) > 1;
  const stepTitle = (step?.blockCount > 1)
    ? `${phaseLabel(p)} · ${step.blockIdx + 1}/${step.blockCount} (${stepIdx + 1}/${steps.length})`
    : `${phaseLabel(p)} (${stepIdx + 1}/${steps.length})`;
  return `
  <div class="field-mode" data-testid="field-mode">
    <div class="topbar">
      <button class="btn" data-testid="field-exit-btn" type="button">${t('field.exit')}</button>
      ${langToggle()}
    </div>
    ${confirm ? `<div class="banner warn field-end-confirm" data-testid="field-end-confirm">
      <p>${t('field.endConfirm')}</p>
      <button class="btn btn-primary" data-testid="field-end-yes" type="button">${t('field.endYes')}</button>
      <button class="btn" data-testid="field-end-no" type="button">${t('field.endNo')}</button>
    </div>` : ''}
    <p class="muted" data-testid="field-wake">${t('field.wake')}</p>
    <p class="muted" data-testid="field-offline-note">${t('field.offline')}</p>
    ${shapeNoteBanner(s)}
    <h2 data-testid="field-phase-title">${stepTitle}</h2>
    <h3 data-testid="field-drill-name">${drillName(d)}</h3>
    ${state.fieldTransition ? `<h2 data-testid="field-trans-title">${t('field.transTitle')}</h2><p class="muted">${t('field.waterHint')}</p>` : ''}
    ${isTrain && (state.fieldSegments?.length||0) > 1 ? `<p class="muted" data-testid="field-train-seg">${t('field.trainRep')}: ${seg?.label || ''} (${seg?.kind || ''})</p>` : ''}
    <div class="timer" data-testid="field-timer">${formatTimer(state.timerSec)}</div>
    <p class="muted" data-testid="field-until">${state.timerRunning ? `${t('field.until')} ${until}` : t('field.timerPaused')}</p>
    <p class="banner warn" data-testid="field-timer-done" ${state.timerDone ? '' : 'hidden'}>${t('field.timerDone')}</p>
    <div class="field-timer-controls no-print" data-testid="field-timer-controls">
      <button class="btn btn-primary" data-testid="field-timer-start" type="button">${timerStartLabel()}</button>
      <button class="btn" data-testid="field-timer-plus1" type="button">${t('field.timerPlus1')}</button>
      <button class="btn" data-testid="field-timer-reset" type="button">${t('field.timerReset')}</button>
    </div>
    ${renderEssence(d, { lang: getLang(), face: coachFace, testid: 'field-essence' })}
    ${wrapDiagramFs213(d.diagram ? renderDiagramPhases212(d.diagram, { lang: getLang(), widthPx: (typeof window !== 'undefined' && window.innerWidth) || 360, context: { age: d.age, isPhaseOfPlay: d.isPhaseOfPlay, phaseRole: d.phaseRole }, drillId: d.id, hostTestId: 'field-diagram' }, renderDiagram) : '', 'field-diagram', d.diagram, getLang())}
    <p data-testid="field-equip"><strong>${t('field.equipment')}:</strong> ${equipLine(d.equipmentCounts)}</p>
    <p><strong>${drillName(d)}</strong></p>
    <p>${coachFace(d.organisation)}</p>
    <ul class="points">${(d.coachingPoints?.[getLang()]||[]).slice(0,3).map(x=>`<li>${coachFace(x)}</li>`).join('')}</ul>
    <p class="muted">${t('field.easier')}: ${coachFace((d.variations?.easier||[])[0])||''} · ${t('field.harder')}: ${coachFace((d.variations?.harder||[])[0])||''}</p>
    <div class="field-actions no-print">
      <button class="btn" data-testid="fewer-players-btn" type="button">${t('field.fewer')}</button>
      <button class="btn" data-testid="field-prev-btn" type="button"${stepIdx===0 && !state.fieldTransition ? ' disabled' : ''}>${t('field.prev')}</button>
      <button class="btn btn-primary" data-testid="field-next-btn" type="button">${last ? t('field.exit') : t('field.next')}</button>
    </div>
  </div>`;
}


/** Recalculate format/gameSize from age + outfield + GK (20+2 rule). */

function principleLabel(id) {
  if (!id) return '';
  const lang = getLang();
  if (/^(?:ifa|age)-/i.test(String(id))) {
    const ageId = String(id).replace(/^age-/i, '');
    const ifa = (state.data?.ages?.ifaAgeGroups?.groups || []).find((g) => `ifa-${g.id}` === id || g.id === ageId);
    if (ifa) return lang === 'he' ? String(ifa.ifaName || '').replace(/'/g, '׳') : (ifa.u || ifa.productCategory || '');
    const lab = formatAgeLabel(ageId, state.data.ages, lang);
    if (lab) return lab;
  }
  const item = state.data?.vocabulary?.[id];
  const lab = item?.label;
  if (lab && typeof lab === 'object') {
    const s = lang === 'he' ? (lab.he || '') : (lab.en || '');
    if (s) return s;
  } else if (typeof lab === 'string' && lab) return lab;
  const human = humanTopic(id);
  if (human) return human;
  // Never paint a raw English id in the Hebrew UI; English may show a readable phrase.
  if (getLang() !== 'en') return '';
  return String(id).replace(/^(oop|ip|tad|tda|sp)-/i, '').replace(/-/g, ' ');
}

function syncGameShape() {
  const r = state.request || state.data.defaults;
  const age = r.ageYears ?? resolveAgeYears(r, state.data.ages);
  const min11 = state.data.rules.full11v11MinAge?.value ?? state.data.rules.full11v11MinAge ?? 13;
  const reqs = state.data.rules.full11v11Requirements || {};
  const minOut = state.data.rules.full11v11MinOutfield ?? reqs.minOutfieldPlayers ?? 20;
  const minGk = state.data.rules.full11v11MinGK ?? reqs.minGoalkeepers ?? 2;
  const n = Number(r.players || 0);
  const gks = Number(r.goalkeepers ?? 1);
  const canFull = age >= min11 && n >= minOut && gks >= minGk;
  const ptpExplicit = state.chipSources?.formatId === 'selected' && r.formatId === 'ptp';
  const asked11 = r.formatId === 'eleven-v-eleven' || r.prefer11v11 || r.gameSize === '11v11' || r.pitchType === 'full11';
  if (canFull) {
    if (!ptpExplicit) {
      r.formatId = 'eleven-v-eleven';
      r.prefer11v11 = true;
      r.gameSize = '11v11';
      r.pitchType = 'full11';
    }
    r.shapeNote = null;
    r.gameSizeNote = null;
  } else if (age >= min11 && asked11) {
    r.formatId = 'ptp';
    r.preferPhaseOfPlay = true;
    r.prefer11v11 = true;
    r.gameSize = 'phase-of-play';
    r.pitchType = n >= 14 ? 'half11' : (n >= 10 ? 'third11' : 'quarter11');
    r.shapeNote = 'autoPhase';
    r.gameSizeNote = elevenV11FallbackNote('numbers');
  } else if (age < min11) {
    const explicit = state.chipSources?.gameSize === 'selected' || r.gameSizeExplicit === true;
    if (age <= 10) {
      const shaped = resolveYouthSsg({ ...r, gameSizeExplicit: explicit }, age, state.data.rules);
      r.gameSize = shaped.gameSize;
      r.gameSizeNote = asked11 ? elevenV11FallbackNote('age') : shaped.note;
      r.shapeNote = asked11 ? 'autoPhase' : (shaped.note || null);
      if (asked11) r.prefer11v11 = true;
      if (r.pitchType === 'full11' || !r.pitchType) r.pitchType = 'half7';
    } else {
      const allowed = allowedGameSizes(age, state.data.rules);
      if (!allowed.includes(r.gameSize)) r.gameSize = defaultGameSize(age, state.data.rules);
      if (r.pitchType === 'full11') r.pitchType = 'pitch9';
      if (asked11) {
        r.prefer11v11 = true;
        r.shapeNote = 'autoPhase';
        r.gameSizeNote = elevenV11FallbackNote('age');
      } else {
        r.shapeNote = null;
        r.gameSizeNote = null;
      }
    }
  }
  state.request = r;
}

function gkChipGroup(testidPrefix = 'gk') {
  const r = state.request || state.data.defaults;
  const cur = testidPrefix === 'fewer-gk'
    ? Number(state.fewerGk ?? r.goalkeepers ?? 1)
    : Number(r.goalkeepers ?? 1);
  return `
    <p>${t('field.gks')}</p>
    <p class="muted">${t('gk.note')}</p>
    <div class="chip-row" role="radiogroup" aria-label="${t('field.gks')}" data-testid="${testidPrefix}-chips">
      ${[0,1,2].map((n) => {
        const on = cur === n;
        return `<button type="button" class="chip ${on?'selected':''}" role="radio" aria-checked="${on}"
          data-testid="${testidPrefix}-opt-${n}" data-value="${n}" data-gk-chip="${testidPrefix}">${t('gk.opt'+n)}</button>`;
      }).join('')}
    </div>`;
}

function renderRefine() {
  if (!state.refineOpen) return '';
  const r = state.request || state.data.defaults;
  const age = r.ageYears ?? resolveAgeYears(r, state.data.ages);
  const min11 = state.data.rules.full11v11MinAge?.value ?? 13;
  const formats = (state.data.formats.formats||[]).filter((f)=>!(f.id==='eleven-v-eleven' && age < min11));
  return `
  <div class="overlay no-print" data-testid="refine-overlay"></div>
  <div class="sheet no-print" data-testid="refine-sheet">
    <h2>${t('refine.title')}</h2>
    <p>${t('field.age')}</p>
    <div class="chip-row" data-testid="age-chips">
      ${selectableAgeCategories(state.data.ages).map(c => chip(ageChipLabel(c), (r.ageCategory||r.ageGroup)===c.id, (r.ageCategory||r.ageGroup)===c.id ? 'selected' : '', `age-${c.id}`, c.id)).join('')}
    </div>
    <p>${t('field.gameSize')}</p>
    <div class="chip-row" data-testid="game-size-chips">
      ${allowedGameSizes(age, state.data.rules).map(sz => chip(humanGameSize(sz, getLang()) || sz, (r.gameSize||defaultGameSize(age, state.data.rules))===sz, (r.gameSize||defaultGameSize(age, state.data.rules))===sz ? 'selected' : '', `gamesize-${sz}`, sz)).join('')}
    </div>
    <p>${t('field.format')}</p>
    <div class="chip-row" data-testid="format-chips">
      ${formats.map(f=>chip(bilingual(f.label), r.formatId===f.id, r.formatId===f.id ? 'selected' : '', `format-${f.id}`, f.id)).join('')}
    </div>
    <p>${t('field.depth')}</p>
    <div class="chip-row">
      ${chip(t('depth.brief'), (r.detailDepth||'brief')==='brief', (r.detailDepth||'brief')==='brief' ? 'selected' : '', 'depth-brief', 'brief')}
      ${chip(t('depth.full'), r.detailDepth==='full', r.detailDepth==='full' ? 'selected' : '', 'depth-full', 'full')}
    </div>
    <p>${t('field.players')} (6–26)</p>
    <div class="stepper" data-testid="players-stepper">
      <button type="button" data-testid="players-dec">−</button>
      <span class="val" data-testid="players-val" aria-live="polite">${r.players}</span>
      <button type="button" data-testid="players-inc">+</button>
    </div>
${gkChipGroup("gk")}
    ${durationChipGroup('refine-duration')}
    <p>${t('field.coaches')} (1–4)</p>
    <div class="stepper" data-testid="coach-stepper">
      <button type="button" data-testid="coach-dec">−</button>
      <span class="val" data-testid="coach-val">${r.coaches}</span>
      <button type="button" data-testid="coach-inc">+</button>
    </div>
    <p>${t('field.pitch')}</p>
    <div class="chip-row" data-testid="pitch-chips">
      ${Object.entries(state.data.rules.pitchChips||{}).filter(([k,v])=>!String(k).startsWith('_')).filter(([k,v])=>{
        const need = v.minAgeFor11v11Session;
        if (need != null && age < need) return false;
        if (k === 'full11' && age < min11) return false;
        return true;
      }).map(([k,v])=>chip(bilingual(v.label)||k, (r.pitchType||'')===k, (r.pitchType||'')===k ? 'selected' : '', `pitch-${k}`, k)).join('')}
    </div>
    ${age < min11 ? `<p class="muted" data-testid="eleven-disabled-hint">${t('format.elevenDisabled')}</p>` : ''}
    <button class="btn btn-primary" data-testid="refine-apply" type="button">${t('refine.apply')}</button>
    <button class="btn" data-testid="refine-close" type="button">${t('refine.close')}</button>
  </div>`;
}

function render() {
  const root = app();
  let html = '';
  if (state.view === 'field') html = renderField() + renderFewerSheet();
  else if (state.view === 'plan') html = renderPlan() + renderRefine() + renderFewerSheet();
  else html = renderHome();
  // RTL: mixed numeric runs are bidi-isolated so Hebrew screen + print never shows «12–11» for «11–12».
  if (getLang() === 'he') html = bidiIsolateHtml(html);
  root.innerHTML = html;
  bindDiagramHosts(root, (el) => {
    const id = el.querySelector('svg[data-diagram-id]')?.getAttribute('data-diagram-id');
    return id ? lookupDiagramSpec(id) : null;
  }, getLang);
  bindDiagramPhaseTabs(root, renderDiagram, (el) => {
    const id = el.querySelector('svg[data-diagram-id]')?.getAttribute('data-diagram-id');
    return id ? lookupDiagramSpec(id) : null;
  });
  bindDiagramFullscreen(root, {
    renderSvg: renderDiagram,
    lookup: (el) => {
      const id = el?.querySelector?.('svg[data-diagram-id]')?.getAttribute('data-diagram-id');
      return id ? lookupDiagramSpec(id) : null;
    },
    getLang,
    setLang,
    onLangChange: () => render(),
  });
}

function bind() {
  document.addEventListener('change', (e) => {
    const id = e.target?.getAttribute?.('data-testid');
    const n = Number(e.target?.value);
    if (id === 'home-age-years' && n >= 6 && n <= 45) {
      const yrs = parseAgeYearsPhrase(`בני ${n}`, state.data.ages);
      if (!yrs?.ageCategory) return;
      state.pendingText = el('[data-testid="free-text-input"]')?.value ?? state.pendingText;
      state.homeAgeYears = n;
      state.request = { ...(state.request || state.data.defaults), ageCategory: yrs.ageCategory, ageGroup: yrs.ageCategory, ageYears: yrs.ageYears, birthYear: yrs.birthYear };
      state.chipSources = { ...(state.chipSources || {}), ageCategory: 'selected', ageGroup: 'selected', birthYear: 'selected' };
      syncGameShape();
      render();
    } else if (id === 'home-duration-custom' && n >= 30 && n <= 150) {
      state.pendingText = el('[data-testid="free-text-input"]')?.value ?? state.pendingText;
      state.request = { ...(state.request || state.data.defaults), durationMin: Math.round(n / 5) * 5 };
      state.chipSources = { ...(state.chipSources || {}), durationMin: 'selected' };
      render();
    }
  });
  document.addEventListener('click', async (e) => {
    const tEl = e.target.closest('[data-testid]');
    if (!tEl) return;
    const id = tEl.getAttribute('data-testid');
    const box = el('[data-testid="free-text-input"]');
    if (box && id !== 'create-plan-btn' && !id?.startsWith('quick-')) state.pendingText = box.value;

    if (id === 'lang-switch') { setLang(getLang()==='he'?'en':'he'); render(); return; }
    if (id === 'create-plan-btn') {
      const text = el('[data-testid="free-text-input"]')?.value || '';
      const parsed = parseFreeText(text, {
        lexicon: state.data.lexicon, vocabulary: state.data.vocabulary,
        defaults: state.data.defaults, rules: state.data.rules, ageCategories: state.data.ages,
      });
      const detected = parsed.detected || {};
      state.chipSources = {
        ...(state.chipSources || {}),
        ...Object.fromEntries(Object.keys(detected).map((k) => [k, 'text'])),
      };
      state.parseMeta = parsed;
      state.pendingText = text;
      // v2.4 binding rule: never a clarifying question alone. An ambiguous term takes its primary reading
      // (the plan is built at once); a request without a topic gets a general session with a note (runGenerate).
      state.pendingAmbiguous = false;
      state.pendingAmbiguousConfirmed = false;
      state.needObjective = false;
      const partial = mergeRequest({
        defaults: state.data.defaults, parsed: detected,
        request: state.request, chipSources: state.chipSources,
      });
      runGenerate(partial, parsed);
      return;
    }
    if (id?.startsWith('age-') || id?.startsWith('home-age-')) {
      const val = tEl.getAttribute('data-value');
      state.request = { ...(state.request||state.data.defaults), ageCategory: val, ageGroup: val };
      state.request.ageYears = approxAgeFromCategory(val, state.data.ages);
      delete state.request.birthYear;
      delete state.request.gameSizeExplicit;
      state.homeAgeYears = null;
      state.chipSources = { ...(state.chipSources || {}), ageCategory: 'selected', ageGroup: 'selected' };
      if (state.chipSources) delete state.chipSources.gameSize;
      syncGameShape();
      render(); return;
    }
    if (id?.startsWith('format-')) {
      const val = tEl.getAttribute('data-value');
      state.request = { ...(state.request||{}), formatId: val };
      state.chipSources = { ...(state.chipSources || {}), formatId: 'selected' };
      render(); return;
    }
    if (id?.startsWith('gamesize-')) {
      state.request = { ...(state.request||{}), gameSize: tEl.getAttribute('data-value'), gameSizeExplicit: true };
      state.chipSources = { ...(state.chipSources || {}), gameSize: 'selected' };
      syncGameShape();
      render(); return;
    }
    if (id?.startsWith('pitch-')) {
      state.request = { ...(state.request||{}), pitchType: tEl.getAttribute('data-value') };
      render(); return;
    }
    if (id?.startsWith('quick-')) {
      const q = tEl.getAttribute('data-q');
      const input = el('[data-testid="free-text-input"]');
      if (input) input.value = q;
      state.pendingText = q;
      // Presets only fill the request box. Explicit chips (age, duration, GK) win via merge.
      el('[data-testid="create-plan-btn"]')?.dispatchEvent(new Event('click', { bubbles: true }));
      return;
    }
    if (id === 'repeat-last-btn') {
      try {
        const last = JSON.parse(localStorage.getItem('soccer-trainer-last') || 'null');
        if (last?.request) { state.seed = last.seed; runGenerate(last.request, { from: 'repeat' }); }
      } catch {}
      return;
    }
    if (id === 'field-mode-btn') { state.fieldEndConfirm = false; startField(0); return; }
    if (id === 'field-exit-btn' || (id === 'field-next-btn' && currentFieldStep().idx >= currentFieldStep().steps.length - 1 && !state.fieldTransition)) {
      state.fieldEndConfirm = true; render(); return;
    }
    if (id === 'field-end-yes') { state.fieldEndConfirm = false; exitField(); return; }
    if (id === 'field-end-no') { state.fieldEndConfirm = false; render(); return; }
    if (id === 'field-next-btn') {
      const { steps, idx, step } = currentFieldStep();
      if (state.fieldTransition) {
        state.fieldTransition = false;
        if (idx < steps.length - 1) startField(idx + 1);
        return;
      }
      const next = steps[idx + 1];
      const leavingPhase = next && step && next.phase !== step.phase;
      if (leavingPhase && step.phase.transitionMinAfter) {
        state.fieldTransition = true;
        state.timerSec = (step.phase.transitionMinAfter || 3) * 60;
        state.timerRunning = false;
        state.timerDone = false;
        clearInterval(state.timerId);
        state.timerId = null;
        render();
        return;
      }
      if (next) startField(idx + 1);
      return;
    }
    if (id === 'field-prev-btn') {
      const { idx } = currentFieldStep();
      if (state.fieldTransition) {
        state.fieldTransition = false;
        startField(idx);
        return;
      }
      if (idx > 0) startField(idx - 1);
      return;
    }
    if (id === 'export-json-btn') { exportJson(); return; }
    if (id === 'share-btn') { sharePlan(); return; }
    if (id === 'print-field-btn') { printPlan('field'); return; }
    if (id === 'print-full-btn') { printPlan('full'); return; }
    if (id === 'new-request-btn') { state.view = 'home'; state.session = null; render(); return; }
    if (id === 'refine-btn') { state.refineOpen = true; render(); return; }
    if (id === 'refine-close' || id === 'refine-overlay') { state.refineOpen = false; render(); return; }
    if (id === 'refine-apply') {
      state.refineOpen = false;
      syncGameShape();
      runGenerate(state.request, { from: 'refine' });
      return;
    }
    if (id === 'depth-toggle') {
      const cur = state.request.detailDepth || 'brief';
      state.request.detailDepth = cur === 'brief' ? 'full' : 'brief';
      state.session.detailDepth = state.request.detailDepth;
      render(); return;
    }
    if (id === 'fewer-players-btn') {
      state.fewerOpen = true;
      state.fewerPlayers = Number(state.request?.players ?? 14);
      state.fewerGk = Number(state.request?.goalkeepers ?? 1);
      render(); return;
    }
    if (id === 'fewer-apply') {
      const n = Math.max(6, Math.min(26, Number(state.fewerPlayers ?? (el('[data-testid="fewer-players-val"]')?.textContent || state.request.players))));
      const gk = Number(state.fewerGk ?? state.request.goalkeepers ?? 1);
      state.request.players = n;
      state.request.goalkeepers = gk;
      const ctx = {
        drillsDoc: state.data.drills,
        formatsDoc: state.data.formats,
        agesDoc: state.data.ages,
        rules: state.data.rules,
        principlesDoc: state.data.principles,
        templatesDoc: state.data.templates,
      };
      state.session = recalculateForFewerPlayers(state.session, n, state.data.rules, ctx, { goalkeepers: gk });
      const ids = collectPrincipleIds(state.data.principles);
      state.session.validation = validateSession(state.session, state.request, state.data.rules, { principlesIds: ids.all });
      state.session.request = { ...(state.session.request || {}), players: n, goalkeepers: gk };
      attachV2(state.session);
      state.fewerOpen = false;
      window.__LAST_SESSION__ = state.session;
      window.__exportSession = () => state.session;
      render(); return;
    }
    if (id === 'fewer-close') { state.fewerOpen = false; render(); return; }
    if (id === 'fewer-players-inc') {
      const node = el('[data-testid="fewer-players-val"]');
      const n = Math.min(26, Number(state.fewerPlayers ?? (node?.textContent || 14)) + 1);
      state.fewerPlayers = n;
      if (node) node.textContent = String(n);
      return;
    }
    if (id === 'fewer-players-dec') {
      const node = el('[data-testid="fewer-players-val"]');
      const n = Math.max(6, Number(state.fewerPlayers ?? (node?.textContent || 14)) - 1);
      state.fewerPlayers = n;
      if (node) node.textContent = String(n);
      return;
    }
    if (tEl.hasAttribute('data-swap')) {
      const phaseId = tEl.getAttribute('data-swap');
      const alt = Number(tEl.getAttribute('data-alt'));
      state.session = swapPhaseDrill(state.session, phaseId, alt);
      const ids = collectPrincipleIds(state.data.principles);
      state.session.validation = validateSession(state.session, state.request, state.data.rules, { principlesIds: ids.all });
      window.__LAST_SESSION__ = state.session;
      render(); return;
    }
    if (id?.startsWith('format-')) {
      state.request.formatId = tEl.getAttribute('data-value'); render(); return;
    }
    if (id === 'depth-brief' || id === 'depth-full') {
      state.request.detailDepth = tEl.getAttribute('data-value'); render(); return;
    }
    if (id === 'home-players-inc' || id === 'home-players-dec') {
      const cur = Number(state.request?.players ?? state.data.defaults.players ?? 14);
      const n = id === 'home-players-inc' ? Math.min(26, cur + 1) : Math.max(6, cur - 1);
      state.pendingText = el('[data-testid="free-text-input"]')?.value ?? state.pendingText;
      state.request = { ...(state.request || state.data.defaults), players: n };
      state.chipSources = { ...(state.chipSources || {}), players: 'selected' };
      syncGameShape();
      render(); return;
    }
    if (id === 'players-inc') { state.request.players = Math.min(26, (state.request.players||14)+1); syncGameShape(); render(); return; }
    if (id === 'players-dec') { state.request.players = Math.max(6, (state.request.players||14)-1); syncGameShape(); render(); return; }
    if (id === 'field-timer-start') { startFieldClock(); return; }
    if (id === 'field-timer-stop') { stopFieldClock(); return; }
    if (id === 'field-timer-plus1') { plusOneFieldMinute(); return; }
    if (id === 'field-timer-reset') { resetFieldClock(); return; }
    if (tEl.hasAttribute('data-gk-chip')) {
      const n = Number(tEl.getAttribute('data-value'));
      const prefix = tEl.getAttribute('data-gk-chip');
      if (prefix === 'fewer-gk') {
        state.fewerGk = n;
        render();
        return;
      }
      state.request = { ...(state.request || state.data.defaults), goalkeepers: n };
      state.chipSources = { ...(state.chipSources || {}), goalkeepers: 'selected' };
      syncGameShape();
      render(); return;
    }
    if (tEl.hasAttribute('data-duration-chip')) {
      const n = Number(tEl.getAttribute('data-duration-chip'));
      state.request = { ...(state.request || state.data.defaults), durationMin: n };
      state.chipSources = { ...(state.chipSources || {}), durationMin: 'selected' };
      render(); return;
    }
    if (tEl.hasAttribute('data-taxonomy-sub') || tEl.hasAttribute('data-taxonomy-cat')) {
      const cat = tEl.getAttribute('data-taxonomy-cat');
      const sub = tEl.getAttribute('data-taxonomy-sub') || null;
      const moment = CAT_TO_MOMENT[cat] || state.request?.gameMoment;
      state.request = { ...(state.request || state.data.defaults), taxonomyCategory: cat, taxonomySubCategory: sub || undefined, gameMoment: moment };
      state.chipSources = { ...(state.chipSources || {}), taxonomyCategory: 'selected', taxonomySubCategory: 'selected', gameMoment: 'selected' };
      runGenerate(state.request, { from: 'taxonomy-chip' });
      return;
    }
    if (tEl.hasAttribute('data-moment-chip')) {
      const val = normalizeMoment(tEl.getAttribute('data-moment-chip')) || tEl.getAttribute('data-moment-chip');
      state.request = { ...(state.request || state.data.defaults), gameMoment: val };
      state.chipSources = { ...(state.chipSources || {}), gameMoment: 'selected' };
      state.needObjective = false;
      const partial = { ...state.request };
      if (detectedHasObjective(partial) || val) {
        runGenerate(partial, { from: 'moment' });
        return;
      }
      render(); return;
    }
    if (id === 'gk-inc' || id === 'gk-dec') { return; } // v1.2.1: GK is radiogroup chips, not stepper
    if (id === 'coach-inc') { state.request.coaches = Math.min(4, (state.request.coaches||1)+1); render(); return; }
    if (id === 'coach-dec') { state.request.coaches = Math.max(1, (state.request.coaches||1)-1); render(); return; }
    if (tEl.hasAttribute('data-v2time')) {
      if (state.readOnly || !state.session?.v2) return;
      rebalanceV2(state.session.v2, tEl.getAttribute('data-v2time'), Number(tEl.getAttribute('data-dir') || 1));
      saveLastPlan(state.session);
      window.__LAST_SESSION__ = state.session;
      render(); return;
    }
    if (tEl.hasAttribute('data-phasetime')) {
      if (state.readOnly) return;
      const phaseId = tEl.getAttribute('data-phasetime');
      const dir = Number(tEl.getAttribute('data-dir') || 1);
      const phase = state.session.phases.find((p) => p.phaseId === phaseId);
      if (!phase) return;
      state.session = rebalancePhaseDuration(state.session, phaseId, phase.durationMin + dir);
      saveLastPlan(state.session);
      window.__LAST_SESSION__ = state.session;
      render(); return;
    }
  });
}

async function main() {
  await initI18n();
  state.data = await loadAllData('.');
  setDiagramPhasesOverlay(state.data.diagramPhases);
  setDiagramCoordOverrides(state.data.diagramCoordOverrides);
  state.seed = qsSeed();
  state.request = { ...state.data.defaults };
  if ('serviceWorker' in navigator && typeof location !== 'undefined' && location.protocol !== 'file:') {
    try { await navigator.serviceWorker.register('./sw.js'); } catch {}
  }
  bind();
  render();
  window.__SOCCER_TRAINER__ = { state, attachV2, generateSession, parseFreeText, validateSession, recalculateForFewerPlayers, listFieldSteps, prepareFieldPrint, workRestForDuration, render, runGenerate };
}

main().catch((err) => {
  document.body.innerHTML = `<pre style="color:red;padding:16px">${err.stack||err}</pre>`;
  console.error(err);
});
