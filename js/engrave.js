// Everything cut into the bronze: a small Hellenistic stroke alphabet and the
// dials drawn with it. Each function returns a two-channel map: red holds the distance
// to the nearest cut edge in mm, which the bronze shader turns into a groove that is
// sharp at any zoom; green holds plain coverage, used when the dial is far away.
import { DIAL, P } from './layout.js';
import { glyphs } from './sky.js';

// Letters on a unit cell, y down. Small round omicron and theta, splayed sigma,
// broken-bar alpha: the forms on the mechanism's own plates.
const L = {
  Α: ['M0 1L.42 0L.84 1M.17 .6L.42 .74L.67 .6', .84], Β: ['M0 0V1H.38Q.7 .98 .66 .72Q.62 .5 .3 .48H0M.3 .48Q.6 .44 .56 .2Q.52 0 .3 0H0', .68],
  Γ: ['M0 1V0H.6', .6], Δ: ['M0 1L.42 0L.84 1Z', .84], Ε: ['M.6 0H0V1H.6M0 .5H.46', .6], Ζ: ['M0 0H.62M.31 0V1M0 1H.62', .62],
  Η: ['M0 0V1M.68 0V1M0 .5H.68', .68], Θ: ['M.38 .12A.38 .38 0 1 1 .379 .12ZM.36 .5H.4', .76], Ι: ['M0 0V1', .02], Κ: ['M0 0V1M.6 .04L.02 .54L.62 1', .62],
  Λ: ['M0 1L.4 0L.8 1', .8], Μ: ['M0 1L.14 0L.46 .66L.78 0L.92 1', .92], Ν: ['M0 1V0L.7 .92V0', .7], Ξ: ['M0 0H.6M.1 .5H.5M0 1H.6', .6],
  Ο: ['M.34 .18A.33 .33 0 1 1 .339 .18Z', .68], Π: ['M0 1V0H.7V.74', .7], Ρ: ['M0 1V0H.3Q.62 .02 .6 .27Q.58 .52 .26 .52H0', .62], Σ: ['M.68 0H.02L.4 .48L0 1H.7', .7],
  Τ: ['M0 0H.72M.36 0V1', .72], Υ: ['M0 0L.36 .46L.72 0M.36 .46V1', .72], Φ: ['M.38 0V1M.38 .2A.36 .28 0 1 1 .379 .2Z', .76], Χ: ['M0 0L.68 1M.68 0L0 1', .68],
  Ψ: ['M0 .02Q.02 .56 .38 .56Q.74 .56 .76 .02M.38 0V1', .76], Ω: ['M0 .96H.26Q.02 .72 .04 .48Q.08 .16 .4 .16Q.72 .16 .76 .48Q.78 .72 .54 .96H.8', .8],
  Ϛ: ['M.62 .06Q.02 -.06 .04 .42Q.06 .72 .4 .74Q.56 .78 .5 1', .62],
  '¯': ['M0 -.34H.6', .6],                 // the bar over letters on their second time round
  '·': ['M.05 .5L.06 .5', .1], ' ': ['', .38],
};
const paths = {};
const TAU = Math.PI * 2;

