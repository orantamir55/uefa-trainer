#!/usr/bin/env node
/**
 * lint:diagram-fit — at phone width (~360–390px CSS) no two player centres are closer
 * than 22px, and no station / area / object falls outside the canvas (viewBox).
 *
 * Default (shown product library, data/drills.json — same corpus as lint:token-spacing
 * and lint:mobile-overlap): overflow, spacing and overlap are all blocking. Thresholds
 * are unchanged (36 px centre-to-centre at 360 px, plus overflow). Full pitches are
 * checked at 36 px in the landscape full-screen layout (~740×360); overflow is still
 * checked at 360 px. --live lints the
 * full pinned library (331). --file|--lib PATH (a batch, not loaded): same blocking rules.
 *
 *   node scripts/lint-diagram-fit.mjs [--report FILE] [--quiet]
 *   node scripts/lint-diagram-fit.mjs --live
 *   node scripts/lint-diagram-fit.mjs --file|--lib PATH
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureDiagramFit, isFullPitchArea211, fullscreenLayoutBox211, FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX } from '../js/diagram.js';
import { setDiagramCoordOverrides } from '../js/diagram-coord-overrides.js';
import { liveLibrary, libraryFromFile } from './lint-counts.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try {
  setDiagramCoordOverrides(JSON.parse(readFileSync(resolve(ROOT, 'data/diagram-coord-overrides.json'), 'utf8')));
} catch { /* optional overlay */ }

export const CSS_WIDTH = 360; // mobile gate width (spec §10ב)
export const MIN_CENTRE_PX = 36;

export function itemDiagrams(item, kind, id) {
  const out = [];
  if (item?.diagram && typeof item.diagram === 'object' && (item.diagram.elements || item.diagram.canvas || item.diagram.pitch)) {
    out.push({ kind, id, diagram: item.diagram });
  }
  return out;
}

export function libraryFitIssues(library, { fileMode = false, cssWidth = CSS_WIDTH, minCentrePx = MIN_CENTRE_PX } = {}) {
  const rows = [];
  const drills = library.drillsDoc?.drills || library.drills || [];
  for (const d of drills) {
    if (!d?.diagram) continue;
    const full = isFullPitchArea211(d.diagram);
    const box = full ? fullscreenLayoutBox211(d.diagram) : null;
    const m = measureDiagramFit(d.diagram, {
      cssWidth: full ? box.widthPx : cssWidth,
      minCentrePx,
      tier: 'mobile',
      context: full ? { fullscreen: true, maxHPx: box.maxHPx, minHPx: 0, widthPx: FULLSCREEN_WIDTH_PX } : {},
      drillId: d.id,
    });
    const mInline = full ? measureDiagramFit(d.diagram, { cssWidth, minCentrePx: 0, tier: 'mobile', drillId: d.id }) : null;
    const issues = [...(m.issues || [])];
    if (mInline) {
      for (const iss of mInline.issues || []) {
        if (iss.kind === 'overflow') issues.push(iss);
      }
    }
    for (const iss of issues) {
      const blocking = iss.kind === 'overflow' || iss.kind === 'spacing' || fileMode || iss.kind === 'overlap';
      rows.push({
        kind: 'drill', id: d.id, ...iss,
        blocking,
        netW: m.netW, displayW: m.displayW,
      });
    }
  }
  return rows;
}

export function formatReport(rows, { source, fileMode }) {
  const overflow = rows.filter((r) => r.kind === 'overflow');
  const overlap = rows.filter((r) => r.kind === 'overlap');
  const blocking = rows.filter((r) => r.blocking);
  const lines = [
    `# lint:diagram-fit`,
    '',
    `- source: ${source}`,
    `- phone CSS width: ${CSS_WIDTH}px (diagram max-width = design net width, typically 343px)`,
    `- minimum player-centre spacing: ${MIN_CENTRE_PX}px`,
    `- overflow: ${overflow.length} (${overflow.filter((r) => r.blocking).length} blocking)`,
    `- overlap: ${overlap.length} (${overlap.filter((r) => r.blocking).length} blocking; live overlaps are non-blocking)`,
    `- blocking total: ${blocking.length}`,
    `- mode: ${fileMode ? 'file/batch (overlap and overflow block)' : 'live library (overflow blocks, overlap listed)'}`,
    '',
  ];
  if (overflow.length) {
    lines.push('## Overflow (object or station outside the canvas)');
    for (const r of overflow) lines.push(`- ${r.blocking ? 'BLOCK' : 'note'} \`${r.id}\` ${r.what || ''} ${r.box ? `box=${JSON.stringify(r.box)}` : ''} ${r.x != null ? `x=${r.x} y=${r.y}` : ''}`);
    lines.push('');
  }
  if (overlap.length) {
    lines.push('## Player-centre overlaps (< 22px)');
    const by = new Map();
    for (const r of overlap) {
      if (!by.has(r.id)) by.set(r.id, []);
      by.get(r.id).push(r);
    }
    for (const [id, list] of by) {
      const flag = list.some((r) => r.blocking) ? 'BLOCK' : 'LIVE-NON-BLOCKING';
      const closest = Math.min(...list.map((r) => r.px));
      lines.push(`- ${flag} \`${id}\` ${list.length} pair(s), closest ${closest}px`);
    }
    lines.push('');
  }
  if (!rows.length) lines.push('No issues.');
  return { text: `${lines.join('\n')}\n`, overflow, overlap, blocking };
}

function opt(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const filePath = opt(args, '--file') || opt(args, '--lib');
  const fileMode = !!filePath;
  const liveMode = args.includes('--live');
  const quiet = args.includes('--quiet');
  const report = opt(args, '--report', fileMode ? '/tmp/lint-diagram-fit-file.md' : liveMode ? '/tmp/lint-diagram-fit-live.md' : '/tmp/lint-diagram-fit-shown.md');
  let library; let source;
  if (fileMode) {
    const raw = JSON.parse(readFileSync(resolve(filePath), 'utf8'));
    library = libraryFromFile(raw);
    source = `file ${filePath} · ${library.drillsDoc.drills.length} drills`;
  } else if (liveMode) {
    library = liveLibrary();
    source = `live/pinned library · ${library.drillsDoc.drills.length} drills`;
  } else {
    // Product gate: shown drills only. Thresholds are the same as --live / --file.
    const raw = JSON.parse(readFileSync(resolve(ROOT, 'data/drills.json'), 'utf8'));
    library = libraryFromFile(raw);
    source = `shown product library · ${library.drillsDoc.drills.length} drills`;
  }
  const rows = libraryFitIssues(library, { fileMode });
  const { text, blocking, overflow, overlap } = formatReport(rows, { source, fileMode });
  writeFileSync(report, text);
  if (!quiet) {
    console.log(`lint:diagram-fit: overflow ${overflow.length} · overlap ${overlap.length} · blocking ${blocking.length} · ${source}`);
    console.log(`   report → ${report}`);
    const liveIds = [...new Set(overlap.filter((r) => !r.blocking).map((r) => r.id))];
    if (liveIds.length) console.log(`   live non-blocking overlaps (${liveIds.length}): ${liveIds.join(', ')}`);
    const blockIds = [...new Set(blocking.map((r) => r.id))];
    if (blockIds.length) console.log(`   blocking (${blockIds.length}): ${blockIds.join(', ')}`);
  }
  process.exitCode = blocking.length ? 1 : 0;
}
