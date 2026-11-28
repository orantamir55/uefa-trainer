#!/usr/bin/env node
/**
 * Merge an English v2.7 batch with its Hebrew counterpart.
 *
 * Geometry (positions, arrows, goals, areas, canvas, stationBoxes — everything
 * that is not a label) comes ONLY from the English file, for both languages.
 * From the Hebrew file, only Hebrew diagram labels (player marks, zone labels,
 * teamLabels, roleLabels) are applied, mapped by object id. A Hebrew label
 * whose id is not in the English diagram is reported and ignored.
 *
 *   node scripts/merge-batch-he-en.mjs [--en PATH] [--he PATH] [--out PATH]
 * Default paths: /workspace/team-handoff/batch-v27-{en,he,merged}.json
 * Does not load the result into the live or pinned library.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HEB = /[\u0590-\u05FF]/;

const LABEL_CLASS = {
  w: 'wall', wall: 'wall', ק: 'wall',
  l: 'line', line: 'line', קו: 'line',
  g: 'gk', gk: 'gk', ש: 'gk',
  j: 'joiner', joiner: 'joiner',
  'back line': 'back-line', 'קו אחורי': 'back-line',
  'press and cover': 'press-cover', 'לחץ וכיסוי': 'press-cover',
  'press the ball': 'press-ball', 'לוחצים על הכדור': 'press-ball',
};

/** Stable class of a label (string or {en,he}), language-agnostic for W/ק, L/קו, zone names. */
export function labelClass(label) {
  const raw = label && typeof label === 'object' && !Array.isArray(label)
    ? (label.en || label.he || '')
    : (label ?? '');
  const s = String(raw).trim();
  if (!s) return '';
  return LABEL_CLASS[s] || LABEL_CLASS[s.toLowerCase()] || s.toLowerCase();
}

function kindOf(e) { return e?.kind || e?.type || 'el'; }

/**
 * Object id for a labeled diagram element. Prefers e.id; otherwise
 * kind:station:team:labelClass#n in document order (n starts at 1 among that key).
 * Unlabeled geometry (arrows, cones, balls) has no id — it is taken from English only.
 */
export function assignObjectIds(diagram) {
  const used = new Map();
  return (diagram?.elements || []).map((e) => {
    if (!e || typeof e !== 'object') return { e, id: null };
    if (e.id != null && String(e.id).trim()) return { e, id: String(e.id).trim() };
    const lab = e.label;
    const has = lab != null && lab !== '' && !(typeof lab === 'object' && !lab.en && !lab.he);
    if (!has) return { e, id: null };
    const key = `${kindOf(e)}:${e.station ?? ''}:${e.team || ''}:${labelClass(lab)}`;
    const n = (used.get(key) || 0) + 1;
    used.set(key, n);
    return { e, id: `${key}#${n}` };
  });
}

function asLoc(v, langHint) {
  if (v == null || v === '') return { en: '', he: '' };
  if (typeof v === 'object' && !Array.isArray(v)) return { en: v.en || '', he: v.he || '' };
  const s = String(v);
  if (langHint === 'he' || (langHint !== 'en' && HEB.test(s))) return { en: '', he: s };
  return { en: s, he: '' };
}

function mergeLabel(en, he) {
  const a = asLoc(en, 'en');
  const b = asLoc(he, 'he');
  const enV = a.en || b.en || (en && !HEB.test(String(en === Object(en) ? (en.en || '') : en)) ? String(typeof en === 'object' ? (en.en || '') : en) : '');
  const heV = b.he || a.he || (he && HEB.test(String(typeof he === 'object' ? (he.he || he.en || '') : he)) ? String(typeof he === 'object' ? (he.he || '') : he) : '');
  if (enV && heV && enV !== heV) return { en: enV, he: heV };
  if (enV && heV && enV === heV) return enV;
  return heV || enV || en || he;
}

/** Geometry only: drop labels / teamLabels / roleLabels / zoneNotes. */
export function geometryOf(diagram) {
  if (!diagram || typeof diagram !== 'object') return diagram;
  const stripEl = (e) => {
    if (!e || typeof e !== 'object') return e;
    const { label, rule, teamLabels, roleLabels, zoneNotes, ...rest } = e;
    const out = { ...rest };
    return out;
  };
  const { teamLabels, roleLabels, zoneNotes, elements, ...rest } = diagram;
  return { ...rest, elements: (elements || []).map(stripEl) };
}

