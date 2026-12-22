// Sunpetal Speedway — track geometry.
// A closed Catmull-Rom loop through hand-placed control points, sampled into
// an arc-length table so every kart can ask "where am I along the lap?" and
// the AI can look ahead down the racing line. All art placement (trees,
// flowers, grandstand, banners) is seeded, so the meadow is the same on
// every load and in every screenshot.

export const WORLD = { w: 2700, h: 1850 };
export const TRACK_WIDTH = 176;

// Control points of the loop, clockwise from the start straight (bottom).
const CONTROL = [
  [430, 1440], [1020, 1485], [1560, 1395], [2010, 1470], [2290, 1210],
  [2090, 905], [2300, 615], [2060, 365], [1610, 465], [1260, 290],
  [905, 435], [625, 295], [375, 520], [565, 825], [355, 1095],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline densely, then resample to even arc-length steps.
const SAMPLES = (() => {
  const dense = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 60; j++) dense.push(catmull(p0, p1, p2, p3, j / 60));
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const count = 1100;
  const pts = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = (i / count) * total;
    while (seg < dense.length - 1 && cum[seg + 1] < d) seg++;
    const a = dense[seg % dense.length], b = dense[(seg + 1) % dense.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = Math.min(1, Math.max(0, (d - cum[seg]) / span));
    pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < count; i++) {
    const prev = pts[(i - 1 + count) % count], next = pts[(i + 1) % count];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / len; pts[i].ty = dy / len;      // tangent
    pts[i].nx = -dy / len; pts[i].ny = dx / len;     // left normal
    pts[i].angle = Math.atan2(dy, dx);
  }
  // Curvature: how much the heading turns over the next stretch of road.
  for (let i = 0; i < count; i++) {
    let turn = 0;
    for (let k = 0; k < 26; k += 5) {
      const a = pts[(i + k) % count].angle, b = pts[(i + k + 5) % count].angle;
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += Math.abs(d);
    }
    pts[i].curve = turn;
  }
  // Rotate the table so s = 0 is on the bottom straight (heading east),
  // which puts the grid, gantry and finish line on flat-out road.
  let startIdx = 0, startD = Infinity;
  pts.forEach((p, i) => {
    const d = (p.x - 1040) ** 2 + (p.y - 1485) ** 2;
    if (d < startD) { startD = d; startIdx = i; }
  });
  const rotated = pts.slice(startIdx).concat(pts.slice(0, startIdx));
  return { pts: rotated, total, count };
})();

export const LAP_LENGTH = SAMPLES.total;
export const CENTERLINE = SAMPLES.pts;

/** Point at arc-length s (wraps), shifted sideways by `offset`. */
export function pointAt(s, offset = 0) {
  const n = SAMPLES.count;
  const wrapped = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
  const f = (wrapped / LAP_LENGTH) * n;
  const i = Math.floor(f) % n;
  const frac = f - Math.floor(f);
  const a = CENTERLINE[i], b = CENTERLINE[(i + 1) % n];
  const x = a.x + (b.x - a.x) * frac, y = a.y + (b.y - a.y) * frac;
  const nx = a.nx + (b.nx - a.nx) * frac, ny = a.ny + (b.ny - a.ny) * frac;
  return {
    x: x + nx * offset, y: y + ny * offset,
    angle: a.angle, tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    curve: a.curve, index: i,
  };
}

/**
 * Nearest centerline sample to (x, y), searching a window around `hint`
 * (karts move continuously, so the nearest point never jumps far).
 * Returns arc-length s and signed lateral offset.
 */
export function nearestOnTrack(x, y, hint = -1) {
  const n = SAMPLES.count;
  let best = -1, bestD = Infinity;
  if (hint >= 0) {
    for (let k = -70; k <= 70; k++) {
      const i = ((hint + k) % n + n) % n;
      const p = CENTERLINE[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  } else {
    for (let i = 0; i < n; i += 4) {
      const p = CENTERLINE[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    for (let k = -6; k <= 6; k++) {
      const i = ((best + k) % n + n) % n;
      const p = CENTERLINE[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const p = CENTERLINE[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, s: (best / n) * LAP_LENGTH, lateral, dist: Math.sqrt(bestD) };
}

// ---- seeded decoration -----------------------------------------------------

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DECOR = (() => {
  const rand = mulberry(20261222);
  const trees = [], flowers = [], tufts = [], speckles = [], rocks = [];
  const farFromTrack = (x, y, margin) => nearestOnTrack(x, y).dist > TRACK_WIDTH / 2 + margin;
  let guard = 0;
  while (trees.length < 150 && guard++ < 4000) {
    const x = 60 + rand() * (WORLD.w - 120), y = 60 + rand() * (WORLD.h - 120);
    if (!farFromTrack(x, y, 55)) continue;
    trees.push({ x, y, r: 30 + rand() * 34, hue: rand(), pine: rand() < 0.42, seed: rand() * 10 });
  }
  guard = 0;
  while (flowers.length < 650 && guard++ < 6000) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    if (!farFromTrack(x, y, 16)) continue;
    flowers.push({ x, y, c: Math.floor(rand() * 5), r: 2.4 + rand() * 2.6 });
  }
  guard = 0;
  while (tufts.length < 900 && guard++ < 7000) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    if (!farFromTrack(x, y, 8)) continue;
    tufts.push({ x, y, a: rand() * Math.PI, s: 0.7 + rand() * 0.8 });
  }
  guard = 0;
  while (rocks.length < 46 && guard++ < 2000) {
    const x = 50 + rand() * (WORLD.w - 100), y = 50 + rand() * (WORLD.h - 100);
    if (!farFromTrack(x, y, 40)) continue;
    rocks.push({ x, y, r: 10 + rand() * 18, seed: rand() * 10 });
  }
  // Asphalt speckle, scattered along the ribbon itself.
  for (let i = 0; i < 1500; i++) {
    const s = rand() * LAP_LENGTH;
    const off = (rand() * 2 - 1) * (TRACK_WIDTH / 2 - 8);
    const p = pointAt(s, off);
    speckles.push({ x: p.x, y: p.y, r: 1 + rand() * 2.2, light: rand() < 0.5 });
  }
  // Sunflower patches: the speedway's namesake, clustered in the infield.
  const sunflowers = [];
  const patchCenters = [[1150, 950], [1750, 800], [800, 700], [1500, 1150], [2050, 1000], [650, 1150]];
  for (const [cx, cy] of patchCenters) {
    for (let i = 0; i < 46; i++) {
      const x = cx + (rand() * 2 - 1) * 190, y = cy + (rand() * 2 - 1) * 130;
      if (!farFromTrack(x, y, 22)) continue;
      sunflowers.push({ x, y, r: 7 + rand() * 6, seed: rand() * 10 });
    }
  }
  return { trees, flowers, tufts, speckles, rocks, sunflowers };
})();

export const { trees: TREES, flowers: FLOWERS, tufts: TUFTS, speckles: SPECKLES, rocks: ROCKS, sunflowers: SUNFLOWERS } = DECOR;

// Item crate rows and boost pads, placed by arc-length along the lap.
export const CRATE_ROWS = [0.10, 0.30, 0.52, 0.74, 0.90].map((f) => f * LAP_LENGTH);
export const BOOST_PADS = [0.20, 0.44, 0.66, 0.84].map((f) => f * LAP_LENGTH);
