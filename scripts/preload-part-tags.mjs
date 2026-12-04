import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setPartTags } from '../js/part-fit.js';
import { setTaxonomyData } from '../js/taxonomy.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try { setPartTags(JSON.parse(readFileSync(join(root, 'data/drill-part-tags.json'), 'utf8'))); } catch {}
try { setTaxonomyData(JSON.parse(readFileSync(join(root, 'data/taxonomy-index.json'), 'utf8'))); } catch {}
