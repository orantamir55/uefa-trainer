/**
 * Bundle soccer-trainer into a single file://-friendly HTML page.
 * Classic script only — no ES module imports, no fetch of local JSON.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const JS_ORDER = [
  'js/coach-text.js',
  'js/i18n.js',
  'js/format-aliases.js',
  'js/ids.js',
  'js/drill-ids.js',
  'js/part-fit.js',
  'js/release-config.js',
  'js/ages.js',
  'js/taxonomy.js',
  'js/parse-numbers.js',
  'js/diagram-v211-draw.js',
  'js/diagram-zone.js',
  'js/diagram-v211-layout.js',
  'js/diagram-v211-labels.js',
  'js/diagram-v211-render.js',
  'js/diagram-phases.js',
  'js/diagram-coord-overrides.js',
  'js/diagram.js',
  'js/diagram-fs.js',
  'js/diagram-observe.js',
  'js/diagram-sync.js',
  'js/topic.js',
  'js/timeline.js',
  'js/request-merge.js',
  'js/field-timer.js',
  'js/parser.js',
  'js/validator.js',
  'js/last-plan.js',
  'js/generator.js',
  'scripts/allocate.mjs',
  'js/generator-v2.js',
  'js/render-v2.js',
  'js/load.js',
  'js/app.js',
];

const DATA_KEYS = {
  'config.json': 'config',
  'drills.json': 'drills',
  'session-formats.json': 'formats',
  'game-principles.json': 'principles',
  'age-categories.json': 'ages',
  'rules-config.json': 'rules',
  'vocabulary.json': 'vocabulary',
  'defaults.json': 'defaults',
  'parser-lexicon.json': 'lexicon',
  'id-catalog.json': 'catalog',
  'session-templates.json': 'templates',
  'ifa-age-groups.json': 'ifaAgeGroups',
  'taxonomy-index.json': 'taxonomyIndex',
  'taxonomy-tags.json': 'taxonomyTags',
  'diagram-phases.json': 'diagramPhases',
  'diagram-coord-overrides.json': 'diagramCoordOverrides',
  'drill-part-tags.json': 'partTags',
};

function stripModuleSyntax(src, file) {
  let out = src
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/export\s+async\s+function\s+/g, 'async function ')
    .replace(/export\s+function\s+/g, 'function ')
    .replace(/export\s+const\s+/g, 'const ')
    .replace(/export\s+let\s+/g, 'let ')
    .replace(/export\s+var\s+/g, 'var ')
    .replace(/export\s+class\s+/g, 'class ')
    .replace(/export\s*\{[^}]*\}\s*;?/g, '');
  // Never leave a fetch of local data/i18n files in the standalone build.
  out = out.replace(
    /fetch\(\s*(['"`])((?:\.\.?\/)?(?:data|i18n)\/[^'"`]+)\1\s*\)/g,
    'Promise.resolve({ ok: true, json: async () => (globalThis.__INLINE_DATA__ || globalThis.__I18N__ || {}) }) /* stripped $2 */'
  );
  return `\n/* ---- ${file} ---- */\n${out}\n`;
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function inlineCss(css, cssDir) {
  return css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, q, url) => {
    if (/^(data:|https?:|\/\/)/i.test(url)) return full;
    const path = join(cssDir, url.split('?')[0]);
    try {
      const buf = readFileSync(path);
      const ext = path.split('.').pop().toLowerCase();
      const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'png' ? 'image/png' : ext === 'woff2' ? 'font/woff2' : 'application/octet-stream';
      return `url("data:${mime};base64,${buf.toString('base64')}")`;
    } catch {
      return full;
    }
  });
}

const inlineData = {};
for (const [file, key] of Object.entries(DATA_KEYS)) {
  inlineData[key] = JSON.parse(readFileSync(join(root, 'data', file), 'utf8'));
}
if (inlineData.ages && inlineData.ifaAgeGroups) {
  inlineData.ages = { ...inlineData.ages, ifaAgeGroups: inlineData.ifaAgeGroups };
}

const i18n = {
  he: JSON.parse(readFileSync(join(root, 'i18n/he.json'), 'utf8')),
  en: JSON.parse(readFileSync(join(root, 'i18n/en.json'), 'utf8')),
};

const css = inlineCss(readFileSync(join(root, 'css/styles.css'), 'utf8'), join(root, 'css'));
// Guard: every local module imported by a bundled file must itself be bundled, before its importer.
for (const [i, f] of JS_ORDER.entries()) {
  const src = readFileSync(join(root, f), 'utf8');
  for (const m of src.matchAll(/from\s+'\.\/([\w-]+\.js)'/g)) {
    const dep = `js/${m[1]}`;
    const at = JS_ORDER.indexOf(dep);
    if (at < 0 || at > i) throw new Error(`build-standalone: ${f} imports ${dep}, which is ${at < 0 ? 'missing from' : 'after it in'} JS_ORDER`);
  }
}
const bundled = JS_ORDER.map((f) => stripModuleSyntax(readFileSync(join(root, f), 'utf8'), f)).join('\n');

const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0A5A2A">
  <title>אימון מותאם</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app" class="app" data-testid="app-root"></div>
  <script>
window.__INLINE_DATA__ = ${safeJson(inlineData)};
window.__I18N__ = ${safeJson(i18n)};
${bundled}
  </script>
</body>
</html>
`;

// STANDALONE_OUT lets dev sweeps build elsewhere without touching the dist QA checks.
const outFile = process.env.STANDALONE_OUT || join(root, 'dist', 'standalone.html');
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
console.log(`wrote ${outFile} (${html.length} bytes)`);
