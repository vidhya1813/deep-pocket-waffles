// Twelve toppings modelled in code, plus the light physics that drops, bounces and stacks them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { noise, terrain } from './waffle.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const C = (hex) => new THREE.Color(hex);
const blend = (a, b, t) => a.clone().lerp(b, clamp(t));

function rng(seed) {
  let a = seed * 2654435761 >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Modelling helpers -------------------------------------------------------------------------

/** Closed surface around the y axis. f(angle, v) gives a point, with v running bottom to top. */
function shape(f, nu, nv, paint) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const at = (u, v) => f(u * TAU, clamp(v, 0.0005, 0.9995));
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, e = 0.002;
      const p = at(u, v);
      const vv = clamp(v, 0.006, 0.994);
      a.copy(at(u, vv + e)).sub(at(u, vv - e));
      b.copy(at(u + e, vv)).sub(at(u - e, vv));
      const n = b.cross(a).normalize();
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u * 2, v);
      const c = paint(p, u * TAU, v);
      col.push(c.r, c.g, c.b);
      if (i < nu && j < nv) {
        const q = j * (nu + 1) + i;
        idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const ball = (u, v, r = 1) => {
  const p = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(u) * Math.cos(p) * r, Math.sin(p) * r, -Math.sin(u) * Math.cos(p) * r);
};
/** Point on a squat cylinder with rounded edges: v covers bottom face, side, top face. */
function drum(u, v, r, h, round) {
  const edge = [[0, -h], [r - round, -h], [r - round * 0.3, -h + round * 0.3], [r, -h + round], [r, h - round], [r - round * 0.3, h - round * 0.3], [r - round, h], [0, h]];
  const stops = [0, 0.3, 0.36, 0.42, 0.58, 0.64, 0.7, 1];
  let k = 0;
  while (k < 6 && v > stops[k + 1]) k++;
  const t = (v - stops[k]) / (stops[k + 1] - stops[k]);
  const x = edge[k][0] + (edge[k + 1][0] - edge[k][0]) * t;
  const y = edge[k][1] + (edge[k + 1][1] - edge[k][1]) * t;
  return new THREE.Vector3(Math.cos(u) * x, y, -Math.sin(u) * x);
}
function tint(geo, paint) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const c = typeof paint === 'function' ? paint(v.fromBufferAttribute(p, i)) : paint;
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const join = (...parts) => mergeGeometries(parts.flat().map((g) => (g.index ? g.toNonIndexed() : g)));
const place = (geo, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : s));
// Every topping uses the same set of material features, so the graphics card only prepares one program.
const physical = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.08, clearcoatRoughness: 0.4, ...o });
const quat = (x, y, z, order = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));

// ---- The toppings ------------------------------------------------------------------------------
// r: footprint, h: height once resting, sit: distance from the model's origin to its underside,
// n: pieces on the waffle, orbit: pieces circling it, pose: how a piece lies when it lands.

