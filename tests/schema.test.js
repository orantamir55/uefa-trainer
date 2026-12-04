import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { collectPrincipleIds } from '../js/ids.js';
import { data, pinnedLibrary } from './helpers.js';

describe('schema / id catalog', () => {
  it('every drill principle id is known', () => {
    const ids = collectPrincipleIds(data.principles);
    for (const d of data.drills.drills) {
      for (const p of [...(d.principles || []), d.link11v11Principle].filter(Boolean)) {
        if (typeof p !== 'string') continue; // bilingual linkTo11v11Text is not an id
        assert.ok(ids.all.has(p), `${d.id} -> ${p}`);
      }
      assert.ok(d.diagram?.elements?.length, d.id);
      assert.ok(d.areaType || d.diagram, d.id);
      assert.ok(d.diagramSource === 'framework' || d.diagramSource === 'dev-generated' || d.diagramSource === 'expert-reviewed' || d._source === 'soccer-trainer-placeholder' || d.diagram);
    }
  });
  it('ranges present', () => {
    assert.equal(data.rules.playerCountMin, 6);
    assert.equal(data.rules.playerCountMax, 26);
    assert.equal(data.rules.goalkeepersMax, 2);
    assert.equal(data.rules.full11v11MinAge, 13);
    assert.equal(data.rules.forbidFull11v11MaxAge, 12);
  });
  it('UEFA files ingested without placeholder example note', () => {
    const ok = (s) => s === 'uefa-framework' || s === 'uefa-framework-ifa-proposed' || (s && String(s).startsWith('uefa-framework'));
    assert.ok(ok(data.principles._source?.ingestedFrom), data.principles._source?.ingestedFrom);
    assert.ok(ok(data.formats._source?.ingestedFrom), data.formats._source?.ingestedFrom);
    assert.equal(data.rules.full11v11MinAge, 13);
  });
});

  it('expert-reviewed diagrams accepted', () => {
    const live = pinnedLibrary();
    const reviewed = (live.drills || []).filter((d) => d.diagramSource === 'expert-reviewed' || d.sourceType === 'expert-design' || (d.sourceIds || []).includes('src-expert'));
    assert.ok(reviewed.length >= 1, `expert-design diagrams: ${reviewed.length}`);
    const withDiagram = reviewed.filter((d) => d.diagram?.elements?.length || d.diagram);
    assert.ok(withDiagram.length >= 1);
  });
