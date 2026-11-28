/** v2.12: optional multi-phase diagrams. Product overlay only; professor library is untouched. */

let PHASES_OVERLAY = {};

export function setDiagramPhasesOverlay(doc) {
  const drills = doc?.drills && !Array.isArray(doc.drills) ? doc.drills : doc;
  PHASES_OVERLAY = drills && typeof drills === 'object' ? drills : {};
}

export function getDiagramPhasesOverlay() {
  return PHASES_OVERLAY;
}

function arrowOrdersOf(elements) {
  const out = [];
  for (const e of elements || []) {
    if ((e?.kind || e?.type) !== 'arrow') continue;
    const n = Number(e.order);
    if (Number.isInteger(n) && n >= 1) out.push(n);
  }
  return out;
}

/** Mechanical phases from arrow `order`: 2–4 contiguous values starting at 1, else null. */
export function derivePhasesFromOrders212(elements) {
  const unique = [...new Set(arrowOrdersOf(elements))].sort((a, b) => a - b);
  const n = unique.length;
  if (n < 2 || n > 4) return null;
  if (unique[0] !== 1 || unique[n - 1] !== n) return null;
  return unique.map((k) => ({
    label: { he: `שלב ${k}`, en: `Phase ${k}` },
    orders: unique.slice(0, k),
  }));
}