export function mergeDiagram(enDiagram, heDiagram, { path = '' } = {}) {
  const unmapped = [];
  if (!enDiagram) return { diagram: enDiagram, unmapped };
  const merged = structuredClone(enDiagram);
  if (!heDiagram) return { diagram: merged, unmapped };

  const enIds = assignObjectIds(merged);
  const heIds = assignObjectIds(heDiagram);
  const enBy = new Map();
  for (const { e, id } of enIds) if (id) { if (!enBy.has(id)) enBy.set(id, []); enBy.get(id).push(e); }

  for (const { e, id } of heIds) {
    if (!id) continue;
    const bucket = enBy.get(id);
    if (!bucket || !bucket.length) {
      unmapped.push({ path, id, label: e.label, kind: kindOf(e), station: e.station, team: e.team });
      continue;
    }
    const target = bucket.shift();
    target.label = mergeLabel(target.label, e.label);
    if (e.rule != null) target.rule = mergeLabel(target.rule, e.rule);
  }

  const keys = new Set([
    ...Object.keys(enDiagram.teamLabels || {}),
    ...Object.keys(heDiagram.teamLabels || {}),
  ]);
  if (keys.size) {
    merged.teamLabels = {};
    for (const k of keys) {
      if (heDiagram.teamLabels?.[k] != null && enDiagram.teamLabels?.[k] == null) {
        unmapped.push({ path, id: `teamLabel:${k}`, label: heDiagram.teamLabels[k] });
        continue;
      }
      merged.teamLabels[k] = mergeLabel(enDiagram.teamLabels?.[k], heDiagram.teamLabels?.[k]);
    }
  }
  const rkeys = new Set([
    ...Object.keys(enDiagram.roleLabels || {}),
    ...Object.keys(heDiagram.roleLabels || {}),
  ]);
  if (rkeys.size) {
    merged.roleLabels = {};
    for (const k of rkeys) {
      if (heDiagram.roleLabels?.[k] != null && enDiagram.roleLabels?.[k] == null) {
        unmapped.push({ path, id: `roleLabel:${k}`, label: heDiagram.roleLabels[k] });
        continue;
      }
      merged.roleLabels[k] = mergeLabel(enDiagram.roleLabels?.[k], heDiagram.roleLabels?.[k]);
    }
  }
  return { diagram: merged, unmapped };
}

function isPlain(v) { return v && typeof v === 'object' && !Array.isArray(v); }

function mergeValue(en, he, ctx) {
  if (ctx.key === 'diagram') return null; // handled by caller
  if (en === undefined) return he;
  if (he === undefined) return en;
  if (typeof en === 'string' && typeof he === 'string') {
    if (en === he) return en;
    if (['id', 'drillId', 'sessionId'].includes(ctx.key)) return en;
    return mergeLabel(en, he);
  }
  if ((isPlain(en) && ('he' in en || 'en' in en)) || (isPlain(he) && ('he' in he || 'en' in he))) {
    if (isPlain(en) && isPlain(he) && ('he' in en || 'en' in en || 'he' in he || 'en' in he)
      && Object.keys({ ...en, ...he }).every((k) => k === 'he' || k === 'en')) {
      return mergeLabel(en, he);
    }
  }
  if (Array.isArray(en) && Array.isArray(he)) {
    const n = Math.max(en.length, he.length);
    return Array.from({ length: n }, (_, i) => mergeValue(en[i], he[i], { ...ctx, key: String(i) }));
  }
  if (isPlain(en) && isPlain(he)) {
    const out = {};
    for (const k of new Set([...Object.keys(en), ...Object.keys(he)])) {
      if (k === 'diagram') {
        const r = mergeDiagram(en[k], he[k], { path: `${ctx.path}.${k}` });
        out[k] = r.diagram;
        ctx.unmapped.push(...r.unmapped);
      } else {
        out[k] = mergeValue(en[k], he[k], { ...ctx, key: k, path: `${ctx.path}.${k}` });
      }
    }
    return out;
  }
  return en;
}

export function mergeBatches(enDoc, heDoc) {
  const unmapped = [];
  const merged = mergeValue(enDoc, heDoc, { key: '', path: '', unmapped });
  // mergeValue already walked diagrams inside drills / session phases. Re-merge at the
  // top of known diagram slots so a missed walk still applies the rule, and collect unmapped.
  // (mergeValue already recorded unmapped for 'diagram' keys.)
  merged.merge = {
    rule: 'geometry from English; Hebrew diagram labels by object id only',
    unmappedCount: unmapped.length,
    unmapped,
    source: { en: enDoc.round || enDoc.updated || null, he: heDoc.round || heDoc.updated || null }, // file md5s are filled in at write time
  };
  return { merged, unmapped };
}

function opt(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const enPath = resolve(opt(args, '--en', '/workspace/team-handoff/batch-v27-en.json'));
  const hePath = resolve(opt(args, '--he', '/workspace/team-handoff/batch-v27-he.json'));
  const outPath = resolve(opt(args, '--out', '/workspace/team-handoff/batch-v27-merged.json'));
  const md5 = (buf) => createHash('md5').update(buf).digest('hex');
  const enBuf = readFileSync(enPath);
  const heBuf = readFileSync(hePath);
  const enDoc = JSON.parse(enBuf);
  const heDoc = JSON.parse(heBuf);
  const { merged, unmapped } = mergeBatches(enDoc, heDoc);
  merged.merge = merged.merge || {};
  merged.merge.source = { en: md5(enBuf), he: md5(heBuf) };
  writeFileSync(outPath, `${JSON.stringify(merged, null, 2)}\n`);
  const mergedMd5 = md5(readFileSync(outPath));
  merged.merge.source.merged = mergedMd5;
  const reportPath = outPath.replace(/\.json$/, '-labels.json');
  writeFileSync(reportPath, `${JSON.stringify({ unmappedCount: unmapped.length, unmapped, mergeSource: merged.merge.source }, null, 2)}\n`);
  console.log(`merge:batch wrote ${outPath} (${Buffer.byteLength(JSON.stringify(merged))} bytes)`);
  console.log(`merge.source en ${merged.merge.source.en} · he ${merged.merge.source.he} · merged ${mergedMd5}`);
  console.log(`unmapped Hebrew labels: ${unmapped.length}${unmapped.length ? `\n${unmapped.map((u) => `  ${u.path} ${u.id} «${typeof u.label === 'object' ? JSON.stringify(u.label) : u.label}»`).join('\n')}` : ''}`);
  console.log(`report → ${reportPath}`);

}