const MODELS = {
  strawberry() {
    const red = C('#c3121d'), deep = C('#8c0712'), pale = C('#f2b59a');
    const body = (u, v) => {
      const d = ball(u, v), t = (d.y + 1) / 2;
      const w = 0.5 + 0.62 * smooth(0, 0.72, t) - 0.1 * smooth(0.8, 1, t);
      return new THREE.Vector3(d.x * 0.33 * w, d.y * 0.4 - 0.05 * smooth(0.9, 1, t), d.z * 0.33 * w);
    };
    const seeds = [];
    for (let i = 0; i < 52; i++) {
      const v = 0.1 + 0.78 * ((i + 0.5) / 52), u = (i * 2.39996) % TAU;
      const p = body(u, v), q = p.clone().multiply(new THREE.Vector3(1, 0.6, 1)).normalize();
      const g = tint(new THREE.SphereGeometry(0.015, 5, 4), C('#eec25a'));
      g.scale(1, 1.7, 0.7);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), q));
      seeds.push(g.translate(p.x * 0.995, p.y, p.z * 0.995));
    }
    const leaves = Array.from({ length: 7 }, (_, i) => {
      const g = tint(new THREE.ConeGeometry(0.055, 0.25, 5, 3), (p) => blend(C('#2f6b1c'), C('#7cb342'), p.y * 3 + 0.5));
      g.scale(1, 1, 0.22).translate(0, 0.125, 0);
      return place(g, 0, 0.34, 0, 1.28 + 0.16 * (i % 2), (i / 7) * TAU, 0);
    });
    const stem = tint(new THREE.CylinderGeometry(0.014, 0.02, 0.13, 7), C('#6b9a35')).translate(0.01, 0.41, 0);
    return {
      geo: join(shape(body, 32, 24, (p, u, v) => blend(blend(deep, red, v * 2.2), pale, smooth(0.9, 0.99, v) * 0.9)), seeds, leaves, stem),
      mat: physical({ roughness: 0.32, clearcoat: 0.75, clearcoatRoughness: 0.18 }),
      r: 0.33, h: 0.55, sit: 0.27, n: 5, orbit: 4,
      pose: (k) => quat(1.25 + k() * 0.5, k() * TAU, 0),
    };
  },
  gelato() {
    const f = (u, v) => {
      const d = ball(u, v);
      const skirt = Math.exp(-(((d.y + 0.52) / 0.2) ** 2));
      const rough = noise(d.x * 4 + 4, d.y * 9 + 4, d.z * 4 + 4) - 0.5;
      const ruffle = noise(d.x * 6 + 20, d.y * 5, d.z * 6 + 9);
      const k = 0.58 * (1 + 0.1 * rough + 0.05 * (noise(d.x * 14 + 2, d.y * 22, d.z * 14) - 0.5) + skirt * (0.06 + 0.26 * ruffle));
      return new THREE.Vector3(d.x * k, Math.max(d.y, -0.72 - 0.05 * ruffle) * 0.58 * (1 + 0.06 * rough), d.z * k);
    };
    const lo = C('#e8c98d'), hi = C('#fff1d2');
    return {
      geo: shape(f, 76, 54, (p) => blend(lo, hi, 0.35 + 0.9 * noise(p.x * 9 + 5, p.y * 16, p.z * 9 + 5))),
      mat: physical({ roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
      r: 0.62, h: 1.02, sit: 0.4, n: 1, orbit: 0,
      pose: (k) => quat(0, k() * TAU, 0),
    };
  },
  cream() {
    const f = (u, v) => {
      const coil = Math.sin(3.1 * TAU * v - u);
      const r = 0.5 * Math.pow(1 - v, 0.72) * Math.min(1, v * 14 + 0.25) * (1 + 0.17 * coil * (1 - v * 0.5)) * (1 + 0.075 * Math.cos(8 * u + v * 7));
      const lean = v * v * 0.1;
      return new THREE.Vector3(Math.cos(u) * r + lean, v * 0.78 - 0.03 * coil * (1 - v), -Math.sin(u) * r);
    };
    return {
      geo: shape(f, 72, 64, (p, u, v) => blend(C('#f3dfc4'), C('#fffaf0'), 0.55 + 0.45 * Math.sin(3.1 * TAU * v - u))),
      mat: physical({ roughness: 0.48, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
      r: 0.52, h: 0.74, sit: 0.03, n: 1, orbit: 0,
      pose: (k) => quat(0, k() * TAU, 0),
    };
  },
  blueberry() {
    const f = (u, v) => {
      const d = ball(u, v), t = Math.acos(clamp(d.y, -1, 1));
      const star = 0.3 + 0.055 * Math.cos(5 * u);
      const crown = 0.1 * Math.exp(-(((t - star) / 0.085) ** 2)) - 0.2 * smooth(star, 0.05, t);
      return d.multiplyScalar(0.165 * (1 + crown)).multiply(new THREE.Vector3(1.04, 0.92, 1.04));
    };
    return {
      geo: shape(f, 30, 28, (p, u, v) => blend(blend(C('#1b1f4d'), C('#5a6bb0'), noise(p.x * 14 + 3, p.y * 14 + 3, p.z * 14 + 3) * 0.95 - 0.1), C('#0d0d26'), smooth(0.93, 0.99, v))),
      mat: physical({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
      r: 0.17, h: 0.3, sit: 0.15, n: 12, orbit: 7,
      pose: (k) => quat(k() * 1.3 - 0.3, k() * TAU, k() - 0.5),
    };
  },
  banana() {
    const f = (u, v) => {
      const p = drum(u, v, 0.31 * (1 + 0.025 * Math.cos(3 * u)), 0.075, 0.035);
      p.y += 0.008 * Math.sin(p.x * 30) * Math.sin(p.z * 26);
      return p;
    };
    const paint = (p, u) => {
      const r = Math.hypot(p.x, p.z) / 0.31;
      const c = blend(C('#f7e3a1'), C('#fff3c9'), smooth(0.35, 0.75, r));
      const arm = 0.5 + 0.5 * Math.cos(3 * u);
      c.lerp(C('#d9b260'), 0.55 * smooth(0.5, 0.1, r) * arm);
      const seed = Math.exp(-(((r - 0.27) / 0.05) ** 2)) * smooth(0.55, 0.95, arm);
      c.lerp(C('#5b3b17'), seed * 0.8);
      return c.lerp(C('#e6c55c'), smooth(0.93, 1, r) * 0.8);
    };
    return {
      geo: shape(f, 42, 40, paint), mat: physical({ roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
      r: 0.31, h: 0.15, sit: 0.075, n: 6, orbit: 5, flat: true,
      pose: (k) => quat((k() - 0.5) * 0.35, k() * TAU, (k() - 0.5) * 0.35),
    };
  },
  butter() {
    const slab = tint(new RoundedBoxGeometry(0.74, 0.22, 0.62, 5, 0.055), (p) => blend(C('#f2b92e'), C('#ffe07a'), p.y * 4 + 0.5)).translate(0, 0.11, 0);
    const puddle = tint(new THREE.SphereGeometry(1, 48, 16), C('#f6c23a'));
    const a = puddle.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = Math.atan2(a.getZ(i), a.getX(i)), k = 0.52 + 0.06 * Math.sin(3 * u + 1) + 0.04 * Math.sin(5 * u);
      a.setXYZ(i, a.getX(i) * k, a.getY(i) * 0.035, a.getZ(i) * k);
    }
    puddle.computeVertexNormals();
    return {
      geo: join(slab, puddle), mat: physical({ roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
      r: 0.44, h: 0.22, sit: 0.005, n: 1, orbit: 0, flat: true,
      pose: (k) => quat(0, 0.3 + k() * 0.5, 0),
    };
  },
  caramelcube() {
    const cube = tint(new RoundedBoxGeometry(0.36, 0.3, 0.36, 5, 0.06), (p) => blend(C('#9c430a'), C('#e0862a'), noise(p.x * 7 + 2, p.y * 7 + 2, p.z * 7) * 0.9 + p.y));
    const k = rng(11);
    const salt = Array.from({ length: 13 }, () => place(tint(new THREE.BoxGeometry(0.032, 0.022, 0.032), C('#ffffff')),
      (k() - 0.5) * 0.26, 0.155, (k() - 0.5) * 0.26, k(), k() * 3, k()));
    return {
      geo: join(cube, salt), mat: physical({ roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.14 }),
      r: 0.23, h: 0.31, sit: 0.155, n: 7, orbit: 8,
      pose: (q) => quat((q() - 0.5) * 0.5, q() * TAU, (q() - 0.5) * 0.5),
    };
  },
  chips() {
    const f = (u, v) => {
      const r = 0.088 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.93 + 0.07)), 0.75) * (1 - 0.55 * v) * Math.min(1, v * 9);
      return new THREE.Vector3(Math.cos(u) * r * 1.25, v * 0.14, -Math.sin(u) * r * 1.25);
    };
    return {
      geo: shape(f, 14, 12, () => C('#2c1108')), mat: physical({ roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
      r: 0.085, h: 0.13, sit: 0.02, n: 34, orbit: 22,
      pose: (k) => quat((k() - 0.5) * 1.5, k() * TAU, (k() - 0.5) * 1.5),
    };
  },
  pistachio() {
    const k = rng(5);
    const g = new THREE.IcosahedronGeometry(0.1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.75 + 0.5 * noise(x * 16 + 7, y * 16 + 7, z * 16 + 7);
      p.setXYZ(i, x * s * 1.25, y * s * 0.8, z * s);
    }
    g.computeVertexNormals();
    return {
      geo: tint(g, (v) => (v.y < -0.03 ? C('#7d4b56') : blend(C('#6f9a2b'), C('#b9d166'), k()))),
      mat: physical({ roughness: 0.6 }),
      r: 0.095, h: 0.13, sit: 0.06, n: 32, orbit: 22, vary: 0.45,
      pose: (q) => quat(q() * TAU, q() * TAU, q() * TAU),
    };
  },
  marshmallow() {
    const pink = C('#ffc2cf'), white = C('#fffaf3'), toast = C('#a4602a');
    return {
      geo: shape((u, v) => drum(u, v, 0.17, 0.14, 0.06), 36, 40, (p, u) =>
        blend(blend(white, pink, smooth(-0.02, 0.05, Math.sin(u * 2) * 0.1 + p.y)), toast, smooth(0.09, 0.14, p.y) * (0.25 + 0.8 * noise(p.x * 15 + 4, p.z * 15 + 4)))),
      mat: physical({ roughness: 0.72 }),
      r: 0.18, h: 0.3, sit: 0.15, n: 8, orbit: 7,
      pose: (k) => (k() < 0.5 ? quat((k() - 0.5) * 0.3, k() * TAU, 0) : quat(1.45, k() * TAU, 0)),
    };
  },
  biscuit() {
    const dark = C('#24130d'), mid = C('#3a2016');
    const wafer = (y) => shape((u, v) => {
      const p = drum(u, v, 0.37 * (1 + 0.012 * Math.cos(24 * u)), 0.038, 0.016), r = Math.hypot(p.x, p.z) / 0.37;
      const out = y > 0 ? p.y > 0.03 : p.y < -0.03;
      if (out) p.y += Math.sign(y) * 0.016 * (Math.exp(-(((r - 0.72) / 0.035) ** 2)) + smooth(0.2, 0.9, Math.cos(8 * u)) * smooth(0.18, 0.24, r) * smooth(0.56, 0.5, r));
      p.y += y;
      return p;
    }, 48, 34, (p) => blend(dark, mid, noise(p.x * 18 + 9, p.z * 18 + 9)));
    return {
      geo: join(wafer(0.072), wafer(-0.072), shape((u, v) => drum(u, v, 0.345, 0.045, 0.02), 40, 24, () => C('#fff4e0'))),
      mat: physical({ roughness: 0.62, clearcoat: 0.1 }),
      r: 0.34, h: 0.5, sit: 0.2, n: 3, orbit: 4,
      pose: (k) => quat(0.75 + k() * 0.25, k() * TAU, 0),
    };
  },
  sprinkles() {
    return {
      geo: tint(new THREE.CapsuleGeometry(0.024, 0.11, 4, 9), C('#ffffff')).toNonIndexed(),
      mat: physical({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      colors: ['#ff4f7b', '#ffc62e', '#36c2b4', '#ffffff', '#7a5cff', '#ff7a2f'].map(C),
      r: 0.055, h: 0.048, sit: 0.024, n: 90, orbit: 34,
      pose: (k) => quat(Math.PI / 2 + (k() - 0.5) * 0.3, k() * TAU, 0),
    };
  },
};

export async function buildModels(pause) {
  const out = {};
  for (const [id, make] of Object.entries(MODELS)) {
    out[id] = { id, vary: 0.14, ...make() };
    await pause();
  }
  return out;
}

// ---- Falling and stacking ----------------------------------------------------------------------

const GRAVITY = 24;
const mat4 = new THREE.Matrix4(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), q0 = new THREE.Quaternion();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

const WHITE = [C('#ffffff')];
export function instanced(model, count) {
  const mesh = new THREE.InstancedMesh(model.geo, model.mat, count);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  const tints = model.colors ?? WHITE;
  for (let i = 0; i < count; i++) mesh.setColorAt(i, tints[i % tints.length]);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, HIDDEN);
  mesh.visible = false;
  return mesh;
}

export class Pile {
  constructor(models) {
    this.models = models;
    this.group = new THREE.Group();
    this.meshes = {};
    this.pieces = []; // oldest first: a piece can only rest on ones before it
    this.sauced = false;
    this.seed = 1;
    this.onLand = () => {};
    for (const id in models) this.group.add((this.meshes[id] = instanced(models[id], models[id].n)));
  }

  has(id) { return this.pieces.some((p) => p.id === id && !p.leaving); }

  add(id, { delay = 0, instant = false } = {}) {
    if (this.has(id)) return;
    this.pieces = this.pieces.filter((p) => p.id !== id); // drop any still flying off
    const model = this.models[id], k = rng(this.seed++ * 7 + id.length);
    const spots = [];
    for (let i = 0; i < model.n; i++) {
      const size = 1 + (k() - 0.5) * 2 * model.vary, r = model.r * size;
      const [x, z] = this.findSpot(r, model.n, spots, k);
      spots.push({ x, z });
      const big = clamp(1 - model.n / 14);
      this.pieces.push({
        id, i, model, x, z, r, h: model.h * size, size, q: model.pose(k), spin: new THREE.Vector3(k() - 0.5, k() - 0.5, k() - 0.5).normalize(),
        turn: 1.2 + k() * 1.8, y: 5.5 + k() * 1.5, vy: -2, rest: 0, base: 0, weight: 0.12 + big * 0.9,
        delay: instant ? 0 : delay + (i / model.n) * (model.n > 20 ? 0.75 : 0.5) + k() * 0.06, landed: instant, dirty: true,
      });
    }
    this.settle();
    if (instant) for (const p of this.pieces) if (p.id === id) { p.y = p.rest; p.vy = 0; }
    this.meshes[id].visible = true;
  }

  /** Tries many random spots and keeps the one with most room, near the middle for big items. */
  findSpot(r, n, own, k) {
    const limit = 1.74 - r * 0.72;
    let best = null, bestScore = Infinity;
    for (let c = 0; c < 46; c++) {
      const d = n === 1 && c === 0 ? 0 : Math.sqrt(k()) * limit, a = k() * TAU;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      let score = n === 1 ? d * 0.5 : 0;
      for (const o of this.pieces) {
        if (o.leaving || (o.r < 0.12 && r > 0.12)) continue;
        score += 9 * Math.max(0, o.r + r - Math.hypot(o.x - x, o.z - z));
      }
      let near = 1.2;
      for (const o of own) near = Math.min(near, Math.hypot(o.x - x, o.z - z));
      score -= near * 1.4;
      if (score < bestScore) { bestScore = score; best = [x, z]; }
    }
    return best;
  }

  remove(id) {
    const k = rng(this.seed++);
    for (const p of this.pieces) {
      if (p.id !== id || p.leaving) continue;
      p.leaving = true;
      p.t = 0;
      p.delay = k() * 0.12;
      p.vy = 5 + k() * 3;
      const a = Math.atan2(p.z, p.x) + (k() - 0.5);
      p.vx = Math.cos(a) * (2.5 + k() * 2);
      p.vz = Math.sin(a) * (2.5 + k() * 2);
      p.dirty = true;
    }
    this.settle();
  }

  clear() {
    this.pieces = [];
    for (const id in this.meshes) this.meshes[id].visible = false;
  }

  /** Works out where every piece should come to rest, given the sauce and whatever is beneath it. */
  settle() {
    const below = [];
    for (const p of this.pieces) {
      if (p.leaving) continue;
      let base = terrain(p.x, p.z, p.r, this.sauced);
      for (const o of below) {
        const reach = o.r + p.r * 0.35, d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < reach) base = Math.max(base, o.base + o.h * Math.pow(1 - (d / reach) ** 2, o.model.flat ? 0.15 : 0.5) * 0.94);
      }
      p.base = base;
      const rest = base + p.model.sit * p.size;
      if (Math.abs(rest - p.rest) > 1e-4) { p.rest = rest; p.dirty = true; if (p.landed && p.y < rest) p.y = rest; }
      below.push(p);
    }
  }

  update(dt) {
    let removed = false;
    const touched = new Set();
    for (const p of this.pieces) {
      if (!p.dirty) continue;
      touched.add(p.id);
      const mesh = this.meshes[p.id];
      if (p.delay > 0) {
        p.delay -= dt;
        if (!p.leaving) { mesh.setMatrixAt(p.i, HIDDEN); continue; }
      }
      let scale = p.size;
      if (p.leaving) {
        if (p.delay <= 0) {
          p.t += dt;
          p.vy -= GRAVITY * 0.7 * dt;
          p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
          scale *= 1 - smooth(0.35, 0.75, p.t);
          if (p.t > 0.75) { p.gone = removed = true; mesh.setMatrixAt(p.i, HIDDEN); continue; }
        }
        q0.setFromAxisAngle(p.spin, p.t * 7).multiply(p.q);
      } else {
        p.vy -= GRAVITY * dt;
        p.y += p.vy * dt;
        if (p.y <= p.rest) {
          p.y = p.rest;
          if (!p.landed) { p.landed = true; this.onLand(p.weight); }
          p.vy = p.vy < -1.6 ? -p.vy * 0.28 : 0;
          if (p.vy === 0) p.dirty = false;
        }
        // Spin depends on height, so every piece is the right way up the moment it lands.
        q0.setFromAxisAngle(p.spin, (p.y - p.rest) * p.turn).multiply(p.q);
      }
      mat4.compose(pos.set(p.x, p.y, p.z), q0, scl.setScalar(scale));
      mesh.setMatrixAt(p.i, mat4);
    }
    if (removed) this.pieces = this.pieces.filter((p) => !p.gone);
    for (const id of touched) {
      this.meshes[id].instanceMatrix.needsUpdate = true;
      if (!this.pieces.some((p) => p.id === id)) this.meshes[id].visible = false;
    }
  }
}

// ---- Orbiting ingredients ----------------------------------------------------------------------

export class Orbit {
  constructor(models) {
    this.models = models;
    this.group = new THREE.Group();
    this.meshes = {};
    this.items = [];
    this.angle = 0;
    this.spread = 0;
    for (const id in models) if (models[id].orbit) this.group.add((this.meshes[id] = instanced(models[id], models[id].orbit)));
  }

  set(ids) {
    for (const id in this.meshes) this.meshes[id].visible = false;
    const k = rng(ids.length * 31 + ids.join('').length);
    const list = ids.filter((id) => this.meshes[id]);
    this.items = [];
    const large = [], small = [];
    for (const id of list) {
      this.meshes[id].visible = true;
      for (let i = 0; i < this.models[id].orbit; i++) (this.models[id].r < 0.12 ? small : large).push({ id, i });
    }
    // Interleave the big pieces so the same ingredient never clumps together.
    large.sort((a, b) => a.i / this.models[a.id].orbit - b.i / this.models[b.id].orbit);
    large.forEach((o, n) => Object.assign(o, { a: (n / large.length) * TAU + (k() - 0.5) * 0.2, r: 2.95 + (k() - 0.5) * 0.5, y: (k() - 0.5) * 0.35 }));
    small.forEach((o) => Object.assign(o, { a: k() * TAU, r: 2.95 + (k() - 0.5) * 1.1, y: (k() - 0.5) * 0.8 }));
    for (const o of [...large, ...small]) {
      Object.assign(o, { s: 0.85 + k() * 0.35, lag: k() * 0.35, axis: new THREE.Vector3(k() - 0.5, k() - 0.5, k() - 0.5).normalize(), w: 0.4 + k() * 0.8, q: quat(k() * 6, k() * 6, k() * 6) });
      this.items.push(o);
    }
  }

  update(dt, time, spread) {
    this.angle += dt * (0.22 + (1 - Math.min(1, spread)) * 2.2);
    this.group.visible = spread > 0.01;
    if (!this.group.visible) return;
    for (const o of this.items) {
      const k = clamp((spread - o.lag * 0.5) / (1 - o.lag * 0.5), 0, 1.3);
      const a = o.a + this.angle, r = o.r * (0.25 + 0.75 * k);
      pos.set(Math.cos(a) * r, o.y * k + 0.08 * Math.sin(time * 1.3 + o.a * 5), Math.sin(a) * r);
      q0.setFromAxisAngle(o.axis, time * o.w).multiply(o.q);
      mat4.compose(pos, q0, scl.setScalar(o.s * smooth(0, 0.5, k)));
      this.meshes[o.id].setMatrixAt(o.i, mat4);
    }
    for (const id in this.meshes) if (this.meshes[id].visible) this.meshes[id].instanceMatrix.needsUpdate = true;
  }
}
