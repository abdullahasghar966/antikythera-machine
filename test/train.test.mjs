import assert from 'node:assert';
import * as G from '../js/train.js';
const eq=(q,n,d,name)=>{assert(q.n===n&&q.d===d,`${name}: got ${q.n}/${q.d}, want ${n}/${d}`);console.log('ok',name.padEnd(44),`${q.n}/${q.d}`)};
const R=G.RATES;
eq(R.moon,254,19,'Moon: sidereal months per year');
eq(G.sub(R.moon,R.b),235,19,'Moon phase: synodic months per year');
eq(R.n,-5,19,'Metonic: 5 turns in 19 years');
eq(R.o,1,4,'Games: 1 turn in 4 years, other way');
eq(R.q,-1,76,'Callippic: 1 turn in 76 years');
eq(G.mul(R.g,Q(1)),R.g.n,R.g.d,'Saros rate');
function Q(n,d){return G.Q(n,d)}
// Saros: 4 turns = 223 synodic months, i.e. rate = 4/(223/(235/19))
eq(R.g,-940,4237,'Saros: 4 turns in 223 months');
assert.deepEqual(R.g,G.neg(G.mul(Q(4,223),Q(235,19))));
eq(G.mul(R.i,G.Q(R.g.d,R.g.n)),1,12,'Exeligmos: 1/12 of Saros pointer');
const anom=G.sub(R.e25,R.e34); console.log('anomalistic months/year',-G.val(anom),'(sky 13.2555)'); 
console.log('apsides period, years',-1/G.val(R.e34),'(sky 8.85)');
console.log('crank: days per turn',365.25/G.val(R.a));
// exact: 239 anomalistic months in a 223-month Saros
eq(G.mul(anom,G.mul(Q(-1),G.Q(223*19,235))),239,1,'Saros holds 239 anomalistic months');
// numeric solve agrees with rates and wobble amplitude
let max=0;for(let y=0;y<9;y+=.001){const A=G.solve(y,{anomaly:.3});max=Math.max(max,Math.abs(A.moon-A.moonMean))}
console.log('pin-and-slot amplitude, degrees',max*360,'(sky 6.29, CT reading 6.5)');
assert(max*360>6.4&&max*360<6.7);
// planets
for(const p of G.PLANETS){const [s,yr]=G.PERIODS[p];const r=G.solvePlanet(p,yr,{[p]:0});
 assert(Math.abs(r.last-s)<1e-9,p+' '+r.last);
 // retrograde must exist
 let back=0,prev=null,N=20000;for(let i=0;i<=N;i++){const y=i/N*4;const o=y+G.solvePlanet(p,y,{[p]:0}).out;let dd=prev===null?0:o-prev;dd-=Math.round(dd);if(dd<0)back++;prev=o}
 console.log('ok',p,`${s} cycles in ${yr} years`,'retrograde share',(back/N*100).toFixed(1)+'%');assert(back>0)}

// outer planets: the gear output must equal the geometric theory, |Sun vector + orbit vector|
for(const p of ['mars','jupiter','saturn']){let w=0;for(let y=0;y<3;y+=.0137){const c=.123,r=G.solvePlanet(p,y,{[p]:c}),th=-(y*G.PERIODS[p][0]/G.PERIODS[p][1]+c)*2*Math.PI,a=G.ORBIT[p];const want=Math.atan2(a*Math.sin(th),1+a*Math.cos(th))/(2*Math.PI);let d=r.out-want;d-=Math.round(d);w=Math.max(w,Math.abs(d))}
 console.log('ok',p,'gears equal epicycle theory, worst',(w*360).toExponential(1),'deg');assert(w<1e-9)}
