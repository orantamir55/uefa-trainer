export function collectPrincipleIds(principlesDoc) {
  const moments = [];
  const principles = new Set();
  const subs = new Set();
  for (const [k, v] of Object.entries(principlesDoc || {})) {
    if (k.startsWith('_') || !v || typeof v !== 'object') continue;
    if (!v.principles) continue;
    moments.push(v.id);
    for (const p of v.principles) {
      principles.add(p.id);
      for (const s of p.subPrinciples || []) subs.add(s.id);
    }
  }
  return { moments, principles, subs, all: new Set([...moments, ...principles, ...subs]) };
}
