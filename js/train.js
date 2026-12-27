// The gear train. Everything that moves in this machine is derived from the
// tooth counts in this file; there are no keyframes and no stored speeds.
//
// Conventions: front of the machine faces +z. Angles are in turns, clockwise
// positive when seen from the front, because the zodiac on the front dial reads
// clockwise. "Rate" means turns per year (one year = one turn of b1).

// --- exact fractions -------------------------------------------------------
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const Q = (n, d = 1) => { const g = gcd(n, d) * (d < 0 ? -1 : 1); return { n: n / g, d: d / g }; };
export const mul = (a, b) => { const g1 = gcd(a.n, b.d), g2 = gcd(b.n, a.d); return Q((a.n / g1) * (b.n / g2), (a.d / g2) * (b.d / g1)); };
export const add = (a, b) => { const g = gcd(a.d, b.d); return Q(a.n * (b.d / g) + b.n * (a.d / g), a.d / g * b.d); };
export const neg = a => Q(-a.n, a.d);
export const sub = (a, b) => add(a, neg(b));
export const val = a => a.n / a.d;

// --- tooth counts ----------------------------------------------------------
// Freeth et al. 2006/2008 numbering; counts as measured from X-ray CT in the 2021
// supplement, table S8 (which revises b1 from 224 to 223).
export const TEETH = {
  a1: 48,
  b1: 223, b2: 64, b3: 32,
  c1: 38, c2: 48, d1: 24, d2: 127,
  e1: 32, e2: 32, e3: 223, e4: 188, e5: 50, e6: 50, k1: 50, k2: 50,
  f1: 53, f2: 30, g1: 54, g2: 20, h1: 60, h2: 15, i1: 60,
  l1: 38, l2: 53, m1: 96, m2: 15, m3: 27, n1: 53, n2: 57, n3: 15,
  o1: 60, p1: 60, p2: 12, q1: 60,
};

// Known gears that do not survive and were supplied by the modern reconstruction.
export const LOST = new Set(['m3', 'n1', 'n2', 'n3', 'p1', 'p2', 'q1']);

// Lost planetary gears: the trains proposed by Freeth et al. 2021, fig. 3e-f.
//   Mercury 51~72+89~40~20 @ bar     Venus 51~44+34~26~63 @ bar
//   Mars 56~64+38~40~71 @ 80~80      Jupiter 56~64+45~40~43 @ 65~65
//   Saturn 56~52+61~40~68 @ 86~86    (~ meshes, + same arbor, @ pin and slot)
// Each gives exactly the period relation (synodic cycles, years).
export const PERIODS = {
  mercury: [1513, 480], venus: [289, 462], mars: [133, 284], jupiter: [315, 344], saturn: [427, 442],
};
export const PLANET_TEETH = {
  mercury: [51, 72, 89, 40, 20], venus: [51, 44, 34, 26, 63],
  mars: [56, 64, 38, 40, 71, 80, 80], jupiter: [56, 64, 45, 40, 43, 65, 65], saturn: [56, 52, 61, 40, 68, 86, 86],
};
// Distance from the Sun in units of Earth's. For inner planets this is the
// epicycle radius; for outer planets the slot offset is its reciprocal.
export const ORBIT = { mercury: 0.3871, venus: 0.7233, mars: 1.5237, jupiter: 5.2026, saturn: 9.5549 };

// --- rates -----------------------------------------------------------------
const T = TEETH;
// A mesh reverses direction and scales by the ratio of teeth.
const mesh = (rate, from, to) => mul(rate, Q(-from, to));
// The same, seen from a moving carrier (epicyclic).
const meshOn = (rate, from, to, carrier) => add(mesh(sub(rate, carrier), from, to), carrier);

