// How good was the machine when new? Pointer minus real sky, 205-187 BC, daily samples.
import * as G from '../js/train.js';import * as S from '../js/sky.js';import * as C from '../js/calibrate.js';
const cal=C.calibrate(),st={};for(let d=0;d<6585;d+=1){const y=d/365.25,j=C.JD0+d,t=j+S.deltaT(j),A=G.solve(y,cal);const e={sun:S.diff((A.b+cal.sun)*360,S.sun(t)),moon:S.diff((A.moon+cal.moon)*360,S.moon(t)),moonNoPin:S.diff((A.moonMean+cal.moon)*360,S.moon(t))};for(const p of G.PLANETS)e[p]=S.diff((A.b+cal.sun+G.solvePlanet(p,y,cal).out)*360,S.planet(p,t));for(const k in e){const q=st[k]??={s:0,m:0,n:0};q.s+=e[k]**2;q.m=Math.max(q.m,Math.abs(e[k]));q.n++}}
for(const k in st)console.log(k.padEnd(10),'typical',Math.sqrt(st[k].s/st[k].n).toFixed(1)+'°','worst',st[k].m.toFixed(1)+'°');
