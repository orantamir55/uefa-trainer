import { writeFileSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { generateSession } from '../js/generator.js';
import { renderDiagram } from '../js/diagram.js';
import { formatTimelineLine } from '../js/timeline.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const data = {
  drills: load('data/drills.json'),
  formats: load('data/session-formats.json'),
  ages: load('data/age-categories.json'),
  rules: load('data/rules-config.json'),
  principles: load('data/game-principles.json'),
  templates: load('data/session-templates.json'),
  defaults: load('data/defaults.json'),
};
const ctx = {
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
};

function phaseLabel(p) {
  const role = p.phaseRole || p.phaseId || '';
  const map = {
    'play-1': 'משחק פתיחה',
    train: 'אימון',
    'play-2': 'משחק יישום',
    'cool-down': 'שחרור',
    cooldown: 'שחרור',
    'warm-up': 'חימום',
    'whole-1': 'משחק שלם',
    'whole-2': 'משחק שלם',
    part: 'חלק ממוקד',
  };
  return map[role] || (p.label?.he) || 'שלב';
}
function drillName(d) {
  return d?.name?.he || d?.name?.en || 'תרגיל';
}

const galleryCards = data.drills.drills.map((d) => {
  const name = drillName(d);
  const pitch = d.diagram?.pitch || {};
  return `<article class="card">
    <h3>${name}</h3>
    <p class="muted">${pitch.lengthM || '?'}×${pitch.widthM || '?'}מ׳ · ${d.diagramSource || ''}</p>
    <div class="diagram">${renderDiagram(d.diagram, { lang: 'he' })}</div>
  </article>`;
}).join('\n');

const gallery = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>גלריית שרטוטים</title>
<link rel="stylesheet" href="../css/styles.css">
<style>body{padding:16px}.grid{display:grid;gap:16px;grid-template-columns:1fr}@media(min-width:800px){.grid{grid-template-columns:1fr 1fr}}.card h3{margin:0 0 8px}.diagram{min-height:180px}</style>
</head>
<body>
<h1>גלריית שרטוטים</h1>
<p class="muted">${data.drills.drills.length} תרגילים מיובאים · מקור שרטוט: expert-reviewed. המגרש השני במשחקוני הפתיחה לא צויר כדי לשמור על מידות 25×20.</p>
<div class="grid">
${galleryCards}
</div>
</body></html>
`;
writeFileSync(join(root, 'docs/diagram-gallery.html'), gallery);
console.log('wrote gallery', data.drills.drills.length);

function sessionHtml(title, session) {
  const tl = session.timeline ? formatTimelineLine(session.timeline, 'he') : '';
  const phases = session.phases.map((p) => {
    const pts = (p.drill.coachingPoints?.he || []).slice(0, 2).map((x) => `<li>${x}</li>`).join('');
    const extra = (p.trainBlocks || []).slice(1).map((b) =>
      `<div class="print-full-only extra-diagram">${renderDiagram(b.drill.diagram, { lang: 'he' })}<p>${drillName(b.drill)}</p></div>`
    ).join('');
    return `<article class="phase-card card">
      <h3>${phaseLabel(p)} · ${p.durationMin}′</h3>
      <div class="diagram">${renderDiagram(p.drill.diagram, { lang: 'he' })}</div>
      <p><strong>${drillName(p.drill)}</strong></p>
      <ul class="points">${pts}</ul>
      ${extra}
    </article>`;
  }).join('\n');
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
  <link rel="stylesheet" href="/css/styles.css">
  <title>${title}</title></head>
  <body class="print-sheet print-field">
  <h1>${title}</h1>
  <p class="banner field-sheet-only">${session.request.players} שחקני שדה + ${session.request.goalkeepers} GK · ${session.request.durationMin}′ · ${session.request.field?.lengthM}×${session.request.field?.widthM}מ׳</p>
  ${tl ? `<p class="banner" data-testid="session-timeline">${tl}</p>` : ''}
  ${phases}
  <p class="print-notes">הערות מהמגרש: ________________</p>
  </body></html>`;
}

function base(over) {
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

const jobs = [
  { file: 'preview-45.html', title: 'דף מגרש — 45 דק׳ · U13 · PTP', req: base({ durationMin: 45 }) },
  { file: 'preview-75.html', title: 'דף מגרש — 75 דק׳ · U13 · PTP', req: base({ durationMin: 75 }) },
  { file: 'preview-90.html', title: 'דף מגרש — 90 דק׳ · U13 · PTP', req: base({ durationMin: 90 }) },
  { file: 'preview-120.html', title: 'דף מגרש — 120 דק׳ · U13 · PTP', req: base({ durationMin: 120 }) },
  { file: 'preview-u16-11v11.html', title: 'דף מגרש — 75 דק׳ · U16 · 11 נגד 11', req: base({
    durationMin: 75, ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011,
    formatId: 'eleven-v-eleven', prefer11v11: true, players: 20, goalkeepers: 2,
  }) },
];

for (const job of jobs) {
  const s = generateSession(job.req, ctx, { seed: 42 });
  writeFileSync(join(root, 'docs/print-check', job.file), sessionHtml(job.title, s));
  console.log('wrote', job.file, 'phases', s.phases.length, 'format', s.formatId, 'field', s.request.field);
}
