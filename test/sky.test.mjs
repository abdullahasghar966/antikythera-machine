import assert from 'node:assert';
import * as S from '../js/sky.js';
const near=(a,b,t,n)=>{const d=Math.abs(S.diff(a,b));console.log(d<t?'ok  ':'FAIL',n,a.toFixed(3),'want',b,);assert(d<t,n)};
assert.equal(S.jd(-4712,1,1.5),0);assert.equal(S.jd(2000,1,1.5),2451545);assert.equal(S.dateName(S.jd(-204,5,12)),'12 May 205 BC');
near(S.moon(2448724.5),133.1627,.01,'Moon 1992-04-12 (Meeus 47.a)');
near(S.sun(2448908.5),199.9073,.01,'Sun 1992-10-13 (Meeus 25.a)');
const J=2451545;near(S.planet('mercury',J),271.89,.1,'Mercury J2000');near(S.planet('venus',J),241.57,.1,'Venus J2000');near(S.planet('mars',J),327.96,.1,'Mars J2000');near(S.planet('jupiter',J),25.25,.2,'Jupiter J2000 (JPL error 0.17)');near(S.planet('saturn',J),40.4,.4,'Saturn J2000 (JPL nominal 0.28 heliocentric, larger from Earth)');
const gc=S.jd(2020,12,21.76);near(S.planet('jupiter',gc),S.planet('saturn',gc),.45,'Great conjunction 2020-12-21');
const E=(y,m,d,full,t)=>{const j=S.jd(y,m,d);let k=S.lunationNear(j);k=full?Math.round(k-.5)+.5:Math.round(k);const e=S.eclipse(k);const ok=e.type===t&&Math.abs(e.jde-S.deltaT(j)-j-.5)<1;console.log(ok?'ok  ':'FAIL',full?'lunar':'solar',S.dateName(e.jde-S.deltaT(j)),e.type,'γ',e.gamma?.toFixed(3));assert(ok)};
E(2009,7,22,0,'total');E(2024,4,8,0,'total');E(2026,8,12,0,'total');E(2027,8,2,0,'total');E(2023,10,14,0,'annular');E(2025,3,14,1,'total');E(2026,3,3,1,'total');E(-584,5,28,0,'total');E(-430,8,3,0,'annular');E(-412,8,27,1,'total');
// epoch
let k0=Math.round(S.lunationNear(S.jd(-204,5,12))-.5)+.5;const e0=S.eclipse(k0);console.log('Full Moon of month 1:',S.dateName(e0.jde-S.deltaT(e0.jde)),e0.type);
assert.equal(S.dateName(e0.jde-S.deltaT(e0.jde)),'12 May 205 BC');
// glyph model must reproduce the published totals and the months the paper names
const g=S.glyphs(),h=n=>g.find(x=>x.m===n);
const L=g.filter(x=>x.lunar).length,H=g.filter(x=>x.solar).length;
console.log('glyphs',g.length,'lunar',L,'solar',H,'(paper: 51, 38, 28)');
console.log(g.map(x=>x.m+(x.lunar?'Σ':'')+(x.solar?'Η':'')).join(' '));
assert.deepEqual([g.length,L,H],[51,38,28]);assert(h(13).solar&&h(78).solar&&h(137).lunar&&h(149).lunar&&h(149).solar);
// and how did the predictions do against the real sky, 205-187 BC?
let hitL=0,hitH=0,missL=0;const kn=k0-.5; // new moon that opens month 1
for(let m=1;m<=223;m++){const f=S.eclipse(kn+m-.5),n=S.eclipse(kn+m),q=h(m)||{};
 if(q.lunar&&f.type)hitL++;if(q.solar&&n.type)hitH++;if(!q.lunar&&f.type&&f.type!=='penumbral'){missL++}}
console.log(`205-187 BC: ${hitL}/${L} lunar predictions had an eclipse, ${hitH}/${H} solar; umbral lunar eclipses missed: ${missL}`);
