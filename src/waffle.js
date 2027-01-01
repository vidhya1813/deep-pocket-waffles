// The waffle, the sauce that flows over it, the stream it is poured from, and the iron it arrives in.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Waffle dimensions, shared by the mesh, the sauce shader and the topping physics.
export const R = 2; // outer radius
export const T = 0.36; // half thickness
const B = 0.16; // rounding of the rim
const FLAT = R - B;
const ARC = (B * Math.PI) / 2;
const PITCH = 0.52; // distance between pockets
const DEPTH = 0.3; // pocket depth
const RIM = FLAT - 0.07;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function hash(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - i), v = f(y - j), w = f(z - k);
  const at = (a, b, c) => hash(i + a, j + b, k + c);
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

/** 0 on the ridges, 1 on the floor of a pocket. */
export function pocketAt(x, z) {
  const ax = Math.abs(x - PITCH * Math.round(x / PITCH));
  const az = Math.abs(z - PITCH * Math.round(z / PITCH));
  return (1 - smooth(0.105, 0.175, ax)) * (1 - smooth(0.105, 0.175, az)) * (1 - smooth(RIM - 0.07, RIM, Math.hypot(x, z)));
}

/** Height of the surface a topping lands on. Small pieces can drop into pockets. */
export function terrain(x, z, size, sauced) {
  const s = Math.hypot(x, z);
  let y = T;
  if (s > FLAT) y = T - B + Math.sqrt(Math.max(0, B * B - Math.min(B, s - FLAT) ** 2));
  const pocket = size < 0.11 ? pocketAt(x, z) : 0;
  return sauced && s < 1.55 ? y + 0.045 - 0.07 * pocket : y - DEPTH * pocket;
}

/** A square grid wrapped over the round top: the flat face, then around the rim, then down the side. */
function wrapGrid(n, extent) {
  const pts = new Float32Array((n + 1) * (n + 1) * 2);
  const index = [];
  for (let j = 0, o = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++, o += 2) {
      pts[o] = (i / n * 2 - 1) * extent;
      pts[o + 1] = (j / n * 2 - 1) * extent;
    }
  }
  const len = (k) => Math.hypot(pts[k * 2], pts[k * 2 + 1]);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      if (Math.min(len(a), len(b), len(c), len(d)) < extent) index.push(a, c, b, b, c, d);
    }
  }
  return { pts, index };
}

const PALETTE = {
  classic: { ridge: '#a5683a', floor: '#cf9a5c', wall: '#e9c68f', seam: '#ecca94' },
  cocoa: { ridge: '#3a1c10', floor: '#54301d', wall: '#70452b', seam: '#6b4129' },
};

function crumbTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // wrap the noise domain so the texture tiles without seams
      const a = (x / size) * Math.PI * 2, b = (y / size) * Math.PI * 2;
      const at = (f, o) => noise(Math.cos(a) * f + o, Math.sin(a) * f + Math.cos(b) * f, Math.sin(b) * f + o);
      const v = 255 * (0.5 * at(4, 9) + 0.3 * at(9, 30) + 0.2 * hash(x, y, 3));
      img.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const CRUMB = { map: null };

