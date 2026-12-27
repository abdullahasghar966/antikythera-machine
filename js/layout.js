// Where everything sits, in millimetres. x right, y up, z towards the viewer of
// the front dial; b1 is at z = 0. Depth order follows Freeth et al. 2006, fig. 5.
// Sizes come from X-ray CT of the fragments (Freeth et al. 2021, table S8): each
// meshing pair keeps its measured centre distance. Arbors are then placed by
// intersecting circles. test/layout.test.mjs proves that nothing else touches.
// Two liberties: the layers are spaced more widely than the original's, whose gears
// lie face to face, and where several positions would work we picked one that fits.
import { TEETH as T, PLANET_TEETH as PT, ORBIT, SLOT, PLANETS, isInner } from './train.js';

const hyp = Math.hypot, RAD = Math.PI / 180;
export const polar = (r, deg, o = [0, 0]) => [o[0] + r * Math.cos(deg * RAD), o[1] + r * Math.sin(deg * RAD)];
// Point at distance r1 from p and r2 from q; side = +1 or -1 picks which.
export function meet(p, r1, q, r2, side = 1) {
  const dx = q[0] - p[0], dy = q[1] - p[1], d = hyp(dx, dy);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h2 = r1 * r1 - a * a;
  if (h2 < -1e-9) throw new Error(`circles do not meet: ${r1}, ${r2}, gap ${d.toFixed(2)}`);
  const h = Math.sqrt(Math.max(0, h2)) * side;
  return [p[0] + (a * dx - h * dy) / d, p[1] + (a * dy + h * dx) / d];
}

export const Z = {
  h: -28.4, g: -25.6, k2: -22.8, k1: -20, e3: -17.2, d2: -14.4, b3: -11.6,
  plate: -8.6, c2: -5.6, b2: -2.8, b1: 0,
  p1: 3.2, p2: 5.9, p3: 8.3, p4: 10.3, carrier: 13, s1: 15.8, s2: 18.6, s3: 21.4, s4: 24, s5: 26.6,
  front: 32, back: -32.6,
};
export const RIM = 5;                      // width of the ring gear e4, which k1 and k2 orbit inside
export const TH = 1.5;                       // gear thickness
export const DIAL = { Y: 77.9, metonic: [40, 77], saros: [40, 77] };

// module (pitch diameter / teeth) for each mesh: twice the measured centre distance
// over the teeth of the pair. m2, o1 and e3 fix the size of their lost partners.
const M = {
  b1: .5776, b2: .4804, c2: .4472, d2: .4855, b3: .5594, l2: .4966, m3: .4655, m2: .52, e4: .5203, f2: .5167,
  g2: .4475, h2: .4347, e5: .512, k2: .534, n3: .4, p2: .4, n2: .4167,
};
const r = (id, mod) => T[id] * mod / 2, gap = (a, b, mod) => r(a, mod) + r(b, mod);

// The free choices: which side of a line each arbor falls, and a few angles.
const AT = {m:-1,e:1,l:1,d:-45,c:1,f:1,p:-1,h:-1,me:22,ve:161,ma:85,ju:216,sa:314,mb:-1,vb:-1,dm:64,dj:43,ds:65,bm:-1,bj:-1,bs:-1};

export const P = {};                         // arbor positions
P.b = [0, 0];
P.n = [0, DIAL.Y]; P.g = [0, -DIAL.Y];
P.m = meet(P.n, gap('m2', 'n1', M.m2), P.b, 60.9, AT.m);
P.e = meet(P.b, gap('b3', 'e1', M.b3), P.m, gap('m3', 'e3', M.m3), AT.e);
P.l = meet(P.b, gap('b2', 'l1', M.b2), P.m, gap('l2', 'm1', M.l2), AT.l);
P.d = polar(gap('d2', 'e2', M.d2), AT.d, P.e);
P.c = meet(P.b, gap('b2', 'c1', M.b2), P.d, gap('c2', 'd1', M.c2), AT.c);
P.f = meet(P.e, gap('e4', 'f1', M.e4), P.g, gap('f2', 'g1', M.f2), AT.f);
P.o = [-gap('n2', 'o1', M.n2), DIAL.Y];
P.q = [24.4, DIAL.Y];
P.p = meet(P.n, gap('n3', 'p1', M.n3), P.q, gap('p2', 'q1', M.p2), AT.p);
P.i = [-24.4, -DIAL.Y];
P.h = meet(P.g, gap('g2', 'h1', M.g2), P.i, gap('h2', 'i1', M.h2), AT.h);
const kDist = gap('e5', 'k1', M.e5);         // k rides on e3; k2's axis is 1.1 mm further out
export const K = { dist: kDist, pin: 9.6, offset: 9.6 * SLOT };

export const GEARS = [], MESHES = [];
const gear = (id, teeth, module, at, z, spin, opt = {}) =>
  GEARS.push({ id, teeth, module, r: teeth * module / 2, x: at[0], y: at[1], z, th: opt.th ?? TH, spin, frame: opt.frame ?? 'case', ...opt });
