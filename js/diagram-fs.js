/**
 * v2.13 tap-to-enlarge for full pitches: accessible dialog, Esc/back, HE/EN,
 * landscape via Screen Orientation API or a CSS 90° fallback.
 */
import { isFullPitchArea211, fullscreenLayoutBox211, FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX } from './diagram-v211-layout.js';
import { wrapDiagramHost212 } from './diagram-phases.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function labels(lang) {
  const he = lang === 'he';
  return {
    enlarge: he ? 'הגדל לריווח מלא' : 'Enlarge for full spacing',
    close: he ? 'סגור' : 'Close',
    title: he ? 'תרשים במסך מלא' : 'Full-screen diagram',
    langToEn: he ? 'אנגלית' : 'English',
    langToHe: 'עברית',
    langBtn: he ? 'אנגלית' : 'עברית',
  };
}

export function wrapDiagramFs213(html, testid, spec, lang = 'he') {
  const inner = wrapDiagramHost212(html, testid);
  if (!inner || !isFullPitchArea211(spec || {})) return inner;
  const L = labels(lang);
  return `<div class="diagram-fs-host">${inner}<button type="button" class="diagram-enlarge no-print btn" data-testid="diagram-enlarge" aria-haspopup="dialog" aria-controls="diagram-fs-dialog">${esc(L.enlarge)}</button></div>`;
}

let active = null;

function canLockOrientation() {
  try {
    const isMobile = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 900);
    return isMobile && typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.lock === 'function';
  } catch {
    return false;
  }
}

function preferCssRotate() {
  if (typeof window === 'undefined') return false;
  const portrait = window.matchMedia?.('(orientation: portrait)')?.matches ?? (window.innerHeight > window.innerWidth);
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 600;
  return portrait && narrow;
}