function waffleShell(detail) {
  const side = T - B;
  const extent = FLAT + ARC + side;
  const { pts, index } = wrapGrid(detail, extent);
  const count = pts.length / 2;
  const pos = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const colors = { classic: new Float32Array(count * 3), cocoa: new Float32Array(count * 3) };
  const pal = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) =>
    [k, Object.fromEntries(Object.entries(v).map(([n, hex]) => [n, new THREE.Color(hex)]))]));
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const gx = pts[i * 2], gz = pts[i * 2 + 1];
    const raw = Math.hypot(gx, gz) || 1e-6;
    const s = Math.min(raw, extent);
    const dx = gx / raw, dz = gz / raw;
    let r, y;
    if (s <= FLAT) { r = s; y = T; } else if (s <= FLAT + ARC) {
      const a = (s - FLAT) / B;
      r = FLAT + B * Math.sin(a); y = T - B + B * Math.cos(a);
    } else { r = R; y = T - B - (s - FLAT - ARC) * 1.03; }
    const x = dx * r, z = dz * r;
    const pk = s < FLAT ? pocketAt(dx * s, dz * s) : 0;
    y += -DEPTH * pk + 0.01 * (noise(x * 2.4, z * 2.4, 2) - 0.5) * smooth(0, 0.1, y);
    pos.set([x, y, z], i * 3);
    uv.set([gx * 0.55, gz * 0.55], i * 2);

    const toast = 0.6 + 0.8 * (0.65 * noise(x * 1.5 + 3, z * 1.5 + 8) + 0.35 * noise(x * 6, z * 6, 4));
    const wall = 4 * pk * (1 - pk);
    const seam = smooth(FLAT + ARC * 0.9, extent, s);
    for (const k in colors) {
      c.copy(pal[k].ridge).lerp(pal[k].floor, pk).lerp(pal[k].wall, wall * 0.75).lerp(pal[k].seam, seam * 0.85);
      c.multiplyScalar(mix(toast, 1, seam * 0.6));
      colors[k].set([c.r, c.g, c.b], i * 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors.classic.slice(), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();

  return { geo, colors };
}

export function makeWaffle(detail) {
  const crumb = (CRUMB.map ??= crumbTexture());
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, bumpMap: crumb, bumpScale: 1.4 });
  const group = new THREE.Group();
  // The underside is barely seen, so it gets a much lighter mesh.
  const shells = [waffleShell(detail), waffleShell(Math.round(detail * 0.45))];
  shells.forEach(({ geo }, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = i * Math.PI;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  });
  return {
    group, crumb,
    setBatter(id) {
      for (const { geo, colors } of shells) {
        geo.attributes.color.array.set(colors[id]);
        geo.attributes.color.needsUpdate = true;
      }
    },
  };
}

// ---- Sauce -------------------------------------------------------------------------------------

const DRIPS = [[0.35, 0.085, 0.8], [0.95, 0.06, 0.5], [1.45, 0.1, 0.92], [2.15, 0.07, 0.62], [2.75, 0.09, 0.84],
  [3.5, 0.065, 0.55], [4.1, 0.1, 0.9], [4.75, 0.07, 0.7], [5.3, 0.095, 0.86], [5.85, 0.055, 0.45]];

/** How far the sauce runs from the middle at each angle, and how steeply that changes. */
function reachTexture(n = 2048) {
  const reach = (a) => {
    let e = 1.43 + 0.1 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a + 2.7) + 0.03 * Math.sin(11 * a);
    for (const [at, w, len] of DRIPS) {
      const d = Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at)));
      e += len * Math.exp(-((d / w) ** 4)) + 0.12 * Math.exp(-((d / (w * 2.6)) ** 2));
    }
    return e;
  };
  const data = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, h = 0.002;
    data[i * 4] = THREE.DataUtils.toHalfFloat(reach(a));
    data[i * 4 + 1] = THREE.DataUtils.toHalfFloat((reach(a + h) - reach(a - h)) / (2 * h));
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Distance inside the sauce's edge: x for the sauce as a whole, y for a new sauce flowing over an old one.
const EDGE_GLSL = /* glsl */`
  uniform float uCover, uFront;
  uniform sampler2D uReach;
  vec2 edgeAt(vec2 g){
    float s = max(length(g), 1e-4);
    vec2 e = texture2D(uReach, vec2(atan(g.y, g.x) / 6.2831853, .5)).rg;
    vec2 flow = vec2(uCover, uFront);
    vec2 slope = e.y * flow / s * smoothstep(1.15, 1.55, s);
    return (e.x * flow - s) / sqrt(1. + slope * slope);
  }`;

