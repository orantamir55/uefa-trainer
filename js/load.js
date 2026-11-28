import { collectPrincipleIds } from './ids.js';
import { setTaxonomyData } from './taxonomy.js';
export { collectPrincipleIds };
/** Resolve data URLs relative to app root. Prefers ingested UEFA copies under data/. */
export async function loadJson(path) {
  if (globalThis.__INLINE_DATA__) {
    const key = inlineKeyFromPath(path);
    if (key && globalThis.__INLINE_DATA__[key] != null) return globalThis.__INLINE_DATA__[key];
  }
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}

function inlineKeyFromPath(path) {
  const name = String(path).split('/').pop();
  const map = {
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
  };
  return map[name];
}

export async function loadAllData(base = '.') {
  if (globalThis.__INLINE_DATA__) {
    const d = globalThis.__INLINE_DATA__;
    const ages = d.ages && d.ifaAgeGroups ? { ...d.ages, ifaAgeGroups: d.ifaAgeGroups } : d.ages;
    if (d.taxonomyIndex || d.taxonomyTags) setTaxonomyData(d.taxonomyIndex, d.taxonomyTags);
    return {
      config: d.config || {},
      drills: d.drills,
      formats: d.formats,
      principles: d.principles,
      ages,
      rules: d.rules,
      vocabulary: d.vocabulary,
      defaults: d.defaults,
      lexicon: d.lexicon || {},
      catalog: d.catalog || null,
      templates: d.templates || { templates: [] },
      ifaAgeGroups: d.ifaAgeGroups || null,
      taxonomyIndex: d.taxonomyIndex || null,
      taxonomyTags: d.taxonomyTags || null,
      diagramPhases: d.diagramPhases || null,
      diagramCoordOverrides: d.diagramCoordOverrides || null,
    };
  }
  const root = base.replace(/\/$/, '');
  const [
    config, drills, formats, principles, ages, rules, vocabulary, defaults, lexicon, catalog, templates, ifaAgeGroups, taxonomyIndex, taxonomyTags, diagramPhases, diagramCoordOverrides
  ] = await Promise.all([
    loadJson(`${root}/data/config.json`).catch(() => ({})),
    loadJson(`${root}/data/drills.json`),
    loadJson(`${root}/data/session-formats.json`),
    loadJson(`${root}/data/game-principles.json`),
    loadJson(`${root}/data/age-categories.json`),
    loadJson(`${root}/data/rules-config.json`),
    loadJson(`${root}/data/vocabulary.json`),
    loadJson(`${root}/data/defaults.json`),
    loadJson(`${root}/data/parser-lexicon.json`).catch(() => ({})),
    loadJson(`${root}/data/id-catalog.json`).catch(() => null),
    loadJson(`${root}/data/session-templates.json`).catch(() => ({ templates: [] })),
    loadJson(`${root}/data/ifa-age-groups.json`).catch(() => null),
    loadJson(`${root}/data/taxonomy-index.json`).catch(() => null),
    loadJson(`${root}/data/taxonomy-tags.json`).catch(() => null),
    loadJson(`${root}/data/diagram-phases.json`).catch(() => null),
    loadJson(`${root}/data/diagram-coord-overrides.json`).catch(() => null),
  ]);
  if (ages && ifaAgeGroups) ages.ifaAgeGroups = ifaAgeGroups;
  if (taxonomyIndex || taxonomyTags) setTaxonomyData(taxonomyIndex, taxonomyTags);
  return { config, drills, formats, principles, ages, rules, vocabulary, defaults, lexicon, catalog, templates, ifaAgeGroups, taxonomyIndex, taxonomyTags, diagramPhases, diagramCoordOverrides };
}
