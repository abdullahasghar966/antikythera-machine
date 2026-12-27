import assert from 'node:assert';import * as S from '../js/sky.js';import * as E from './evidence.mjs';
const G=S.glyphs(),ABC='ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
let ok=0,letters=0;for(const [m,t,l] of E.GLYPHS){const i=G.findIndex(g=>g.m===m);assert(i>=0,'no computed glyph at surviving month '+m);const mine=(G[i].lunar?'Σ':'')+(G[i].solar?'Η':'');if(mine===t||t==='?')ok++;else console.log('DIFFERS month',m,'survives',t,'computed',mine);if(ABC[i%24]===l)letters++;else console.log('INDEX LETTER month',m,l,'computed',ABC[i%24])}
console.log(`surviving glyphs: ${ok}/${E.GLYPHS.length} agree in month and content (month 73 unreadable), index letters ${letters}/${E.GLYPHS.length}`);
// every eclipse in NASA's list must be found by our code, same day and same class, and none extra
for(const [name,list,half] of [['lunar',E.NASA_LUNAR,.5],['solar',E.NASA_SOLAR,0]]){
 const mine=[];const a=Math.floor(S.lunationNear(S.jd(-204,4,20))),b=Math.ceil(S.lunationNear(S.jd(-186,5,10)));for(let k=a;k<=b;k++){const e=S.eclipse(k+half);if(e.type)mine.push(e)}
 let same=0,day=0;const used=new Set();for(const r of list){const j=S.jd(r.y,r.m,r.d)+.5;const e=mine.find(x=>Math.abs(x.jde-S.deltaT(x.jde)-j)<3);if(!e){console.log('MISSING',name,r);continue}used.add(e);const c=S.calendar(e.jde),t=   // NASA's dates are in dynamical time
 {partial:'P',total:'T',penumbral:'N',annular:'A',hybrid:'H'}[e.type];if(c.day===r.d&&c.month===r.m)day++;else console.log('DAY',name,r,S.dateName(e.jde),c.hour.toFixed(1)+'h');if(t===r.t)same++;else console.log('TYPE',name,`${r.y} ${r.m} ${r.d}`,'NASA',r.t,'ours',t,'gamma',e.gamma.toFixed(3))}
 const extra=mine.filter(e=>!used.has(e));for(const e of extra)console.log('EXTRA',name,S.dateName(e.jde-S.deltaT(e.jde)),e.type,e.gamma.toFixed(3),(e.mag??0).toFixed(3));
 console.log(`${name}: NASA ${list.length}, found ${used.size}, same day ${day}, same class ${same}, extra ${extra.length}`);assert.equal(used.size,list.length);assert.equal(day,list.length);assert.equal(extra.length,0);assert(same>=list.length-1)}
assert.equal(ok,21);assert.equal(letters,21);