const SAUCE_GLSL = /* glsl */`
  varying vec2 vSauce;
  float pk1(float v){ v = abs(v - ${PITCH} * floor(v / ${PITCH} + .5)); return 1. - smoothstep(.105, .175, v); }
  vec3 sauceAt(vec2 g){
    float raw = max(length(g), 1e-5);
    vec2 dir = g / raw;
    float smax = ${(FLAT + ARC + 2 * (T - B)).toFixed(4)};
    float s = min(raw, smax), rr, y; vec2 n;
    if (s <= ${FLAT.toFixed(4)}) { rr = s; y = ${T.toFixed(4)}; n = vec2(0., 1.); }
    else if (s <= ${(FLAT + ARC).toFixed(4)}) {
      float t = (s - ${FLAT.toFixed(4)}) / ${B.toFixed(4)};
      rr = ${FLAT.toFixed(4)} + ${B.toFixed(4)} * sin(t); y = ${(T - B).toFixed(4)} + ${B.toFixed(4)} * cos(t); n = vec2(sin(t), cos(t));
    } else { rr = ${R.toFixed(4)}; y = ${(T - B).toFixed(4)} - (s - ${(FLAT + ARC).toFixed(4)}); n = vec2(1., 0.); }
    vec2 mf = edgeAt(dir * s); float m = mf.x, f = mf.y;
    vec2 q = dir * s;
    float pk = s < ${RIM.toFixed(4)} ? pk1(q.x) * pk1(q.y) * (1. - smoothstep(${(RIM - 0.07).toFixed(4)}, ${RIM.toFixed(4)}, s)) : 0.;
    float bead = smoothstep(1.75, 2.35, s) * smoothstep(.34, .06, m);
    float thick = (.058 + .05 * bead) * sqrt(clamp(m / .13, 0., 1.));
    thick += .05 * exp(-pow(f / .09, 2.)) * step(uFront, .995);
    float fill = smoothstep(0., .2, m);
    float off = thick + .009 - pk * mix(${(DEPTH - 0.012).toFixed(4)}, .07, fill);
    return vec3(dir.x * (rr + n.x * off), y + n.y * off, dir.y * (rr + n.x * off));
  }`;

