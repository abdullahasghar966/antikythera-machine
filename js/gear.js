// Gear and plate geometry. Teeth are plain triangles, as the makers filed them.
import * as THREE from 'three';
import { RIM } from './layout.js';
const TAU = Math.PI * 2;

// Finer on capable graphics; app.js sets this once before anything is built.
export const DETAIL = { bevel: 2, arc: .9 };       // edge-rounding steps; longest chord on a curve, mm
const arcs = r => Math.min(220, Math.max(24, Math.ceil(Math.PI * r / DETAIL.arc)));   // per half circle

// Average normals across shallow angles so curves shade as curves, but keep teeth and
// corners crisp. Flat faces keep their exact normal right up to the rounded edge.
export function soften(geo, degrees = 34) {
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, count = p.length / 3, size = 1 << Math.ceil(Math.log2(count * 1.5)), head = new Int32Array(size).fill(-1), next = new Int32Array(count), out = new Float32Array(n.length), lim = Math.cos(degrees * Math.PI / 180);
  const cell = i => ((Math.round(p[i * 3] * 2000) * 73856093 ^ Math.round(p[i * 3 + 1] * 2000) * 19349663 ^ Math.round(p[i * 3 + 2] * 2000) * 83492791) >>> 0) & (size - 1);
  for (let i = 0; i < count; i++) { const h = cell(i); next[i] = head[h]; head[h] = i; }
  for (let i = 0; i < count; i++) {
    const a = i * 3; let x = 0, y = 0, z = 0; const flat = Math.abs(n[a + 2]) > .9999;
    if (flat) { out[a + 2] = n[a + 2]; continue; }
    for (let j = head[cell(i)]; j >= 0; j = next[j]) {
      const b = j * 3; if (Math.abs(p[a] - p[b]) + Math.abs(p[a + 1] - p[b + 1]) + Math.abs(p[a + 2] - p[b + 2]) > .001) continue;
      if (n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2] < lim) continue;
      if (Math.abs(n[b + 2]) > .9999) { x = 0; y = 0; z = n[b + 2]; break; }
      x += n[b]; y += n[b + 1]; z += n[b + 2];
    }
    const l = Math.hypot(x, y, z) || 1; out[a] = x / l; out[a + 1] = y / l; out[a + 2] = z / l;
  }
  geo.attributes.normal.array.set(out); geo.attributes.normal.needsUpdate = true; return geo;
}

