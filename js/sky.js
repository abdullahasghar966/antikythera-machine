// The real sky, for checking the machine against. Sun and Moon after Meeus,
// "Astronomical Algorithms" (ch. 25, 47, 49, 54); planets from the JPL
// approximate elements valid 3000 BC to AD 3000. Longitudes are in degrees,
// geocentric, measured from the equinox of the date.
const R = Math.PI / 180, sin = d => Math.sin(d * R), cos = d => Math.cos(d * R);
export const wrap = d => ((d % 360) + 360) % 360;
export const diff = (a, b) => { const d = wrap(a - b); return d > 180 ? d - 360 : d; };

// --- dates -----------------------------------------------------------------
export function jd(year, month, day) {           // astronomical year; Julian before 1582-10-15
  const greg = year * 10000 + month * 100 + day >= 15821015;
  if (month < 3) { year--; month += 12; }
  const a = Math.floor(year / 100), b = greg ? 2 - a + Math.floor(a / 4) : 0;
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}
export function calendar(j) {
  const z = Math.floor(j + 0.5), f = j + 0.5 - z;
  let a = z;
  if (z >= 2299161) { const x = Math.floor((z - 1867216.25) / 36524.25); a = z + 1 + x - Math.floor(x / 4); }
  const b = a + 1524, c = Math.floor((b - 122.1) / 365.25), d = Math.floor(365.25 * c), e = Math.floor((b - d) / 30.6001);
  const month = e < 14 ? e - 1 : e - 13;
  return { year: month > 2 ? c - 4716 : c - 4715, month, day: b - d - Math.floor(30.6001 * e), hour: f * 24 };
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const yearName = y => y > 0 ? (y < 1000 ? `AD ${y}` : `${y}`) : `${1 - y} BC`;
export const dateName = j => { const c = calendar(j); return `${c.day} ${MONTHS[c.month - 1]} ${yearName(c.year)}`; };

// Earth's rotation has slowed: dynamical minus civil time, in days.
export function deltaT(j) {
  const y = 2000 + (j - 2451545) / 365.25; let s;
  if (y < -500) { const u = (y - 1820) / 100; s = -20 + 32 * u * u; }
  else if (y < 500) { const u = y / 100; s = 10583.6 - 1014.41 * u + 33.78311 * u ** 2 - 5.952053 * u ** 3 - 0.1798452 * u ** 4 + 0.022174192 * u ** 5 + 0.0090316521 * u ** 6; }
  else if (y < 1600) { const u = (y - 1000) / 100; s = 1574.2 - 556.01 * u + 71.23472 * u ** 2 + 0.319781 * u ** 3 - 0.8503463 * u ** 4 - 0.005050998 * u ** 5 + 0.0083572073 * u ** 6; }
  else if (y < 1950) { const u = (y - 1820) / 100; s = Math.max(-20 + 32 * u * u, 8); }
  else if (y < 2005) { const t = y - 2000; s = 63.86 + 0.3345 * t; }
  else { const t = y - 2000; s = 62.92 + 0.32217 * t + 0.005589 * t * t; }
  return s / 86400;
}

// --- Sun and Moon ------------------------------------------------------------
export function sun(jde) {
  const T = (jde - 2451545) / 36525;
  const L = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  return wrap(L + C - 0.00569);
}
export const sunMean = jde => { const T = (jde - 2451545) / 36525; return wrap(280.46646 + 36000.76983 * T + 0.0003032 * T * T); };
const MOON = [ // D, M, M', F, coefficient (1e-6 degrees)
  [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],
  [2,0,-2,0,58793],[2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],
  [0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],
  [4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],
  [2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],[2,0,-1,2,-2602],[2,-1,-2,0,2390],
  [1,0,1,0,-2348],[2,-2,0,0,2236],[0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048]];
export function moonArgs(jde) {
  const T = (jde - 2451545) / 36525, T2 = T * T, T3 = T2 * T;
  return { T,
    L: 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841,
    D: 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868,
    M: 357.5291092 + 35999.0502909 * T - 0.0001536 * T2,
    Mp: 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699,
    F: 93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 };
}
export function moon(jde) {
  const a = moonArgs(jde), E = 1 - 0.002516 * a.T - 0.0000074 * a.T * a.T;
  let s = 0;
  for (const [d, m, mp, f, c] of MOON) s += c * (m ? E ** Math.abs(m) : 1) * sin(d * a.D + m * a.M + mp * a.Mp + f * a.F);
  s += 3958 * sin(119.75 + 131.849 * a.T) + 1962 * sin(a.L - a.F);
  return wrap(a.L + s / 1e6);
}
export const moonMean = jde => wrap(moonArgs(jde).L);
export const moonAnomaly = jde => wrap(moonArgs(jde).Mp);

// --- planets -----------------------------------------------------------------
const EL = {
  mercury: [0.38709843, 0, 0.20563661, 0.00002123, 7.00559432, -0.00590158, 252.25166724, 149472.67486623, 77.45771895, 0.15940013, 48.33961819, -0.12214182],
  venus: [0.72332102, -0.00000026, 0.00676399, -0.00005107, 3.39777545, 0.00043494, 181.9797085, 58517.8156026, 131.76755713, 0.05679648, 76.67261496, -0.27274174],
  earth: [1.00000018, -0.00000003, 0.01673163, -0.00003661, -0.00054346, -0.01337178, 100.46691572, 35999.37306329, 102.93005885, 0.3179526, -5.11260389, -0.24123856],
  mars: [1.52371243, 0.00000097, 0.09336511, 0.00009149, 1.85181869, -0.00724757, -4.56813164, 19140.29934243, -23.91744784, 0.45223625, 49.71320984, -0.26852431],
  jupiter: [5.20248019, -0.00002864, 0.0485359, 0.00018026, 1.29861416, -0.00322699, 34.33479152, 3034.90371757, 14.27495244, 0.18199196, 100.29282654, 0.13024619, -0.00012452, 0.0606406, -0.35635438, 38.35125],
  saturn: [9.54149883, -0.00003065, 0.05550825, -0.00032044, 2.49424102, 0.00451969, 50.07571329, 1222.11494724, 92.86136063, 0.54179478, 113.63998702, -0.25015002, 0.00025899, -0.13434469, 0.87320147, 38.35125],
};
const helio = (name, T) => {
  const e = EL[name], at = i => e[i] + e[i + 1] * T, a = at(0), ec = at(2), I = at(4), w = at(8), O = at(10);
  let M = at(6) - w;
  if (e.length > 12) M += e[12] * T * T + e[13] * cos(e[15] * T) + e[14] * sin(e[15] * T);
  M = diff(M, 0);
  let E = M + ec / R * sin(M);
  for (let i = 0; i < 6; i++) E += (M - E + ec / R * sin(E)) / (1 - ec * cos(E));
  const x = a * (cos(E) - ec), y = a * Math.sqrt(1 - ec * ec) * sin(E), o = w - O;
  const X = cos(o) * x - sin(o) * y, Y = sin(o) * x + cos(o) * y;
  return [cos(O) * X - sin(O) * cos(I) * Y, sin(O) * X + cos(O) * cos(I) * Y];
};
const precession = T => 1.396971 * T + 0.0003086 * T * T;
export function planet(name, jde) {
  const T = (jde - 2451545) / 36525, p = helio(name, T), e = helio('earth', T);
  return wrap(Math.atan2(p[1] - e[1], p[0] - e[0]) / R + precession(T));
}
export function planetMean(name, jde) {          // mean heliocentric longitude of date
  const T = (jde - 2451545) / 36525; return wrap(EL[name][6] + EL[name][7] * T + precession(T));
}

// --- new and full moons, eclipses ----------------------------------------------
export const lunationNear = j => (j - 2451550.09766) / 29.530588861;
export function eclipse(k) {                     // k integer: new moon; k + 0.5: full moon
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, full = Math.abs(k - Math.floor(k) - 0.5) < 0.1;
  let j = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T2, Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3, O = 124.7746 - 1.56375588 * k + 0.0020672 * T2;
  const E = 1 - 0.002516 * T - 0.0000074 * T2, F1 = F - 0.02665 * sin(O), A1 = 299.77 + 0.107408 * k - 0.009173 * T2;
  j += (full ? -0.4065 : -0.4075) * sin(Mp) + (full ? 0.1727 : 0.1721) * E * sin(M) + 0.0161 * sin(2 * Mp) - 0.0097 * sin(2 * F1)
    + 0.0073 * E * sin(Mp - M) - 0.005 * E * sin(Mp + M) - 0.0023 * sin(Mp - 2 * F1) + 0.0021 * E * sin(2 * M)
    + 0.0012 * sin(Mp + 2 * F1) + 0.0006 * E * sin(2 * Mp + M) - 0.0004 * sin(3 * Mp) - 0.0003 * E * sin(M + 2 * F1)
    + 0.0003 * sin(A1) - 0.0002 * E * sin(M - 2 * F1) - 0.0002 * E * sin(2 * Mp - M) - 0.0002 * sin(O);
  const out = { jde: j, k, full, type: null };
  if (Math.abs(sin(F)) > 0.36) return out;
  const P = 0.207 * E * sin(M) + 0.0024 * E * sin(2 * M) - 0.0392 * sin(Mp) + 0.0116 * sin(2 * Mp) - 0.0073 * E * sin(Mp + M) + 0.0067 * E * sin(Mp - M) + 0.0118 * sin(2 * F1);
  const G = 5.2207 - 0.0048 * E * cos(M) + 0.002 * E * cos(2 * M) - 0.3299 * cos(Mp) - 0.006 * E * cos(Mp + M) + 0.0041 * E * cos(Mp - M);
  const g = (P * cos(F1) + G * sin(F1)) * (1 - 0.0048 * Math.abs(cos(F1)));
  const u = 0.0059 + 0.0046 * E * cos(M) - 0.0182 * cos(Mp) + 0.0004 * cos(2 * Mp) - 0.0005 * cos(M + Mp);
  out.gamma = g;
  const ag = Math.abs(g);
  if (full) {
    const pen = (1.5573 + u - ag) / 0.545, umb = (1.0128 - u - ag) / 0.545;
    out.mag = umb; out.type = umb >= 1 ? 'total' : umb > 0 ? 'partial' : pen > 0 ? 'penumbral' : null;
  } else if (ag < 1.5433 + u) {
    out.type = ag < 0.9972 ? (u < 0 ? 'total' : u > 0.0047 ? 'annular' : u < 0.00464 * Math.sqrt(1 - g * g) ? 'hybrid' : 'annular')
      : ag < 0.9972 + Math.abs(u) ? (u < 0 ? 'total' : 'annular') : 'partial';
  }
  return out;
}

// --- the Saros dial's glyphs ------------------------------------------------------
// Freeth's Eclipse Year Model (PLOS ONE, 2014). Count each month as 38 units of a
// 446-unit eclipse year whose nodes fall at 66 (Moon heading south) and 289 (north).
// A full Moon within 20 units of a node may be eclipsed, but never two months
// running; a new Moon may eclipse the Sun within 20 units on the northern side of
// the node, or 7 on the southern side.
export function glyphs() {
  const from = (x, node) => ((x - node + 223) % 446 + 446) % 446 - 223;
  const list = []; let wasLunar = false;
  for (let m = 1; m <= 223; m++) {
    const fm = 38 * (m - 1) + 17, nm = fm + 19;
    const lunar = !wasLunar && (Math.abs(from(fm, 66)) <= 20 || Math.abs(from(fm, 289)) <= 20);
    const s = from(nm, 66), n = from(nm, 289);
    const solar = (s < 0 ? s >= -20 : s <= 7) || (n > 0 ? n <= 20 : n >= -7);
    if (lunar || solar) list.push({ m, lunar, solar });
    wasLunar = lunar;
  }
  return list;
}