const fixedGears = [
  ['b1', M.b1, 'b', Z.b1, 'b', { th: 2, style: 'cross' }], ['b2', M.b2, 'b', Z.b2, 'b'], ['b3', M.b3, 'b', Z.b3, 'moon'],
  ['c1', M.b2, 'c', Z.b2, 'c'], ['c2', M.c2, 'c', Z.c2, 'c'], ['d1', M.c2, 'd', Z.c2, 'd'], ['d2', M.d2, 'd', Z.d2, 'd', { style: 'spokes' }],
  ['e1', M.b3, 'e', Z.b3, 'e16'], ['e2', M.d2, 'e', Z.d2, 'e25'], ['e3', M.m3, 'e', Z.e3, 'e34', { th: 1.8, style: 'table' }],
  ['e4', M.e4, 'e', Z.k1, 'e34', { style: 'ring' }], ['e5', M.e5, 'e', Z.k1, 'e25'], ['e6', M.k2, 'e', Z.k2, 'e16'],
  ['f1', M.e4, 'f', Z.k1, 'f'], ['f2', M.f2, 'f', Z.k2, 'f'], ['g1', M.f2, 'g', Z.k2, 'g'], ['g2', M.g2, 'g', Z.g, 'g'],
  ['h1', M.g2, 'h', Z.g, 'h'], ['h2', M.h2, 'h', Z.h, 'h'], ['i1', M.h2, 'i', Z.h, 'i'],
  ['l1', M.b2, 'l', Z.b2, 'l'], ['l2', M.l2, 'l', Z.c2, 'l'], ['m1', M.l2, 'm', Z.c2, 'm', { style: 'spokes' }], ['m2', M.m2, 'm', Z.b3, 'm'], ['m3', M.m3, 'm', Z.e3, 'm'],
  ['n1', M.m2, 'n', Z.b3, 'n'], ['n2', M.n2, 'n', Z.k2, 'n'], ['n3', M.n3, 'n', Z.d2, 'n'], ['o1', M.n2, 'o', Z.k2, 'o'],
  ['p1', M.n3, 'p', Z.d2, 'p'], ['p2', M.p2, 'p', Z.k1, 'p'], ['q1', M.p2, 'q', Z.k1, 'q'],
];
for (const [id, mod, at, z, spin, opt] of fixedGears) gear(id, T[id], mod, P[at], z, spin, opt);
gear('k1', T.k1, M.e5, [kDist, 0], Z.k1, 'k1', { frame: 'e3' });
gear('k2', T.k2, M.k2, [kDist + K.offset, 0], Z.k2, 'k2', { frame: 'e3', slotted: true });
MESHES.push(['b2', 'c1'], ['c2', 'd1'], ['d2', 'e2'], ['b2', 'l1'], ['l2', 'm1'], ['m3', 'e3'], ['m2', 'n1'], ['n2', 'o1'], ['n3', 'p1'], ['p2', 'q1'],
  ['e4', 'f1'], ['f2', 'g1'], ['g2', 'h1'], ['h2', 'i1'], ['e1', 'b3'], ['e5', 'k1'], ['k2', 'e6']);

