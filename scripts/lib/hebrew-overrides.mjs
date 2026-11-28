/** Applies data/hebrew-ui-overrides.json (exact Hebrew replacements) to an app data document copied from the framework. */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = resolve(ROOT, 'data/hebrew-ui-overrides.json');
export function applyHebrewOverrides(doc, dataFile) {
  if (!existsSync(FILE)) return doc;
  const rules = JSON.parse(readFileSync(FILE, 'utf8')).replace?.[dataFile] || [];
  if (!rules.length) return doc;
  const fix = (s) => rules.reduce((t, r) => t.split(r.from).join(r.to), s);
  const walk = (v) => {
    if (typeof v === 'string') return /[\u0590-\u05FF]/.test(v) ? fix(v) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = walk(v[k]); return v; }
    return v;
  };
  return walk(doc);
}