export function normalizePhases212(phases) {
  if (!Array.isArray(phases) || phases.length < 2 || phases.length > 4) return null;
  const out = [];
  for (const p of phases) {
    if (!p || typeof p !== 'object') return null;
    const he = String(p.label?.he || '').trim();
    const en = String(p.label?.en || '').trim();
    const orders = [...new Set((p.orders || []).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b);
    if (!he || !en || !orders.length) return null;
    out.push({ label: { he, en }, orders });
  }
  return out;
}

export function phasesIssues212(phases, elements) {
  const errs = [];
  if (phases == null) return errs;
  if (!Array.isArray(phases)) return ['phases must be an array'];
  if (phases.length < 2 || phases.length > 4) return [`phases must have 2–4 items, got ${phases.length}`];
  const present = new Set(arrowOrdersOf(elements));
  phases.forEach((p, i) => {
    const at = `phases[${i}]`;
    if (!p || typeof p !== 'object') { errs.push(`${at}: not an object`); return; }
    const he = String(p.label?.he || '').trim();
    const en = String(p.label?.en || '').trim();
    if (!he) errs.push(`${at}: label.he is required`);
    if (!en) errs.push(`${at}: label.en is required`);
    const orders = p.orders;
    if (!Array.isArray(orders) || !orders.length) { errs.push(`${at}: orders must be a non-empty array`); return; }
    for (const o of orders) {
      if (!(Number.isInteger(o) && o >= 1)) errs.push(`${at}: order ${o} is not an integer ≥ 1`);
      else if (present.size && !present.has(o)) errs.push(`${at}: order ${o} is not on any arrow`);
    }
  });
  return errs;
}

export function resolvePhases212(spec, drillId) {
  const authored = normalizePhases212(spec?.phases);
  if (authored) return authored;
  const rec = drillId ? PHASES_OVERLAY[drillId] : null;
  return normalizePhases212(rec?.phases) || null;
}

export function filterDiagramByOrders212(spec, orders) {
  if (!spec || !Array.isArray(orders)) return spec;
  const allow = new Set(orders.map(Number));
  const elements = (spec.elements || []).filter((e) => {
    if ((e?.kind || e?.type) !== 'arrow') return true;
    return allow.has(Number(e.order));
  });
  return { ...spec, elements };
}

export function phaseLabel212(phase, lang = 'he', index = 0) {
  const n = index + 1;
  if (lang === 'en') return phase?.label?.en || `Phase ${n}`;
  return phase?.label?.he || `שלב ${n}`;
}

/**
 * Tabbed diagram plus print-full stacked copies. `renderSvg(spec, opts)` draws one phase (or the whole diagram).
 * No phases → the same string `renderSvg` would return (v2.11).
 */
export function wrapDiagramHost212(html, testid) {
  if (!html) return '';
  if (String(html).includes('diagram-phases')) return html;
  return `<div class="diagram" data-testid="${esc212(testid)}">${html}</div>`;
}

export function renderDiagramPhases212(spec, opts, renderSvg) {
  const phases = resolvePhases212(spec, opts?.drillId);
  const draw = (phaseOrders) => renderSvg(spec, phaseOrders ? { ...opts, phaseOrders } : opts);
  if (!phases) return draw(null);
  const lang = opts?.lang || 'he';
  const he = lang === 'he';
  const tablistLabel = he ? 'שלבים' : 'Phases';
  const first = draw(phases[0].orders);
  const tabs = phases.map((p, i) => {
    const label = phaseLabel212(p, lang, i);
    const selected = i === 0;
    return `<button type="button" role="tab" id="diagram-phase-tab-${i + 1}" data-testid="diagram-phase-tab-${i + 1}" data-phase="${i + 1}" aria-selected="${selected ? 'true' : 'false'}" aria-controls="diagram-phase-panel" tabindex="${selected ? '0' : '-1'}">${esc212(label)}</button>`;
  }).join('');
  const prints = phases.map((p, i) => {
    const label = phaseLabel212(p, lang, i);
    const svg = i === 0 ? first : draw(p.orders);
    return `<figure class="diagram-phase-print" data-testid="diagram-phase-print-${i + 1}" data-phase="${i + 1}"><figcaption>${esc212(label)}</figcaption><div class="diagram">${svg}</div></figure>`;
  }).join('');
  return `<div class="diagram-phases" data-testid="diagram-phases" data-phase-count="${phases.length}" data-drill-id="${esc212(opts?.drillId || '')}">
  <div class="diagram-phase-tabs no-print" role="tablist" aria-label="${esc212(tablistLabel)}">${tabs}</div>
  <div class="diagram" data-testid="${esc212(opts?.hostTestId || 'diagram-phase-panel')}" id="diagram-phase-panel" role="tabpanel" data-active-phase="1" aria-labelledby="diagram-phase-tab-1">${first}</div>
  <div class="diagram-phase-prints print-full-only">${prints}</div>
</div>`;
}

function esc212(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function bindDiagramPhaseTabs(root, renderSvg, lookup) {
  if (!root) return;
  root.addEventListener('click', (e) => {
    const tab = e.target?.closest?.('[role="tab"]');
    if (!tab || !tab.closest('.diagram-phase-tabs')) return;
    activatePhaseTab212(tab, renderSvg, lookup);
  });
  root.addEventListener('keydown', (e) => {
    const tab = e.target?.closest?.('[role="tab"]');
    const list = tab?.closest('.diagram-phase-tabs');
    if (!list) return;
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const i = tabs.indexOf(tab);
    if (i < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const rtl = getComputedStyle(list).direction === 'rtl';
      next = (i + (rtl ? -dir : dir) + tabs.length) % tabs.length;
    } else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    tabs[next].focus();
    activatePhaseTab212(tabs[next], renderSvg, lookup);
  });
}

function activatePhaseTab212(tab, renderSvg, lookup) {
  const wrap = tab.closest('.diagram-phases');
  if (!wrap) return;
  const host = wrap.querySelector(':scope > .diagram');
  if (!host) return;
  const tabs = [...wrap.querySelectorAll('.diagram-phase-tabs [role="tab"]')];
  const phase = Number(tab.getAttribute('data-phase')) || 1;
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
  });
  host.dataset.activePhase = String(phase);
  host.setAttribute('aria-labelledby', tab.id);
  const entry = lookup?.(host);
  const spec = entry?.spec || entry;
  const prev = entry?.opts || {};
  const rec = resolvePhases212(spec, wrap.getAttribute('data-drill-id') || prev.drillId);
  const orders = rec?.[phase - 1]?.orders;
  if (!spec || !orders || !renderSvg) return;
  host.innerHTML = renderSvg(spec, { ...prev, phaseOrders: orders });
}
