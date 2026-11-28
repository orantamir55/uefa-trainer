/** Exact renderer diagrams from /workspace/uefa-framework/diagram_review_dev.md */
function pitch(lengthM, widthM, extra = {}) {
  const g = extra.goalWidthM;
  return {
    lengthM,
    widthM,
    kind: extra.kind || (lengthM >= 90 ? 'full' : lengthM >= 50 ? 'half' : 'small-sided'),
    showMarkings: extra.showMarkings ?? lengthM >= 50,
    grassStripes: true,
    goalWidthM: g != null ? g : (lengthM >= 90 || extra.fullGoals ? 7.32 : lengthM >= 45 ? 5 : 5),
  };
}
function P(team, x, y, num, extra = {}) {
  return { type: 'player', team, x, y, num, ...extra };
}
function GK(x, y, extra = {}) {
  return { type: 'player', team: extra.team || 'A', x, y, role: 'GK', label: 'GK', ...extra };
}
function ball(x, y) { return { type: 'ball', x, y }; }
function cone(x, y) { return { type: 'cone', x, y }; }
function arrow(from, to, style, order) {
  return { type: 'arrow', from, to, style, order };
}
function goal(x, y, dir, widthM, heightM) {
  const big = widthM >= 5;
  return { type: big ? 'goal' : 'miniGoal', x, y, dir, widthM, ...(heightM != null ? { heightM } : {}) };
}
function line(from, to, extra = {}) {
  return { type: 'line', from, to, dashed: extra.dashed !== false, ...extra };
}
function zone(x, y, lengthM, widthM) {
  return { type: 'zone', x, y, lengthM, widthM };
}
function conesAt(pts) { return pts.map(([x, y]) => cone(x, y)); }
function lineup(count, team, x, widthM, startNum = 1) {
  return Array.from({ length: count }, (_, i) => P(team, x, ((i + 1) / (count + 1)) * widthM, startNum + i));
}
function diagram(lengthM, widthM, elements, extra = {}) {
  return { pitch: pitch(lengthM, widthM, extra), elements, legend: true };
}

const OVERRIDES = {};

// drill-opening-play-games — two 25×20 pitches along length, 4 m gap, canvas 54×20 (expert mapping.md)
function openingStation(ox, startNum) {
  return [
    zone(ox, 0, 25, 20),
    goal(ox + 0, 10, 'e', 2), goal(ox + 25, 10, 'w', 2),
    P('A', ox + 8, 6, startNum), P('A', ox + 8, 14, startNum + 1),
    P('A', ox + 12, 8, startNum + 2), P('A', ox + 12, 12, startNum + 3),
    P('B', ox + 17, 6, startNum + 4), P('B', ox + 17, 14, startNum + 5),
    P('B', ox + 13, 8, startNum + 6), P('B', ox + 13, 12, startNum + 7),
    ball(ox + 8, 10),
    arrow([ox + 8, 10], [ox + 12, 8], 'pass', 1),
    arrow([ox + 12, 8], [ox + 22, 10], 'dribble', 2),
  ].map((el) => ({ ...el, station: ox === 0 ? 1 : 2, copy: ox !== 0 || undefined }));
}
OVERRIDES['drill-opening-play-games'] = {
  ...diagram(54, 20, [
    ...openingStation(0, 1),
    ...openingStation(29, 9),
  ], { kind: 'small-sided', showMarkings: false, goalWidthM: 2 }),
  canvas: { lengthM: 54, widthM: 20 },
  stationSizeM: { lengthM: 25, widthM: 20 },
  stationCount: 2,
  gapM: 4,
  layout: 'along-length',
  stationOrigins: [{ station: 1, x: 0, y: 0 }, { station: 2, x: 29, y: 0 }],
};

