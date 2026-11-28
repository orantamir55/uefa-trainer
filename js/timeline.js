/** Session timeline with clock times for the field sheet. */

function fmt(totalMin) {
  const h = Math.floor(totalMin / 60) % 24;
  const m = Math.round(totalMin % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function labelOf(p, lang = 'he') {
  const role = p.phaseRole || p.phaseId || '';
  const map = {
    he: {
      'play-1': 'משחק פתיחה',
      train: 'אימון',
      'play-2': 'משחק לפי הנושא',
      'cool-down': 'שחרור',
      cooldown: 'שחרור',
      'warm-up': 'חימום',
      'whole-1': 'משחק מסכם',
      'whole-2': 'משחק מסכם',
      part: 'חלק',
    },
    en: {
      'play-1': 'Opening play',
      train: 'Train',
      'play-2': 'Application play',
      'cool-down': 'Cool-down',
      cooldown: 'Cool-down',
      'warm-up': 'Warm-up',
      'whole-1': 'Whole game',
      'whole-2': 'Whole game',
      part: 'Part',
    },
  };
  return (map[lang] || map.he)[role] || (p.label && (p.label[lang] || p.label.he)) || role;
}

/**
 * Build a clock timeline starting at startHour:startMin (default 17:00).
 * Inserts transition (+ water reminder) after each phase that has transitionMinAfter.
 * Also marks scheduled drink breaks from session.time.waterBreaks / every 18 minutes.
 */
export function timelineDuration(timeline) {
  return (timeline?.items || []).reduce((a, it) => a + (Number(it.durationMin) || 0), 0);
}

export function buildSessionTimeline(session, { startHour = 17, startMin = 0, lang = 'he' } = {}) {
  let t = startHour * 60 + startMin;
  const start = fmt(t);
  const items = [];
  const phases = session.phases || [];
  const waterEvery = 18;
  let elapsed = 0;
  const duration = session.time?.durationMin || session.request?.durationMin || 0;
  const waterTotal = Number(session.time?.waterTotal || 0);
  const waterAt = [];
  for (let i = 0, m = waterEvery; i < waterTotal && m < duration; i++, m += waterEvery) waterAt.push(m);

  const pushWaterDue = () => {
    while (waterAt.length && elapsed >= waterAt[0]) {
      waterAt.shift();
      items.push({
        kind: 'water',
        at: fmt(t),
        clock: fmt(t),
        durationMin: 1,
        label: { he: 'שתייה', en: 'Water' },
        text: lang === 'he' ? 'שתייה' : 'Water',
      });
      t += 1;
      elapsed += 1;
    }
  };

  for (const p of phases) {
    pushWaterDue();
    items.push({
      kind: 'phase',
      at: fmt(t),
      clock: fmt(t),
      durationMin: p.durationMin,
      phaseId: p.phaseId,
      label: { he: labelOf(p, 'he'), en: labelOf(p, 'en') },
      text: labelOf(p, lang),
    });
    t += p.durationMin || 0;
    elapsed += p.durationMin || 0;
    pushWaterDue();
    const trans = p.transitionMinAfter || 0;
    if (trans > 0) {
      items.push({
        kind: 'transition',
        at: fmt(t),
        clock: fmt(t),
        durationMin: trans,
        label: { he: 'מעבר', en: 'Transition' },
        text: lang === 'he' ? 'מעבר' : 'Transition',
      });
      t += trans;
      elapsed += trans;
      pushWaterDue();
    }
  }
  pushWaterDue();
  const deduped = dedupeWaterItems(items, lang);
  const endClock = deduped.length ? fmt(
    (startHour * 60 + startMin) + deduped.reduce((a, it) => a + (Number(it.durationMin) || 0), 0)
  ) : fmt(t);
  return { items: deduped, start, end: endClock, startHour, startMin };
}

function waterTransLabel(lang) {
  return lang === 'he'
    ? { text: 'מעבר ושתייה', label: { he: 'מעבר ושתייה', en: 'Transition & water' } }
    : { text: 'Transition & water', label: { he: 'מעבר ושתייה', en: 'Transition & water' } };
}

/** Merge stacked water items and fold a water break into an adjacent transition so it is not shown twice. Durations are preserved. */
export function dedupeWaterItems(items, lang = 'he') {
  const out = [];
  for (const raw of items || []) {
    const it = { ...raw };
    const prev = out[out.length - 1];
    if (it.kind === 'water' && prev?.kind === 'water') {
      prev.durationMin = (Number(prev.durationMin) || 0) + (Number(it.durationMin) || 0);
      continue;
    }
    if (it.kind === 'water' && prev?.kind === 'transition') {
      prev.durationMin = (Number(prev.durationMin) || 0) + (Number(it.durationMin) || 0);
      Object.assign(prev, waterTransLabel(lang));
      continue;
    }
    if (it.kind === 'transition' && prev?.kind === 'water') {
      prev.kind = 'transition';
      prev.durationMin = (Number(prev.durationMin) || 0) + (Number(it.durationMin) || 0);
      Object.assign(prev, waterTransLabel(lang));
      continue;
    }
    out.push(it);
  }
  return out;
}

export function formatTimelineLine(timeline, lang = 'he') {
  return (timeline.items || []).map((it) => {
    const text = (it.label && (it.label[lang] || (lang === 'he' ? it.label.he : it.label.en))) || (lang === 'he' ? it.text : '');
    const fallback = lang === 'he' ? (it.text || '') : (it.label?.en || '');
    return `${it.clock} ${text || fallback} ${it.durationMin}′`;
  }).join(' · ');
}