export const REACH = .22;                        // mm of distance stored either side of an edge
const STEPS = 8;
class Sheet {
  // w, h in mm; origin at the centre, y up, as in the machine's own coordinates.
  constructor(w, h, scale) {
    this.w = w; this.h = h;
    [this.g, this.d] = [0, 1].map(() => {
      const c = Object.assign(typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) });
      const g = c.getContext('2d', { willReadFrequently: true, alpha: false }); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      g.setTransform(scale, 0, 0, scale, c.width / 2, c.height / 2); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; return g;
    });
    this.d.globalCompositeOperation = 'lighten';
  }
  // Stroke once for coverage, then as nested strokes from wide and dark to narrow and
  // light: the grey at any point is then its distance from the edge of the cut.
  paint(weight, draw) {
    draw(this.g, weight);
    for (let i = 0; i < STEPS; i++) {
      const off = REACH - (REACH + weight / 2) * i / (STEPS - .5), w = weight + 2 * off, v = Math.round(Math.min(1, .5 - .5 * off / REACH) * 255);
      if (w <= 0 || v <= 0) continue; this.d.strokeStyle = `rgb(${v},${v},${v})`; draw(this.d, w);
    }
  }
  width(s, size, track = .22) { let w = 0; for (const ch of s) w += ((L[ch] || L[' '])[1] + track) * size; return w - track * size; }
  // place: sets the transform for a letter whose cell starts at the origin
  letter(ch, size, weight, place) {
    const l = L[ch]; if (!l || !l[0]) return; const p = paths[ch] ??= new Path2D(l[0]);
    this.paint(weight, (g, w) => { g.save(); place(g); g.scale(size, size); g.lineWidth = w / size; g.stroke(p); g.restore(); });
  }
  // Straight text, (x, y) = baseline-left (align 0), centre (.5) or right (1).
  text(s, x, y, size, { align = 0, weight = size * .13, track = .22 } = {}) {
    let cx = x - this.width(s, size, track) * align;
    for (const ch of s) { const at = cx; this.letter(ch, size, weight, g => g.translate(at, -y - size)); cx += ((L[ch] || L[' '])[1] + track) * size; }
  }
  // Text on a circle about (ox, oy), centred on `turn` (turns clockwise from the top), feet towards the centre.
  arc(s, ox, oy, radius, turn, size, { weight = size * .13, track = .22 } = {}) {
    let a = turn * TAU - this.width(s, size, track) / 2 / radius;
    for (const ch of s) {
      const w = (L[ch] || L[' '])[1] * size, at = a + w / 2 / radius;
      this.letter(ch, size, weight, g => { g.translate(ox, -oy); g.rotate(at); g.translate(-w / 2, -radius - size); });
      a += (w + track * size) / radius;
    }
  }
  path(weight, trace) { this.paint(weight, (g, w) => { g.lineWidth = w; g.beginPath(); trace(g); g.stroke(); }); }
  circle(x, y, radius, weight) { this.path(weight, g => g.arc(x, -y, radius, 0, TAU)); }
  tick(ox, oy, r0, r1, turn, weight) { const s = Math.sin(turn * TAU), c = Math.cos(turn * TAU); this.path(weight, g => { g.moveTo(ox + s * r0, -(oy + c * r0)); g.lineTo(ox + s * r1, -(oy + c * r1)); }); }
  line(x0, y0, x1, y1, weight) { this.path(weight, g => { g.moveTo(x0, -y0); g.lineTo(x1, -y1); }); }
  rect(x, y, w, h, weight) { this.path(weight, g => g.rect(x, y, w, h)); }
  map() {
    const { width, height } = this.g.canvas, a = this.g.getImageData(0, 0, width, height).data, b = this.d.getImageData(0, 0, width, height).data, out = new Uint8Array(width * height * 2);
    for (let y = 0; y < height; y++) for (let x = 0, o = (height - 1 - y) * width * 2, i = y * width * 4; x < width; x++, o += 2, i += 4) { out[o] = b[i]; out[o + 1] = a[i]; }
    this.g.canvas.width = this.d.canvas.width = 0; this.g = this.d = null; return { data: out, width, height };
  }
}

