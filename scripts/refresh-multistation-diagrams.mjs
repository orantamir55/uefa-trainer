#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertDiagram } from './import-framework.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fw = JSON.parse(readFileSync(resolve(ROOT, 'data/session_framework.pinned.json'), 'utf8'));
const drillsPath = resolve(ROOT, 'data/drills.json');
const doc = JSON.parse(readFileSync(drillsPath, 'utf8'));
const byId = new Map((fw.drills || []).map((d) => [d.id, d]));
let n = 0;
for (const drill of doc.drills) {
  const src = byId.get(drill.id);
  if (!src) continue;
  const count = Number(src.diagram?.stationCount || src.diagram?.stations?.count || 0);
  if (count < 2) continue;
  const { diagram, diagramSource } = convertDiagram(src);
  drill.diagram = diagram;
  if (diagramSource) drill.diagramSource = diagramSource;
  n += 1;
  console.log(drill.id, 'canvas', diagram.canvas, 'stations', diagram.stationCount, 'els', diagram.elements.length);
}
writeFileSync(drillsPath, JSON.stringify(doc, null, 2) + '\n');
console.log('updated', n, 'multi-station drills');