const b = Q(1);
const a = mul(b, Q(T.b1, T.a1));
const c = mesh(b, T.b2, T.c1);
const d = mesh(c, T.c2, T.d1);
const e25 = mesh(d, T.d2, T.e2);
const l = mesh(b, T.b2, T.l1);
const m = mesh(l, T.l2, T.m1);
const e34 = mesh(m, T.m3, T.e3);
const k = meshOn(e25, T.e5, T.k1, e34);            // mean rate of k1 and k2
const e16 = meshOn(k, T.k2, T.e6, e34);            // mean; true angle wobbles
const moon = mesh(e16, T.e1, T.b3);
const n = mesh(m, T.m2, T.n1);
const o = mesh(n, T.n2, T.o1);
const p = mesh(n, T.n3, T.p1);
const q = mesh(p, T.p2, T.q1);
const f = mesh(e34, T.e4, T.f1);
const g = mesh(f, T.f2, T.g1);
const h = mesh(g, T.g2, T.h1);
const i = mesh(h, T.h2, T.i1);
export const RATES = { a, b, c, d, e25, l, m, e34, k, e16, moon, n, o, p, q, f, g, h, i };

export const RATE = Object.fromEntries(Object.entries(RATES).map(([key, v]) => [key, val(v)]));

// Pin and slot: distance between the two arbors over the pin's radius.
export const SLOT = 1.1 / 9.6;
const TAU = Math.PI * 2;
// Direction (in turns) from a point displaced by `e` towards a pin at angle t.
// Continuous in t, so it can be driven through any number of revolutions.
export function slot(t, e) {
  const x = t * TAU;
  return t + Math.atan2(e * Math.sin(x), 1 - e * Math.cos(x)) / TAU;
}

// Position of every arbor when b1 has turned `y` times. Phases (in turns) are
// the calibration: how the pointers were set on the day the machine was started.
export function solve(y, cal) {
  const A = {
    a: y * RATE.a, b: y, c: y * RATE.c, d: y * RATE.d, e25: y * RATE.e25,
    l: y * RATE.l, m: y * RATE.m, e34: y * RATE.e34, n: y * RATE.n, o: y * RATE.o,
    p: y * RATE.p, q: y * RATE.q, f: y * RATE.f, g: y * RATE.g, h: y * RATE.h, i: y * RATE.i,
  };
  // Inside the turntable's frame k1 turns uniformly; its pin drives the slot in
  // k2, whose axis is offset, so k2 speeds up and slows down once per month.
  const k1rel = -(A.e25 - A.e34);
  const lead = slot(k1rel + cal.anomaly, SLOT) - (k1rel + cal.anomaly);
  A.k1 = k1rel; A.k2 = k1rel + lead;     // relative to e3
  A.e16 = A.e34 - A.k2;                  // back out of the frame, 50:50
  A.moon = -A.e16;                       // 32:32
  A.moonMean = y * RATE.moon;
  A.phase = A.moon - A.b;                // what the half-silvered ball shows
  return A;
}

// --- planets ---------------------------------------------------------------
export const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'];
export const isInner = p => p === 'mercury' || p === 'venus';
// Turns of each planetary gear on the b1 carrier, for y years. Returned angles
// are relative to b1; `out` is the pointer relative to b1 as well.
export function solvePlanet(name, y, cal) {
  const [s, x1, x2, x3, x4] = PLANET_TEETH[name];
  const fixed = -y;
  const g1 = -fixed * s / x1;
  if (isInner(name)) {
    const idle = -g1 * x2 / x3, last = -idle * x3 / x4;
    // Pin on the last gear pushes a slotted bar pivoted at the centre.
    const t = last + cal[name], r = ORBIT[name];
    return { g1, idle, last, out: Math.atan2(r * Math.sin(t * TAU), 1 + r * Math.cos(t * TAU)) / TAU };
  }
  // The idler makes the pin gear turn the wrong way (forwards); the slot adds the
  // planet's parallax; the final 1:1 pair turns the result back again.
  const idle = -g1 * x2 / x3, last = -idle * x3 / x4;
  const t = last + cal[name];                    // mean angle of the Sun from the planet
  const k2 = slot(t + 0.5, 1 / ORBIT[name]) - 0.5;
  return { g1, idle, last, k2, out: -k2 };
}
