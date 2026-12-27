// One material for the whole machine. A single dial, `restore`, takes it from a
// lump on the sea floor (0) to the day it was finished (1).
import * as THREE from 'three';
import { REACH } from './engrave.js';

// The same patterns for every visitor, on every visit.
let seed = 205; export const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Colour variation reads a small tiling lattice instead of hashing per pixel.
const lattice = (() => { const n = 32, d = new Uint8Array(n ** 3); for (let i = 0; i < d.length; i++) d[i] = random() * 256; const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();
// Corrosion reads gradient noise with its slope alongside (xyz = slope, w = height),
// baked once into a tiling block. Looking slopes up keeps bumps smooth at any zoom and
// spares the graphics driver a shader that took it seven seconds to compile.
const TILE = 8, GRID = 80;                        // noise cells per tile, texels per side
const relief = (() => {
  const G = new Float32Array(TILE ** 3 * 3); for (let i = 0; i < TILE ** 3; i++) { const z = random() * 2 - 1, a = random() * 6.2832, r = Math.sqrt(1 - z * z) * 1.5; G[i * 3] = Math.cos(a) * r; G[i * 3 + 1] = Math.sin(a) * r; G[i * 3 + 2] = z * 1.5; }
  const N = GRID, H = new Float32Array(N ** 3), fade = t => t * t * t * (t * (t * 6 - 15) + 10), ax = Array.from({ length: N }, (_, i) => { const x = i / N * TILE, c = Math.floor(x); return [c, (c + 1) % TILE, x - c, fade(x - c)]; });
  const dot = (i, j, k, x, y, z) => { const o = ((k * TILE + j) * TILE + i) * 3; return G[o] * x + G[o + 1] * y + G[o + 2] * z; }, mix = (a, b, t) => a + (b - a) * t;
  for (let k = 0, o = 0; k < N; k++) { const [k0, k1, z, w] = ax[k]; for (let j = 0; j < N; j++) { const [j0, j1, y, v] = ax[j]; for (let i = 0; i < N; i++, o++) { const [i0, i1, x, u] = ax[i];
    H[o] = mix(mix(mix(dot(i0, j0, k0, x, y, z), dot(i1, j0, k0, x - 1, y, z), u), mix(dot(i0, j1, k0, x, y - 1, z), dot(i1, j1, k0, x - 1, y - 1, z), u), v), mix(mix(dot(i0, j0, k1, x, y, z - 1), dot(i1, j0, k1, x - 1, y, z - 1), u), mix(dot(i0, j1, k1, x, y - 1, z - 1), dot(i1, j1, k1, x - 1, y - 1, z - 1), u), v), w); } } }
  const out = new Uint16Array(N ** 3 * 4), h = THREE.DataUtils.toHalfFloat, at = (i, j, k) => H[(((k + N) % N) * N + (j + N) % N) * N + (i + N) % N], s = N / TILE / 2;
  for (let k = 0, o = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) { out[o] = h((at(i + 1, j, k) - at(i - 1, j, k)) * s); out[o + 1] = h((at(i, j + 1, k) - at(i, j - 1, k)) * s); out[o + 2] = h((at(i, j, k + 1) - at(i, j, k - 1)) * s); out[o + 3] = h(at(i, j, k)); }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
})();
export const shared = {
  uRelief: { value: relief },
  uNoise: { value: lattice },
  uRestore: { value: 0 }, uReach: { value: 40 }, uSea: { value: 1 }, uTime: { value: 0 }, uMachineInv: { value: new THREE.Matrix4() },
};
export const NOISE = /* glsl */`
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
uniform highp sampler3D uNoise;
float tn(vec3 p){ vec3 i = floor(p), f = fract(p); return textureLod(uNoise, (i + f*f*(3.-2.*f) + .5) / 32., 0.).r; }
float tfbm(vec3 p){ return tn(p) * .5 + tn(p * 2.03 + 7.1) * .25 + tn(p * 4.12 + 21.5) * .19; }
float fbm(vec3 p){ float a = 0., w = .5; for(int i=0;i<4;i++){ a += w*vnoise(p); p = p*2.03 + 7.1; w *= .5; } return a; }
`;
export const CAUSTIC = /* glsl */`
float caustic(vec3 w, float t){
  vec2 p = w.xz * .0165 + w.y * .009; float c = 0.;
  for (int i = 0; i < 3; i++) { float k = float(i) + 1.;
    p += vec2(sin(p.y * 1.7 + t * .5 * k + k * 2.), cos(p.x * 1.5 - t * .43 * k + k)) * .55 / k;
    c += pow(1. - abs(sin(p.x * 1.9 + k) * cos(p.y * 1.6 - k)), 7.) ; p *= 1.31; }
  return .42 + c * .62;
}`;

const FRAG_HEAD = /* glsl */`
uniform float uRestore, uReach, uSea, uTime, uFocus, uGlow, uGone, uSeed, uTone, uPolish; uniform sampler2D uCut; uniform vec3 uTint;
varying vec3 vO, vM, vW; varying vec3 vNo; varying vec2 vCut;
${NOISE}${CAUSTIC}
vec4 gRelief; float gCorr, gCut, gCrust, gFoot, gLost; vec2 gSlope; uniform mat3 normalMatrix; uniform float uBrushed, uLift, uClean; uniform vec3 uSheet;
// Every bump below is an exact slope in object space rather than a difference between
// neighbouring pixels, and each layer fades out as it nears the size of a pixel. So
// zooming in reveals finer marks, and nothing turns to blocks or sparkle.
float seen(float freq){ return 1. - smoothstep(.22, .6, freq * gFoot); }
float h11(float x){ x = fract(x * .1031); x *= x + 33.33; x *= x + x; return fract(x); }
float line1(float x){ float i = floor(x), f = x - i; return (h11(i + 1. + uSeed) - h11(i + uSeed)) * 6. * f * (1. - f); }
float marks(float x){ float s = 0., f = 1.7, a = .018; gLost = 0.;
  for (int i = 0; i < 5; i++) { float w = seen(f); s += line1(x * f + float(i) * 37.) * a * w; gLost += a * a * (1. - w); f *= 2.9; a *= .92; } return s; }
// Layers of baked noise, each turned so no grid shows. xyz = slope per mm, w = height.
uniform highp sampler3D uRelief;
const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
vec4 layers(vec3 p, float f, float a, int n){
  vec4 s = vec4(0.); mat3 m = mat3(1.);
  for (int i = 0; i < 5; i++) { if (i >= n) break; vec4 t = textureLod(uRelief, (m * p * f + float(i) * 1.37) / 8., 0.); float w = a * seen(f); s += vec4((t.xyz * m) * f, t.w) * w; m = TURN * m; f *= 2.17; a *= .5; } return s; }
vec4 crust(vec3 p){ p += uSeed; return layers(p, .1, 1.45, 3) + layers(p + 31., .93, .29, 4); }
vec3 tilt(vec3 n, vec3 g){ return normalize(n - normalMatrix * g * (gl_FrontFacing ? 1. : -1.)); }
`;
const FRAG_CUT = /* glsl */`
if (uGone > .001) { float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (ign < uGone * 1.02) discard; }
float mEdge = 1.;
if (uReach < 400.) {
  // what survives is a slab around the main drive wheel; the rest grows back
  vec3 q = vM - vec3(-6., -4., -9.); q.z *= q.z > 0. ? 1.9 + 3.4 * (1. - smoothstep(110., 270., uReach)) : 1.9;   // the lost front grows back last
  float edge = uReach - length(q) + (tfbm(vM * .035) - .47) * 66. + (tn(vM * .3) - .5) * 7.;
  if (edge < 0.) discard; mEdge = smoothstep(0., 16., edge);
}`;
const FRAG_COLOR = /* glsl */`
float n1 = tfbm(vO * .06 + uSeed), n2 = tfbm(vO * .23 + uSeed * 1.7), n3 = tfbm(vO * .021 + uSeed * 2.3), raw = 1. - uRestore;
gCorr = clamp(raw * 1.5 - .25 + (n1 - .5) * 1.1 * raw + (1. - mEdge) * .7 * step(.02, raw), 0., 1.);
gFoot = max(length(dFdx(vO)), length(dFdy(vO))); gSlope = vec2(0.); gLost = 0.;
#ifdef CUT
  {
    vec2 size = vec2(textureSize(uCut, 0)), e = 1. / size, c = texture2D(uCut, vCut).rg; float far = smoothstep(.7, 1.7, length(fwidth(vCut * size)) * .7), face = step(.5, abs(vNo.z));
    float d = (c.r - .5) * REACH2, aa = max(gFoot * .75, .008);          // mm inside the cut
    gCut = mix(smoothstep(-aa, aa, d), smoothstep(0., .27, c.g), far) * face;
    // a rounded groove: slope follows the direction to the nearest edge
    vec2 g = vec2(texture2D(uCut, vCut + vec2(e.x, 0.)).r - texture2D(uCut, vCut - vec2(e.x, 0.)).r, texture2D(uCut, vCut + vec2(0., e.y)).r - texture2D(uCut, vCut - vec2(0., e.y)).r);
    g *= REACH2 / (2. * uSheet.xy * e); float s = smoothstep(-.03, .02, d) * (1. - smoothstep(.02, .16, d));
    gSlope = -g * s * mix(1.05, .22, far) * face;
  }
#else
  gCut = 0.;
#endif
float grime = smoothstep(.3, .8, n3) * .24 + smoothstep(.4, .9, n1) * .12 + smoothstep(.35, .9, n2) * .08; grime *= 1. - uClean;
vec3 metal = mix(vec3(.93, .565, .225), vec3(.80, .40, .175), uTone) * (1. - grime * .6);
metal = mix(metal, metal * vec3(.055, .042, .036), gCut * .97) * uTint;
if (gCorr > .02) {
  // malachite over a dark skin, red cuprite where it has flaked, pale lime on the high spots
  vec3 q = vO + uSeed * 3.; float broad = layers(q, .045, .62, 2).w, fine = layers(q + 17., .42, .62, 3).w; gRelief = crust(vO); float high = gRelief.w;
  gCrust = smoothstep(-.12, .5, broad + fine * .55 + (1. - mEdge) * .3) * gCorr;
  vec3 green = mix(vec3(.022, .115, .085), vec3(.13, .40, .29), smoothstep(-.55, .6, broad * .8 + fine * .9));
  green = mix(green, vec3(.30, .62, .50), smoothstep(.05, .75, fine + high * .22) * .55);
  green = mix(green, vec3(.20, .068, .03) * (1. + fine), smoothstep(.10, .34, layers(q.zxy, .06, .62, 2).w + fine * .22) * .9);
  green = mix(green, vec3(.60, .57, .45) * (1. + fine * .35), gCrust * smoothstep(.12, .62, high * .3 + fine * .8) * .8);
  green *= .72 + .3 * smoothstep(-1.2, 1.2, high);
  metal = mix(metal, green, smoothstep(.25, .6, gCorr));
}
diffuseColor.rgb = metal;
vec3 plaster = vec3(.74, .755, .76) * (.97 + .05 * n2) * (1. - gCut * .3);
diffuseColor.rgb = mix(plaster, diffuseColor.rgb, uFocus);
`;
const FRAG_ROUGH = /* glsl */`
roughnessFactor = mix(uPolish + grime * .5 + gCut * .45, .93, smoothstep(.2, .55, gCorr)); roughnessFactor = mix(.82, roughnessFactor, uFocus);
`;
const FRAG_METAL = /* glsl */`metalnessFactor = mix(0., (1. - smoothstep(.2, .55, gCorr)) * (1. - gCut * .15), uFocus);`;
const FRAG_NORMAL = /* glsl */`
{
  vec3 up = vNo / max(length(vNo), 1e-4);
  if (gCorr > .02) { vec3 g = gRelief.xyz; normal = tilt(normal, (g - up * dot(g, up)) * gCorr * 2.1); }
  if (abs(vNo.z) > .5 && uRestore > .3) {
    vec2 p = vO.xy; float r = max(length(p), .001); vec2 dir = p / r; float x = r;
    if (uBrushed > .5) { dir = vec2(cos(uSeed), sin(uSeed)) * vec2(.25, 1.); dir = normalize(dir); x = dot(p, dir) + tn(vec3(p * .09, uSeed)) * .9; }
    normal = tilt(normal, vec3(dir * marks(x) * (1. - gCorr) * uFocus + gSlope * vec2(uSheet.z, 1.), 0.));
  }
}`;
const FRAG_LOST = /* glsl */`material.roughness = min(1., sqrt(material.roughness * material.roughness + gLost * 1.6 * uFocus));`;
const FRAG_LIGHT = /* glsl */`
{
  if (uSea > .003) { float c = mix(1., caustic(vW, uTime), uSea); reflectedLight.directDiffuse *= c; reflectedLight.directSpecular *= c;
  vec3 sea = mix(vec3(1.), vec3(.07, .20, .24), uSea); reflectedLight.indirectDiffuse *= sea; reflectedLight.indirectSpecular *= sea; }
}`;

// Shadows must respect what has not grown back yet.
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
depthMat.onBeforeCompile = s => {
  Object.assign(s.uniforms, shared);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM; uniform mat4 uMachineInv;').replace('#include <project_vertex>', '#include <project_vertex>\nvM = (uMachineInv * modelMatrix * vec4(position, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uReach; varying vec3 vM; const float uGone = 0.;\n${NOISE}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_CUT);
};
export const shadowOf = mesh => { mesh.customDepthMaterial = depthMat; };

export function bronze({ cut = null, cutSize = [180, 340], mirror = false, tone = 0, polish = .27, tint = 0xffffff, brushed = false, lift = 0, clean = .15, side } = {}) {
  const u = { uFocus: { value: 1 }, uGlow: { value: 0 }, uGone: { value: 0 }, uSeed: { value: random() * 40 }, uTone: { value: tone }, uPolish: { value: polish }, uCut: { value: cut }, uTint: { value: new THREE.Color(tint) }, uBrushed: { value: brushed ? 1 : 0 }, uLift: { value: lift }, uClean: { value: clean }, uSheet: { value: new THREE.Vector3(cutSize[0], cutSize[1], mirror ? -1 : 1) } };
  const m = new THREE.MeshStandardMaterial({ metalness: 1, roughness: .3, side: side ?? THREE.FrontSide });
  m.uniformsOf = u; if (cut) m.defines = { ...m.defines, CUT: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO, vM, vW, vNo; varying vec2 vCut; uniform mat4 uMachineInv; uniform vec3 uSheet;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vO = position; vNo = normal; vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vM = (uMachineInv * wp).xyz;
        vCut = position.xy * vec2(uSheet.z, 1.) / uSheet.xy + .5;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_CUT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + FRAG_METAL)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .34, .10) * uGlow + diffuseColor.rgb * uLift * uFocus * (1. - gCorr) * (1. - uSea);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + FRAG_LOST)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FRAG_LIGHT)
      .replaceAll('REACH2', (REACH * 2).toFixed(3));
  };
  m.customProgramCacheKey = () => `bronze|${!!cut}`;
  return m;
}

