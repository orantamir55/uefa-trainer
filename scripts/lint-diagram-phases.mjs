#!/usr/bin/env node
/**
 * lint:diagram-phases — v2.12 product overlay consistency.
 * Thresholds: 2–4 phases, bilingual labels, orders exist on arrows,
 * overlay matches mechanical grouping by arrow order, and a "שלב N" / "Phase N"
 * mention in the drill text is in range. Does not edit the professor library.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { derivePhasesFromOrders212, normalizePhases212, phasesIssues212, setDiagramPhasesOverlay } from '../js/diagram-phases.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));

function textBlob(drill) {
  return JSON.stringify(drill, (k, v) => (k === 'diagram' || k === 'elements' ? undefined : v));
}

function mentionedPhases(text) {
  const nums = new Set();
  const re = /(?:שלב|phase)\s*(\d+)/gi;
  let m;
  while ((m = re.exec(text))) nums.add(Number(m[1]));
  return [...nums].sort((a, b) => a - b);
}

export function lintDiagramPhases({
  overlayDoc = R('data/diagram-phases.json'),
  drillsDoc = R('data/drills.json'),
  pinDoc = R('data/session_framework.pinned.json'),
} = {}) {
  const rows = [];
  setDiagramPhasesOverlay(overlayDoc);
  const overlay = overlayDoc?.drills || {};
  const shown = new Map((drillsDoc.drills || []).map((d) => [d.id, d]));
  const pinBy = new Map((pinDoc.drills || []).map((d) => [d.id, d]));

  for (const d of drillsDoc.drills || []) {
    if (d?.diagram?.phases) {
      rows.push({ id: d.id, blocking: true, msg: 'data/drills.json diagram has phases[] — keep phases in the product overlay only' });
    }
  }
  for (const d of pinDoc.drills || []) {
    if (d?.diagram?.phases) {
      rows.push({ id: d.id, blocking: true, msg: 'professor pin diagram has phases[] — the pin must stay untouched' });
    }
  }

  const ids = Object.keys(overlay);
  if (!ids.length) rows.push({ id: '(overlay)', blocking: true, msg: 'diagram-phases overlay is empty' });

  for (const id of ids) {
    const rec = overlay[id];
    const drill = shown.get(id);
    if (!drill) {
      rows.push({ id, blocking: true, msg: 'overlay drill is not in the shown product library' });
      continue;
    }
    const els = drill.diagram?.elements || [];
    const issues = phasesIssues212(rec?.phases, els);
    for (const m of issues) rows.push({ id, blocking: true, msg: m });
    const got = normalizePhases212(rec?.phases);
    const derived = derivePhasesFromOrders212(els);
    if (!derived) {
      rows.push({ id, blocking: true, msg: 'arrow orders are not an unambiguous 2–4 contiguous sequence from 1' });
    } else if (got && JSON.stringify(got.map((p) => p.orders)) !== JSON.stringify(derived.map((p) => p.orders))) {
      rows.push({ id, blocking: true, msg: 'overlay orders do not match mechanical grouping by arrow order' });
    }
    if (got) {
      const mentions = mentionedPhases(textBlob(drill));
      const maxN = got.length;
      for (const n of mentions) {
        if (n < 1 || n > maxN) {
          rows.push({ id, blocking: true, msg: `text refers to phase ${n} but the diagram has phases 1–${maxN}` });
        }
      }
    }
    const pin = pinBy.get(id);
    if (pin?.diagram && drill.diagram && JSON.stringify(pin.diagram.elements) && false) {
      // elements may differ after import mapping; do not require deep equality
    }
  }

  return rows;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rows = lintDiagramPhases();
  const blocking = rows.filter((r) => r.blocking);
  console.log(`lint:diagram-phases  overlay=${Object.keys(JSON.parse(readFileSync(resolve(root, 'data/diagram-phases.json'), 'utf8')).drills || {}).length}  issues=${rows.length}  blocking=${blocking.length}`);
  for (const r of blocking) console.log(`  BLOCK ${r.id}: ${r.msg}`);
  process.exitCode = blocking.length ? 1 : 0;
}