// drill-passing-gates — 18×15; 4 pairs (8 players); 8 cone gates 1.5m; pass through a gate; no match goals
OVERRIDES['drill-passing-gates'] = diagram(18, 15, [
  ...[[5, 4], [5, 11], [9, 7], [13, 4], [13, 11], [9, 2.5], [9, 12.5], [15, 7.5]].flatMap(([x, y]) => [
    cone(x, y - 0.75), cone(x, y + 0.75),
  ]),
  P('A', 4, 4, 1), P('A', 6, 4, 2),
  P('A', 4, 11, 3), P('B', 6, 11, 4),
  P('A', 8, 7, 5), P('B', 10, 7, 6),
  P('A', 12, 4, 7), P('B', 14, 4, 8),
  ball(4, 4),
  arrow([4, 4], [6, 4], 'pass', 1),
]);

// drill-rondo-4v1-4v2 — approved* + arrows; 12×12; 4A vs 2B; cones at corners
OVERRIDES['drill-rondo-4v1-4v2'] = diagram(12, 12, [
  P('A', 2, 2, 1), P('A', 10, 2, 2), P('A', 10, 10, 3), P('A', 2, 10, 4),
  P('B', 6, 6, 5), P('B', 7.5, 5, 6),
  ball(3, 3),
  arrow([3, 3], [9, 3], 'pass', 1),
  arrow([6, 6], [7, 4], 'move', 2),
  ...conesAt([[1, 1], [11, 1], [11, 11], [1, 11]]),
]);

// drill-2v2-cone-goals — 20×15; 2A+2B; goals on length ends
OVERRIDES['drill-2v2-cone-goals'] = diagram(20, 15, [
  goal(0, 7.5, 'e', 2), goal(20, 7.5, 'w', 2),
  P('A', 7, 5, 1), P('A', 7, 10, 2),
  P('B', 13, 5, 3), P('B', 13, 10, 4),
  ball(7, 7),
  arrow([7, 7], [16, 7.5], 'dribble', 1),
  ...conesAt([[1, 1], [19, 1], [19, 14], [1, 14], [0, 6.5], [0, 8.5], [20, 6.5], [20, 8.5]]),
]);

// drill-1v1-channel — 12×8; attacker+defender + waiting rows; dribble to end line
OVERRIDES['drill-1v1-channel'] = diagram(12, 8, [
  P('A', 4, 4, 1), P('B', 8, 4, 2),
  P('A', 1, 2, 3), P('A', 1, 6, 4),
  P('B', 11, 2, 5), P('B', 11, 6, 6),
  ball(4, 4),
  arrow([4, 4], [11, 4], 'dribble', 1),
  ...conesAt([[0.5, 0.5], [11.5, 0.5], [11.5, 7.5], [0.5, 7.5]]),
]);

// drill-receive-turn-pass — 15×10; 6 players in 3 lines
OVERRIDES['drill-receive-turn-pass'] = diagram(15, 10, [
  P('A', 2.5, 3, 1), P('A', 2.5, 7, 2),
  P('A', 7.5, 3, 3), P('A', 7.5, 7, 4),
  P('A', 12.5, 3, 5), P('A', 12.5, 7, 6),
  line([2.5, 1], [2.5, 9]), line([7.5, 1], [7.5, 9]), line([12.5, 1], [12.5, 9]),
  ball(2.5, 3),
  arrow([2.5, 3], [7.5, 3], 'pass', 1),
  arrow([7.5, 3], [7.5, 4.2], 'move', 2),
  arrow([7.5, 3], [12.5, 3], 'pass', 3),
]);

// drill-shooting-2v1-cones — 20×12; 2 attackers + 1 defender; cone goal on goal line
OVERRIDES['drill-shooting-2v1-cones'] = diagram(20, 12, [
  goal(20, 6, 'w', 3),
  P('A', 8, 4, 1), P('A', 8, 8, 2), P('B', 14, 6, 3),
  ball(8, 4),
  arrow([8, 4], [8, 8], 'pass', 1),
  arrow([8, 8], [20, 6], 'shot', 2),
  ...conesAt([[19, 4.5], [19, 7.5]]),
]);

