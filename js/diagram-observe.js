import { renderDiagram, resolveTier } from './diagram.js';

/** Re-render diagrams when the container width or print tier changes. */
export function bindDiagramHosts(root, lookup, getLang) {
  if (typeof ResizeObserver === 'undefined' || !root) return () => {};
  const last = new WeakMap();
  const renderOne = (el) => {
    const entry = lookup(el);
    const spec = entry && entry.spec ? entry.spec : entry;
    if (!spec) return;
    const prev = (entry && entry.opts) || {};
    const w = el.clientWidth || 360;
    const { tier, widthPx } = resolveTier({ widthPx: w, printClass: document.body?.className });
    const key = `${tier}:${Math.round(widthPx)}:${getLang?.() || 'he'}:${document.body?.className || ''}`;
    if (last.get(el) === key) return;
    last.set(el, key);
    const printBw = /\bprint-/.test(document.body?.className || '') && /\bbw\b/.test(document.body?.className || '');
    el.innerHTML = renderDiagram(spec, { ...prev, lang: getLang?.() || prev.lang || 'he', tier, widthPx, printBw });
  };
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) renderOne(e.target);
  });
  const hosts = [...root.querySelectorAll('.diagram')];
  for (const el of hosts) ro.observe(el);
  const onPrint = () => hosts.forEach(renderOne);
  window.addEventListener('beforeprint', onPrint);
  window.addEventListener('afterprint', onPrint);
  return () => {
    ro.disconnect();
    window.removeEventListener('beforeprint', onPrint);
    window.removeEventListener('afterprint', onPrint);
  };
}