const hole = (r, x = 0, y = 0, n = 40) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, TAU, true); p.seg = n; return p; };
function sector(r0, r1, a0, a1, inset) {        // a window between two spokes with straight sides
  const p = new THREE.Path(), n = Math.ceil((a1 - a0) * r1 / DETAIL.arc), at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const o1 = Math.asin(inset / r1), o0 = Math.asin(Math.min(.95, inset / r0));
  for (let i = 0; i <= n; i++) { const a = a1 - o1 - (a1 - a0 - 2 * o1) * i / n; i ? p.lineTo(...at(r1, a)) : p.moveTo(...at(r1, a)); }
  for (let i = 0; i <= n; i++) p.lineTo(...at(r0, a0 + o0 + (a1 - a0 - 2 * o0) * i / n));
  p.closePath(); return p;
}
export function slotHole(from, to, half, angle) {
  const p = new THREE.Path(), c = Math.cos(angle), s = Math.sin(angle), at = (x, y) => [x * c - y * s, x * s + y * c];
  const pts = []; for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 - Math.PI * i / 20; pts.push(at(to + Math.cos(a) * half, Math.sin(a) * half)); }
  for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 - Math.PI * i / 20; pts.push(at(from + Math.cos(a) * half, Math.sin(a) * half)); }
  pts.forEach((q, i) => i ? p.lineTo(...q) : p.moveTo(...q)); p.closePath(); return p;
}
export function extrude(shape, th, bevel = .14, curve = 28) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: th - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: DETAIL.bevel, curveSegments: curve });
  g.translate(0, 0, -th / 2 + bevel); g.deleteAttribute('uv'); return soften(g);
}
export function gearGeometry({ teeth, module, th, style, bore = 1.6, slot }) {
  const r = teeth * module / 2, tip = r + module * 1.12, root = r - module * 1.22, s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    // a sliver of flat on the tip and in the root, where a file leaves one
    for (const [q, d] of [[tip, -.055], [tip, .055], [root, .455], [root, .545]]) {
      const a = (i + d) / teeth * TAU, x = Math.cos(a) * q, y = Math.sin(a) * q; i || d > -.05 ? s.lineTo(x, y) : s.moveTo(x, y);
    }
  }
  s.closePath();
  if (style === 'ring') s.holes.push(hole(r - RIM));
  else {
    s.holes.push(hole(bore));
    if (style === 'cross') for (let i = 0; i < 4; i++) s.holes.push(sector(15, r - 9, i * TAU / 4, (i + 1) * TAU / 4, 5));
    if (style === 'spokes') for (let i = 0; i < 4; i++) s.holes.push(sector(r * .3, r - 5, i * TAU / 4 + .4, (i + 1) * TAU / 4 + .4, 2.6));
    if (style === 'table') for (let i = 0; i < 5; i++) if (i) s.holes.push(sector(17, r - 9, i * TAU / 5 - TAU / 10, (i + 1) * TAU / 5 - TAU / 10, 3.2));
  }
  if (slot) s.holes.push(slotHole(...slot));
  return extrude(s, th, Math.min(.14, module * .22), style === 'ring' ? arcs(r) : 36);
}
// The crank's contrate gear: teeth stand on the face of the wheel, pointing along -x.
export function crownGeometry(teeth, r, depth = 2.6, rim = 2.4) {
  const pos = [], q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const at = (rad, a, x) => [x, Math.cos(a) * rad, Math.sin(a) * rad], r0 = r - rim / 2, r1 = r + rim / 2;
  for (let i = 0; i < teeth; i++) {
    const a = i / teeth * TAU, b = (i + .5) / teeth * TAU, c = (i + 1) / teeth * TAU;
    for (const [u, v, x0, x1] of [[a, b, -depth, 0], [b, c, 0, -depth]]) {
      q(at(r1, u, x0), at(r0, u, x0), at(r0, v, x1), at(r1, v, x1));
      q(at(r1, u, x0), at(r1, v, x1), at(r1, v, 1.4), at(r1, u, 1.4));
      q(at(r0, v, x1), at(r0, u, x0), at(r0, u, 1.4), at(r0, v, 1.4));
      q(at(r1, u, 1.4), at(r1, v, 1.4), at(0, v, 1.4), at(0, u, 1.4));
      q(at(r0, v, .2), at(r0, u, .2), at(0, u, .2), at(0, v, .2));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
export function ringGeometry(r0, r1, th, bevel = .18) { const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, TAU, false); s.holes.push(hole(r0)); return extrude(s, th, bevel, arcs(r1)); }
export function plateGeometry(w, h, th, holes = [], bevel = .2) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
  for (const [r, x, y] of holes) s.holes.push(hole(r, x, y)); return extrude(s, th, bevel, holes.some(q => q[0] > 30) ? 210 : 40);
}
// A bar with round ends from a to b; optional slot along part of it.
export function barGeometry(a, b, half, th, slot) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), s = new THREE.Shape();
  s.absarc(len, 0, half, -Math.PI / 2, Math.PI / 2, false); s.absarc(0, 0, half, Math.PI / 2, Math.PI * 1.5, false); s.closePath();
  if (slot) s.holes.push(slotHole(slot[0], slot[1], slot[2], 0));
  const g = extrude(s, th, .12, 26); g.rotateZ(Math.atan2(dy, dx)); g.translate(a[0], a[1], 0); return g;
}
// A tapering hand pointing up the +y axis.
export function handGeometry(from, to, w0, w1, th) {
  const s = new THREE.Shape(); s.moveTo(-w0 / 2, from); s.lineTo(w0 / 2, from); s.lineTo(w1 / 2, to - w1 * 1.6); s.lineTo(0, to); s.lineTo(-w1 / 2, to - w1 * 1.6); s.closePath(); return extrude(s, th, .1);
}