// drill-build-out-ssg — 45×32; 6A+5B+GK; goals 5×2 on goal lines
OVERRIDES['drill-build-out-ssg'] = diagram(45, 32, [
  goal(0, 16, 'e', 5, 2), goal(45, 16, 'w', 5, 2),
  GK(2, 16),
  P('A', 10, 10, 2), P('A', 10, 22, 3), P('A', 18, 8, 4), P('A', 18, 24, 5), P('A', 22, 16, 6), P('A', 28, 16, 7),
  P('B', 30, 10, 8), P('B', 30, 22, 9), P('B', 36, 8, 10), P('B', 36, 24, 11), P('B', 38, 16, 12),
  ball(2, 16),
  arrow([2, 16], [10, 10], 'pass', 1),
  arrow([10, 10], [28, 16], 'pass', 2),
], { goalWidthM: 5, kind: 'small-sided' });

// drill-press-after-loss — 30×25; 4A+4B; cone goals on length ends
OVERRIDES['drill-press-after-loss'] = diagram(30, 25, [
  goal(0, 12.5, 'e', 2), goal(30, 12.5, 'w', 2),
  ...lineup(4, 'A', 10, 25, 1),
  ...lineup(4, 'B', 20, 25, 5),
  ball(16, 12),
  arrow([12, 12], [16, 12], 'pass', 1),
  arrow([18, 12], [14, 12], 'move', 2),
]);

// drill-recover-or-delay — 30×20; 5 att + 4 def; one cone goal
OVERRIDES['drill-recover-or-delay'] = diagram(30, 20, [
  goal(30, 10, 'w', 3),
  ...lineup(5, 'A', 12, 20, 1),
  ...lineup(4, 'B', 20, 20, 6),
  ball(12, 8),
  arrow([12, 8], [16, 10], 'pass', 1),
  arrow([18, 8], [24, 10], 'move', 2),
]);

// drill-counter-after-regain — 40×25; 15×15 square + 25×20 breakout; 5v3 then 3v2
OVERRIDES['drill-counter-after-regain'] = diagram(40, 25, [
  zone(0, 5, 15, 15),
  zone(15, 2.5, 25, 20),
  goal(40, 12.5, 'w', 3),
  P('A', 5, 8, 1), P('A', 5, 16, 2), P('A', 10, 12, 3), P('A', 18, 10, 4), P('A', 18, 16, 5),
  P('B', 8, 12, 6), P('B', 22, 10, 7), P('B', 22, 16, 8),
  ball(6, 12),
  arrow([6, 12], [10, 12], 'pass', 1),
  arrow([15, 12.5], [30, 12.5], 'dribble', 2),
  arrow([30, 12.5], [39, 12.5], 'shot', 3),
]);

// drill-ssg-5v5-directional — 37×27; 5v5; cone goals
OVERRIDES['drill-ssg-5v5-directional'] = diagram(37, 27, [
  goal(0, 13.5, 'e', 2), goal(37, 13.5, 'w', 2),
  ...lineup(5, 'A', 12, 27, 1),
  ...lineup(5, 'B', 25, 27, 6),
  ball(14, 13.5),
  arrow([14, 13.5], [20, 10], 'pass', 1),
  arrow([25, 13], [37, 13.5], 'shot', 2),
]);

// drill-ssg-7v7-directional — 45×32 (NOT 55×37); 6+GK vs 6+GK; goals 5×2
OVERRIDES['drill-ssg-7v7-directional'] = diagram(45, 32, [
  goal(0, 16, 'e', 5, 2), goal(45, 16, 'w', 5, 2),
  GK(2, 16),
  P('A', 10, 8, 2), P('A', 10, 16, 3), P('A', 10, 24, 4),
  P('A', 20, 10, 5), P('A', 20, 22, 6), P('A', 28, 16, 7),
  GK(43, 16, { team: 'B' }),
  P('B', 35, 8, 9), P('B', 35, 16, 10), P('B', 35, 24, 11),
  P('B', 25, 10, 12), P('B', 25, 22, 13), P('B', 22, 16, 14),
  ball(10, 16),
  arrow([2, 16], [10, 16], 'pass', 1),
  arrow([20, 10], [28, 16], 'pass', 2),
], { goalWidthM: 5, kind: 'small-sided' });

