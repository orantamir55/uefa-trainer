/** Phase/format id aliases until UEFA expert renames practice→train everywhere. */
export const PHASE_ID_ALIASES = {
  practice: 'train',
  train: 'train',
};

export function canonicalPhaseId(id) {
  if (!id) return id;
  return PHASE_ID_ALIASES[id] || id;
}

export function phaseIdsEqual(a, b) {
  return canonicalPhaseId(a) === canonicalPhaseId(b);
}

export function phaseMatchesRole(phase, role) {
  const id = canonicalPhaseId(phase.phaseId || phase.id);
  const pr = canonicalPhaseId(phase.phaseRole);
  const want = canonicalPhaseId(role);
  return id === want || pr === want;
}
