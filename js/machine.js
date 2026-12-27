// Builds the machine from layout.js and poses it from train.js.
import * as THREE from 'three';
import { solve, solvePlanet, PLANETS, isInner, SLOT, ORBIT } from './train.js';
import { GEARS, MESHES, SHAFTS, byId, P, K, PLAN, SLOT_W, Z } from './layout.js';
import { gearGeometry, crownGeometry, ringGeometry, plateGeometry, barGeometry, handGeometry, extrude } from './gear.js';
import { bronze, plain, WOOD, shadowOf, random } from './bronze.js';
import * as ENGRAVE from './engrave.js';
import { RINGS, FRONT, spiral } from './engrave.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const GEM = {
  mercury: { color: 0x2fb3a6, name: 'turquoise' }, venus: { color: 0x1d4fc4, name: 'lapis' }, mars: { color: 0xc41c0c, name: 'carnelian' },
  jupiter: { color: 0xe9eef2, name: 'rock crystal' }, saturn: { color: 0x14121a, name: 'obsidian' },
};

// Drawing the engravings takes seconds, so it happens on worker threads. A sandboxed host
// will not start a worker from a file, but will from a blob, so the few plain modules it
// needs are fetched and joined into one script, each kept in its own scope.
const workerURL = (async () => {
  const join = (name, text) => {
    const names = []; const body = text.replace(/^import \{([^}]*)\} from '\.\/(\w+)\.js';/gm, (_, list, from) => `const {${list.replace(/ as /g, ': ')}} = X.${from};`)
      .replace(/^export (const|let|function) (\w+)/gm, (_, kind, id) => (names.push(id), `${kind} ${id}`));
    return `X.${name} = (() => {\n${body}\nreturn { ${names} };\n})();`;
  };
  const parts = await Promise.all(['train', 'layout', 'sky', 'engrave'].map(async f => { const r = await fetch(new URL(`./${f}.js`, import.meta.url)); if (!r.ok) throw Error(f); return join(f, await r.text()); }));
  return URL.createObjectURL(new Blob([`const X = {};\n${parts.join('\n')}\nonmessage = ({ data: { name, scale } }) => { const r = X.engrave[name](scale); postMessage(r, [r.data.buffer]); };`], { type: 'text/javascript' }));
})(); workerURL.catch(() => {});
export const workers = { ok: 0, failed: 0 };

// An engraved sheet as a texture that fills in when its worker finishes. If workers are
// not allowed at all, it is drawn on the spot instead.
function engraved(name, scale, aniso, waits) {
  const t = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat); t.unpackAlignment = 1; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
  const fill = r => { t.image = r; t.needsUpdate = true; };
  waits.push(workerURL.then(url => new Promise((done, fail) => {
    const w = new Worker(url), late = setTimeout(() => { w.terminate(); fail(Error('slow')); }, 20000);
    w.onmessage = e => { clearTimeout(late); w.terminate(); done(e.data); }; w.onerror = e => { clearTimeout(late); w.terminate(); fail(e); }; w.postMessage({ name, scale });
  })).then(r => { workers.ok++; fill(r); }).catch(() => { workers.failed++; fill(ENGRAVE[name](scale)); })); return t;
}