// --- front ------------------------------------------------------------------------
const ZODIAC = ['ΚΡΙΟΣ', 'ΤΑΥΡΟΣ', 'ΔΙΔΥΜΟΙ', 'ΚΑΡΚΙΝΟΣ', 'ΛΕΩΝ', 'ΠΑΡΘΕΝΟΣ', 'ΧΗΛΑΙ', 'ΣΚΟΡΠΙΟΣ', 'ΤΟΞΟΤΗΣ', 'ΑΙΓΟΚΕΡΩΣ', 'ΥΔΡΟΧΟΟΣ', 'ΙΧΘΥΕΣ'];
export const EGYPT = ['ΘΩΘ', 'ΦΑΩΦΙ', 'ΑΘΥΡ', 'ΧΟΙΑΚ', 'ΤΥΒΙ', 'ΜΕΧΕΙΡ', 'ΦΑΜΕΝΩΘ', 'ΦΑΡΜΟΥΘΙ', 'ΠΑΧΩΝ', 'ΠΑΥΝΙ', 'ΕΠΕΙΦ', 'ΜΕΣΟΡΗ'];
const STARS = [
  ['ΚΡΙΟΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΙΣΗΜΕΡΙΑ ΕΑΡΙΝΗ', 'ΥΑΔΕΣ ΚΡΥΠΤΟΝΤΑΙ', 'ΤΑΥΡΟΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΛΥΡΑ ΕΠΙΤΕΛΛΕΙ ΕΣΠΕΡΙΑ', 'ΠΛΕΙΑΣ ΕΠΙΤΕΛΛΕΙ ΕΩΙΑ', 'ΥΑΣ ΕΠΙΤΕΛΛΕΙ ΕΩΙΑ', 'ΔΙΔΥΜΟΙ ΑΡΧΟΝΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΑΕΤΟΣ ΕΠΙΤΕΛΛΕΙ ΕΣΠΕΡΙΟΣ', 'ΑΡΚΤΟΥΡΟΣ ΔΥΝΕΙ ΕΩΙΟΣ'],
  ['ΚΑΡΚΙΝΟΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΤΡΟΠΑΙ ΘΕΡΙΝΑΙ', 'ΩΡΙΩΝ ΕΠΙΤΕΛΛΕΙ ΕΩΙΟΣ', 'ΚΥΩΝ ΕΠΙΤΕΛΛΕΙ ΕΩΙΟΣ', 'ΛΕΩΝ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΑΕΤΟΣ ΔΥΝΕΙ ΕΩΙΟΣ', 'ΠΑΡΘΕΝΟΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΛΥΡΑ ΔΥΝΕΙ ΕΩΙΑ', 'ΑΡΚΤΟΥΡΟΣ ΕΠΙΤΕΛΛΕΙ ΕΩΙΟΣ', 'ΑΙΞ ΕΠΙΤΕΛΛΕΙ ΕΣΠΕΡΙΑ'],
  ['ΧΗΛΑΙ ΑΡΧΟΝΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΙΣΗΜΕΡΙΑ ΦΘΙΝΟΠΩΡΙΝΗ', 'ΣΤΕΦΑΝΟΣ ΕΠΙΤΕΛΛΕΙ ΕΩΙΟΣ', 'ΣΚΟΡΠΙΟΣ ΑΡΧΕΤΑΙ ΑΝΑΤΕΛΛΕΙΝ', 'ΠΛΕΙΑΣ ΔΥΝΕΙ ΕΩΙΑ', 'ΥΑΣ ΔΥΝΕΙ ΕΩΙΑ', 'ΩΡΙΩΝ ΔΥΝΕΙ ΕΩΙΟΣ', 'ΤΟΞΟΤΗΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΚΥΩΝ ΔΥΝΕΙ ΕΩΙΟΣ'],
  ['ΑΙΓΟΚΕΡΩΣ ΑΡΧΕΤΑΙ ΑΝΑΤΕΛΛΕΙΝ', 'ΤΡΟΠΑΙ ΧΕΙΜΕΡΙΝΑΙ', 'ΑΕΤΟΣ ΕΠΙΤΕΛΛΕΙ ΕΩΙΟΣ', 'ΛΥΡΑ ΕΠΙΤΕΛΛΕΙ ΕΩΙΑ', 'ΥΔΡΟΧΟΟΣ ΑΡΧΕΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΛΥΡΑ ΔΥΝΕΙ ΕΣΠΕΡΙΑ', 'ΙΧΘΥΕΣ ΑΡΧΟΝΤΑΙ ΕΠΙΤΕΛΛΕΙΝ', 'ΑΡΚΤΟΥΡΟΣ ΕΠΙΤΕΛΛΕΙ ΕΣΠΕΡΙΟΣ', 'ΧΕΛΙΔΩΝ ΦΑΙΝΕΤΑΙ'],
];
const ABC = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
export const FRONT = { hole: 61, zodiac: [61.6, 70], calendar: [70.6, 79.6] };

