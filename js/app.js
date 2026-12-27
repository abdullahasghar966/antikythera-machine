// State, input and interface. Time is `y`, in turns of the year wheel since the
// machine was set; everything on screen follows from it.
import * as THREE from 'three';
import { createWorld, gpuTier } from './world.js';
import { buildMachine, workers } from './machine.js';
import { DETAIL } from './gear.js';
import { shared } from './bronze.js';
import { createSound } from './sound.js';
import { CHAPTERS, ROLE, TOUR, SURVIVES, GLYPHS_LEFT } from './story.js';
import { calibrate, toJD, toYears, moonSlip, sunSlip } from './calibrate.js';
import { TEETH, RATE, PLANETS } from './train.js';
import { byId, GEARS, MESHES } from './layout.js';
import { GAMES } from './engrave.js';
import * as S from './sky.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const TAU = Math.PI * 2, still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = Math.min(innerWidth, innerHeight) < 600;
const MONTHS_PER_YEAR = 235 / 19, NAMES = { mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' };
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const sign = turns => SIGNS[Math.floor(S.wrap(turns * 360) / 30)];
const AT = id => CHAPTERS.findIndex(c => c.id === id), place = (deg, n = 0) => { const d = S.wrap(+deg.toFixed(n)); return `${(d % 30).toFixed(n)}° ${SIGNS[Math.floor(d / 30)]}`; };
// Let the loading bar paint. Messages, unlike timers, are not slowed in background tabs.
const tick = () => new Promise(r => { const t = performance.now(), c = new MessageChannel(); c.port1.onmessage = () => performance.now() - t < 20 ? c.port2.postMessage(0) : (c.port1.close(), r()); c.port2.postMessage(0); });

async function boot() {
  const tier = small ? 1 : gpuTier();
  const bar = $('veil').querySelector('i'), step = async p => { bar.style.setProperty('--p', p + '%'); await tick(); };
  const canvas = $('view'); let world;
  await step(15);
  try { world = createWorld(canvas, { shadow: tier > 1 ? 4096 : 2048, snow: small ? 900 : 2400, msaa: 4, ao: tier > 1 ? 14 : 9 }); }
  catch (e) { $('veil').querySelector('p').textContent = 'This page draws a machine in 3D and needs WebGL 2, which this browser has switched off or does not support.'; bar.remove(); throw e; }
  await step(35);
  if (tier > 1) { DETAIL.bevel = 3; DETAIL.arc = .5; } else if (small) { DETAIL.bevel = 1; DETAIL.arc = 1.4; }
  const cal = calibrate(), machine = buildMachine({ cal, texScale: small ? 9 : tier > 1 ? 17 : 14, aniso: Math.min(16, world.renderer.capabilities.getMaxAnisotropy()) });
  world.scene.add(machine.root); await step(55);
  const sound = createSound();

  // --- state -------------------------------------------------------------------------
  let y = 0, push = 0, vel = 0, running = false, jump = null, raised = 0, ch = 0, wake = 2, ex = 0, exGoal = 0, auto = 0, cellOn = 0, cellMonth = 0;
  const gone = { ...machine.gone }, layerOff = {};
  const cam = { yaw: -12, pitch: 15, dist: 640, at: new THREE.Vector3(0, -112, 0) }, goal = { yaw: -12, pitch: 15, dist: 640, at: new THREE.Vector3(0, -112, 0) };
  const chapter = () => CHAPTERS[ch];
  const RESTORE = 3.4;                            // handle turns needed to bring it back

  // turn: handle turns. In the wreck, turning undoes time; afterwards it makes it.
  function turn(t) {
    if (!t) return; sound.start(); $('hint').classList.add('off'); jump = null;
    if (raised < 1) push += Math.abs(t); else push += t / RATE.a;
  }
  function go(to, seconds) { running = false; setPlay(); jump = { from: y, to, t: 0, d: seconds ?? clamp(1.4 + Math.log10(1 + Math.abs(to - y) * 12) * 1.5, 1.2, 6.5) }; if (still) jump.d = .01; sound.start(); }
  const now = () => toYears((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000 + 2440587.5);

  // --- chapters --------------------------------------------------------------------------
  const nav = $('dots');
  CHAPTERS.forEach((c, i) => i && nav.append(el('button', { type: 'button', ariaLabel: c.title, title: c.title, onclick: () => show(i) })));
  if (matchMedia('(pointer: coarse)').matches) $('hint').textContent = 'Drag in circles anywhere';
  function show(i, instant) {
    i = clamp(i, 0, CHAPTERS.length - 1); if (i > 0 && raised < 1) { raised = 1; push = 0; y = 0; settleRaise(); }
    if (CHAPTERS[i].id !== 'apart') survive = false; ch = i; const c = chapter(); document.body.dataset.ch = c.id; wake = 3; closeCard();
    const fill = () => {
      $('title').textContent = tour.on ? tour.step.title : c.title; $('text').replaceChildren(...(tour.on ? [tour.step.say] : c.text).map(t => el('p', { textContent: t }))); if (tour.on) { buildLive({}); if (c.live === 'eclipse') live = eclipseCell; } else buildLive(c); setLabels(c.labels ?? []);
      $('nextText').textContent = tour.on ? (tour.i === TOUR.length - 1 ? 'Finish' : 'Next') : i === 0 ? 'Restore it' : i === CHAPTERS.length - 1 ? 'Start again' : 'Next'; $('panel').classList.remove('swap'); $('panel').scrollTop = 0;
    };
    if (instant || still) fill(); else { $('panel').classList.add('swap'); clearTimeout(show.t); show.t = setTimeout(fill, 260); }
    [...nav.children].forEach((b, k) => k + 1 === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
    $('apart').textContent = c.explore ? 'Back to the story' : 'Take it apart'; $('hint').classList.toggle('off', i !== 0 || tour.on);
    const v = c.view, spin = Math.round((cam.yaw - v.yaw) / 360) * 360;
    goal.yaw = v.yaw + spin; goal.pitch = v.pitch; goal.dist = v.dist * fit(c); goal.at.set(...v.at); exGoal = c.ex ?? 0; machine.focus(c.focus ?? null); machine.hide(c.hide ?? []);
    for (const k in layerOff) delete layerOff[k];
    if (instant) { cam.yaw = goal.yaw; cam.pitch = goal.pitch; cam.dist = goal.dist; cam.at.copy(goal.at); ex = exGoal; for (const l in gone) machine.setGone(l, gone[l] = wantGone(l)); }
    if (c.id === 'today') go(now()); else if (Math.abs(y) > 400 && c.id !== 'apart' && c.id !== 'birthday') go(c.id === 'year' ? 0 : 1.2, 2.5);
    cellOn = 0;
    try { history.replaceState(null, '', i ? '#' + c.id : location.pathname + location.search); } catch { /* framed */ }
  }
  let lastStory = 1;
  const wantGone = l => layerOff[l] ?? (l === 'sky' ? (chapter().sky ? 0 : 1) : chapter().gone[l] ?? 0);
  $('next').onclick = () => { sound.start(); if (tour.on) tour.go(tour.i + 1); else if (ch === 0) { auto = 1; $('hint').classList.add('off'); } else if (ch === CHAPTERS.length - 1) { raised = 0; push = 0; y = 0; auto = 0; ex = 0; show(0, true); } else show(ch + 1); };
  $('prev').onclick = () => { if (tour.on) tour.go(tour.i - 1); else if (ch > 1) show(ch - 1); else { raised = 0; push = 0; y = 0; auto = 0; show(0, true); } };
  $('apart').onclick = () => { if (chapter().explore) show(lastStory); else { lastStory = ch; show(CHAPTERS.length - 1); } };
  // --- the guided tour: captions on a timer, long enough to read, that wait if you do
  const tour = {
    on: false, i: 0, t: 0, len: 1, held: false, get step() { return TOUR[this.i]; },
    start() { this.on = true; this.held = false; document.body.dataset.tour = 1; $('text').setAttribute('aria-live', 'polite'); sound.start(); const at = raised < 1 ? 0 : 2; this.go(at); },
    stop() { this.on = false; auto = 0; running = false; slow = 0; cruise = 0; delete document.body.dataset.tour; $('tour2').textContent = 'Guided tour'; $('text').removeAttribute('aria-live'); setPlay(); },
    hold(v) { this.held = v; $('hold').textContent = v ? 'Continue' : 'Pause'; if (raised < 1 && this.step.act === 'raise') auto = v ? 0 : 1; },
    go(i) {
      if (i < 0) i = 0; if (i >= TOUR.length) { this.stop(); show(AT('birthday')); return; }
      if (raised >= 1 && TOUR[i].ch === 'wreck') i = 2;
      const from = ch; this.i = i; this.t = 0; const q = this.step; this.len = Math.max(6, q.say.split(' ').length / 2.5 + 2.5); this.hold(false); running = false; cruise = 0; slow = 0; hot = null;
      if (AT(q.ch) !== from || i < 2) show(AT(q.ch)); else show(from);
      if (q.act === 'raise') auto = 1; if (q.act === 'run') cruise = q.ch === 'games' ? .3 : .16; if (q.act === 'slow') cruise = .032;
      if (q.act === 'mars') watchMars(); if (q.act === 'survives') { setTimeout(() => tour.on && tour.step === q && machine.focus(SURVIVES, true), still ? 0 : 700); }
      if (q.act === 'eclipse') setTimeout(() => { if (tour.on && tour.step === q) go(nextEclipse().at, 1.8); }, 1200);
      if (q.act === 'end') { this.stop(); show(AT('birthday')); }
    },
    tick(dt) { if (!this.on || this.held) return; if (this.step.act !== 'raise' && !(this.step.act === 'today' && jump)) this.t += dt; $('prog').firstElementChild.style.width = (this.step.act === 'raise' ? raised : Math.min(1, this.t / this.len)) * 100 + '%'; if (this.t >= this.len) this.go(this.i + 1); },
  };
  let cruise = 0;
  $('tour').onclick = $('tour2').onclick = () => { if (tour.on) { tour.stop(); show(ch); } else tour.start(); if (tour.on) $('tour2').textContent = 'Leave the tour'; };
  $('hold').onclick = () => tour.hold(!tour.held);
  $('sound').onclick = () => $('sound').setAttribute('aria-pressed', sound.toggle());
  const setPlay = () => { $('play').setAttribute('aria-pressed', running); $('play').querySelector('span').textContent = running ? 'Stop' : 'Run'; };
  $('play').onclick = () => { running = !running; jump = null; sound.start(); setPlay(); };
  const portrait = () => innerWidth <= 860 || innerWidth <= innerHeight;
  // keep the subject in the clear part of the screen, whatever its shape
  const fit = c => { const a = innerWidth / innerHeight; return portrait() ? (c.explore ? 1.45 : 1.44) * clamp(.8 / a, 1.5, 1.7) : clamp(1.76 / a, .95, 1.8); };
  const onHash = () => { const i = CHAPTERS.findIndex(c => '#' + c.id === location.hash); if (i > 0 && i !== ch) show(i, true); }; addEventListener('hashchange', onHash);

  // --- live panels ---------------------------------------------------------------------------
  let live = () => {};
  const syz = S.lunationNear(S.jd(-204, 4, 28)), K0 = Math.round(syz), GL = S.glyphs();
  function nextEclipse() {
    const m = y * MONTHS_PER_YEAR; let c = Math.floor(m / 223);
    for (let i = 0; i < 3; i++, c++) for (const g of GL) for (const kind of ['lunar', 'solar']) if (g[kind]) { const at = c * 223 + g.m - (kind === 'lunar' ? .5 : 0.02); if (at > m + .06) return { at: at / MONTHS_PER_YEAR, kind, month: g.m }; }
  }
  function realEclipse(q) { const j = toJD(q.at) + S.deltaT(toJD(q.at)), k = S.lunationNear(j), near = q.kind === 'lunar' ? Math.round(k - .5) + .5 : Math.round(k); return S.eclipse(near); }
  const eclipseCell = st => { const m = Math.floor(st.saros / 4 * 223) + 1; cellMonth = m; cellOn = GL.some(g => g.m === m) ? .5 : 0; };
  function buildLive(c) {
    const box = $('live'); box.replaceChildren(); live = () => {};
    if (c.sum) {
      const s = el('div', { className: 'sum' }), chip = ([id, n]) => { const b = el('button', { type: 'button', textContent: n, title: id }, ''); b.append(el('small', { textContent: id })); b.onmouseenter = b.onfocus = () => { hot = id; wake = 1; }; b.onmouseleave = b.onblur = () => { hot = null; wake = 1; }; return b; };
      if (c.sum.pre) s.append(el('b', { textContent: c.sum.pre + ' =' }));
      for (let i = 0; i < c.sum.parts.length; i += 2) { if (i) s.append(el('b', { textContent: '×' })); s.append(el('span', { className: 'f' }, chip(c.sum.parts[i]), chip(c.sum.parts[i + 1]))); }
      s.append(el('b', { textContent: '= ' + c.sum.out })); box.append(s);
    }
    if (c.live === 'wobble') {
      const cv = el('canvas', { className: 'plot' }), f = el('div', { className: 'fact' }), b = el('b'); f.append(b, 'compared with a Moon at steady speed'); box.append(f, cv, el('div', { className: 'key' }, el('span', { className: 'm', textContent: 'This machine' }), el('span', { textContent: 'The real Moon' })));
      live = st => { const d = (st.A.moon - st.A.moonMean) * 360; b.textContent = `${Math.abs(d).toFixed(1)}° ${d >= 0 ? 'ahead' : 'behind'}`; plot(cv); };
    }
    if (c.live === 'eclipse') {
      const f = el('div', { className: 'fact' }), b = el('b'), t = el('span'); f.append(b, t);
      box.append(f, el('button', { type: 'button', className: 'act', textContent: 'Go to the next warning', onclick: () => { const q = nextEclipse(); go(q.at, 1.6); hit = q; } })); let hit = null;
      live = st => {
        const month = Math.floor(st.saros / 4 * 223) + 1, g = GL.find(x => x.m === month); cellMonth = month; cellOn = g ? .5 : 0;
        b.className = g ? 'red' : ''; b.textContent = g ? (g.lunar && g.solar ? 'Σ Η: Moon and Sun' : g.lunar ? 'Σ: eclipse of the Moon' : 'Η: eclipse of the Sun') : 'No eclipse this month';
        if (!g) { hit = hit && Math.abs(hit.at - y) < .05 ? hit : null; t.textContent = `Month ${month} of 223`; return; }
        const bits = ['lunar', 'solar'].filter(k => g[k]).map(k => { const e = realEclipse({ at: (Math.floor(y * MONTHS_PER_YEAR / 223) * 223 + month - (k === 'lunar' ? .5 : 0)) / MONTHS_PER_YEAR, kind: k }); return e.type ? `a ${e.type} eclipse of the ${k === 'lunar' ? 'Moon' : 'Sun'} on ${S.dateName(e.jde - S.deltaT(e.jde))}` : `no eclipse of the ${k === 'lunar' ? 'Moon' : 'Sun'}`; });
        t.textContent = `Month ${month} of 223. ${GLYPHS_LEFT.has(month) ? 'This warning can still be read on the fragments.' : 'This warning is computed; that part of the dial is lost.'} The real sky: ${bits.join('; ')}.`;
      };
    }
    if (c.live === 'games') {
      const f = el('div', { className: 'fact' }), b = el('b'), t = el('span'); f.append(b, t); box.append(f, el('button', { type: 'button', className: 'act', textContent: 'Forward one year', onclick: () => go(y + 1, 1.8) }));
      const EN = { ΙΣΘΜΙΑ: 'Isthmian', ΟΛΥΜΠΙΑ: 'Olympic', ΝΕΜΕΑ: 'Nemean', ΝΑΑ: 'Naan', ΠΥΘΙΑ: 'Pythian', ΑΛΙΕΙΑ: 'Halieian' };
      live = st => { const q = Math.floor(((st.games % 1) + 1) % 1 * 4), g = GAMES[q]; b.textContent = `${EN[g[0]]} and ${EN[g[1]]} games`; t.textContent = `Year ${q + 1} of 4. Calendar month ${Math.floor(st.metonic / 5 * 235) + 1} of 235.`; };
    }
    if (c.live === 'planets') {
      const r = el('div', { className: 'rows' }), cells = {}, col = { mercury: '#2fb3a6', venus: '#2b62e0', mars: '#e0301c', jupiter: '#eef3f6', saturn: '#1b1822' };
      for (const p of PLANETS) { const i = el('i'); i.style.background = col[p]; cells[p] = el('span'); r.append(i, NAMES[p], cells[p]); }
      box.append(r, el('button', { type: 'button', className: 'act', textContent: 'Watch Mars turn back', onclick: watchMars }));
      live = st => { for (const p of PLANETS) { const back = planetAt(p, y + .002) < planetAt(p, y - .002); cells[p].textContent = sign(st[p]) + (back ? ', backwards' : ''); cells[p].className = back ? 'red' : ''; } };
    }
    if (c.live === 'today') {
      const mk = n => { const l = el('span'), s = el('div'), a = el('i'), b = el('i', { className: 'real' }), u = el('u'); s.append(u, a, b); return { l, s, a, b, u, row: el('div', { style: 'height:auto;border:0;margin:0' }) , label: el('label', { textContent: n }, '') }; };
      const sun = mk('Sun'), moon = mk('Moon'), w = el('div', { className: 'strip' }); for (const q of [sun, moon]) { q.label.append(q.l); w.append(q.label, q.s); }
      const f = el('div', { className: 'fact' }), b = el('b'), t = el('span'); f.append(b, t); f.style.marginTop = '0';
      box.append(w, el('div', { className: 'key' }, el('span', { className: 'm', textContent: 'This machine' }), el('span', { textContent: 'The real sky' })), f);
      live = st => {
        const j = toJD(y) + S.deltaT(toJD(y)), put = (q, m, r) => { const M = S.wrap(m * 360), d = S.diff(M, r), x = M / 3.6, X = r / 3.6; q.a.style.left = x + '%'; q.b.style.left = X + '%'; q.u.style.left = Math.min(x, X) + '%'; q.u.style.width = Math.abs(x - X) + '%'; q.l.textContent = `${Math.abs(d).toFixed(0)}° ${d < 0 ? 'behind' : 'ahead'}`; return d; };
        put(sun, st.sun, S.sun(j)); put(moon, st.moon, S.moon(j)); const laps = Math.abs(st.A.moonMean), slip = Math.abs(moonSlip(y));
        b.textContent = `${Math.floor(laps).toLocaleString('en')} laps of the Moon`; t.textContent = laps > 500 ? `and on average its pointer has slipped by ${slip.toFixed(0)}°, or ${(slip / 360).toFixed(2)} of one lap: about 1 part in ${(Math.round(laps * 360 / slip / 1000) * 1000).toLocaleString('en')}.` : 'since the machine was set.';
      };
    }
    if (c.live === 'birthday') birthday(box);
    if (c.explore) bench(box);
  }
  const planetAt = (p, u) => { const s = machine.planet(p, u); return u + cal.sun + s.out; }, marsAt = u => planetAt('mars', u);
  let slow = 0;
  function watchMars() { const v = u => marsAt(u + .002) - marsAt(u); let t = y + .1; while (v(t) < 0) t += .02; while (v(t) >= 0) t += .02; go(t - .12, 2.2); then = () => { slow = .42; }; }
  let then = null;                                // what to do when a jump lands
  function plot(cv) {
    const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const X = i => i / 120 * w, Y = d => h / 2 - d / 9 * h / 2, span = 2.2 / 12.37;
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 4); g.lineTo(w / 2, h - 4); g.stroke();
    const line = (f, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 120; i++) { const d = f(y + (i / 120 - .5) * span); g[i ? 'lineTo' : 'moveTo'](X(i), Y(d)); } g.stroke(); };
    line(u => { const j = toJD(u); return S.diff(S.moon(j + S.deltaT(j)), S.moonMean(j + S.deltaT(j))); }, '#fff', 1.8);
    line(u => { const A = machine.solveAt(u); return (A.moon - A.moonMean) * 360; }, '#ffc37d', 2.6);
    const A = machine.solveAt(y); g.fillStyle = '#ffc37d'; g.beginPath(); g.arc(w / 2, Y((A.moon - A.moonMean) * 360), 5, 0, TAU); g.fill();
  }
  // --- a birthday: what the machine shows for that date, beside the real sky at noon UT
  let born = '';
  const phaseName = d => ['new', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full', 'waning gibbous', 'last quarter', 'waning crescent'][Math.floor(S.wrap(d + 22.5) / 45)];
  const phaseIcon = d => { const a = S.wrap(d), k = Math.cos(a * Math.PI / 180), lit = a < 180, r = 16, w = Math.abs(k) * r; // lit limb plus the terminator's half-ellipse
    const x = `<svg viewBox="-17 -17 34 34" aria-hidden="true"><circle r="16" fill="#0a1a24" stroke="#fff" stroke-opacity=".5"/><path fill="#fff" d="M0 -${r}A${r} ${r} 0 0 ${lit ? 1 : 0} 0 ${r}A${w.toFixed(2)} ${r} 0 0 ${(k > 0) === lit ? 0 : 1} 0 -${r}Z"/></svg>`; const e = el('span'); e.innerHTML = x; return e.firstChild; };
  function birthday(box) {
    const today = new Date(), iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const form = el('form', { className: 'when' }), inp = el('input', { id: 'born', type: 'date', min: '1600-01-01', max: '2999-12-31', value: born || '', ariaLabel: 'Your birthday' }), msg = el('p', { className: 'small', textContent: 'The date stays in this browser. It is not sent or saved anywhere.' }), out = el('div');
    form.append(inp, el('button', { className: 'act', textContent: 'Wind to it' })); box.append(form, msg, out);
    let target = null;
    form.onsubmit = e => { e.preventDefault(); const m = inp.value.match(/^(\d{4})-(\d\d)-(\d\d)$/); if (!m) { msg.textContent = 'Pick a full date: day, month and year.'; return; } born = inp.value; target = toYears(S.jd(+m[1], +m[2], +m[3]) + .5); msg.textContent = born > iso ? 'A date still to come: here is what it predicts.' : 'The date stays in this browser. It is not sent or saved anywhere.'; out.replaceChildren(); shown = false; inp.blur(); go(target); };
    let shown = false;
    live = st => {
      if (target === null || jump || Math.abs(y - target) > 1e-6) { if (shown && !jump) { out.replaceChildren(); shown = false; target = null; } return; } if (shown) return; shown = true;
      const j = toJD(y) + S.deltaT(toJD(y)), real = { sun: S.sun(j), moon: S.moon(j) }; for (const p of PLANETS) real[p] = S.planet(p, j);
      const t = el('table', { className: 'sky' }), row = (tag, ...c) => el('tr', {}, ...c.map(x => el(tag, { textContent: x }))); t.append(row('th', '', 'Machine', 'Real sky', 'Off by'));
      for (const [k, n] of [['sun', 'Sun'], ['moon', 'Moon'], ...Object.entries(NAMES)]) { const n1 = k === 'sun' || k === 'moon' ? 1 : 0, m = +S.wrap(st[k] * 360).toFixed(n1), r = +real[k].toFixed(n1); t.append(row('td', n, place(m, n1), place(r, n1), `${Math.abs(S.diff(m, r)).toFixed(n1)}°`)); }
      const pm = (st.moon - st.sun) * 360, pr = real.moon - real.sun, moons = el('div', { className: 'moons' }, el('div', {}, phaseIcon(pm), el('span', { textContent: `Machine: ${phaseName(pm)}` })), el('div', {}, phaseIcon(pr), el('span', { textContent: `Real: ${phaseName(pr)}` })));
      const slip = Math.abs(moonSlip(y)), days = slip / 13.17636;
      out.append(t, moons, el('p', { className: 'small', textContent: `After ${Math.floor(y).toLocaleString('en')} years the Moon pointer has slipped ${slip.toFixed(0)}° on average, about ${days.toFixed(1)} days’ travel, and the Sun ${Math.abs(sunSlip(y)).toFixed(0)}°. The planets were rough even when it was new: Mars was typically 10° out, and 33° at worst. Real positions are for noon, Greenwich time; the Moon moves about 13° a day.` }));
    };
  }

  // --- one gear, explained ------------------------------------------------------------------------
  // Follow the drive back to the handle: the wheel that turns this one, or the wheel on
  // the same axle that is itself driven.
  const driver = Object.fromEntries(MESHES.map(([a, b]) => [b, a])); driver.b1 = 'a1'; driver.k2 = 'k1'; for (const p of ['mars', 'jupiter', 'saturn']) driver[`${p}-5`] = `${p}-4`;
  for (const p of PLANETS) driver[`${p}-1`] = 'b1';
  function chain(id) { const out = [id]; for (let n = 0; n < 24 && id && id !== 'a1'; n++) { let up = driver[id]; if (!up) { const g = byId[id]; up = GEARS.find(q => q.id !== id && q.spin === g.spin && q.frame === g.frame && q.planet === g.planet && (driver[q.id] || q.id === 'b1'))?.id; } if (!up || out.includes(up)) break; out.unshift(up); id = up; } return out; }
  const label = id => byId[id]?.planet ? `${NAMES[byId[id].planet]} ${byId[id].teeth}` : id;
  const status = g => g.id === 'venus-4' ? 'Probably the 63-tooth gear in Fragment D' : SURVIVES.includes(g.id) ? `Survives, in Fragment ${g.id === 'o1' ? 'B' : 'A'}` : g.planet || g.fixed ? 'Lost. Design proposed in 2021' : 'Lost. Supplied by modern reconstruction';
  function openCard(g) {
    if (g.id.endsWith('bar')) return; const c = $('card'), path = g.fixed ? [g.id] : chain(g.id), d = describe(g), drives = MESHES.filter(m => m[0] === g.id).map(m => label(m[1])), facts = el('dl');
    const add = (k, v) => v && facts.append(el('dt', { textContent: k }), el('dd', { textContent: v })); add('Teeth', String(g.teeth)); add('Evidence', status(g)); if (!g.planet && !g.fixed) add('One turn', period(g.id === 'a1' ? RATE.a : spinRate(g))); add('Turns', drives.join(', '));
    const x = el('button', { type: 'button', className: 'x', ariaLabel: 'Close', onclick: closeCard }); x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    c.replaceChildren(x, el('h2', { textContent: g.planet ? `${NAMES[g.planet]} gear` : g.fixed ? 'Fixed gear' : g.id }), el('p', { textContent: d[1] }), facts); if (path.length > 1) c.append(el('p', { textContent: 'From the handle to here:', style: 'margin:12px 0 0' }), el('ol', {}, ...path.map(id => el('li', { textContent: label(id) }))));
    c.hidden = false; machine.focus(path); wake = 2; card = true;
  }
  let card = false; function closeCard() { if (!card) return; card = false; $('card').hidden = true; machine.focus(chapter().focus ?? (survive ? SURVIVES : null), survive); wake = 2; }
  let survive = false;
  function bench(box) {
    const r = el('input', { type: 'range', id: 'spread', min: 0, max: 1, step: .001, value: chapter().ex ?? 0 }); r.oninput = () => { exGoal = +r.value; if (exGoal > .25 && !('case' in layerOff)) set('case', 1); wake = 1; };
    const chips = el('div', { className: 'chips' }), L = [['case', 'Case', ['case']], ['front', 'Front dial', ['front', 'cosmos']], ['planets', 'Lost planet gears', ['planets']], ['plate', 'Main plate', ['plate']], ['back', 'Back dial', ['back', 'backdials']]], btn = {};
    const set = (id, off) => { const q = L.find(l => l[0] === id); for (const k of q[2]) layerOff[k] = off; btn[id].setAttribute('aria-pressed', !off); wake = 2; };
    for (const [id, name, ks] of L) { btn[id] = el('button', { type: 'button', textContent: name, onclick: () => set(id, btn[id].getAttribute('aria-pressed') === 'true' ? 1 : 0) }); btn[id].setAttribute('aria-pressed', !(chapter().gone[ks[0]] ?? 0)); chips.append(btn[id]); }
    const form = el('form', { className: 'go' }), inp = el('input', { id: 'year', type: 'text', placeholder: 'Go to a year, like 44 BC', autocomplete: 'off', ariaLabel: 'Go to a year' }), note = el('p', { id: 'note' }); form.append(inp, el('button', { className: 'act', textContent: 'Go' }));
    form.onsubmit = e => { e.preventDefault(); const m = inp.value.trim().match(/^(ad\s*)?(-?\d{1,4})\s*(bc|bce|ad|ce)?$/i); if (!m || +m[2] === 0) { note.textContent = 'Type a year such as 44 BC, 1066 or 2027.'; return; } let Y = +m[2]; if (/^b/i.test(m[3] ?? '')) Y = 1 - Y; else if (Y < 0) Y += 1; if (Y < -999 || Y > 4000) { note.textContent = 'Pick a year between 1000 BC and 4000.'; return; } note.textContent = ''; inp.blur(); go(toYears(S.jd(Y, 1, 1))); };
    const w = el('div', { id: 'bench' }); const only = el('div', { className: 'chips' }, el('button', { type: 'button', textContent: 'Show only what survives' })); only.firstChild.setAttribute('aria-pressed', survive); only.firstChild.onclick = () => { survive = !survive; only.firstChild.setAttribute('aria-pressed', survive); card = false; $('card').hidden = true; machine.focus(survive ? SURVIVES : null, survive); note.textContent = survive ? 'Bronze gears survive. White parts are reconstruction. The dials survive only in pieces.' : ''; wake = 2; };
    const src = el('details'), link = (t, href) => el('a', { textContent: t, href, target: '_blank', rel: 'noopener' }); src.append(el('summary', { textContent: 'What is known and what is guesswork' }),
      el('p', {}, 'Thirty gears survive. The 28 in the main trains are here at their X-ray-measured tooth counts, within 0.7 mm of their measured size, after ', link('Freeth and others, 2006', 'https://doi.org/10.1038/nature05357'), ' and ', link('2021', 'https://doi.org/10.1038/s41598-021-84310-w'), '. The 63-tooth gear stands in Venus’s train, where the 2021 paper puts it. The last, a tiny gear behind the Moon ball, is not shown.'),
      el('p', {}, 'Seven gears in those trains, and all the rest of the planet gearing, are lost and reconstructed. We left out two further guesses in the 2021 paper: a pointer for the Moon’s nodes and a correction to the Sun. For clarity, layers are spaced wider than the originals, which lie face to face, and the dial lettering is larger.'),
      el('p', {}, 'Eclipse warnings are computed with the rule in ', link('Freeth, 2014', 'https://doi.org/10.1371/journal.pone.0103275'), '. They match all 21 surviving ones, including their index letters. We checked them against NASA’s eclipse catalogue for 205 to 187 BC. The dial also misses 13 solar eclipses that happened somewhere on Earth.'),
      el('p', {}, 'The starting date, 205 BC, is argued by Carman and Evans (2014); other scholars prefer later ones. The real sky uses Jean Meeus’s formulas and JPL’s planet tables. The star almanac on the front is a plausible filling-in, not a transcription.'));
    w.append(el('label', { className: 's', htmlFor: 'spread', textContent: 'Spread the layers' }), r, chips, only, form, note, src); box.append(w);
  }

  // --- labels and the inspector -----------------------------------------------------------------
  let tags = [], hot = null, hover = null; const v3 = new THREE.Vector3();
  function setLabels(ids) { $('labels').replaceChildren(); tags = ids.map(id => { const s = el('span', { textContent: id === 'pin' ? 'pin in slot' : id.startsWith('real') ? id : `${id} · ${TEETH[id]}` }); $('labels').append(s); return { id, s }; }); }
  const period = rate => { const Y = 1 / Math.abs(rate); return Y < 1.5 ? `${(Y * 365.25).toFixed(Y < .2 ? 1 : 0)} days` : `${Y < 20 ? Y.toFixed(Y < 10 && Math.abs(Y - Math.round(Y)) > .02 ? 2 : 0) : Y.toFixed(0)} years`; };
  function describe(g) {
    if (g.planet) { const P = NAMES[g.planet]; if (g.id.endsWith('bar')) return [`${P}’s slotted bar`, 'A pin pushes it to and fro round the centre', 'Lost. Design proposed in 2021']; const st = byId[g.id]; const names = { g1: `First gear of the ${P} train`, idle: `${P} idler`, last: `Carries ${P}’s pin`, k2: `Carries ${P}’s slot`, out: `Turns ${P}’s ring` }; return [`${st.teeth} teeth`, names[g.spin], status(g)]; }
    if (g.fixed) return [`${g.teeth} teeth, fixed`, ROLE[g.id], status(g)];
    const r = g.id === 'a1' ? RATE.a : g.spin === 'k1' || g.spin === 'k2' ? RATE.k : g.spin === 'e16' ? RATE.e16 : RATE[g.spin];
    return [`${g.id}: ${g.teeth} teeth`, ROLE[g.id], `One turn in ${period(r)}. ${status(g)}`];
  }
  const RINGNAME = { sun: ['The Sun', 'ΗΛΙΟΣ, with a little golden sphere'], mercury: ['Mercury', 'ΣΤΙΛΒΩΝ, the gleaming one'], venus: ['Venus', 'ΦΩΣΦΟΡΟΣ, the light-bringer'], mars: ['Mars', 'ΠΥΡΟΕΙΣ, the fiery one'], jupiter: ['Jupiter', 'ΦΑΕΘΩΝ, the radiant one'], saturn: ['Saturn', 'ΦΑΙΝΩΝ, the shining one'] };

  // --- pointer --------------------------------------------------------------------------------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), touches = new Map(); let drag = null, pinch = 0, mid = null;
  function pick(x, z) {
    ndc.set(x / innerWidth * 2 - 1, 1 - z / innerHeight * 2); ray.setFromCamera(ndc, world.camera);
    for (const h of ray.intersectObject(machine.root, true)) {
      let o = h.object; if (!shown(o)) continue; const ud = o.userData;
      if (ud.crank) return { type: 'crank', h }; if (ud.gear) return { type: 'gear', gear: ud.gear, o, h }; if (ud.ring) return { type: 'ring', ring: ud.ring, h };
      if (o.parent?.userData.gear) return { type: 'gear', gear: o.parent.userData.gear, o: o.parent, h };
      if (ud.part && ['front', 'back', 'case', 'plate'].includes(ud.part.layer)) return { type: 'body', h };
    }
    return null;
  }
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // angle of the pointer about an axis, as seen on screen
  const about = (o, x, z) => { o.getWorldPosition(v3).project(world.camera); return Math.atan2(z - (1 - v3.y) / 2 * innerHeight, x - (v3.x + 1) / 2 * innerWidth); };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); sound.start(); tip(null);
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); mid = null; drag = null; press = null; return; }
    if (ch && (e.button === 2 || e.shiftKey)) { drag = { kind: 'pan', x: e.clientX, z: e.clientY }; canvas.className = 'turn'; return; }
    if (ch === 0) { if (tour.on && tour.i === 0) tour.go(1); drag = { kind: 'wind', x: e.clientX, z: e.clientY }; canvas.className = 'turn'; return; }
    if (tour.on) tour.hold(true); const q = pick(e.clientX, e.clientY); press = q?.type === 'gear' ? { g: q.gear, x: e.clientX, z: e.clientY } : null; const o = q && (q.type === 'crank' ? machine.crank : q.type === 'gear' && !q.gear.fixed && !q.gear.id.endsWith('bar') ? q.o : null);
    if (o) {
      const g = q.gear; let rate = RATE.a, face = 1; const toCam = world.camera.position.clone().sub(o.getWorldPosition(new THREE.Vector3()));
      if (q.type === 'crank' || g.id === 'a1') face = toCam.x > 0 ? 1 : -1; else { rate = spinRate(g); face = toCam.z > 0 ? 1 : -1; }
      drag = { kind: 'turn', o, rate, face, a: about(o, e.clientX, e.clientY), edge: q.type === 'crank' && Math.abs(toCam.x) < toCam.length() * .5, z: e.clientY };
    } else drag = { kind: 'orbit', x: e.clientX, z: e.clientY };
    canvas.className = 'turn';
  });
  const spinRate = g => { if (!g.planet) return g.spin === 'k1' || g.spin === 'k2' ? RATE.k : RATE[g.spin] ?? 1; const h = .001, s0 = machine.planet(g.planet, y), s1 = machine.planet(g.planet, y + h), k = g.spin; return 1 + (s1[k] - s0[k]) / h; };
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (ch) { zoom(pinch / d, mx, mz); if (mid) pan(mx - mid[0], mz - mid[1]); } mid = [mx, mz]; pinch = d; return; }
    if (!drag) { if (e.pointerType === 'mouse') hoverAt = [e.clientX, e.clientY]; return; }
    const dx = e.clientX - (drag.x ?? 0), dz = e.clientY - drag.z;
    if (drag.kind === 'wind') turn(Math.hypot(dx, dz) / 620);
    else if (drag.kind === 'pan') pan(dx, dz);
    else if (drag.kind === 'orbit') { const g = clamp(cam.dist / 400, .3, 1); goal.yaw -= dx * .28 * g; goal.pitch = clamp(goal.pitch + dz * .2 * g, -8, 84); wake = 1; }
    else if (drag.edge) turn(dz / 150 * drag.face);
    else {
      const a = about(drag.o, e.clientX, e.clientY); let d = a - drag.a; d -= Math.round(d / TAU) * TAU; drag.a = a;
      // clockwise on screen is a clockwise turn from the front, or the reverse from behind
      const years = clamp(d / TAU * drag.face / drag.rate, -1.2, 1.2); jump = null; then = null; $('hint').classList.add('off'); push += drag.o === machine.crank || drag.o === machine.gears.a1 ? d / TAU * drag.face / RATE.a : years; wake = 1;
    }
    drag.x = e.clientX; drag.z = e.clientY;
  });
  let press = null;
  const up = e => { if (press && e.type === 'pointerup' && Math.hypot(e.clientX - press.x, e.clientY - press.z) < 5) openCard(press.g); press = null; touches.delete(e.pointerId); if (!touches.size) { drag = null; canvas.className = ''; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { hoverAt = null; tip(null); });
  const FAR = () => Math.max(1900, chapter().view.dist * fit(chapter())), NEAR = 42;
  // Zoom about the point under the cursor, so you can go straight to a letter or a tooth.
  function zoom(k, x, z) {
    const d = clamp(goal.dist * k, NEAR, FAR()), f = d / goal.dist; if (x !== undefined && raised >= 1) { const q = pick(x, z); if (q && !drag) { spot.copy(q.h.point); goal.at.lerp(spot, 1 - f); } } goal.dist = d; wake = 1; if (tour.on) tour.hold(true);
    if (f > 1) { const c = chapter().view, full = c.dist * fit(chapter()), t = clamp((d - full * .75) / (full * .5), 0, 1) * .5; goal.at.lerp(spot.set(...c.at), t); }
  }
  const spot = new THREE.Vector3();
  // slide the view sideways: right-drag, shift-drag or two fingers
  function pan(dx, dz) { const s = 2 * Math.tan(12 * Math.PI / 180) * cam.dist / innerHeight, e = world.camera.matrixWorld.elements; for (const [i, v] of [[0, -dx], [4, dz]]) goal.at.add(spot.set(e[i], e[i + 1], e[i + 2]).multiplyScalar(v * s)); goal.at.clamp(LOW, HIGH); wake = 1; }
  const LOW = new THREE.Vector3(-150, -190, -260), HIGH = new THREE.Vector3(150, 190, 260);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('dblclick', e => { if (ch) zoom(e.shiftKey ? 2.2 : .45, e.clientX, e.clientY); });
  $('zin').onclick = () => zoom(.62, innerWidth * (portrait() ? .5 : .65), innerHeight * (portrait() ? .29 : .48)); $('zout').onclick = () => zoom(1.6);
  $('whole').onclick = () => { const v = chapter().view; goal.dist = v.dist * fit(chapter()); goal.at.set(...v.at); goal.pitch = v.pitch; goal.yaw = v.yaw + Math.round((cam.yaw - v.yaw) / 360) * 360; wake = 1; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode ? 24 : 1); if (ch === 0) turn(d / 900); else zoom(Math.exp(clamp(d, -240, 240) * .0013), e.clientX, e.clientY); }, { passive: false });
  let hoverAt = null, hoverT = 0;
  function tip(q, x, z) {
    const t = $('tip'), info = !q ? null : q.type === 'gear' ? describe(q.gear) : q.type === 'ring' ? [...RINGNAME[q.ring], `In ${sign(machine.state[q.ring])}`] : q.type === 'crank' ? ['The handle', 'Drag it round. One turn is about 79 days', ''] : null;
    hover = q?.type === 'gear' && info ? q.gear.id : null; canvas.classList.toggle('hand', !!info); t.classList.toggle('on', !!info); if (!info) return;
    t.replaceChildren(el('b', { textContent: info[0] }), info[1], el('em', { textContent: info[2] })); const w = t.offsetWidth, h = t.offsetHeight; t.style.transform = `translate(${clamp(x + 18, 8, innerWidth - w - 8)}px,${clamp(z + 18, 8, innerHeight - h - 8)}px)`;
  }

  // --- the ribbon and the keys -------------------------------------------------------------------------
  const rib = $('wheel'), rc = $('teeth'); let rd = null;
  rib.addEventListener('pointerdown', e => { rib.setPointerCapture(e.pointerId); rd = e.clientX; sound.start(); });
  rib.addEventListener('pointermove', e => { if (rd === null) return; turn((e.clientX - rd) / 190); rd = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) rib.addEventListener(n, () => rd = null);
  rib.addEventListener('wheel', e => { e.preventDefault(); turn((e.deltaY + e.deltaX) / 900); }, { passive: false });
  const keys = new Set();
  addEventListener('keydown', e => { if (/INPUT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range' || e.metaKey || e.ctrlKey || e.altKey) return; if (document.activeElement?.type === 'range' && e.key.startsWith('Arrow')) return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { keys.add(e.key); e.preventDefault(); sound.start(); $('hint').classList.add('off'); jump = null; wake = 1; } else if (e.key === 'PageDown' || e.key === 'n') $('next').click(); else if (e.key === 'PageUp' || e.key === 'p') $('prev').click(); else if (e.key === 'm') $('sound').click(); else if (e.key === 'Escape') closeCard(); else if (e.key === ' ' && ch && !/BUTTON/.test(document.activeElement?.tagName)) { e.preventDefault(); tour.on ? tour.hold(!tour.held) : $('play').click(); } });
  addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => { keys.clear(); drag = null; touches.clear(); });
  function ribbon() {
    const r = Math.min(2, devicePixelRatio || 1), w = rc.clientWidth, h = rc.clientHeight; if (rc.width !== Math.round(w * r) || rc.height !== Math.round(h * r)) { rc.width = Math.round(w * r); rc.height = Math.round(h * r); }
    const g = rc.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const step = 13, off = ((raised < 1 ? raised * 60 : y * RATE.a * 190 / step) * step % step + step) % step;
    g.beginPath(); g.moveTo(0, h); for (let x = off - step * 2; x < w + step; x += step) { g.lineTo(x, 36); g.lineTo(x + step / 2, 21); } g.lineTo(w + step, 36); g.lineTo(w, h); g.closePath(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#ff6a4d'; g.beginPath(); g.moveTo(w / 2 - 6, 4); g.lineTo(w / 2 + 6, 4); g.lineTo(w / 2, 15); g.fill();
  }

  // --- raising the wreck ----------------------------------------------------------------------------------
  function settleRaise() {
    const q = raised, d = ease(.42, .96, q), t = 1 - ease(.22, .86, q); world.day = d; shared.uRestore.value = ease(.26, .97, q); shared.uReach.value = q >= .93 ? 999 : 70 + ease(.12, .93, q) * 285;
    machine.root.rotation.set(-t * .62, t * .34, t * .3); machine.root.position.y = -t * 112; shake = q < .12 ? Math.sin(q * 900) * .004 * Math.min(1, push * 30) : 0; machine.root.rotation.z += shake;
    machine.root.updateMatrixWorld(); shared.uMachineInv.value.copy(machine.root.matrixWorld).invert();
  }
  let shake = 0, stepping = false;

  // --- frame ------------------------------------------------------------------------------------------------
  let t0 = performance.now(), Q0 = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75), quality = tier > 1 ? Q0 : Math.min(Q0, small ? 1.3 : 1.25), slowN = 0, fastN = 0, fps = 0, lastDate = '', liveT = 0, shadeKey = '', odd = 0, still0 = 0, stillN = 0; const STILL = tier > 1 ? 48 : 28, SHARP = Math.min(2.5, devicePixelRatio || 1);   // exactly the screen's own pixels
  addEventListener('resize', () => { wake = 2; goal.dist = chapter().view.dist * fit(chapter()); });
  document.addEventListener('visibilitychange', () => { t0 = performance.now(); wake = 1; });
  function frame(ts) { requestAnimationFrame(frame); advance(ts); }
  function advance(ts) {
    const raw = (ts - t0) / 1000; t0 = ts; if (raw <= 0) return; const dt = Math.min(raw, .05), y0 = y;
    shared.uTime.value += still ? dt * .25 : dt;
    // time
    const held = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    if (raised < 1) {
      if (held) push += dt * .95; if (auto) push += dt * (still ? 4 : .72);
      const use = push * (1 - Math.exp(-dt * 7)); push -= use; const q0 = raised; raised = Math.min(1, raised + use / RESTORE); y = (1 - raised) * .72;
      if (raised > q0 || shared.uReach.value < 71) settleRaise(); sound.tick(use * 48, 1 - world.day);
      const g = CHAPTERS[1], k = ease(.35, 1, raised), v0 = CHAPTERS[0].view, v1 = g.view, f = lerp(fit(CHAPTERS[0]), fit(g), k);
      if (raised > q0) { goal.yaw = lerp(v0.yaw, v1.yaw, k); goal.pitch = lerp(v0.pitch, v1.pitch, k); goal.dist = (lerp(v0.dist, v1.dist, k) + 640 * Math.sin(Math.PI * ease(.25, 1, raised)) * (1 - .15 * k)) * f; goal.at.set(lerp(v0.at[0], v1.at[0], k), lerp(v0.at[1], v1.at[1], k), 0); }
      if (raised >= 1) { y = 0; push = 0; auto = 0; sound.bell(147); if (tour.on) tour.go(2); else show(1); } wake = 1;
    } else {
      if (held) push += held * dt * .55 / RATE.a * 1.6;
      if (jump) { jump.t += dt / jump.d; const e = ease(0, 1, jump.t); y = jump.from + (jump.to - jump.from) * e; if (jump.t >= 1) { y = jump.to; jump = null; if (then) { then(); then = null; } if (chapter().id !== 'planets') sound.bell(196); } }
      else if (cruise && tour.on && !tour.held) y += dt * cruise;
      else if (running) y += dt * (chapter().id === 'month' || chapter().id === 'speed' ? .035 : .11);
      else if (slow > 0) { const d = Math.min(slow, dt * .1); y += d; slow -= d; }
      const use = push * (1 - Math.exp(-dt * 9)); push -= use; if (Math.abs(push) < 1e-7) push = 0; y += use; if (use) slow = 0; y = clamp(y, -800, 3900);
      sound.tick((y - y0) * RATE.a * 48 * .5, 1 - world.day);
    }
    tour.tick(dt);
    // camera, layers
    const k = 1 - Math.exp(-dt * (still ? 30 : drag ? 14 : raised < 1 ? 4 : 3.2)), mv = Math.abs(goal.yaw - cam.yaw) + Math.abs(goal.pitch - cam.pitch) + Math.abs(goal.dist - cam.dist) * .1 + goal.at.distanceTo(cam.at) * .1 + Math.abs(exGoal - ex) * 60;
    cam.yaw += (goal.yaw - cam.yaw) * k; cam.pitch += (goal.pitch - cam.pitch) * k; cam.dist += (goal.dist - cam.dist) * k; cam.at.lerp(goal.at, k); ex += (exGoal - ex) * k; if (Math.abs(exGoal - ex) < .0004) ex = exGoal;
    let fading = 0; const c = chapter();
    for (const l in gone) { let g = wantGone(l); if (raised < 1) g = l === 'sky' ? 1 : ['case', 'front', 'cosmos', 'planets'].includes(l) ? (raised < .28 ? 1 : 0) : 0; const d = g - gone[l]; if (d) { gone[l] = Math.abs(d) < .01 || still || raised < 1 ? g : gone[l] + clamp(d, -dt * 3.4, dt * 3.4); fading = 1; machine.setGone(l, gone[l]); } }
    // a hovered tag or sum lights its gear
    const lit = hot ?? hover; for (const p of machine.parts) if (p.u && p.key) { const g = p.key === lit ? .10 : 0, u = p.u.uGlow; if (Math.abs(u.value - g) > .001) { u.value += (g - u.value) * Math.min(1, dt * 16); fading = 1; } }
    const op = c.id === 'eclipses' ? cellOn : 0; if (Math.abs(machine.cellShown - op) > .005) { machine.cellShown += (op - machine.cellShown) * Math.min(1, dt * 9); fading = 1; }
    if (mv > .004 || fading || y !== y0 || push || running || jump || raised < 1) wake = Math.max(wake, .3); wake -= dt;
    const active = wake > 0 || world.day < 1;
    if (hoverAt && !drag && Math.abs(ts - hoverT) > 60) { hoverT = ts; if (ch) tip(pick(...hoverAt), ...hoverAt); }
    ribbon(); const date = raised < 1 ? yearBack(raised) : S.dateName(toJD(y)); if (date !== lastDate) { $('date').textContent = lastDate = date; rib.setAttribute('aria-valuenow', S.calendar(toJD(y)).year); rib.setAttribute('aria-valuetext', date); }
    if (!active) {                                 // nothing moving: refine the picture, then rest
      still0 += raw; if (still0 > .06 && stillN < STILL && innerWidth === viewW && innerHeight === viewH) { if (!stillN) world.resize(innerWidth, innerHeight, small ? Math.min(2, SHARP) : SHARP); aimCamera(world.jitter(stillN), world.size[2]); world.render(stillN++); if (stillN === STILL) labels(innerWidth, innerHeight); } return;
    }
    still0 = stillN = 0;
    machine.explode(ex); machine.cull(shared.uReach.value < 330 ? 0 : Math.cos(cam.yaw * Math.PI / 180) > 0 ? 1 : -1); machine.settle(dt); const st = machine.pose(y); machine.lightCell(cellMonth, machine.cellShown); if (c.sky) { const j = toJD(y) + S.deltaT(toJD(y)); machine.setSky(S.sun(j), S.moon(j)); } if (Math.abs(ts - liveT) > 45) { live(st); liveT = ts; }
    const Y = cam.yaw * Math.PI / 180; world.resize(innerWidth, innerHeight, quality); viewW = innerWidth; viewH = innerHeight; aimCamera();
    world.setDay(world.day, ease(.25, -.25, Math.cos(Y))); const W = innerWidth, H = innerHeight, near = chapter().view.dist * fit(chapter()) * .6; const moved = world.aim(raised < 1 ? spot.set(0, 0, 0) : aimAt(), raised < 1 ? 900 : cam.dist); document.body.classList.toggle('close', ch > 0 && raised >= 1 && goal.dist < near && !tour.on);
    // shadows only change when something moves; on modest hardware, every other frame will do
    const sk = [moved, y, ex, raised, fading, c.id, Math.round(Math.cos(Y) * 12)].join(); odd ^= 1; if ((sk !== shadeKey || fading || moved) && (odd || tier > 1 || stepping || moved)) { shadeKey = sk; world.shadows(); }
    world.render(); labels(W, H);
    // hold the frame rate by trading pixels
    if (document.visibilityState === 'visible' && raw < .2 && !stepping) { fps = lerp(fps || 60, 1 / raw, .06); if (raw > .0245) { slowN++; fastN = 0; } else { fastN++; slowN = Math.max(0, slowN - .5); } if (slowN > 14 && quality > .85) { quality = Math.max(.85, quality * .86); slowN = 0; if (quality < Q0 * .8) world.setShadow(2048); } else if (fastN > 420 && quality < Q0 && raw < .0175) { quality = Math.min(Q0, quality * 1.08); fastN = 0; } }
  }
  let viewW = 0, viewH = 0;
  // Each chapter aims at its own dial. Zooming out from it slides the aim to the middle of
  // the machine, a touch high so the case clears the time bar, until all of it is in view.
  const aimed = new THREE.Vector3(), MIDDLE = new THREE.Vector3(0, -8, 0);
  function aimAt() { aimed.copy(cam.at); if (ch && raised >= 1) aimed.lerp(MIDDLE, ease(1.04, 1.75, cam.dist / (chapter().view.dist * fit(chapter())))); return aimed; }
  function aimCamera(j, ratio = 1) {
    const Y = cam.yaw * Math.PI / 180, P = cam.pitch * Math.PI / 180, C = world.camera, W = innerWidth, H = innerHeight, k = 1 - ease(.75, .4, cam.dist / (chapter().view.dist * fit(chapter()))); // centre the subject as you close in
    C.position.set(Math.sin(Y) * Math.cos(P), Math.sin(P), Math.cos(Y) * Math.cos(P)).multiplyScalar(cam.dist).add(aimAt()); C.position.y = Math.max(C.position.y, -160); C.lookAt(aimed); C.near = clamp(cam.dist * .12, 4, 40);
    const x = portrait() ? 0 : -W * (chapter().explore ? .145 : .19) * (ch ? k : 1), z = portrait() ? H * .215 : H * .02; C.setViewOffset(W, H, x + (j ? j[0] / ratio : 0), z + (j ? j[1] / ratio : 0), W, H); C.updateProjectionMatrix();
  }
  const yearBack = q => { const Y = Math.round(lerp(1901, -204, ease(.0, 1, q))); return S.yearName(Y > 0 ? Y : Y - 0); };
  function labels(W, H) {
    const placed = [];
    for (const t of tags) { const o = t.id === 'pin' ? machine.pinOf.k1 : machine.beads[t.id]?.m ?? machine.gears[t.id]; if (!o) continue; o.getWorldPosition(v3); const g = byId[t.id]; if (g && t.id !== 'a1') v3.y += chapter().below ? -g.r * 1.12 : g.r * .72; v3.project(world.camera); let x = (v3.x + 1) / 2 * W, z = (1 - v3.y) / 2 * H; const w = t.s.offsetWidth, h = 27; if (t.id.startsWith('real')) z -= 25; if (t.id === 'pin') { x -= w / 2 + 30; z -= 34; } x -= w / 2; z -= h / 2;
      for (let n = 0; n < 6; n++) { const b = placed.find(q => x < q[0] + q[2] + 4 && x + w + 4 > q[0] && z < q[1] + h + 3 && z + h + 3 > q[1]); if (!b) break; z = chapter().below ? b[1] + h + 4 : b[1] - h - 4; } placed.push([x, z, w]);
      t.s.style.transform = `translate(${x.toFixed(1)}px,${z.toFixed(1)}px)`; t.s.style.opacity = raised < 1 || ch === 0 ? 0 : 1; t.s.classList.toggle('hot', (hot ?? hover) === t.id); }
  }
  const link = location.hash; world.day = 0; machine.cellShown = 0; settleRaise(); show(0, true);
  machine.pose(.72); world.setDay(0);
  // compile on the driver's own threads where the browser allows, then wait for the engravings
  await world.renderer.compileAsync(world.scene, world.camera); await step(80); await machine.ready; await step(92);
  { const i = CHAPTERS.findIndex(c => '#' + c.id === link); if (i > 0) show(i, true); }
  // a republish reloads the page: come back to the same chapter and date
  const h = window.claude?.hot; h?.snapshot?.(() => ({ ch, y, born, up: raised >= 1 })); h?.ready?.(d => { if (d?.up) { born = String(d.born ?? ''); show(d.ch, true); jump = null; y = +d.y || 0; } });
  window.__machine = { workers, idle(n) { wake = 0; const f0 = stillN; for (let i = 0; i < n; i++) advance(t0 + 40); return [f0, stillN, world.size]; }, still() { wake = 0; stillN = 0; world.resize(innerWidth, innerHeight, small ? Math.min(2, SHARP) : SHARP); const a = performance.now(); for (let n = 0; n < STILL; n++) { aimCamera(world.jitter(n), world.size[2]); world.render(n); } const gl = world.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); stillN = STILL; return [STILL, (performance.now() - a) / STILL, world.size]; }, tour, openCard, chain, step(seconds, n = 12) { stepping = true; for (let i = 0; i < n; i++) { wake = 1; advance(t0 + seconds / n * 1000); } const a = performance.now(); wake = 1; advance(t0 + 16); stepping = false; const gl = world.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - a; }, get state() { return { y, raised, ch, fps, quality, jump: !!jump, size: world.size, info: world.renderer.info.render }; }, set raise(v) { raised = v; push = 0; settleRaise(); }, show, go, turn, goal, cam, machine, world };
  window.__machine.built = Math.round(performance.now());
  requestAnimationFrame(t => { const a = performance.now(); t0 = t; frame(t + 16); world.renderer.getContext().finish(); window.__machine.boot = [a, performance.now() - a].map(Math.round); $('veil').classList.add('off'); });
}
boot().catch(e => { console.error(e); const p = document.querySelector('#veil:not(.off) p'); if (p && !/WebGL/.test(p.textContent)) p.textContent = 'Something went wrong while building the machine. Reload the page to try again.'; });