export function makeSauce(detail) {
  const step = (2 * (FLAT + ARC + T - B)) / detail; // same vertex spacing as the waffle, so the surfaces line up
  const cells = 2 * Math.ceil((FLAT + ARC + 2 * (T - B) + 0.03) / step);
  const { pts, index } = wrapGrid(cells, (cells * step) / 2);
  const pos = new Float32Array((pts.length / 2) * 3);
  for (let i = 0; i < pts.length / 2; i++) { pos[i * 3] = pts[i * 2]; pos[i * 3 + 2] = pts[i * 2 + 1]; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(index);

  const uniforms = {
    uCover: { value: 0 }, uFront: { value: 0 },
    uReach: { value: reachTexture() },
    uOld: { value: new THREE.Color() }, uOldThin: { value: new THREE.Color() },
    uNew: { value: new THREE.Color() }, uNewThin: { value: new THREE.Color() },
  };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    // Smooth edges on the drips, without letting them punch see-through holes in the canvas.
    alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MaxEquation });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${EDGE_GLSL}\n${SAUCE_GLSL}`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        const float SE = .02;
        vec3 sP = sauceAt(position.xz);
        vec3 sX = sauceAt(position.xz + vec2(SE, 0.)) - sauceAt(position.xz - vec2(SE, 0.));
        vec3 sZ = sauceAt(position.xz + vec2(0., SE)) - sauceAt(position.xz - vec2(0., SE));
        vec3 objectNormal = normalize(cross(sZ, sX) + vec3(0., 1e-6, 0.));
        vSauce = position.xz;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = sP;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${EDGE_GLSL}\nvarying vec2 vSauce; uniform vec3 uOld, uOldThin, uNew, uNewThin;`)
      .replace('#include <color_fragment>', /* glsl */`
        vec2 sEdge = edgeAt(vSauce);
        diffuseColor.a = clamp(sEdge.x / max(fwidth(sEdge.x), 1e-5) + .5, 0., 1.);
        if (diffuseColor.a <= 0.) discard;
        float sNew = smoothstep(-.015, .015, sEdge.y);
        float sThin = (1. - smoothstep(.0, .12, sEdge.x)) * .7 + .1;
        diffuseColor.rgb = mix(mix(uOld, uOldThin, sThin), mix(uNew, uNewThin, sThin), sNew);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms };
}

// ---- Pouring stream ----------------------------------------------------------------------------

export function makeStream() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 60, true);
  geo.translate(0, 0.5, 0);
  const uniforms = { uTime: { value: 0 }, uThin: { value: 1 } };
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uThin;')
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = position;
        float foot = exp(-position.y * 26.);
        float rad = (.075 + .018 * sin(position.y * 24. + uTime * 17.) + .2 * foot) * uThin;
        transformed.xz = position.xz * rad + vec2(.035 * sin(position.y * 9. + uTime * 7.), 0.) * (1. - foot);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  return { mesh, uniforms, mat };
}

// ---- Waffle iron -------------------------------------------------------------------------------

export function makeIron() {
  const iron = new THREE.MeshStandardMaterial({ color: '#2b2a2d', metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide });
  const shine = new THREE.MeshStandardMaterial({ color: '#8d8a88', metalness: 1, roughness: 0.25, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: '#7b3f1d', roughness: 0.35, side: THREE.DoubleSide });
  const cells = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    if (Math.hypot(i, j) * PITCH < RIM - 0.1) cells.push([i * PITCH, j * PITCH]);
  }
  const studGeo = new RoundedBoxGeometry(0.27, 0.3, 0.27, 2, 0.04);
  const shellProfile = [[0, 0.34], [1.3, 0.34], [1.36, 0.4], [1.5, 0.4], [1.56, 0.34], [2.0, 0.3], [2.18, 0.2], [2.24, 0.04], [2.24, -0.3], [2.14, -0.34], [2.12, 0], [0, 0]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const plate = () => {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.LatheGeometry(shellProfile.reverse().slice(), 72), iron);
    shellProfile.reverse();
    const studs = new THREE.InstancedMesh(studGeo, iron, cells.length);
    const m = new THREE.Matrix4();
    cells.forEach(([x, z], i) => studs.setMatrixAt(i, m.makeTranslation(x, -0.13, z)));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.24, 0.045, 10, 90), shine);
    ring.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 6, 16), shine);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 0.08, 2.45);
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.95, 8, 20), wood);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0.08, 3.3);
    g.add(shell, studs, ring, arm, grip);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  };
  const group = new THREE.Group();
  const top = plate();
  const bottom = plate();
  const holder = new THREE.Group(); // flips the lower plate without touching its own animation
  holder.rotation.z = Math.PI;
  holder.add(bottom);
  group.add(top, holder);
  group.visible = false;
  return { group, top, bottom };
}

// ---- Plate and steam ---------------------------------------------------------------------------

export function makePlate() {
  const pts = [[0, 0], [1.7, 0], [2.05, 0.06], [2.75, 0.34], [2.86, 0.38], [2.9, 0.35], [2.84, 0.3], [2.1, -0.06], [1.5, -0.16], [0, -0.16]]
    .map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const curve = new THREE.SplineCurve(pts).getPoints(70);
  curve.forEach((p) => { p.x = Math.max(0, p.x); });
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(curve, 120),
    new THREE.MeshStandardMaterial({ color: '#f7efe2', roughness: 0.2, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

export function makeSteam(count = 14) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  const group = new THREE.Group();
  const puffs = Array.from({ length: count }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    group.add(s);
    return { s, a: hash(i, 1, 1) * 6.28, r: 0.4 + 1.9 * hash(i, 2, 1), d: hash(i, 3, 1) * 0.35 };
  });
  let t = 9;
  return {
    group,
    puff() { t = 0; },
    update(dt) {
      t += dt;
      group.visible = t < 2.2;
      if (!group.visible) return;
      for (const p of puffs) {
        const k = clamp((t - p.d) / 1.7);
        p.s.position.set(Math.cos(p.a) * p.r * (1 + k * 0.7), k * 2.4 + Math.sin(p.a) * p.r * 0.5, 1 + Math.sin(p.a));
        p.s.scale.setScalar(0.8 + k * 2.4);
        p.s.material.opacity = 0.75 * smooth(0, 0.15, k) * (1 - k);
      }
    },
  };
}
