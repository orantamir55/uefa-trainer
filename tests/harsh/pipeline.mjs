/**
 * Node mirror of the app's create-plan flow (parse → merge → runGenerate rules → generate → validate).
 * Used by the harsh sweep for speed; the browser sweep checks the real standalone DOM.
 */
import { parseFreeText } from '../../js/parser.js';
import { generateSession, resolveAgeYears } from '../../js/generator.js';
import { validateSession } from '../../js/validator.js';
import { attachV2Doc } from '../../js/generator-v2.js';
import { mergeRequest, detectedHasObjective, stripDefaultBirthYear, DEFAULT_OBJECTIVE_MOMENT } from '../../js/request-merge.js';
import { normalizeMoment } from '../../js/topic.js';
import { data } from '../helpers.js';

export const ctx = {
  drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages, rules: data.rules,
  principlesDoc: data.principles, templatesDoc: data.templates,
};

export function runPipeline(text, { lang = 'he', wave2Gate = undefined } = {}) {
  const parsed = parseFreeText(text, {
    lexicon: data.lexicon, vocabulary: data.vocabulary, defaults: data.defaults, rules: data.rules, ageCategories: data.ages,
  });
  const detected = parsed.detected || {};
  const partial = mergeRequest({ defaults: data.defaults, parsed: detected, request: {}, chipSources: {} });
  const d = stripDefaultBirthYear(data.defaults || {});
  for (const f of ['gameMoment', 'principle', 'subPrinciple', 'theme']) if (partial?.[f] == null) delete d[f];
  const request = { ...d, ...partial, language: lang };
  request.requestText = text; // v2.4: picks the best-matching whole session template
  // v2.4: no recognisable topic → general session + note (same rule as the app's runGenerate)
  if (!detectedHasObjective(request)) { request.gameMoment = DEFAULT_OBJECTIVE_MOMENT; request.objectiveDefaulted = true; }
  if (request.gameMoment) request.gameMoment = normalizeMoment(request.gameMoment) || request.gameMoment;
  request.ageYears = resolveAgeYears(request, data.ages);
  const min11 = data.rules.full11v11MinAge?.value ?? data.rules.full11v11MinAge ?? 13;
  if (request.ageYears < min11) request.formatId = 'ptp';
  let session = generateSession(request, ctx, { seed: 7 });
  session.validation = validateSession(session, request, data.rules, {});
  // v2 coach view (same call as the app's attachV2): a v2 plan, or an honest notice with no plan.
  attachV2Doc(session, { drillsDoc: data.drills, templatesDoc: data.templates }, wave2Gate ? { wave2Gate } : {});
  return { parsed, clarify: null, session, request };
}