// --- planetary gearing on b1 (lost; after Freeth et al. 2021, simplified) --------
// Inner planets: the last gear carries a pin at the planet's epicycle radius, which
// pushes a slotted bar pivoted at the centre. Outer planets: a pin-and-slot pair
// like the Moon's, then a 1:1 idler back to the centre.
export const PLAN = {};
export const SLOT_W = .62;                    // half-width of the outer planets' slots
const pg = (planet, n, teeth, mod, at, z, spin, opt) => gear(`${planet}-${n}`, teeth, mod, at, z, spin, { frame: 'b1', planet, lost: true, ...opt });
gear('fix51', 51, .5, [0, 0], Z.p1, 'still', { lost: true, fixed: true });
gear('fix56', 56, .5, [0, 0], Z.s1, 'still', { lost: true, fixed: true });
{
  const set = { mercury: { a: AT.me, m: .4, D: 34, side: 1, z: Z.p3, bend: AT.mb }, venus: { a: AT.ve, m: .45, D: 31.5, side: 1, z: Z.p4, bend: AT.vb } };
  for (const [p, s] of Object.entries(set)) {
    const [f, x1, x2, x3, x4] = PT[p], d1 = (f + x1) * .25, A = polar(d1, s.a);
    const g1 = (x2 + x3) * s.m / 2, g2 = (x3 + x4) * s.m / 2;
    // place the last gear at distance D, as far round as the idler allows
    const reach = g1 + g2 - 1.5, C = meet([0, 0], s.D, A, Math.min(reach, 30), s.side), I = meet(A, g1, C, g2, s.bend);
    pg(p, 1, x1, .5, A, Z.p1, 'g1'); pg(p, 2, x2, s.m, A, Z.p2, 'g1'); pg(p, 3, x3, s.m, I, Z.p2, 'idle'); pg(p, 4, x4, s.m, C, Z.p2, 'last');
    MESHES.push(['fix51', `${p}-1`], [`${p}-2`, `${p}-3`], [`${p}-3`, `${p}-4`]);
    PLAN[p] = { arbor: A, idler: I, center: C, dist: s.D, pin: ORBIT[p] * s.D, dir: Math.atan2(C[1], C[0]) / RAD, z: s.z };
  }
}
{
  const set = { mars: { a: AT.ma, m: .46, mo: .465, z: Z.s3, d: AT.dm, bend: AT.bm }, jupiter: { a: AT.ju, m: .45, mo: .5, z: Z.s4, d: AT.dj, bend: AT.bj }, saturn: { a: AT.sa, m: .43, mo: .44, z: Z.s5, d: AT.ds, bend: AT.bs } };
  for (const [p, s] of Object.entries(set)) {
    const [f, x1, x2, x3, x4, x5, x6] = PT[p], A = polar((f + x1) * .25, s.a), far = x5 * s.mo;      // x5 = x6
    const r5 = far / 2, deep = r5 - s.mo * 1.22, pin = Math.min(x4 * s.m / 2 - 2, (deep - SLOT_W - .6) / (1 + 1 / ORBIT[p])), off = pin / ORBIT[p];
    // the slotted gear sits a whole gear-width from the centre; the pin gear's axis is `off` nearer
    const K2 = polar(far, s.a + s.d), dir = Math.atan2(K2[1], K2[0]) / RAD, C = polar(far - off, dir);
    const I = meet(A, (x2 + x3) * s.m / 2, C, (x3 + x4) * s.m / 2, s.bend);
    pg(p, 1, x1, .5, A, Z.s1, 'g1'); pg(p, 2, x2, s.m, A, Z.s2, 'g1'); pg(p, 3, x3, s.m, I, Z.s2, 'idle'); pg(p, 4, x4, s.m, C, Z.s2, 'last');
    pg(p, 5, x5, s.mo, K2, s.z, 'k2', { slotted: true }); pg(p, 6, x6, s.mo, [0, 0], s.z, 'out');
    MESHES.push(['fix56', `${p}-1`], [`${p}-2`, `${p}-3`], [`${p}-3`, `${p}-4`], [`${p}-5`, `${p}-6`]);
    PLAN[p] = { arbor: A, center: C, slotCenter: K2, idler: I, pin, offset: off, offsetDir: dir, dir, z: s.z };
  }
}
export const byId = Object.fromEntries(GEARS.map(g => [g.id, g]));

// --- shafts: [arbor, z from, z to, radius, spin, frame] ------------------------------
export const SHAFTS = [
  { id: 'c', at: P.c, z: [Z.plate, Z.b2 + 1.2], r: 1.5, spin: 'c' }, { id: 'd', at: P.d, z: [Z.d2 - 1.2, Z.c2 + 1.2], r: 1.5, spin: 'd' },
  { id: 'l', at: P.l, z: [Z.plate, Z.b2 + 1.2], r: 1.5, spin: 'l' }, { id: 'm', at: P.m, z: [Z.e3 - 1.2, Z.c2 + 1.2], r: 1.5, spin: 'm' },
  { id: 'n', at: P.n, z: [Z.back - 5, Z.plate], r: 1.6, spin: 'n' }, { id: 'o', at: P.o, z: [Z.back - 3.6, Z.plate], r: 1.2, spin: 'o' },
  { id: 'p', at: P.p, z: [Z.back, Z.d2 + .95], r: 1.2, spin: 'p' }, { id: 'q', at: P.q, z: [Z.back - 3.6, Z.plate], r: 1.2, spin: 'q' },
  { id: 'f', at: P.f, z: [Z.back, Z.plate], r: 1.6, spin: 'f' }, { id: 'g', at: P.g, z: [Z.back - 5, Z.plate], r: 1.6, spin: 'g' },
  { id: 'h', at: P.h, z: [Z.back, Z.plate], r: 1.2, spin: 'h' }, { id: 'i', at: P.i, z: [Z.back - 3.6, Z.plate], r: 1.2, spin: 'i' },
  { id: 'e', at: P.e, z: [Z.back, Z.plate], r: 1.3, spin: 'e16' }, { id: 'e-tube', at: P.e, z: [Z.k1, Z.d2], r: 2.2, spin: 'e25', tube: true },
  { id: 'moon', at: P.b, z: [Z.b3 - .8, Z.front + 9.5], r: 1.1, spin: 'moon' },
];
for (const p of PLANETS) {
  const q = PLAN[p], inner = isInner(p);
  SHAFTS.push({ id: `${p}-a`, at: q.arbor, z: inner ? [0, Z.p2 + 1] : [Z.carrier, Z.s2 + 1], r: 1.2, spin: 'g1', frame: 'b1', planet: p },
    { id: `${p}-i`, at: q.idler, z: inner ? [0, Z.p2 + 1] : [Z.carrier, Z.s2 + 1], r: 1, spin: 'g1', frame: 'b1', planet: p },
    { id: `${p}-c`, at: q.center, z: inner ? [0, Z.p2 + 1] : [Z.carrier, Z.s2 + .8], r: 1.2, spin: 'last', frame: 'b1', planet: p });
}