export function frontPlate(scale) {
  const s = new Sheet(180, 340, scale), [r0, r1] = FRONT.zodiac;
  s.circle(0, 0, r0 + .5, .25); s.circle(0, 0, r1 - .15, .3); s.circle(0, 0, r0 + 3, .18); s.circle(0, 0, FRONT.calendar[1] + .5, .5);
  for (let d = 0; d < 360; d++) s.tick(0, 0, r0 + .5, r0 + (d % 30 ? d % 10 ? 1.6 : 2.4 : 8.2), d / 360, d % 30 ? .2 : .44);
  ZODIAC.forEach((z, i) => s.arc(z, 0, 0, r0 + 3.85, (i + .5) / 12, 3, { weight: .43, track: z.length > 7 ? .25 : .46 }));
  // the star almanac, keyed by letter
  let k = 0;
  STARS.forEach((col, i) => {
    const x = i % 2 ? 6 : -80, top = i < 2 ? 156 : -96;
    col.forEach((t, j) => { s.text(ABC[k++ % 24], x, top - j * 5.6 - 2.4, 2.6, { weight: .4 }); s.text(t, x + 5.5, top - j * 5.6 - 2.4, 2.2, { weight: .29, track: .26 }); });
  });
  for (const y of [92, -92]) s.line(-84, y > 0 ? 163 : -163, 84, y > 0 ? 163 : -163, .35);
  s.rect(-86, -166, 172, 332, .4);
  return s.map();
}
export function calendarRing(scale) {
  const s = new Sheet(162, 162, scale), [r0, r1] = FRONT.calendar;
  s.circle(0, 0, r0 + .4, .2); s.circle(0, 0, r1 - .4, .3); s.circle(0, 0, r1 - 2.6, .18);
  for (let d = 0; d < 365; d++) { const m = d % 30 === 0; s.tick(0, 0, m ? r0 + .4 : r1 - (d % 10 ? 1.9 : 2.6), r1 - .4, d / 365, m ? .44 : .19); }
  EGYPT.forEach((m, i) => s.arc(m, 0, 0, r0 + 1.35, (i * 30 + 15) / 365, 3.4, { weight: .47, track: .46 }));
  s.arc('ΕΠ', 0, 0, r0 + 1.8, 362.6 / 365, 1.7);
  return s.map();
}
// Planet rings, each in its own rest frame: the marker sits at the top.
export const RINGS = [
  { id: 'mercury', name: 'ΣΤΙΛΒΩΝ', r: [18, 24.2] }, { id: 'venus', name: 'ΦΩΣΦΟΡΟΣ', r: [24.8, 31] }, { id: 'sun', name: 'ΗΛΙΟΣ', r: [31.6, 38.4] },
  { id: 'mars', name: 'ΠΥΡΟΕΙΣ', r: [39, 45.2] }, { id: 'jupiter', name: 'ΦΑΕΘΩΝ', r: [45.8, 52] }, { id: 'saturn', name: 'ΦΑΙΝΩΝ', r: [52.6, 58.8] },
];
export function cosmosRings(scale) {
  const s = new Sheet(120, 120, scale);
  for (const q of RINGS) {
    const [a, b] = q.r, mid = (a + b) / 2;
    s.circle(0, 0, a + .45, .22); s.circle(0, 0, b - .45, .22);
    for (const t of [.25, .5, .75]) s.arc(q.name, 0, 0, mid - 1.6, t, 3.2, { weight: .5, track: .5 });
    for (const t of [.125, .375, .625, .875]) { s.tick(0, 0, mid - 1.1, mid + 1.1, t, .2); }
    // rays either side of the marker
    for (let i = 1; i < 6; i++) for (const d of [-1, 1]) s.tick(0, 0, a + 1.4, b - 1.4 - i * .25, d * (i * .9 + 2.6) / (TAU * mid), .2);
  }
  return s.map();
}