export function buildMachine({ cal, texScale, aniso }) {
  const waits = [], sheets = Object.fromEntries([['backPlate', 1], ['frontPlate', 1], ['calendarRing', 1], ['cosmosRings', 1.35]].map(([n, k]) => [n, engraved(n, texScale * k, aniso, waits)]));
  const root = new THREE.Group(), parts = [], gears = {}, frames = {};
  const F = { case: root, e3: new THREE.Group(), b1: new THREE.Group() };
  F.e3.position.set(P.e[0], P.e[1], 0); root.add(F.e3, F.b1);

  // Every part knows its depth so the exploded view can stretch it, and its layer
  // so whole layers can dissolve or be lifted away.
  const add = (geo, mat, { x = 0, y = 0, z = 0, frame = 'case', layer = 'core', shadow = true, key = null, stay = false } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    F[frame].add(m); const part = { m, z, layer, key, stay, u: mat.uniformsOf }; m.userData.part = part; parts.push(part); return m;
  };
  const tone = () => random() ** 1.5;

  // --- gears: phase each so teeth fall into gaps ----------------------------------
  const A0 = solve(0, cal), PL0 = Object.fromEntries(PLANETS.map(p => [p, solvePlanet(p, 0, cal)]));
  const spinOf = (g, A, PL) => {
    if (g.fixed) return 0;
    if (g.planet) { const s = PL[g.planet]; return s[g.spin]; }
    return A[g.spin];
  };
  const phi = {}, rest = g => -TAU * spinOf(g, A0, PL0) + (phi[g.id] ?? 0);
  for (const [a, b] of MESHES) {
    const A = byId[a], B = byId[b], moving = [A.frame, B.frame].find(f => f !== 'case');
    const ref = moving === 'e3' ? -TAU * A0.e34 : 0;                     // b1's frame starts at zero
    const pos = g => moving === 'e3' && g.frame === 'case' ? [0, 0] : [g.x, g.y];
    const turn = g => rest(g) - (g.frame === 'case' && moving ? ref : 0);
    const [ax, ay] = pos(A), [bx, by] = pos(B), al = Math.atan2(by - ay, bx - ax);
    const fa = (al - turn(A)) * A.teeth / TAU, fb = (al + Math.PI - turn(B)) * B.teeth / TAU;
    let k = fb + fa - .5; k -= Math.round(k); phi[b] = (phi[b] ?? 0) + k / B.teeth * TAU;
  }
  // Pins and slots sit at fixed places on their gears, found from the starting pose.
  const slots = { k2: { from: K.pin - K.offset, to: K.pin + K.offset, at: -TAU * (A0.k2 + cal.anomaly) } };
  const pinOf = {};
  const pins = [{ frame: 'e3', on: 'k1', r: K.pin, at: -TAU * (A0.k1 + cal.anomaly), z: [Z.k1, Z.k2 - 1.4], w: .85 }];
  for (const p of PLANETS) {
    const q = PLAN[p], s = PL0[p];
    if (isInner(p)) pins.push({ frame: 'b1', on: `${p}-4`, r: q.pin, at: q.dir * RAD - TAU * (s.last + cal[p]), z: [Z.p2, q.z + 1.3], w: .9, planet: p, arm: true });
    else {
      const t = s.last + cal[p];
      pins.push({ frame: 'b1', on: `${p}-4`, r: q.pin, at: q.offsetDir * RAD - TAU * (t + .5), z: [Z.s2, q.z + 1.3], w: .5, planet: p });
      slots[`${p}-5`] = { from: q.pin - q.offset, to: q.pin + q.offset, at: q.offsetDir * RAD - TAU * (s.k2 + .5) };
    }
  }
  const gearLayer = g => g.lost ? 'planets' : 'core';
  for (const g of GEARS) {
    const sl = slots[g.id]; if (sl) sl.local = sl.at - rest(g);
    const hub = g.id === 'fix51' || g.id === 'fix56' || g.spin === 'out' ? 5.4 : g.id === 'e3' ? 3 : sl && g.planet ? .95 : 1.4, half = g.planet ? SLOT_W : .95;
    const geo = gearGeometry({ ...g, bore: hub, slot: sl && [sl.from - .05, sl.to + .05, half, sl.local] });
    const m = add(geo, bronze({ tone: tone(), polish: .2 + random() * .08, tint: 0xd8cabb }), { x: g.x, y: g.y, z: g.z, frame: g.frame, layer: gearLayer(g), key: g.id });
    m.userData.gear = g; gears[g.id] = m;
    if (g.r > 5 && !['ring'].includes(g.style) && hub < 5 && !sl) add(new THREE.CylinderGeometry(hub + 1.5, hub + 1.7, .55, 64).rotateX(Math.PI / 2), m.material, { z: 0, frame: 'case', stay: true }).position.set(0, 0, g.th / 2 + .25), m.add(parts.pop().m);
  }
  for (const q of pins) {
    const host = gears[q.on], a = q.at - rest(byId[q.on]), x = Math.cos(a) * q.r, y = Math.sin(a) * q.r;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(q.w, q.w, 1, 64).rotateX(Math.PI / 2), bronze({ tone: 0, polish: .16, tint: 0xffe9c8 })); pin.userData.span = q.z; host.add(pin); pin.position.set(x, y, 0); pinOf[q.on] = pin; pin.userData.pin = true;
    parts.push({ m: pin, pin: q.z, host: byId[q.on].z, layer: q.planet ? 'planets' : 'core', key: q.on, u: pin.material.uniformsOf });
    if (q.arm) { const arm = new THREE.Mesh(barGeometry([0, 0], [x, y], 2.1, 1), host.material); arm.position.z = 1.2; arm.castShadow = true; host.add(arm); }
  }
  const crownZ = Z.b1 + byId.b1.module * 48 / 2;
  const crank = new THREE.Group(); root.add(crank);
  const crown = add(crownGeometry(48, byId.b1.module * 24), bronze({ tone: .1 }), { layer: 'core', key: 'a1' }); parts.pop(); crank.add(crown);
  crown.userData.gear = { id: 'a1', teeth: 48, x: 66, y: 0, z: crownZ, frame: 'crank', r: 13.9 }; gears.a1 = crown;
  parts.push({ m: crown, key: 'a1', layer: 'crank', u: crown.material.uniformsOf, fixed: true });
  {
    const mat = bronze({ tone: .15, polish: .2 }), put = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.crank = true; crank.add(m); return m; };
    put(new THREE.CylinderGeometry(1.7, 1.7, 46, 64).rotateZ(Math.PI / 2), 24, 0, 0); put(new THREE.CylinderGeometry(3.4, 3.4, 5, 64).rotateZ(Math.PI / 2), 46, 0, 0);
    put(barGeometry([0, 0], [0, 27], 2.6, 2.6).rotateY(Math.PI / 2), 47, 0, 0);
    const wood = plain({ roughness: .5 }, WOOD), knob = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [2.6, 0], [3.4, 2], [3, 6], [3.8, 11], [3.6, 15], [2, 17], [0, 17.3]].map(q => new THREE.Vector2(...q)), 72).rotateZ(-Math.PI / 2), wood);
    knob.position.set(48.4, 27, 0); knob.castShadow = true; knob.userData.crank = true; crank.add(knob);
    parts.push({ m: crank, layer: 'crank', key: 'crank', fixed: true, u: mat.uniformsOf }, { m: knob, layer: 'crank', key: 'crank', fixed: true, u: wood.uniformsOf });
    crank.position.set(66, 0, 0); crank.userData.mat = mat;
  }

  // --- shafts -----------------------------------------------------------------------
  const kPost = { id: 'k', at: [K.dist + K.offset / 2, 0], z: [Z.k2 - 1.2, Z.e3], r: 1.15, frame: 'e3' };   // stepped pivot shared by k1 and k2
  for (const s of [...SHAFTS, kPost]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, 1, 64).rotateX(Math.PI / 2), bronze({ tone: .3, polish: .2 }));
    m.position.set(s.at[0], s.at[1], 0); m.castShadow = m.receiveShadow = true; F[s.frame ?? 'case'].add(m);
    parts.push({ m, span: s.z, layer: s.planet ? 'planets' : 'core', shaft: s, key: 'shaft-' + s.id, u: m.material.uniformsOf });
  }
  // carriers for the planetary pivots: straps on b1 and a spider in front of them
  const strap = (pts, z, half = 2.4) => { for (let i = 1; i < pts.length; i++) add(barGeometry(pts[i - 1], pts[i], half, .9), bronze({ tone: .6, brushed: true }), { z, frame: 'b1', layer: 'planets' }); };
  const rim = (c, r) => { const d = Math.hypot(...c); return [c[0] / d * r, c[1] / d * r]; };
  for (const p of ['mercury', 'venus']) { const q = PLAN[p]; strap([rim(q.arbor, 58), q.arbor, q.idler, q.center, rim(q.center, 58)], 1.55); }
  add(ringGeometry(54, 60.4, 1.3), bronze({ tone: .5 }), { z: Z.carrier, frame: 'b1', layer: 'planets', key: 'carrier' });
  add(ringGeometry(5.4, 9, 1.3), bronze({ tone: .5 }), { z: Z.carrier, frame: 'b1', layer: 'planets' });
  for (const p of ['mars', 'jupiter', 'saturn']) { const q = PLAN[p]; strap([rim(q.arbor, 7), q.arbor, rim(q.arbor, 57)], Z.carrier, 3); strap([q.arbor, q.idler, q.center, rim(q.center, 57)], Z.carrier, 2.4); }
  {
    // four pillars, turned to where nothing sweeps past them
    const busy = [...GEARS.filter(g => g.frame === 'b1' && g.z < Z.carrier).map(g => [g.x, g.y, g.r + 1]), ...['mercury', 'venus'].map(p => [...PLAN[p].center, PLAN[p].pin + 2.5])];
    const free = a => Math.min(...busy.map(([x, y, r]) => Math.hypot(x - 57.3 * Math.cos(a), y - 57.3 * Math.sin(a)) - r)), used = [];
    for (const [a] of Array.from({ length: 180 }, (_, i) => i / 180 * TAU).map(a => [a, free(a)]).sort((p, q) => q[1] - p[1])) { if (used.length < 4 && free(a) > 1.8 && used.every(u => Math.cos(u - a) < .55)) used.push(a); }
    for (const a of used) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1, 64).rotateX(Math.PI / 2), bronze({ tone: .2 })); m.position.set(Math.cos(a) * 57.3, Math.sin(a) * 57.3, 0); m.castShadow = true; F.b1.add(m); parts.push({ m, span: [.8, Z.carrier + .8], layer: 'planets', u: m.material.uniformsOf }); }
  }
  // slotted bars for Mercury and Venus
  const bars = {};
  for (const p of ['mercury', 'venus']) {
    const q = PLAN[p], g = new THREE.Group(); F.b1.add(g); bars[p] = g;
    const geo = barGeometry([0, 0], [q.dist + q.pin + 2.6, 0], 2.1, 1.1, [q.dist - q.pin - .4, q.dist + q.pin + .4, 1]);
    const m = new THREE.Mesh(geo, bronze({ tone: .1, polish: .2, brushed: true })); m.castShadow = m.receiveShadow = true; m.userData.gear = { id: `${p}-bar`, planet: p }; g.add(m); parts.push({ m, z: q.z, layer: 'planets', key: `${p}-bar`, u: m.material.uniformsOf });
  }

  // --- the main plate, the case, the dials ------------------------------------------
  const holes = ['b', 'c', 'd', 'l', 'm', 'n', 'o', 'e'].map(k => [k === 'b' || k === 'e' ? 2.2 : 1.7, ...P[k]]);
  add(plateGeometry(172, 332, 1.8, holes), bronze({ tone: .75, polish: .36, brushed: true }), { z: Z.plate, layer: 'plate', key: 'plate' });
  const front = add(plateGeometry(180, 340, 2, [[FRONT.hole, 0, 0]]), bronze({ cut: sheets.frontPlate, tone: .05, polish: .24, brushed: true, lift: .075, clean: .6 }), { z: Z.front, layer: 'front', key: 'front' });
  add(ringGeometry(FRONT.hole - 3.4, FRONT.hole + 1.5, .5, .06), bronze({ tone: .85, polish: .4 }), { z: Z.front - 2.75, layer: 'front', key: 'front' });
  const calRing = add(ringGeometry(FRONT.calendar[0], FRONT.calendar[1], 1.2), bronze({ cut: sheets.calendarRing, cutSize: [162, 162], tone: .4, polish: .24, lift: .06, clean: .6 }), { z: Z.front + 1.2, layer: 'front', key: 'calendar' });
  const back = add(plateGeometry(180, 340, 2), bronze({ cut: sheets.backPlate, mirror: true, brushed: true, tone: .05, polish: .24, lift: .075, clean: .6 }), { z: Z.back, layer: 'back', key: 'back' });
  const wood = plain({ roughness: .52, clearcoat: .25, clearcoatRoughness: .5 }, WOOD), depth = Z.front - Z.back - 2.4, zc = (Z.front + Z.back) / 2;
  for (const [w, h, x, y] of [[7, 344, -90, 0], [7, 344, 90, 0], [173, 7, 0, 168.5], [173, 7, 0, -168.5]]) add(new THREE.BoxGeometry(w, h, depth), wood, { x, y, z: zc, layer: 'case', key: 'case' });

  // cosmos: concentric rings stepped like a theatre, each on arms from its own tube
  const cutC = sheets.cosmosRings, rings = {};
  const lift = { saturn: 0, jupiter: .7, mars: 1.4, sun: 2.1, venus: 2.8, mercury: 3.5 };
  RINGS.forEach((q, i) => {
    const g = new THREE.Group(); root.add(g); rings[q.id] = g; const z = Z.front - 1.4 + lift[q.id];
    const mk = (geo, mat, zz, key) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.ring = q.id; g.add(m); parts.push({ m, z: zz, layer: 'cosmos', key, u: mat.uniformsOf }); return m; };
    const sun = q.id === 'sun';
    mk(ringGeometry(q.r[0], q.r[1], 1.2), bronze({ cut: cutC, cutSize: [120, 120], tone: sun ? 0 : .1 + (i % 2) * .35, polish: sun ? .2 : .24, lift: .06, clean: .6, tint: sun ? 0xfff0c0 : 0xffffff }), z, 'ring-' + q.id);
    // a thin lip under the ring's inner edge closes the gap to its neighbour
    if (i) mk(ringGeometry(q.r[0] - 1.3, q.r[0] + 1, .4, .06), bronze({ tone: .85, polish: .4 }), z - .42, 'lip-' + q.id);
    const rTube = 1.7 + i * .5;
    if (q.r[0] > rTube + 1) for (const a of [.3, 1.35, 2.4]) mk(barGeometry([Math.cos(a * 2) * rTube, Math.sin(a * 2) * rTube], [Math.cos(a * 2) * (q.r[0] + 1.4), Math.sin(a * 2) * (q.r[0] + 1.4)], 1, .5), bronze({ tone: .4 }), z - .85, 'arm-' + q.id);
    const from = isInner(q.id) ? PLAN[q.id].z : q.id === 'sun' ? Z.carrier : PLAN[q.id].z;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(rTube, rTube, 1, 64, 1, true).rotateX(Math.PI / 2), bronze({ tone: .3, side: THREE.DoubleSide })); g.add(tube); parts.push({ m: tube, span: [from, z], layer: 'planets', u: tube.material.uniformsOf });
    const mid = (q.r[0] + q.r[1]) / 2;
    const seat = mk(new THREE.CylinderGeometry(2.5, 2.8, .9, 64).rotateX(Math.PI / 2), bronze({ polish: .15, tint: 0xffe2a8 }), z + .8, 'seat-' + q.id); seat.position.y = mid;
    if (sun) { const s = mk(new THREE.SphereGeometry(2.7, 96, 64), plain({ color: 0xffb62e, metalness: 1, roughness: .14 }), z + 2.6, 'gem-sun'); s.position.y = mid; }
    else { const s = mk(new THREE.SphereGeometry(1.95, 80, 40, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), plain({ color: GEM[q.id].color, roughness: .08, clearcoat: 1, clearcoatRoughness: .04, metalness: 0, ior: 1.7 }), z + 1.2, 'gem-' + q.id); s.position.y = mid; }
  });
  // hands
  const sunHand = new THREE.Group(), moonHand = new THREE.Group(); root.add(sunHand, moonHand);
  const hand = (g, geo, mat, z, key) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); parts.push({ m, z, layer: 'cosmos', key, u: mat.uniformsOf }); return m; };
  hand(sunHand, handGeometry(38, 79, 1.7, .9, .7), bronze({ polish: .15, tint: 0x6a4630, brushed: true }), Z.front + 3.2, 'hand-sun');
  const moonMat = bronze({ tone: 0, polish: .17, tint: 0x565252, brushed: true });
  hand(moonHand, handGeometry(12, 69.5, 1.9, 1, .8), moonMat, Z.front + 7, 'hand-moon');
  hand(moonHand, extrude((() => { const s = new THREE.Shape(); s.absarc(0, 0, 13.5, 0, TAU); const h = new THREE.Path(); h.absarc(0, 7.2, 4.5, 0, TAU, true); s.holes.push(h); return s; })(), 1.6, .3, 140), bronze({ tone: .1, polish: .2 }), Z.front + 6.2, 'cap-moon');
  hand(moonHand, new THREE.SphereGeometry(2.6, 80, 36, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), moonMat, Z.front + 6.8, 'boss-moon');
  const ball = hand(moonHand, new THREE.SphereGeometry(4.1, 128, 84), plain({ roughness: .22, metalness: .1, clearcoat: .6, clearcoatRoughness: .2 }, 'diffuseColor.rgb = mix(vec3(.012,.013,.02), vec3(.9,.9,.88), smoothstep(-.06, .06, vO.z));'), Z.front + 6.4, 'ball-moon');
  ball.position.y = 7.2;

  // where the real Sun and Moon are, as white beads on the rim of the zodiac
  const beads = {};
  for (const [id, r] of [['real Sun', 2.1], ['real Moon', 2.1]]) { const g = new THREE.Group(); root.add(g); const mat = plain({ color: 0xffffff, roughness: .35, emissive: 0xffffff, emissiveIntensity: .35 }), m = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 40), mat); m.position.y = 70.3; m.castShadow = true; g.add(m); parts.push({ m, z: Z.front + 3.4, layer: 'sky', key: id, u: mat.uniformsOf }); beads[id] = { g, m }; }

  // back pointers with sliding followers
  const ptr = {};
  const pointer = (id, at, len, w, z, slide) => {
    const g = new THREE.Group(); g.position.set(at[0], at[1], 0); root.add(g); const mat = bronze({ tone: 0, polish: .17, tint: 0x6a4630, brushed: true });
    const mk = (geo, zz, key) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); parts.push({ m, z: zz, layer: 'backdials', key, u: mat.uniformsOf }); return m; };
    mk(new THREE.CylinderGeometry(w * 1.7, w * 1.7, 1.2, 64).rotateX(Math.PI / 2), z, 'ptr-' + id);
    if (slide) { mk(barGeometry([0, 0], [0, len], w / 2, 1), z, 'ptr-' + id); const f = mk(handGeometry(-8, 7.2, w * 1.7, w * .9, 1.5), z - .7, 'ptr-' + id); const pin = mk(new THREE.CylinderGeometry(.45, .3, 2.6, 64).rotateX(Math.PI / 2), z + 1.4, 'ptr-' + id); ptr[id] = { g, f, pin }; }
    else { mk(handGeometry(0, len, w, w * .5, .8), z, 'ptr-' + id); ptr[id] = { g }; }
  };
  pointer('metonic', P.n, 70, 2.4, Z.back - 3.6, true); pointer('saros', P.g, 70, 2.4, Z.back - 3.6, true);
  pointer('games', P.o, 9.6, 1.7, Z.back - 2.6); pointer('callippic', P.q, 9.6, 1.7, Z.back - 2.6); pointer('exeligmos', P.i, 9.6, 1.7, Z.back - 2.6);
  // a lit cell on the Saros dial
  const cell = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff3b1f, transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); cell.position.set(P.g[0], P.g[1], 0); root.add(cell); parts.push({ m: cell, z: Z.back - 1.08, layer: 'cell', u: null });

  // --- posing ---------------------------------------------------------------------------
  const lifted = { front: 0, cosmos: 0, back: 0, backdials: 0, case: 0, planets: 0, plate: 0, core: 0, crank: 0, sky: 0, cell: 0 };
  let lastEx = -1, lastLift = '';
  function explode(ex) {
    const key = JSON.stringify(lifted); if (ex === lastEx && key === lastLift) return; lastEx = ex; lastLift = key;
    const f = z => z * (1 + ex * 4.6), off = l => lifted[l] ?? 0;
    for (const p of parts) {
      if (p.fixed) continue;
      if (p.pin) { const a = f(p.pin[0]), b = f(p.pin[1]); p.m.scale.z = Math.max(.01, Math.abs(b - a) + .9); p.m.position.z = (a + b) / 2 - f(p.host); }
      else if (p.span) { const a = f(p.span[0]), b = f(p.span[1]); p.m.scale.z = Math.max(.01, b - a); p.m.position.z = (a + b) / 2; }
      else if (!p.stay) p.m.position.z = f(p.z) + off(p.layer);
    }
    crank.position.z = f(0) + crownZ;
  }
  const layers = Object.keys(lifted), gone = Object.fromEntries(layers.map(l => [l, 0]));
  function setGone(layer, v) { if (gone[layer] === v) return; gone[layer] = v; for (const p of parts) if (p.layer === layer && p.u) { p.u.uGone.value = v; if (p.m.isMesh) p.m.castShadow = v < .5; } refresh(); }
  // Hidden outright: parts a chapter leaves out, and anything the closed case conceals.
  let hidden = new Set(), closed = 0;
  const refresh = () => { for (const p of parts) if (p.u) p.m.visible = gone[p.layer] < .995 && !hidden.has(p.key) && !(closed && (p.layer === 'core' || (closed < 0 && p.layer === 'plate') || (closed < 0 && (p.layer === 'planets' || p.layer === 'cosmos')))); };
  const hide = keys => { hidden = new Set(keys); refresh(); };
  function cull(side) { const c = lastEx < .002 && !gone.case && !gone.front && !gone.back ? side : 0; if (c !== closed) { closed = c; refresh(); } }

  // Which parts are bronze and which fall back to plaster. `keys` null = all bronze.
  let focusKeys = null; const want = new Map();
  function focus(keys, strict) { focusKeys = keys && new Set(keys); for (const p of parts) if (p.u) want.set(p.u, Math.max(focusKeys ? (focusKeys.has(p.key) || (p.key === 'crank' && !strict) ? 1 : 0) : 1, want._t === keys ? want.get(p.u) ?? 0 : 0)); want._t = keys; }
  function settle(dt) { const k = 1 - Math.exp(-dt * 5); for (const [u, v] of want) u.uFocus.value += (v - u.uFocus.value) * k; }

  const state = {};
  function pose(y) {
    const A = solve(y, cal); state.A = A; state.PL = {};
    F.e3.rotation.z = -TAU * A.e34; F.b1.rotation.z = -TAU * A.b;
    for (const p of PLANETS) state.PL[p] = solvePlanet(p, y, cal);
    for (const g of GEARS) gears[g.id].rotation.z = -TAU * spinOf(g, A, state.PL) + (phi[g.id] ?? 0);
    crank.rotation.x = -TAU * A.a - Math.PI / 48;
    for (const p of parts) if (p.shaft) { const s = p.shaft; p.m.rotation.z = s.planet ? 0 : -TAU * (A[s.spin] ?? 0); }
    for (const p of ['mercury', 'venus']) bars[p].rotation.z = PLAN[p].dir * RAD - TAU * state.PL[p].out;
    // pointers, in turns clockwise from the top of the front dial (0 = start of Aries)
    const sun = A.b + cal.sun, moon = A.moon + cal.moon; state.sun = sun; state.moon = moon;
    rings.sun.rotation.z = sunHand.rotation.z = -TAU * sun; moonHand.rotation.z = -TAU * moon; ball.rotation.y = TAU * (moon - sun) + Math.PI;
    for (const p of PLANETS) { state[p] = sun + state.PL[p].out; rings[p].rotation.z = -TAU * state[p]; }
    calRing.rotation.z = -TAU * (sun - cal.day(y) / 365);
    // back: clockwise as seen from behind is counter-clockwise from the front, hence +TAU
    const met = -A.n + cal.metonic, sar = -A.g; state.metonic = ((met % 5) + 5) % 5; state.saros = ((sar % 4) + 4) % 4;
    for (const [id, t] of [['metonic', state.metonic], ['saros', state.saros]]) { const q = ptr[id], r = spiral(id, t); q.g.rotation.z = Math.PI + TAU * t; q.f.position.y = r; q.pin.position.y = r; }
    ptr.games.g.rotation.z = -TAU * (A.o + cal.games); ptr.callippic.g.rotation.z = TAU * (-A.q + cal.callippic); ptr.exeligmos.g.rotation.z = TAU * (-A.i);
    state.games = A.o + cal.games; state.exeligmos = -A.i;
    return state;
  }
  function lightCell(month, on) {
    cell.material.opacity = on; cell.visible = on > .004; if (!month || cell.userData.month === month) return; cell.userData.month = month;
    const v = [], per = 223 / 4; for (let i = 0; i <= 8; i++) { const t = (month - 1 + i / 8) / per, r = spiral('saros', t), a = Math.PI + TAU * t; for (const q of [r + 1, r + 8.35]) v.push(-Math.sin(a) * q, Math.cos(a) * q, 0); }
    const ix = []; for (let i = 0; i < 8; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    cell.geometry.dispose(); cell.geometry = new THREE.BufferGeometry(); cell.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); cell.geometry.setIndex(ix);
  }
  root.traverse(o => { if (o.isMesh) shadowOf(o); });
  explode(0); focus(null); pose(0);
  return { ready: Promise.all(waits), root, beads, setSky(sun, moon) { beads['real Sun'].g.rotation.z = -sun * Math.PI / 180; beads['real Moon'].g.rotation.z = -moon * Math.PI / 180; }, gears, pinOf, bars, slots, parts, crank, rings, moonHand, sunHand, ptr, frames: F, explode, setGone, hide, cull, gone, lifted, focus, settle, pose, state, lightCell, phi, solveAt: y => solve(y, cal), planet: (p, y) => solvePlanet(p, y, cal) };
}