async function lockLandscape() {
  if (!canLockOrientation()) return false;
  try {
    await screen.orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

function unlockOrientation() {
  try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
}

function focusables(root) {
  return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
}

function dialogSize() {
  const vw = window.innerWidth || FULLSCREEN_WIDTH_PX;
  const vh = window.innerHeight || FULLSCREEN_HEIGHT_PX;
  const header = 52;
  const rotate = active?.cssRotate;
  const w = rotate ? Math.max(240, vh - 16) : Math.max(240, vw - 24);
  const h = rotate ? Math.max(200, vw - header - 16) : Math.max(200, vh - header - 16);
  return {
    widthPx: Math.round(Math.min(w, 1200)),
    maxHPx: Math.round(Math.min(h, 800)),
  };
}

function renderDialogBody() {
  if (!active) return;
  const { dialog, renderSvg, entry, lang } = active;
  const stage = dialog.querySelector('.diagram-fs-stage');
  const title = dialog.querySelector('#diagram-fs-title');
  const closeBtn = dialog.querySelector('[data-testid="diagram-fs-close"]');
  const langBtn = dialog.querySelector('[data-testid="diagram-fs-lang"]');
  const L = labels(lang);
  if (title) title.textContent = L.title;
  if (closeBtn) closeBtn.textContent = L.close;
  if (langBtn) langBtn.textContent = L.langBtn;
  dialog.setAttribute('lang', lang);
  dialog.setAttribute('dir', lang === 'he' ? 'rtl' : 'ltr');
  const spec = entry?.spec;
  if (!spec || !stage || !renderSvg) return;
  const size = dialogSize();
  const box = fullscreenLayoutBox211(spec, null, { widthPx: size.widthPx, heightPx: size.maxHPx });
  stage.classList.toggle('is-rotated', !!box.rotate);
  const prev = entry.opts || {};
  const html = renderSvg(spec, {
    ...prev,
    lang,
    tier: 'mobile',
    widthPx: size.widthPx,
    context: { ...(prev.context || {}), fullscreen: true, maxHPx: size.maxHPx, minHPx: 0 },
    drillId: prev.drillId,
  });
  stage.innerHTML = `<div class="diagram" data-testid="diagram-fs-canvas">${html}</div>`;
}

function onKey(e) {
  if (!active) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeDiagramFs213();
    return;
  }
  if (e.key !== 'Tab') return;
  const list = focusables(active.dialog);
  if (!list.length) return;
  const first = list[0];
  const last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function onPopState() {
  if (active) closeDiagramFs213({ fromPop: true });
}

export function closeDiagramFs213({ fromPop = false } = {}) {
  if (!active) return;
  const { dialog, opener, pushed, cssRotate } = active;
  document.removeEventListener('keydown', onKey, true);
  window.removeEventListener('popstate', onPopState);
  if (cssRotate) document.documentElement.classList.remove('diagram-fs-rotate');
  unlockOrientation();
  dialog.remove();
  const remember = active;
  active = null;
  if (pushed && !fromPop) {
    try { history.back(); } catch { /* ignore */ }
  }
  if (remember.langChanged && typeof remember.onLangChange === 'function') {
    remember.onLangChange(remember.lang);
  }
  if (opener && typeof opener.focus === 'function') opener.focus();
}

export async function openDiagramFs213({ host, renderSvg, lookup, getLang, setLang, onLangChange }) {
  if (active) closeDiagramFs213();
  const entry = lookup?.(host) || lookup?.(host.querySelector?.('.diagram') || host);
  const spec = entry?.spec;
  if (!spec || !isFullPitchArea211(spec)) return;
  const lang = getLang?.() || entry?.opts?.lang || 'he';
  const L = labels(lang);
  const dialog = document.createElement('div');
  dialog.id = 'diagram-fs-dialog';
  dialog.className = 'diagram-fs-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'diagram-fs-title');
  dialog.setAttribute('data-testid', 'diagram-fs-dialog');
  dialog.setAttribute('lang', lang);
  dialog.setAttribute('dir', lang === 'he' ? 'rtl' : 'ltr');
  dialog.innerHTML = `
    <div class="diagram-fs-chrome">
      <h2 id="diagram-fs-title">${esc(L.title)}</h2>
      <div class="diagram-fs-actions">
        <button type="button" class="btn" data-testid="diagram-fs-lang">${esc(L.langBtn)}</button>
        <button type="button" class="btn" data-testid="diagram-fs-close">${esc(L.close)}</button>
      </div>
    </div>
    <div class="diagram-fs-stage"></div>
  `;
  document.body.appendChild(dialog);
  const cssRotate = preferCssRotate();
  let locked = false;
  if (!cssRotate) locked = await lockLandscape();
  const useRotate = cssRotate && !locked;
  if (useRotate) document.documentElement.classList.add('diagram-fs-rotate');
  let pushed = false;
  try {
    history.pushState({ diagramFs: 1 }, '');
    pushed = true;
  } catch { /* ignore */ }
  active = {
    dialog, opener: host.querySelector?.('[data-testid="diagram-enlarge"]') || document.activeElement,
    entry, renderSvg, lang, getLang, setLang, onLangChange,
    langChanged: false, pushed, cssRotate: useRotate,
  };
  dialog.querySelector('[data-testid="diagram-fs-close"]').addEventListener('click', () => closeDiagramFs213());
  dialog.querySelector('[data-testid="diagram-fs-lang"]').addEventListener('click', () => {
    const next = active.lang === 'he' ? 'en' : 'he';
    active.lang = next;
    active.langChanged = true;
    try { setLang?.(next); } catch { /* ignore */ }
    renderDialogBody();
  });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('popstate', onPopState);
  renderDialogBody();
  (dialog.querySelector('[data-testid="diagram-fs-close"]') || dialog).focus();
}

export function bindDiagramFullscreen(root, { renderSvg, lookup, getLang, setLang, onLangChange } = {}) {
  if (!root || root._diagramFsBound) return;
  root._diagramFsBound = true;
  root.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-testid="diagram-enlarge"]');
    if (!btn) return;
    const host = btn.closest('.diagram-fs-host') || btn.closest('.diagram') || btn.parentElement;
    openDiagramFs213({ host, renderSvg, lookup, getLang, setLang, onLangChange });
  });
}
