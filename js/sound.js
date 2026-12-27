// All sound is synthesised: tooth clicks, the sea, and one struck-bronze note.
export function createSound() {
  let ctx, out, sea, low, on = true, noise, last = 0, acc = 0;
  function start() {
    if (ctx || !on) { ctx?.resume?.(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 700; out = ctx.createGain(); out.gain.value = .5; low.connect(out); out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + .02 * w) / 1.02; d[i] = b * 3.2; }
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; sea = ctx.createGain(); sea.gain.value = 0; s.connect(f); f.connect(sea); sea.connect(out); s.start();
  }
  const click = (t, v, pitch) => {
    for (const [f, g, d] of [[1900 * pitch, .10, .035], [3170 * pitch, .06, .022], [610 * pitch, .09, .05]]) {
      const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f; a.gain.setValueAtTime(g * v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(low); o.start(t); o.stop(t + d + .01);
    }
  };
  return {
    start, get on() { return on; },
    toggle() { on = !on; if (on) { start(); ctx?.resume(); } else ctx?.suspend(); return on; },
    // teeth: how many crank teeth passed this frame
    tick(teeth, seaLevel) {
      if (!ctx || !on) return; const t = ctx.currentTime;
      sea.gain.setTargetAtTime(seaLevel * .5, t, .3); low.frequency.setTargetAtTime(500 + (1 - seaLevel) * 8000, t, .2);
      acc += Math.abs(teeth); if (acc >= 1 && t - last > .028) { const v = .5 + .5 / (1 + acc * .3); acc = 0; last = t; click(t + Math.random() * .006, v * .8, .92 + Math.random() * .16); } acc = Math.min(acc, 2);
    },
    bell(base = 196) {
      if (!ctx || !on) return; const t = ctx.currentTime;
      [[1, .16, 5], [2.01, .08, 3.6], [2.74, .06, 2.6], [4.1, .035, 1.6], [5.43, .02, 1.1]].forEach(([k, g, d]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = base * k; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(out); o.start(t); o.stop(t + d); });
    },
  };
}
