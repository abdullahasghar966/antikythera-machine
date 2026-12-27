// Light, sea, air and the camera's film. The scene is rendered once in linear HDR,
// then a single composite adds contact shadow, water or haze, glow and tone.
import * as THREE from 'three';
import { NOISE, CAUSTIC, shared } from './bronze.js';

export const FLOOR = -172;
const DAY = /* glsl */`uniform vec2 uRes; vec3 daySky(float up, vec2 frag){
  vec3 d = mix(vec3(.010, .078, .150), vec3(.030, .172, .290), smoothstep(-.24, .02, up)); d = mix(d, vec3(.006, .050, .112), smoothstep(.02, .42, up));
  vec2 h = vec2((frag.x / uRes.x - .5) * uRes.x / uRes.y, frag.y / uRes.y - .52); return d * (1. + .6 * exp(-dot(h, h) * 3.4)); }`;

// Integrated and phone graphics start with gentler settings; app.js adjusts from there.
export function gpuTier() {
  try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /nvidia|geforce|rtx|radeon rx|apple m\d|arc\(tm\) [ab]\d/i.test(n) ? 2 : 1; } catch { return 1; }
}
export function createWorld(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 40, 6000);

  // --- light ------------------------------------------------------------------------
  const key = new THREE.DirectionalLight(0xffffff, 3); key.castShadow = true; key.shadow.mapSize.setScalar(quality.shadow);
  Object.assign(key.shadow.camera, { left: -330, right: 330, top: 330, bottom: -330, near: 50, far: 2000 }); key.shadow.bias = -.00025; key.shadow.radius = 3.2;
  const fill = new THREE.DirectionalLight(0xbfe0ff, .5), rimL = new THREE.DirectionalLight(0xfff1d6, 1.1);
  const lamp = new THREE.SpotLight(0xffd9a8, 0, 900, .42, .9, 0); lamp.position.set(-190, 210, 420); lamp.target.position.set(0, -110, 0);
  scene.add(key, key.target, fill, rimL, lamp, lamp.target);

  // The room bronze reflects: white walls, a tall window, dark flags to draw edges.
  {
    const env = new THREE.Scene(), box = (w, h, d, x, y, z, c, i = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); env.add(m); };
    env.background = new THREE.Color(.035, .075, .12);
    box(40, .1, 40, 0, -6, 0, 0x2f7fb0, .34); box(40, .1, 40, 0, 12, 0, 0x9cc4dd, .16);
    box(34, 22, .1, 0, 3, 15, 0xffeedd, .33); box(34, 22, .1, 0, 3, -15, 0xffeedd, .33); box(5, 9, .1, -7, 4, 12, 0xfff0d8, 5.5); box(2.2, 10, .1, 3.5, 3, 13, 0xffffff, 3.4); box(.1, 7, 6, 14, 4, 1, 0xd6ecff, 4); box(.1, 7, 3, -14, 3, -3, 0xfff0dc, 5);
    box(6, 8, .1, 5, 4, -13, 0xffffff, 5); box(3, 8, .1, -6, 4, -13, 0xe4f2ff, 6); box(8, .1, 5, 0, 11, 4, 0xffffff, 7);
    box(1.2, 14, .1, -2.6, 3, 11.5, 0x04070a); box(1.2, 14, .1, 7, 3, 11.8, 0x04070a); box(.1, 12, 2, 13, 3, 6.5, 0x04070a); box(1.5, 14, .1, 0, 3, -12, 0x04070a);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .012).texture; pm.dispose();
  }

  // --- ground: rippled sand that settles into a whitewashed floor ----------------------
  const uRes = { value: new THREE.Vector2(1, 1) };
  const floorMat = new THREE.MeshLambertMaterial();
  floorMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { uRes });
    const H = `float sandH(vec2 p){ float d = length(p); float far = smoothstep(120., 900., d);
      return (fbm(vec3(p * .006, 1.)) - .5) * mix(34., 150., far) + sin(p.y * .16 + fbm(vec3(p * .013, 4.)) * 11.) * 1.5 * (1. - far) + (vnoise(vec3(p * .3, 2.)) - .5) * .9; }`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uSea; varying vec3 vW;\n${NOISE}${H}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; { vec2 q = (modelMatrix * vec4(position, 1.)).xz; transformed.z += sandH(q) * uSea; }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uSea, uTime; varying vec3 vW;\n${NOISE}${CAUSTIC}${H}${DAY}`)
      .replace('#include <color_fragment>', `float g0 = tfbm(vec3(vW.xz * .02, 3.)), g1 = tn(vec3(vW.xz * 1.3, 1.));
        diffuseColor.rgb = mix(vec3(.022, .125, .215), mix(vec3(.20, .195, .16), vec3(.33, .315, .25), g0 * .8 + g1 * .3), uSea);`)
      .replace('#include <normal_fragment_maps>', `if (uSea > .01) { float e = .8; vec2 p = vW.xz; float h = sandH(p); vec3 nn = normalize(vec3(h - sandH(p + vec2(e, 0.)), e / max(uSea, .05), h - sandH(p + vec2(0., e)))); normal = normalize((viewMatrix * vec4(nn, 0.)).xyz); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nif (uSea > .003) reflectedLight.directDiffuse *= mix(1., caustic(vW, uTime), uSea); reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(vec3(.30, .36, .42), vec3(.008, .035, .045), uSea);`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, daySky(normalize(vW - cameraPosition).y, gl_FragCoord.xy), smoothstep(330., 1250., length(vW.xz)) * (1. - uSea));\n#include <opaque_fragment>`);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200, 260, 260), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; scene.add(floor);
  const sand = floor.geometry, flat = new THREE.PlaneGeometry(5200, 5200, 6, 6);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...shared, uRes },
    vertexShader: 'varying vec3 w; void main(){ w = position + cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; uniform float uSea; ${DAY} void main(){ gl_FragColor = vec4(daySky(normalize(w - cameraPosition).y, gl_FragCoord.xy) * (1. - uSea), 1.); }` }));
  dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome);

  // --- drifting particles ----------------------------------------------------------------
  const snow = (() => {
    const n = quality.snow, p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 1100; p[i * 3 + 1] = Math.random() * 620; p[i * 3 + 2] = (Math.random() - .5) * 1100; k[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { ...shared, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(40, 6000) } },
      vertexShader: `attribute float k; uniform float uTime; uniform vec2 uRes; varying float vA, vZ; void main(){ vec3 p = position; p.y = mod(p.y - uTime * (3. + k * 6.), 620.) - 170.; p.x += sin(uTime * .21 + k * 40.) * 16.; p.z += cos(uTime * .17 + k * 70.) * 16.;
        vec4 v = viewMatrix * vec4(p, 1.); vZ = -v.z; gl_Position = projectionMatrix * v; float s = (.7 + k * k * 2.6) * uRes.y * 2.1 / max(vZ, 60.); gl_PointSize = clamp(s, 1., 26.); vA = (.12 + .5 * k * k) * smoothstep(1500., 300., vZ) * smoothstep(60., 220., vZ) * min(1., s); }`,
      fragmentShader: `uniform sampler2D tDepth; uniform vec2 uRes, uNF; uniform float uSea; varying float vA, vZ; void main(){ float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r; float z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); if (vZ > z) discard; float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.5, .86, .9) * vA * uSea * smoothstep(1., .1, r), 1.); }` });
    const o = new THREE.Points(g, m); o.frustumCulled = false; const s = new THREE.Scene(); s.add(o); return { scene: s, m };
  })();

  // --- film ----------------------------------------------------------------------------------
  const HF = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: quality.msaa }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const ao = rt({ type: THREE.UnsignedByteType }), ao2 = rt({ type: THREE.UnsignedByteType }), out = rt({ type: THREE.UnsignedByteType }), blooms = [0, 1, 2, 3, 4].map(() => rt());
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const V = `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false });
  const cam = { uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() } };
  const POS = `uniform sampler2D tDepth; uniform mat4 uInv, uProj, uWorld; vec3 vp(vec2 u){ vec4 p = uInv * vec4(vec3(u, texture2D(tDepth, u).r) * 2. - 1., 1.); return p.xyz / p.w; }`;
  const mAO = mat({ ...cam, tDepth: { value: main.depthTexture }, uPx: { value: new THREE.Vector2() }, uFrame: { value: 0 } }, `varying vec2 v; uniform vec2 uPx; uniform float uFrame; ${POS}
    void main(){ vec3 p = vp(v); if (p.z < -3500.) { gl_FragColor = vec4(1.); return; }
      vec3 a = vp(v + vec2(uPx.x, 0.)) - p, b = p - vp(v - vec2(uPx.x, 0.)), c = vp(v + vec2(0., uPx.y)) - p, d = p - vp(v - vec2(0., uPx.y));
      vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), occ = 0., big = min(26., -p.z * .06); ign = fract(ign + uFrame * .61803);
      for (int i = 0; i < ${quality.ao}; i++) { float f = (float(i) + .5 + ign * .5) / ${quality.ao}.; float ang = float(i) * 2.39996 + ign * 6.2831; float R = mix(big * .045, big, f * f);
        vec2 o = vec2(cos(ang), sin(ang)) * R * vec2(uProj[0][0], uProj[1][1]) * .5 / -p.z; vec3 q = vp(v + o) - p; float l = length(q);
        occ += max(0., dot(q, n) / (l + big * .012) - .06) * smoothstep(big * 1.55, big * .4, l); }
      gl_FragColor = vec4(vec3(clamp(1. - occ * 2.3 / ${quality.ao}., 0., 1.)), 1.); }`);
  const mBlur = mat({ ...cam, t: { value: null }, tDepth: { value: main.depthTexture }, uDir: { value: new THREE.Vector2() } }, `varying vec2 v; uniform sampler2D t; uniform vec2 uDir; ${POS}
    void main(){ float z = vp(v).z, s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 u = v + uDir * float(i); float k = exp(-abs(vp(u).z - z) * 180. / max(-z, 60.)) * (1. - abs(float(i)) * .2); s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }`);
  const mDown = mat({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, `varying vec2 v; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst;
    vec3 s(vec2 o){ vec3 c = min(texture2D(t, v + o * uPx).rgb, vec3(24.)); if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.05, 2.6, l) / (1. + l * .12); } return c; }
    void main(){ gl_FragColor = vec4((s(vec2(-1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1.))) * .25, 1.); }`);
  const mOut = mat({ ...cam, ...shared, t: { value: main.texture }, tDepth: { value: main.depthTexture }, tAO: { value: ao.texture }, b0: { value: blooms[0].texture }, b1: { value: blooms[1].texture }, b2: { value: blooms[2].texture }, b3: { value: blooms[3].texture }, b4: { value: blooms[4].texture },
    uCam: { value: new THREE.Vector3() }, uRes, uExp: { value: 1 }, uSide: { value: 0 } }, `
    varying vec2 v; uniform sampler2D t, tAO, b0, b1, b2, b3, b4; uniform vec3 uCam; uniform vec2 uRes; uniform float uSea, uTime, uExp, uSide; ${POS} ${NOISE}
    vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.); return mix(c, vec3(n), g); }
    void main(){
      vec3 c = texture2D(t, v).rgb, p = vp(v), w = (uWorld * vec4(p, 1.)).xyz, dir = normalize(w - uCam); float dist = length(p), sky = step(5200., dist);
      float a = texture2D(tAO, v).r; c *= mix(1., a * mix(.75, 1., a), .95 * (1. - sky));
      float up = dir.y;
      // water: light dies with distance, blue-green last of all
      if (uSea > .003) {
      vec3 deep = mix(vec3(.003, .022, .036), vec3(.012, .15, .185), smoothstep(-.3, .5, up)); vec3 ext = exp(-dist * vec3(.00235, .00098, .00092));
      vec3 seaC = mix(c, vec3(0.), sky) * ext + deep * (1. - exp(-dist * .0016));
      vec2 q = vec2(v.x * uRes.x / uRes.y, v.y); float ang = atan(q.x - .95, 1.5 - q.y); float ray = pow(vnoise(vec3(ang * 9., uTime * .09, 1.)) * .6 + vnoise(vec3(ang * 23., uTime * .13, 5.)) * .4, 2.6);
      seaC += vec3(.10, .52, .56) * ray * smoothstep(.0, 1.1, v.y) * .62 * smoothstep(300., 1100., dist);
      c = mix(c, seaC, uSea); }
      c += (texture2D(b0, v).rgb * .3 + texture2D(b1, v).rgb * .25 + texture2D(b2, v).rgb * .2 + texture2D(b3, v).rgb * .16 + texture2D(b4, v).rgb * .12) * .42;
      c *= uExp; vec2 e = v - .5; c *= 1. - dot(e, e) * mix(.55, 1.25, uSea);
      c = neutral(c); c = mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (h31(vec3(gl_FragCoord.xy, 7.)) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`);
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };
  // While nothing moves, many frames are averaged, each with the camera nudged by part of
  // a pixel and the sun by part of its own width: clean edges and soft, grainless shade.
  const sum = rt(), one = rt({ type: THREE.UnsignedByteType });
  const mAdd = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture }, k: { value: 1 } }, vertexShader: V, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, k); }', transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mShow = mat({ t: { value: sum.texture } }, `varying vec2 v; uniform sampler2D t; ${NOISE} void main(){
    vec2 e = 1. / vec2(textureSize(t, 0)); vec3 c = texture2D(t, v).rgb, a = texture2D(t, v + vec2(e.x, 0.)).rgb, b = texture2D(t, v - vec2(e.x, 0.)).rgb, d = texture2D(t, v + vec2(0., e.y)).rgb, f = texture2D(t, v - vec2(0., e.y)).rgb;
    vec3 lo = min(c, min(min(a, b), min(d, f))), hi = max(c, max(max(a, b), max(d, f)));
    c = clamp(c + (c - (a + b + d + f) * .25) * .62, lo - .03, hi + .03); gl_FragColor = vec4(c + (h31(vec3(gl_FragCoord.xy, 7.)) - .5) / 255., 1.); }`); mShow.uniforms.uNoise = shared.uNoise;
  const lightDir = new THREE.Vector3(1, 1, 1), focus = new THREE.Vector3(), side1 = new THREE.Vector3(), side2 = new THREE.Vector3(); let reach = 330;
  // The shadow map covers only what is in view, so its pixels stay small when you zoom in.
  function aim(at, dist) {
    const step = Math.log(1.3), want = Math.min(330, Math.max(26, dist * .52)), r = Math.min(330, Math.exp(Math.ceil(Math.log(want) / step) * step)), g = r / 5;
    side1.set(Math.round(at.x / g) * g, Math.round(at.y / g) * g, Math.round(at.z / g) * g); if (r >= 329) side1.set(0, 0, 0);
    if (r === reach && side1.equals(focus)) return false; reach = r; focus.copy(side1); const c = key.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); key.shadow.normalBias = Math.max(.02, 2 * r / key.shadow.mapSize.x * 1.15); return true;
  }
  function placeSun(jx = 0, jy = 0) {
    side1.crossVectors(lightDir, camera.up).normalize(); side2.crossVectors(side1, lightDir); key.target.position.copy(focus); key.target.updateMatrixWorld();
    key.position.copy(lightDir).addScaledVector(side1, jx).addScaledVector(side2, jy).normalize().multiplyScalar(1000).add(focus);
  }
  let W = 0, H = 0, ratio = 0;
  function resize(w, h, pr) {
    const x = Math.max(2, Math.round(w * pr)), y = Math.max(2, Math.round(h * pr)); if (x === W && y === H) return; W = x; H = y; ratio = pr;
    renderer.setPixelRatio(1); renderer.setSize(x, y, false); main.setSize(x, y); ao.setSize(x >> 1, y >> 1); ao2.setSize(x >> 1, y >> 1); one.setSize(x, y); sum.setSize(x, y); blooms.forEach((b, i) => b.setSize(Math.max(1, x >> i + 1), Math.max(1, y >> i + 1)));
    mAO.uniforms.uPx.value.set(1 / x, 1 / y); uRes.value.set(x, y); snow.m.uniforms.uRes.value.set(x, y); camera.aspect = w / h;
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  // offset for blended frame n, in device pixels
  const jitter = n => n ? [halton(n, 2) - .5, halton(n, 3) - .5] : [0, 0];
  function render(n = -1) {                       // n >= 0: the nth frame of a still
    if (n >= 0) { const a = n * 2.39996, r = Math.sqrt(((n * .618) % 1)) * .02; placeSun(Math.cos(a) * r, Math.sin(a) * r); renderer.shadowMap.needsUpdate = true; } else placeSun();
    mAO.uniforms.uFrame.value = Math.max(0, n);
    renderer.info.reset(); camera.updateMatrixWorld(); snow.m.uniforms.uNF.value.set(camera.near, camera.far); cam.uProj.value.copy(camera.projectionMatrix); cam.uInv.value.copy(camera.projectionMatrixInverse); cam.uWorld.value.copy(camera.matrixWorld); mOut.uniforms.uCam.value.copy(camera.position);
    renderer.setClearColor(0, 1); renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    pass(mAO, ao); mBlur.uniforms.t.value = ao.texture; mBlur.uniforms.uDir.value.set(2 / W, 0); pass(mBlur, ao2); mBlur.uniforms.t.value = ao2.texture; mBlur.uniforms.uDir.value.set(0, 2 / H); pass(mBlur, ao);
    let src = main.texture, sw = W, sh = H; blooms.forEach((b, i) => { mDown.uniforms.t.value = src; mDown.uniforms.uPx.value.set(1 / sw, 1 / sh); mDown.uniforms.uFirst.value = i ? 0 : 1; pass(mDown, b); src = b.texture; sw = b.width; sh = b.height; });
    pass(mOut, n >= 0 ? one : null);
    if (n >= 0) { mAdd.uniforms.k.value = 1 / (n + 1); renderer.autoClear = false; pass(mAdd, sum); renderer.autoClear = true; pass(mShow, null); return; }
    if (shared.uSea.value > .01) { snow.m.uniforms.tDepth.value = main.depthTexture; renderer.autoClear = false; renderer.render(snow.scene, camera); renderer.autoClear = true; }
  }
  // 0 = the sea floor, 1 = daylight
  const lerp = (a, b, t) => a + (b - a) * t, c3 = (a, b, t) => new THREE.Color(...a.map((x, i) => lerp(x, b[i], t)));
  function setDay(d, back = 0) {
    shared.uSea.value = 1 - d; floor.geometry = d < 1 ? sand : flat;
    key.color.copy(c3([.62, .95, .9], [1, .93, .82], d)); key.intensity = lerp(3.6, 3.3, d); const s = lerp(1, -1, back);
    lightDir.set(lerp(-260, -470, d), lerp(820, 640, d), lerp(420, 520, d) * s).normalize(); fill.position.set(500, 160, 380 * s); fill.intensity = lerp(.05, .55, d); rimL.position.set(260, 420, -600 * s); rimL.intensity = lerp(.25, 1.3, d);
    lamp.intensity = lerp(3.4, 0, Math.min(1, d * 1.6)); scene.environmentIntensity = lerp(.7, 1.0, d); mOut.uniforms.uExp.value = lerp(1.42, 1.0, d);
  }
  return { renderer, scene, camera, resize, render, setDay, aim, jitter, key, setShadow(n) { if (key.shadow.mapSize.x === n) return; key.shadow.mapSize.setScalar(n); key.shadow.map?.dispose(); key.shadow.map = null; renderer.shadowMap.needsUpdate = true; }, shadows() { renderer.shadowMap.needsUpdate = true; }, get size() { return [W, H, ratio]; } };
}
