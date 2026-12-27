// Paste into the page's console (or run through a browser driver): checks the built
// 3D machine itself, not the maths behind it. Every mesh must have a tooth facing a
// gap, and every pin must lie inside its slot, at random dates over 2,000 years.
(async () => {
  const THREE = await import('three'), L = await import('./js/layout.js'), M = window.__machine.machine, TAU = Math.PI * 2, V = THREE.Vector3;
  const w = o => o.getWorldPosition(new V()), ang = o => { const e = new V(1, 0, 0).transformDirection(o.matrixWorld); return Math.atan2(e.y, e.x); };
  let worstTooth = 0, whoT = '', worstPin = 0, whoP = '', n = 0;
  for (let i = 0; i < 60; i++) {
    const y = Math.random() * 2000; M.pose(y); M.root.updateMatrixWorld(true);
    for (const [a, b] of L.MESHES) {
      const A = M.gears[a], B = M.gears[b], p = w(A), q = w(B), al = Math.atan2(q.y - p.y, q.x - p.x), nA = L.byId[a].teeth, nB = L.byId[b].teeth;
      let e = (al - ang(A)) * nA / TAU + (al + Math.PI - ang(B)) * nB / TAU - .5; e = Math.abs(e - Math.round(e)); n++; if (e > worstTooth) { worstTooth = e; whoT = a + '-' + b; }
    }
    const inSlot = (pin, gear, s, name) => { const v = gear.worldToLocal(w(pin)), a = s.at - 0, r = Math.hypot(v.x, v.y), off = Math.abs(v.x * Math.sin(s.dir) - v.y * Math.cos(s.dir)), out = Math.max(off, s.from - r, r - s.to); if (out > worstPin) { worstPin = out; whoP = name; } };
    for (const [id, s] of Object.entries(M.slots)) { const pin = M.pinOf[id === 'k2' ? 'k1' : id.replace('-5', '-4')]; inSlot(pin, M.gears[id], { ...s, dir: s.local }, id); }
    for (const p of ['mercury', 'venus']) { const q = L.PLAN[p]; inSlot(M.pinOf[p + '-4'], M.bars[p], { from: q.dist - q.pin - .4, to: q.dist + q.pin + .4, dir: 0 }, p); }
  }
  return `${n} tooth contacts, worst misfit ${(worstTooth * 100).toFixed(2)}% of a tooth (${whoT}); pins, worst distance off the slot line ${worstPin.toFixed(4)} mm (${whoP})`;
})()
