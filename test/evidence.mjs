// Published evidence the machine is tested against.

// Glyphs that survive on fragments A, E and F: month, letters, index letter. Standard
// numbering, from table 3 of Voulgaris et al. 2021 (after Iversen & Jones 2019).
// Month 73 is damaged and its reading disputed. That paper itself argues the whole
// numbering should be shifted by one; we keep the standard one.
export const GLYPHS = [[8,'ΣΗ','Β'],[13,'Η','Γ'],[20,'Σ','Ε'],[25,'Η','Ζ'],[26,'Σ','Η'],[61,'Σ','Ο'],[67,'Σ','Π'],[72,'Η','Ρ'],[73,'?','Σ'],[78,'Η','Τ'],[79,'Σ','Υ'],
  [114,'Σ','Γ'],[119,'Η','Δ'],[120,'Σ','Ε'],[125,'ΣΗ','Ζ'],[131,'ΣΗ','Η'],[137,'ΣΗ','Θ'],[172,'ΣΗ','Π'],[178,'ΣΗ','Ρ'],[184,'ΣΗ','Σ'],[190,'Σ','Τ']];

// NASA Five Millennium catalogues (Espenak & Meeus), astronomical years. Type code's first letter.
const rows = s => s.trim().split(/\s*,\s*/).map(r => { const [y, m, d, t] = r.split(' '); return { y: +y, m: 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m) / 3 + 1, d: +d, t }; });
export const NASA_LUNAR = rows(`-204 Jun 11 P, -204 Dec 05 T, -203 May 31 T, -203 Nov 25 T, -202 May 20 P, -202 Nov 14 P, -201 Apr 10 N, -201 May 10 N, -201 Oct 04 N, -200 Mar 30 T, -200 Sep 22 P, -199 Mar 20 T, -199 Sep 12 T, -198 Mar 09 N, -198 Sep 01 P, -197 Jan 27 N, -197 Jul 24 N, -197 Aug 22 N, -196 Jan 16 P, -196 Jul 12 T, -195 Jan 05 T, -195 Jul 01 P, -195 Dec 25 P, -194 Jun 20 N, -194 Nov 16 N, -193 May 11 P, -193 Nov 05 P, -192 Apr 30 T, -192 Oct 24 T, -191 Apr 19 P, -191 Oct 13 P, -190 Mar 11 N, -190 Apr 09 N, -190 Sep 03 N, -190 Oct 02 N, -189 Feb 28 T, -189 Aug 23 T, -188 Feb 17 T, -188 Aug 12 T, -187 Feb 05 P, -187 Aug 01 N, -187 Dec 27 N, -186 Jun 22 N`);
export const NASA_SOLAR = rows(`-204 Jun 25 T, -204 Dec 20 P, -203 May 17 P, -203 Jun 15 P, -203 Nov 09 P, -202 May 06 H, -202 Oct 29 H, -201 Apr 25 A, -201 Oct 19 T, -200 Apr 13 A, -200 Oct 08 T, -199 Mar 04 P, -199 Aug 29 P, -198 Feb 22 T, -198 Aug 18 A, -197 Feb 11 T, -197 Aug 07 A, -196 Feb 01 P, -196 Jul 26 A, -196 Dec 22 P, -195 Jun 16 T, -195 Dec 11 A, -194 Jun 06 T, -194 Nov 30 A, -193 May 27 T, -193 Nov 19 A, -192 Apr 15 P, -192 May 15 P, -192 Oct 09 P, -192 Nov 07 P, -191 Apr 04 A, -191 Sep 29 T, -190 Mar 24 A, -190 Sep 18 A, -189 Mar 14 T, -189 Sep 07 A, -188 Feb 02 P, -188 Jul 28 P, -187 Jan 22 H, -187 Jul 17 T, -186 Jan 11 A`);

// Pitch radii in mm of the surviving gears, X-ray CT: Freeth et al. 2021, table S8.
export const RADII = { b1: 64.4, b2: 15.3, b3: 8.7, c1: 9.8, c2: 10.7, d1: 5.4, d2: 31.2, e1: 9.2, e2: 7.4, e3: 51.9, e4: 49.5, e5: 12.6, e6: 13.4, f1: 13.2, f2: 7.8, g1: 13.9, g2: 4.5, h1: 13.4, h2: 3.4, i1: 12.9, k1: 13.0, k2: 13.5, l1: 8.6, l2: 12.9, m1: 24.1, m2: 3.9, o1: 12.5 };
