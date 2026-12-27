// How the pointers were set on the day the machine was started. The epoch is the
// new Moon of late April 205 BC, two weeks before the full Moon of 12 May that opens
// the Saros dial (Carman & Evans 2014; Freeth 2014).
import * as S from './sky.js';
import { PLANETS, isInner } from './train.js';
export const YEAR = 365.25;                      // the Callippic year the dials assume
const k0 = Math.round(S.lunationNear(S.jd(-204, 4, 28)));
const jde0 = S.eclipse(k0).jde;
export const JD0 = jde0 - S.deltaT(jde0);
export const toJD = y => JD0 + y * YEAR, toYears = jd => (jd - JD0) / YEAR;
export function calibrate() {
  const sun = S.sunMean(jde0) / 360, cal = {
    sun, moon: S.moonMean(jde0) / 360, anomaly: S.moonAnomaly(jde0) / 360,
    metonic: 5 * (235 - 4) / 235,                // the calendar year began four months later
    games: -4 / 12.368 / 4, callippic: -4 / 940,
    day: y => { const d = toJD(y) - 1448638; return ((d % 365) + 365) % 365; },   // Egyptian day, counted from 1 Thoth 747 BC
  };
  for (const p of PLANETS) { const t = (S.planetMean(p, jde0) - S.sunMean(jde0)) / 360; cal[p] = isInner(p) ? t : -t; }
  return cal;
}

// How far the pointers have slipped since the start, in degrees, as running totals: a
// slip of more than a full turn is not wrapped back to a small number. Mean motions
// only, so the monthly and yearly wobbles (which the Moon train copies anyway) are out.
const L0 = S.moonArgs(jde0).L, H = j => { const T = (j - 2451545) / 36525; return 36000.76983 * T + 0.0003032 * T * T; };
const jdeAt = y => { const j = toJD(y); return j + S.deltaT(j); };
export const moonSlip = y => y * 254 / 19 * 360 - (S.moonArgs(jdeAt(y)).L - L0);
export const sunSlip = y => y * 360 - (H(jdeAt(y)) - H(jde0));
