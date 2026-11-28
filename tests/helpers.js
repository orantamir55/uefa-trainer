import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { setTaxonomyData } from '../js/taxonomy.js';
import { setDiagramPhasesOverlay } from '../js/diagram-phases.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const load = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
export const data = {
  drills: load('data/drills.json'),
  formats: load('data/session-formats.json'),
  ages: Object.assign(load('data/age-categories.json'), { ifaAgeGroups: load('data/ifa-age-groups.json') }),
  rules: load('data/rules-config.json'),
  principles: load('data/game-principles.json'),
  vocabulary: load('data/vocabulary.json'),
  defaults: load('data/defaults.json'),
  lexicon: load('data/parser-lexicon.json'),
  catalog: load('data/id-catalog.json'),
  templates: load('data/session-templates.json'),
  taxonomyIndex: load('data/taxonomy-index.json'),
  taxonomyTags: load('data/taxonomy-tags.json'),
  diagramPhases: load('data/diagram-phases.json'),
};
setDiagramPhasesOverlay(data.diagramPhases);

setTaxonomyData(data.taxonomyIndex, data.taxonomyTags);
export function baseRequest(over = {}) {
  return {
    ...data.defaults,
    ageCategory: 'U13',
    ageGroup: 'U13',
    birthYear: 2014,
    players: 14,
    goalkeepers: 1,
    coaches: 1,
    durationMin: 75,
    formatId: 'ptp',
    gameMoment: 'outOfPossession',
    principle: 'oop-keep-compact',
    equipment: { balls: 20, cones: 40, bibs: 20, miniGoals: 4, goals: 2 },
    pitchType: 'half11',
    field: { lengthM: 52, widthM: 68 },
    detailDepth: 'brief',
    ...over,
  };
}

/** Look up a drill for tests: shown product first, then the pinned live library, then the overlay archive. Does not re-expose hidden drills in the product. */
export function lookupDrill(id) {
  const shown = (data.drills.drills || []).find((d) => d.id === id);
  if (shown) return shown;
  const pinned = load('data/session_framework.pinned.json');
  const live = (pinned.drills || []).find((d) => d.id === id);
  if (live) return live;
  const arch = load('data/hidden-overlays.json');
  return (arch.drills || []).find((d) => d.id === id) || null;
}
export const pinnedLibrary = () => load('data/session_framework.pinned.json');
