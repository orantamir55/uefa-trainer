import { renderDiagram, resolveTier } from './diagram.js';
import { resolvePhases212 } from './diagram-phases.js';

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
    const bodyClass = document.body?.className || '';
    const printBw = /\bprint-/.test(bodyClass) && /\bbw\b/.test(bodyClass);
    const onePagePrint = /\bprint-(field|sheet)\b/.test(bodyClass);
    let phaseOrders = prev.phaseOrders;
    if (onePagePrint) {
      const phases = resolvePhases212(spec, prev.drillId);
      phaseOrders = phases ? phases[0].orders : undefined;
    }
    el.innerHTML = renderDiagram(spec, { ...prev, lang: getLang?.() || prev.lang || 'he', tier, widthPx, printBw, phaseOrders });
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