// Gems, silver, wood: ordinary materials that still obey the sea, the dissolve and
// the rule that nothing exists yet beyond the restored region.
export function plain(opts, extra = '') {
  const u = { uGone: { value: 0 }, uFocus: { value: 1 }, uGlow: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial(opts); m.uniformsOf = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO, vM, vW, vNo; uniform mat4 uMachineInv;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvO = position; vNo = normal; vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vM = (uMachineInv * wp).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uReach, uSea, uTime, uGone, uFocus, uGlow; varying vec3 vO, vM, vW, vNo;\n${NOISE}${CAUSTIC}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_CUT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + extra)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FRAG_LIGHT);
  };
  m.customProgramCacheKey = () => 'plain|' + extra.length;
  return m;
}
export const WOOD = /* glsl */`{ vec3 p = vO * vec3(1., .12, 1.); float g = tfbm(p * .16 + 3.); float r = fract((length(p.xz + g * 9.) * .16) + g * 1.6); float line = smoothstep(.0, .5, r) * smoothstep(1., .72, r);
  float pore = smoothstep(.62, .9, tn(vO * vec3(3.2, .22, 3.2))); diffuseColor.rgb = mix(vec3(.13, .052, .022), vec3(.30, .135, .058), line) * (1. - pore * .45) * (.8 + g * .45); }`;