// drill-ssg-9v9-conditioned — 68×50; 9v9 incl. GKs; goals 5×2
function nine(team, xs, startNum, width = 50) {
  const [xgk, x1, x2, x3] = xs;
  return [
    GK(xgk, 25, { team }),
    P(team, x1, 10, startNum + 1), P(team, x1, 25, startNum + 2), P(team, x1, 40, startNum + 3),
    P(team, x2, 12, startNum + 4), P(team, x2, 25, startNum + 5), P(team, x2, 38, startNum + 6),
    P(team, x3, 18, startNum + 7), P(team, x3, 32, startNum + 8),
  ];
}
OVERRIDES['drill-ssg-9v9-conditioned'] = diagram(68, 50, [
  goal(0, 25, 'e', 5, 2), goal(68, 25, 'w', 5, 2),
  ...nine('A', [3, 14, 28, 40], 1),
  ...nine('B', [65, 54, 40, 28], 10),
  ball(14, 25),
  arrow([3, 25], [14, 25], 'pass', 1),
  arrow([28, 25], [40, 18], 'pass', 2),
], { goalWidthM: 5, kind: 'half' });

// drill-compact-defending — 30×25; 4B vs 6A + cone goal at x=0
OVERRIDES['drill-compact-defending'] = diagram(30, 25, [
  goal(0, 12.5, 'e', 3),
  ...lineup(6, 'A', 10, 25, 1),
  ...lineup(4, 'B', 22, 25, 7),
  ball(24, 8),
  arrow([24, 8], [22, 6], 'pass', 1),
  arrow([12, 10], [14, 9], 'move', 2),
]);

// drill-overload-4v3 — 25×20; 4 att + 3 def
OVERRIDES['drill-overload-4v3'] = diagram(25, 20, [
  goal(25, 10, 'w', 3),
  ...lineup(4, 'A', 10, 20, 1),
  ...lineup(3, 'B', 18, 20, 5),
  ball(10, 8),
  arrow([10, 8], [14, 10], 'pass', 1),
  arrow([14, 10], [25, 10], 'shot', 2),
]);