// --- back -------------------------------------------------------------------------
// The spirals are half-circles struck from two centres on the vertical midline, so
// each half turn steps outward by half a pitch. `t` counts turns from the start at
// the bottom, clockwise as seen from the back. Returns distance from the arbor.
export function spiral(dial, t) {
  const turns = dial === 'metonic' ? 5 : 4, [r0, r1] = DIAL[dial], pitch = (r1 - r0) / turns;
  const k = Math.floor(t + 1e-9), f = t - k, base = r0 + k * pitch;
  if (f <= .5) return base;
  const R = base + pitch / 2, oy = -pitch / 2, dx = Math.sin(f * TAU), dy = -Math.cos(f * TAU);   // from the bottom, clockwise
  return dy * oy + Math.sqrt(R * R - (oy * dx) ** 2);
}
const CORINTH = ['ΦΟΙΝΙΚΑΙΟΣ', 'ΚΡΑΝΕΙΟΣ', 'ΛΑΝΟΤΡΟΠΙΟΣ', 'ΜΑΧΑΝΕΥΣ', 'ΔΩΔΕΚΑΤΕΥΣ', 'ΕΥΚΛΕΙΟΣ', 'ΑΡΤΕΜΙΣΙΟΣ', 'ΨΥΔΡΕΥΣ', 'ΓΑΜΕΙΛΙΟΣ', 'ΑΓΡΙΑΝΙΟΣ', 'ΠΑΝΑΜΟΣ', 'ΑΠΕΛΛΑΙΟΣ'];
export const GAMES = [['ΙΣΘΜΙΑ', 'ΟΛΥΜΠΙΑ'], ['ΝΕΜΕΑ', 'ΝΑΑ'], ['ΙΣΘΜΙΑ', 'ΠΥΘΙΑ'], ['ΝΕΜΕΑ', 'ΑΛΙΕΙΑ']];
export function backPlate(scale) {
  const s = new Sheet(180, 340, scale), Y = DIAL.Y;
  for (const [dial, oy, cells, turns] of [['metonic', Y, 235, 5], ['saros', -Y, 223, 4]]) {
    const [r0, r1] = DIAL[dial], pitch = (r1 - r0) / turns;
    // the groove the pointer's pin runs in, then the inner and outer scale lines
    for (const [off, w] of [[0, .95], [pitch - .9, .24]]) {
      s.path(w, g => { for (let i = 0; i <= turns * 240; i++) {
        const t = i / 240, r = spiral(dial, Math.min(t, turns - 1e-6)) + off, a = t * TAU + Math.PI;
        g[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, -(oy + Math.cos(a) * r));
      } });
    }
    const per = cells / turns;
    for (let m = 0; m <= cells; m++) { const t = m / per, r = spiral(dial, Math.min(t, turns - 1e-6)); s.tick(0, oy, r + .5, r + pitch - .9, t + .5, .24); }
    if (dial === 'metonic') {
      // 235 months: nineteen years of twelve or thirteen, the thirteenth repeating a name
      const long = new Set([1, 4, 7, 9, 12, 15, 18]); let m = 0;
      for (let y = 1; y <= 19; y++) for (let i = 0, n = long.has(y) ? 13 : 12; i < n; i++, m++) {
        const t = (m + .5) / per, r = spiral(dial, t), name = CORINTH[Math.min(i, 11)], z = 1.02 + r * .0052;
        s.arc(name.slice(0, 5), 0, oy, r + pitch - 2.55, t + .5, z, { weight: z * .13, track: .19 }); s.arc(name.slice(5, 10), 0, oy, r + pitch - 4.35, t + .5, z, { weight: z * .13, track: .19 });
        if (i === 0) s.arc(num(y), 0, oy, r + 1.5, t + .5, 1.1);
      }
    } else {
      let k = 0;                              // each glyph carries an index letter, in order
      for (const q of glyphs()) {
        const t = (q.m - .5) / per, r = spiral(dial, t);
        const put = (ch, k) => s.arc(ch, 0, oy, r + pitch - 3.5 - k * 3.15, t + .5, 2.2, { weight: .4 });
        if (q.lunar) put('Σ', 0); if (q.solar) put('Η', q.lunar ? 1 : 0);
        s.arc(ABC[k % 24], 0, oy, r + 1.15, t + .5, .85, { weight: .16 }); if (k >= 24) s.arc('¯', 0, oy, r + 1.15, t + .5, .85, { weight: .16 }); k++;
      }
    }
  }
  // small dials: Games and Exeligmos to the viewer's right, Callippic to the left
  const gx = -P.o[0], cx = -P.q[0], ex = -P.i[0], small = (x, y, n, r = 10.8) => { s.circle(x, y, r, .3); s.circle(x, y, r - 3.4, .16); for (let i = 0; i < n; i++) s.tick(x, y, 1.5, r, i / n, .25); };
  small(gx, Y, 4); small(cx, Y, 4); small(ex, -Y, 3);
  GAMES.forEach(([a, b], i) => { const t = (i + .5) / 4; s.arc(a, gx, Y, 11.2, -t, 1.35, { weight: .24, track: .22 }); s.arc(b, gx, Y, 13.1, -t, 1.35, { weight: .24, track: .22 }); s.text(num(i + 1), gx - Math.sin(t * TAU) * 5, Y + Math.cos(t * TAU) * 5 - .8, 1.7, { align: .5 }); });
  ['Η', 'ΙϚ'].forEach((t, i) => s.text(t, ex + Math.sin((i + 1.5) / 3 * TAU) * 5, -Y + Math.cos((i + 1.5) / 3 * TAU) * 5 - .8, 1.7, { align: .5 }));
  s.text('ΤΗΣ ΣΕΛΗΝΗΣ', -83, -8, 1.9); s.text('ΤΟΥ ΗΛΙΟΥ', -83, -11.4, 1.9); s.text('ΕΚΛΕΙΨΕΙΣ', 83, -8, 1.9, { align: 1 }); s.text('ΣΚΓ', 83, -11.4, 1.9, { align: 1 });
  s.text('ΣΛΕ', -83, 158, 2.2); s.text('ΕΤΗ ΙΘ', 83, 158, 2.2, { align: 1 }); s.text('ΟϚ', -83, 153.6, 2.2);
  s.rect(-86, -166, 172, 332, .4);
  return s.map();
}
function num(n) { const o = ['', 'Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ϛ', 'Ζ', 'Η', 'Θ']; return n < 10 ? o[n] : 'Ι' + num(n - 10); }
