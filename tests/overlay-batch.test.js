import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenMergedDrill, applyMergedDrill, overlayBatches, loadedValue, sameJson } from '../scripts/lib/overlay-batch.mjs';

test('overlay copies progressions and numbers.equipmentCounts, and keeps playersPerStation lists', () => {
  const base = {
    drills: [{
      id: 'drill-a',
      progressions: { easier: { he: 'old' }, harder: { he: 'old' } },
      equipmentCounts: { balls: 1, bibs: 1, cones: 1, goals: 0, miniGoals: 0 },
      stations: { count: 2, playersPerStation: 9 },
    }],
  };
  const batch = {
    drills: [{
      id: 'drill-a',
      progressions: { easier: { he: 'new-easy', en: 'new easy' }, harder: { he: 'new-hard', en: 'new hard' } },
      numbers: {
        equipmentCounts: { balls: 8, bibs: 22, cones: 8, goals: 2, miniGoals: 2 },
        referenceSquad: 22,
        allActiveAt22: true,
        perStation: [{ attack: 8, defense: 8 }, { attack: 2, defense: 2 }],
        stations: { count: 2, playersPerStation: [18, 4] },
      },
    }],
  };
  const { library } = overlayBatches(base, [batch]);
  const d = library.drills[0];
  assert.equal(d.progressions.easier.he, 'new-easy');
  assert.deepEqual(d.equipmentCounts, { balls: 8, bibs: 22, cones: 8, goals: 2, miniGoals: 2 });
  assert.deepEqual(d.numbers.equipmentCounts, d.equipmentCounts);
  assert.equal(d.referenceSquad, 22);
  assert.equal(d.allActiveAt22, true);
  assert.deepEqual(d.stations.playersPerStation, [18, 4]);
  assert.equal(sameJson(loadedValue(d, 'numbers.equipmentCounts'), d.equipmentCounts), true);
});

test('overlay adds a new merged drill and applies a diagram override without dropping other fields', () => {
  const base = { drills: [{ id: 'drill-live', name: { he: 'חי' }, progressions: { easier: { he: 'x' } } }] };
  const batch = {
    drills: [{ id: 'drill-new', name: { he: 'חדש', en: 'New' }, numbers: { equipmentCounts: { balls: 3 } } }],
    diagramOverrides: { 'drill-live': { diagram: { version: 2, canvas: { lengthM: 40, widthM: 30 }, elements: [] } } },
  };
  const { library } = overlayBatches(base, [batch]);
  const ids = library.drills.map((d) => d.id);
  assert.deepEqual(ids, ['drill-live', 'drill-new']);
  assert.equal(library.drills[0].diagram.canvas.lengthM, 40);
  assert.equal(library.drills[0].progressions.easier.he, 'x');
  assert.equal(library.drills[1].equipmentCounts.balls, 3);
  const flat = flattenMergedDrill(batch.drills[0]);
  const applied = applyMergedDrill({}, batch.drills[0]);
  assert.equal(flat.equipmentCounts.balls, 3);
  assert.equal(applied.equipmentCounts.balls, 3);
});

test('coachingPoints becomes library {he,en} lists, and sameJson equates the two shapes', () => {
  const batch = {
    drills: [{
      id: 'drill-cp',
      coachingPoints: [
        { he: 'נקודה אחת', en: 'Point one' },
        { he: 'נקודה שתיים', en: 'Point two' },
      ],
      numbers: { equipmentCounts: { balls: 2 } },
    }],
  };
  const { library } = overlayBatches({ drills: [] }, [batch]);
  const d = library.drills[0];
  assert.deepEqual(d.coachingPoints, { he: ['נקודה אחת', 'נקודה שתיים'], en: ['Point one', 'Point two'] });
  assert.equal(sameJson(batch.drills[0].coachingPoints, d.coachingPoints), true);
  assert.equal(d.equipmentCounts.balls, 2);
});
