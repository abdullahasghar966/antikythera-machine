import assert from 'node:assert';
import * as L from '../js/layout.js';
import { RADII } from './evidence.mjs';
const {GEARS,MESHES,SHAFTS,byId,P,K,PLAN}=L;
let bad=0;const fail=m=>{bad++;console.log('CLASH',m)};
const meshed=new Set(MESHES.flatMap(([a,b])=>[a+'|'+b,b+'|'+a]));
const tip=g=>g.r+g.module*1.15;
// 1. meshes: exact centre distance, same module, same plane, same frame family
for(const [a,b] of MESHES){const A=byId[a],B=byId[b];let d=Math.hypot(A.x-B.x,A.y-B.y);
 if(A.frame==='e3'||B.frame==='e3'){const k=A.frame==='e3'?A:B;d=Math.hypot(k.x,k.y)} // e3 frame is centred on e
 const off=d-A.r-B.r;if(Math.abs(off)>.03)console.log(`mesh ${a}-${b} centres off by ${off.toFixed(3)} mm`);
 assert(Math.abs(off)<.26,`${a}-${b} ${off}`);assert.equal(A.module,B.module);assert.equal(A.z,B.z)}
// each surviving gear against its size measured on the fragments
{let worst=0,who='';for(const [id,r] of Object.entries(RADII)){const d=Math.abs(byId[id].r-r);if(d>worst){worst=d;who=id}}console.log('surviving gears within',worst.toFixed(2),'mm of the X-ray measurement (worst:',who+')');assert(worst<1)}
// 2. solids: gears and shafts as discs; anything in a moving frame sweeps an annulus
const C={e3:P.e,b1:P.b,case:[0,0]};
const solids=[...GEARS.map(g=>({id:g.id,x:g.x,y:g.y,R:tip(g),z0:g.z-g.th/2,z1:g.z+g.th/2,frame:g.frame,ring:g.style==='ring'?g.r-L.RIM:0,arb:g.frame+g.x.toFixed(2)+g.y.toFixed(2)})),
 ...SHAFTS.map(s=>({id:'shaft '+s.id,x:s.at[0],y:s.at[1],R:s.r,z0:s.z[0],z1:s.z[1],frame:s.frame||'case',ring:0,arb:(s.frame||'case')+s.at[0].toFixed(2)+s.at[1].toFixed(2)}))];
const minD=(a,b)=>{ if(a.frame===b.frame)return Math.hypot(a.x-b.x,a.y-b.y);
 // different frames: closest approach over all rotations of the moving one(s)
 const m=a.frame==='case'?b:a,f=m===a?b:a;const c=C[m.frame];const rho=Math.hypot(m.x,m.y);
 let fx=f.x,fy=f.y;if(f.frame!=='case')return 1e9; return Math.abs(Math.hypot(fx-c[0],fy-c[1])-rho)};
const fixCentre=(a,b)=>{const m=a.frame!=='case'?a:b,f=m===a?b:a;return f.frame==='case'&&m.frame!=='case'&&Math.hypot(f.x-C[m.frame][0],f.y-C[m.frame][1])<.01&&Math.hypot(m.x,m.y)<.01};
let n=0,tight=9,who='';
for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++){const a=solids[i],b=solids[j];
 if(a.z1<=b.z0+.05||b.z1<=a.z0+.05)continue; if((a.id==='b1'&&b.frame==='b1'&&b.id.startsWith('shaft'))||a.arb===b.arb||fixCentre(a,b)||meshed.has(a.id+'|'+b.id))continue;
 const d=minD(a,b);n++;
 for(const [r,o] of [[a,b],[b,a]])if(r.ring&&d+o.R<r.ring){ r._in=1 }
 const inside=(a.ring&&d+b.R<a.ring)||(b.ring&&d+a.R<b.ring);
 // a thing in the e3 frame circles inside ring e4: use its outer reach
 const e3in=(a.id==='e4'&&b.frame==='e3'&&Math.hypot(b.x,b.y)+b.R<a.ring)||(b.id==='e4'&&a.frame==='e3'&&Math.hypot(a.x,a.y)+a.R<b.ring);
 const g=d-a.R-b.R; if(inside||e3in)continue;
 if(g<.3)fail(`${a.id} / ${b.id}: gap ${g.toFixed(2)} mm`);else if(g<tight){tight=g;who=a.id+' / '+b.id}}
for(const g of GEARS)if(g.frame==='b1'&&Math.hypot(g.x,g.y)+tip(g)>61)fail(g.id+' reaches '+(Math.hypot(g.x,g.y)+tip(g)).toFixed(1)+' past the b1 rim');
for(const g of GEARS)if(g.frame==='case'&&(Math.abs(g.x)+tip(g)>86||Math.abs(g.y)+tip(g)>166))fail(g.id+' outside case');
{const k=byId.k2,out=K.pin+K.offset+.3+.95,root=k.r-k.module*1.22;if(out>root-.5)fail('k2 slot breaks into the teeth');for(const p of ['mars','jupiter','saturn']){const g=byId[p+'-5'],q=PLAN[p];const hi=q.pin+q.offset+.05+L.SLOT_W,lo=q.pin-q.offset-.05-L.SLOT_W;if(hi>g.r-g.module*1.22-.4)fail(p+' slot breaks into the teeth');if(lo<1)fail(p+' slot breaks into the axle: '+lo.toFixed(2))}}
console.log(GEARS.length,'gears,',MESHES.length,'meshes,',n,'neighbouring pairs checked, tightest gap',tight.toFixed(2),'mm:',who);
console.log(Object.fromEntries(Object.entries(P).map(([k,v])=>[k,v.map(x=>+x.toFixed(1)).join(',')])));
if(bad){console.log(bad,'clashes');process.exit(1)}