// drill-crossing-finish — 50×64; full goal on goal line; wings; crosser, 2 runners, def, GK
OVERRIDES['drill-crossing-finish'] = diagram(50, 64, [
  goal(50, 32, 'w', 7.32, 2.44),
  zone(30, 2, 18, 12),
  zone(30, 50, 18, 12),
  P('A', 38, 8, 1), P('A', 42, 28, 2), P('A', 44, 36, 3),
  P('B', 44, 32, 4),
  GK(48, 32, { team: 'B' }),
  ball(38, 8),
  arrow([38, 8], [42, 8], 'dribble', 1),
  arrow([42, 8], [46, 28], 'pass', 2),
  arrow([46, 28], [50, 32], 'shot', 3),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

// drill-corner-attacking — 40×64; full goal; corner (39,1); 6+6+GK
OVERRIDES['drill-corner-attacking'] = diagram(40, 64, [
  goal(40, 32, 'w', 7.32, 2.44),
  P('A', 39, 1, 1),
  P('A', 32, 20, 2), P('A', 30, 28, 3), P('A', 32, 36, 4), P('A', 28, 32, 5), P('A', 24, 40, 6),
  P('B', 34, 22, 7), P('B', 34, 30, 8), P('B', 34, 38, 9), P('B', 30, 26, 10), P('B', 30, 34, 11), P('B', 26, 32, 12),
  GK(38, 32, { team: 'B' }),
  ball(39, 1),
  arrow([39, 1], [34, 28], 'pass', 1),
  arrow([32, 20], [36, 30], 'move', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

// drill-throw-in-or-pass-in — 20×15; thrower + 4v3; touchline y=0
OVERRIDES['drill-throw-in-or-pass-in'] = diagram(20, 15, [
  line([0, 0], [20, 0], { dashed: false }),
  goal(20, 7.5, 'w', 2),
  P('A', 2, 0.5, 1),
  P('A', 6, 5, 2), P('A', 8, 9, 3), P('A', 12, 6, 4), P('A', 14, 11, 5),
  P('B', 8, 6, 6), P('B', 12, 9, 7), P('B', 16, 7, 8),
  ball(2, 0.5),
  arrow([2, 0.5], [6, 5], 'pass', 1),
  arrow([6, 5], [12, 6], 'pass', 2),
]);

// drill-11v11-phase-of-play — 60×64; NOT full 11v11; 8+7+2 GK; goals 7.32
OVERRIDES['drill-11v11-phase-of-play'] = diagram(60, 64, [
  goal(0, 32, 'e', 7.32, 2.44), goal(60, 32, 'w', 7.32, 2.44),
  GK(2, 32), GK(58, 32, { team: 'B' }),
  ...lineup(8, 'A', 18, 64, 1),
  ...lineup(7, 'B', 42, 64, 9),
  ball(8, 32),
  arrow([8, 32], [18, 24], 'pass', 1),
  arrow([42, 28], [46, 26], 'move', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

// drill-rest-defence-11v11 — 70×64; rest line x≈28; 9A+8B+2GK
OVERRIDES['drill-rest-defence-11v11'] = diagram(70, 64, [
  goal(0, 32, 'e', 7.32, 2.44), goal(70, 32, 'w', 7.32, 2.44),
  line([28, 2], [28, 62], { dashed: true }),
  GK(2, 32), GK(68, 32, { team: 'B' }),
  P('A', 20, 16, 1), P('A', 20, 32, 2), P('A', 20, 48, 3), P('A', 24, 24, 4),
  P('A', 38, 16, 5), P('A', 38, 32, 6), P('A', 38, 48, 7), P('A', 50, 24, 8), P('A', 50, 40, 9),
  ...lineup(8, 'B', 56, 64, 10),
  ball(38, 32),
  arrow([38, 32], [50, 24], 'pass', 1),
  arrow([20, 32], [22, 30], 'move', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

// drill-combination-three — 20×15; trio + cone goal
OVERRIDES['drill-combination-three'] = diagram(20, 15, [
  goal(20, 7.5, 'w', 2),
  P('A', 4, 7, 1), P('A', 10, 5, 2), P('A', 10, 12, 3),
  ball(4, 7),
  arrow([4, 7], [10, 5], 'pass', 1),
  arrow([10, 5], [12, 8], 'pass', 2),
  arrow([10, 12], [16, 8], 'move', 3),
  arrow([16, 8], [20, 7.5], 'shot', 4),
]);

// drill-cooldown-ball-mastery — approved*; same colour; walk arrow; no goal; ceil(n/2) balls
OVERRIDES['drill-cooldown-ball-mastery'] = diagram(20, 15, [
  P('A', 4, 4, 1), P('A', 10, 4, 2), P('A', 16, 4, 3),
  P('A', 4, 11, 4), P('A', 10, 11, 5), P('A', 16, 11, 6),
  ball(4, 4), ball(10, 4), ball(16, 11),
  arrow([4, 4], [9, 5], 'move', 1),
]);

// drill-u13-pop-build-up (alias old 11v11 name) — half 50×55; 8+7+2 GK; goals 7.32
OVERRIDES['drill-u13-pop-build-up'] = diagram(50, 55, [
  goal(0, 27.5, 'e', 7.32, 2.44), goal(50, 27.5, 'w', 7.32, 2.44),
  GK(2, 27.5), GK(48, 27.5, { team: 'B' }),
  ...lineup(8, 'A', 16, 55, 1),
  ...lineup(7, 'B', 34, 55, 9),
  ball(2, 27.5),
  arrow([2, 27.5], [16, 20], 'pass', 1),
  arrow([16, 20], [28, 27.5], 'pass', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });
OVERRIDES['drill-u13-11v11-build-up-simple'] = OVERRIDES['drill-u13-pop-build-up'];

// drill-u13-pop-compact-press — 50×55; 8v8+2 GK
OVERRIDES['drill-u13-pop-compact-press'] = diagram(50, 55, [
  goal(0, 27.5, 'e', 7.32, 2.44), goal(50, 27.5, 'w', 7.32, 2.44),
  GK(2, 27.5), GK(48, 27.5, { team: 'B' }),
  ...lineup(8, 'A', 16, 55, 1),
  ...lineup(8, 'B', 32, 55, 9),
  ball(20, 20),
  arrow([20, 20], [16, 27.5], 'pass', 1),
  arrow([32, 24], [28, 24], 'move', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });
OVERRIDES['drill-u13-11v11-compact-unit-press'] = OVERRIDES['drill-u13-pop-compact-press'];

// drill-u13-11v11-directional-game — 90×55; THIS is 11v11; 10+GK vs 10+GK; goals 7.32
function eleven(team, xs, start, W = 55) {
  const [xgk, xb, xm, xf] = xs;
  return [
    GK(xgk, W / 2, { team }),
    P(team, xb, 10, start + 1), P(team, xb, 22, start + 2), P(team, xb, 33, start + 3), P(team, xb, 45, start + 4),
    P(team, xm, 12, start + 5), P(team, xm, 22, start + 6), P(team, xm, 33, start + 7), P(team, xm, 43, start + 8),
    P(team, xf, 20, start + 9), P(team, xf, 35, start + 10),
  ];
}
OVERRIDES['drill-u13-11v11-directional-game'] = diagram(90, 55, [
  goal(0, 27.5, 'e', 7.32, 2.44), goal(90, 27.5, 'w', 7.32, 2.44),
  ...eleven('A', [3, 15, 32, 48], 1),
  ...eleven('B', [87, 75, 58, 42], 12),
  ball(15, 27.5),
  arrow([3, 27.5], [15, 22], 'pass', 1),
  arrow([32, 22], [42, 27.5], 'move', 2),
], { goalWidthM: 7.32, fullGoals: true, kind: 'full' });

// pop-6v5-half-01 — from expert spec (already has positions/arrows) + goals on lines
OVERRIDES['pop-6v5-half-01'] = diagram(50, 64, [
  goal(0, 32, 'e', 7.32, 2.44), goal(50, 32, 'w', 7.32, 2.44),
  P('A', 12, 20, 1), P('A', 12, 32, 2), P('A', 12, 44, 3), P('A', 24, 24, 4), P('A', 24, 40, 5), P('A', 34, 32, 6),
  P('B', 38, 22, 7), P('B', 38, 32, 8), P('B', 38, 42, 9), P('B', 44, 28, 10), P('B', 44, 36, 11),
  GK(48, 32, { team: 'B' }),
  ball(12, 32),
  arrow([12, 32], [24, 24], 'pass', 1),
  arrow([24, 24], [34, 32], 'pass', 2),
  arrow([34, 32], [42, 30], 'move', 3),
  arrow([42, 30], [49, 32], 'shot', 4),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

// pop-unit-press-01
OVERRIDES['pop-unit-press-01'] = diagram(50, 64, [
  goal(0, 32, 'e', 7.32, 2.44), goal(50, 32, 'w', 7.32, 2.44),
  P('A', 14, 16, 1), P('A', 14, 32, 2), P('A', 14, 48, 3), P('A', 24, 20, 4), P('A', 24, 44, 5), P('A', 32, 32, 6),
  P('B', 28, 18, 7), P('B', 28, 32, 8), P('B', 28, 46, 9), P('B', 36, 24, 10), P('B', 36, 40, 11),
  GK(3, 32),
  ball(14, 32),
  arrow([14, 32], [24, 20], 'pass', 1),
  arrow([28, 32], [24, 26], 'move', 2),
  arrow([36, 24], [32, 28], 'move', 3),
  arrow([24, 20], [32, 32], 'pass', 4),
], { goalWidthM: 7.32, fullGoals: true, kind: 'half' });

export function diagramOverrideFor(id, aliases = []) {
  if (OVERRIDES[id]) return OVERRIDES[id];
  for (const a of aliases || []) if (OVERRIDES[a]) return OVERRIDES[a];
  return null;
}

export function allOverrideIds() {
  return Object.keys(OVERRIDES);
}

export { OVERRIDES };
