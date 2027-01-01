// The 3D scene: lighting, the portal behind the waffle, and the choreography between sections.
import * as THREE from 'three';
import { makeWaffle, makeSauce, makeStream, makeIron, makePlate, makeSteam, T } from './waffle.js';
import { buildModels, instanced, Pile, Orbit } from './toppings.js';
import { sauceOf } from './data.js';

const CAM_Z = 14;
const FOV = 30;
const VIEW_H = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);
const DISC_PX = 800; // size of #disc in the stylesheet, scaled from here

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

class Spring {
  constructor(x, k, c) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
  step(dt) {
    for (let n = 0; n < 2; n++) {
      const h = dt / 2;
      this.v += ((this.to - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x, to = x) { this.x = x; this.to = to; this.v = 0; }
}

/** A dark studio with soft boxes: these are the highlights you see on the sauce. */
function studio(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: '#6e6259', side: THREE.BackSide })));
  const box = (w, h, x, y, z, power, color = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  box(12, 7, -3, 14, 5, 9);
  box(3, 14, -15, 4, 5, 7);
  box(3, 12, 15, 5, 1, 6, '#ffe2bd');
  box(9, 3, 3, 3, 17, 2.4);
  box(22, 22, 0, -16, 0, 0.5, '#c98a55');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(s, 0.015).texture;
  pmrem.dispose();
  return env;
}

/** Where the waffle sits in each section, for a window of this size. The hero numbers are repeated as --cx, --cy and --size in style.css. */
function posesFor(w, h) {
  const vw = VIEW_H * (w / h);
  return w / h > 1 && w > 760
    ? { hero: { x: vw * 0.23, y: 0, s: Math.min(1.12, (vw * 0.51) / 5.9) }, build: { x: -vw * 0.25, y: 0, s: Math.min(1.04, (vw * 0.43) / 5.8) } }
    : { hero: { x: 0, y: VIEW_H * 0.22, s: Math.min(0.6, (vw * 0.84) / 5.9) }, build: { x: 0, y: VIEW_H * 0.33, s: Math.min(0.5, vw / 6.2) } };
}

/** Where the hero portal sits on screen, in CSS pixels. Works before the 3D has loaded. */
export function portalSpot() {
  const { x, y, s } = posesFor(innerWidth, innerHeight).hero, px = innerHeight / VIEW_H;
  return { x: innerWidth / 2 + x * px, y: innerHeight / 2 - y * px, r: 2.95 * s * px };
}

export class Stage {
  constructor(canvas, disc, { reduced = false } = {}) {
    this.canvas = canvas;
    this.disc = disc;
    this.reduced = reduced;
    const small = Math.min(innerWidth, innerHeight) < 600;
    const weak = (navigator.deviceMemory ?? 8) <= 4 && (navigator.hardwareConcurrency ?? 8) <= 4; // budget phones
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // refreshed every other frame in tick()
    this.pixelRatio = Math.min(devicePixelRatio || 1, weak ? 1.25 : 1.75);
    this.pace = { n: 0, sum: 0 };

    const scene = (this.scene = new THREE.Scene());
    scene.environment = studio(renderer);
    scene.environmentIntensity = 0.62;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60);
    this.camera.position.z = CAM_Z;

    const key = (this.key = new THREE.DirectionalLight('#fff1dc', 2.5));
    key.castShadow = true;
    key.shadow.mapSize.setScalar(weak ? 512 : 1024);
    Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 2, far: 24 });
    key.shadow.normalBias = 0.025;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 4;
    this.rim = new THREE.DirectionalLight('#ffb066', 1.4);
    scene.add(new THREE.HemisphereLight('#fff6ea', '#d9a878', 0.85), key, key.target, this.rim, this.rim.target);

    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.spin = new THREE.Group();
    this.tilt.rotation.order = 'YXZ';
    scene.add(this.root);
    this.root.add(this.tilt);
    this.tilt.add(this.spin);

    this.detail = weak ? 156 : small ? 180 : 204;
    this.orbitSpread = new Spring(reduced ? 1 : 0, 26, 7.5);
    this.pop = new Spring(1, 60, 10);
    this.bump = new Spring(0, 260, 15);
    this.scroll = 0;
    this.time = 0;
    this.yaw = 0.5;
    this.yawSpeed = 0;
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.arrival = null;
    this.pour = null;
    this.recede = null;
    this.currentSauce = null;
  }

  /** Makes the models one at a time, letting the page respond in between. Call once, before anything else. */
  async build(pause) {
    await pause();
    this.waffle = makeWaffle(this.detail);
    await pause();
    this.sauce = makeSauce(this.detail);
    await pause();
    this.models = await buildModels(pause);
    this.pile = new Pile(this.models);
    await pause();
    this.iron = makeIron();
    await pause();
    this.spin.add(this.waffle.group, this.sauce.mesh, this.pile.group, this.iron.group);
    this.plate = makePlate();
    this.tilt.add(this.plate);

    this.stream = makeStream();
    this.steam = makeSteam();
    this.orbit = new Orbit(this.models);
    this.orbit.group.rotation.set(0.34, 0, -0.16);
    this.root.add(this.stream.mesh, this.steam.group, this.orbit.group);

    this.pile.onLand = (w) => { this.bump.v -= w * 1.1; };
    this.resize();
  }

  // ---- Changing the waffle ----

  setTheme(sauceId) {
    const { theme } = sauceOf(sauceId);
    this.rim.color.set(theme.rim);
  }

  setBatter(id) { this.waffle.setBatter(id); this.bump.v -= 0.8; }

  setSauce(id, { instant = false } = {}) {
    const { uniforms: u, mesh } = this.sauce;
    if (id === this.currentSauce) { if (!id) mesh.visible = false; return; }
    const had = this.currentSauce;
    this.currentSauce = id;
    this.pile.sauced = !!id;
    instant ||= this.reduced;
    if (!id) {
      this.pour = null;
      this.stream.mesh.visible = false;
      if (instant) mesh.visible = false; else this.recede = 1;
      this.pile.settle();
      return;
    }
    const s = sauceOf(id);
    this.recede = null;
    mesh.visible = true;
    if (had) { u.uOld.value.copy(u.uNew.value); u.uOldThin.value.copy(u.uNewThin.value); }
    u.uNew.value.set(s.color);
    u.uNewThin.value.set(s.thin);
    if (!had || instant) { u.uOld.value.copy(u.uNew.value); u.uOldThin.value.copy(u.uNewThin.value); }
    u.uFront.value = instant ? 1 : 0;
    u.uCover.value = instant || had ? 1 : 0;
    this.stream.mat.color.set(s.color).lerp(new THREE.Color(s.thin), 0.18);
    this.pour = instant ? null : { t: 0, first: !had };
    this.pile.settle();
  }

  setToppings(ids, { instant = false } = {}) {
    instant ||= this.reduced;
    for (const id in this.models) if (this.pile.has(id) && !ids.includes(id)) this.pile.remove(id);
    ids.filter((id) => !this.pile.has(id)).forEach((id, n) => this.pile.add(id, { instant, delay: n * 0.28 }));
  }

  /** Puts a finished waffle on show with no animation. */
  show({ batter, sauce, toppings }) {
    this.pile.clear();
    this.pile.seed = 1; // the toppings land exactly where they do in the still pictures
    this.waffle.setBatter(batter);
    this.currentSauce = null;
    this.setSauce(sauce, { instant: true });
    this.setToppings(toppings, { instant: true });
    this.orbit.set(toppings);
  }

  /** Takes over from the still picture: the loose ingredients fly out and start to circle. */
  open() { this.orbitSpread.to = 1; }

  /** Puts a signature waffle on the builder's plate, with its toppings dropping in. */
  serve({ batter, sauce, toppings }) {
    this.pile.clear();
    this.setBatter(batter);
    this.currentSauce = null;
    this.setSauce(sauce, { instant: true });
    this.setToppings(toppings);
    this.orbit.set(toppings);
    this.orbitSpread.to = 1;
  }

  /** After the whirlpool: spin in shut inside the iron, spring open, pour, drop, orbit. */
  arrive(recipe) {
    if (this.reduced) { this.show(recipe); this.orbitSpread.set(1); return; }
    this.pile.clear();
    this.waffle.setBatter(recipe.batter);
    this.currentSauce = null;
    this.sauce.mesh.visible = false;
    this.stream.mesh.visible = false;
    this.pour = this.recede = null;
    this.orbit.set(recipe.toppings);
    this.orbitSpread.set(0);
    this.pop.set(0.12, 1);
    this.iron.group.visible = true;
    this.arrival = { t: 0, recipe, steps: [
      [0.92, () => { this.steam.puff(); this.bump.v = 2.2; }],
      [1.2, () => this.setSauce(recipe.sauce)],
      [1.25, () => { this.orbitSpread.to = 1; }],
      [1.95, () => this.setToppings(recipe.toppings)],
    ] };
  }

  /** Jumps to the end of an arrival, for when someone scrolls on or edits before it is done. */
  finishArrival() {
    if (!this.arrival) return;
    for (const [, run] of this.arrival.steps) run();
    this.arrival = null;
    this.iron.group.visible = false;
    this.pop.set(1);
  }

  // ---- Layout ----

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.poses = posesFor(w, h);
  }

  portal() { return portalSpot(); }

  // ---- Frame ----

  tick(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const p = smooth(0.05, 0.95, this.scroll);
    const { hero, build } = this.poses;
    const pop = this.pop.step(dt), bump = this.bump.step(dt);
    const ptr = this.pointer;
    ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 5);
    ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 5);

    if (this.arrival) this.runArrival(dt);
    this.runSauce(dt);

    // Waffle
    const x = mix(hero.x, build.x, p), y = mix(hero.y, build.y, p), s = mix(hero.s, build.s, p);
    const float = this.reduced ? 0 : Math.sin(this.time * 1.1) * 0.05 * (1 - p);
    this.root.position.set(x, y + float + bump * 0.12, 0);
    this.root.scale.setScalar(s * pop);
    this.tilt.rotation.set(mix(0.98, 0.86, p) + ptr.sy * 0.1, ptr.sx * 0.16 * (1 - p * 0.5) - Math.atan(x / CAM_Z) * p, mix(-0.14, 0, p));
    this.yawSpeed *= Math.exp(-dt * 2.4);
    const idle = this.reduced || this.dragging ? 0 : mix(0.16, 0, p);
    this.yaw += (this.yawSpeed + idle) * dt;
    const spinIn = this.arrival ? -8.5 * Math.pow(1 - clamp(this.arrival.t / 1.5), 3) : 0;
    this.spin.rotation.y = this.yaw + spinIn;
    this.spin.scale.set(1 - bump * 0.02, 1 + bump * 0.07, 1 - bump * 0.02);

    const onPlate = smooth(0.45, 1, this.scroll);
    this.plate.visible = onPlate > 0.001;
    this.plate.position.y = -T - 0.02 - (1 - onPlate) * 5;
    this.plate.scale.setScalar(0.5 + 0.5 * onPlate);

    // Orbiting ingredients leave as the builder scrolls in.
    const spread = this.orbitSpread.step(dt) * (1 - smooth(0.05, 0.5, this.scroll));
    this.orbit.update(this.reduced ? 0 : dt, this.reduced ? 0 : this.time, spread);

    // Portal
    const px = innerHeight / VIEW_H;
    const rDisc = 2.95 * hero.s * (1 - smooth(0.1, 0.7, this.scroll));
    const dx = innerWidth / 2 + mix(hero.x, x, 0.5) * px, dy = innerHeight / 2 - hero.y * px;
    this.disc.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${Math.max(0, (rDisc * px * 2) / DISC_PX).toFixed(4)})`;

    this.pile.update(dt);
    this.steam.update(dt);

    this.key.position.set(x - 3.2, y + 8.5, 7.5);
    this.key.target.position.set(x, y, 0);
    this.rim.position.set(x + 5, y + 2.5, -5);
    this.rim.target.position.set(x, y, 0);
    this.frame = (this.frame ?? 0) + 1;
    this.renderer.shadowMap.needsUpdate = this.frame % 2 === 0;
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws everything once, hidden parts included, so nothing has to be prepared mid-animation. */
  warmUp() {
    const hidden = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    for (const o of hidden) o.visible = false;
    this.tick(0); // replaces that frame before it can reach the screen
  }

  /** Called with real frame times: drops the resolution on slower graphics until motion is smooth. */
  adapt(ms) {
    const p = this.pace;
    if (ms > 250) return; // a pause, not a slow frame
    p.sum += ms;
    if (++p.n < 24) return;
    const mean = p.sum / p.n;
    p.n = p.sum = 0;
    if (mean > 25 && this.pixelRatio > 0.85) {
      this.pixelRatio = Math.max(0.85, this.pixelRatio * (mean > 40 ? 0.7 : 0.85));
      this.resize();
    }
  }

  runArrival(dt) {
    const a = this.arrival;
    a.t += dt;
    while (a.steps.length && a.t >= a.steps[0][0]) a.steps.shift()[1]();
    const u = clamp((a.t - 0.9) / 0.95), fly = u * u;
    const { top, bottom, group } = this.iron;
    top.position.set(-5.5 * fly, T + 0.5 * smooth(0, 0.25, u) + 8 * fly, -2.5 * fly);
    top.rotation.set(-2.2 * fly, 0, 2.6 * fly);
    bottom.position.set(-4.5 * fly, T + 0.4 * smooth(0, 0.25, u) + 9 * fly, 3 * fly);
    bottom.rotation.set(1.4 * fly, 0, -1.8 * fly);
    group.visible = u < 1;
    if (!a.steps.length && u >= 1) this.arrival = null;
  }

  runSauce(dt) {
    const { uniforms: u, mesh } = this.sauce;
    if (this.recede !== null) {
      this.recede -= dt / 0.55;
      u.uCover.value = Math.max(0, this.recede);
      u.uFront.value = 1;
      if (this.recede <= 0) { this.recede = null; mesh.visible = false; }
    }
    if (!this.pour) return;
    const pour = this.pour, st = this.stream.mesh;
    pour.t += dt;
    const t = pour.t, LONG = 7.5;
    const k = clamp((t - 0.26) / 1.35);
    const flow = 1 - Math.pow(1 - k, 2.4);
    u.uFront.value = flow;
    if (pour.first) u.uCover.value = flow;
    const head = Math.pow(clamp(t / 0.3), 2), tail = clamp((t - 1.05) / 0.35);
    st.visible = tail < 1;
    const pitch = this.tilt.rotation.x;
    st.position.set(0, T * Math.cos(pitch) + LONG * (1 - head), T * Math.sin(pitch));
    st.scale.set(1, LONG * (1 - tail * tail) + 0.001, 1);
    this.stream.uniforms.uTime.value = this.time;
    this.stream.uniforms.uThin.value = (1 - 0.75 * tail) * smooth(0, 0.1, t + 0.02);
    if (k >= 1 && tail >= 1) {
      u.uOld.value.copy(u.uNew.value);
      u.uOldThin.value.copy(u.uNewThin.value);
      this.pour = null;
    }
  }

  /** Prepares all materials in the background while the page stays usable. */
  compile() { return this.renderer.compileAsync(this.scene, this.camera); }

  /**
   * A still of a finished waffle on a clear background, used by tools/pictures.mjs. The frame is as wide as the circle behind it.
   * `at` is where the waffle sits in the scene, `plated` gives the builder's view of it on the plate.
   */
  portrait(recipe, { size, at = { x: 0, y: 0, s: 1 }, plated = false }) {
    this.finishArrival();
    this.show(recipe);
    this.poses = { hero: at, build: at };
    this.pop.set(1); this.bump.set(0); this.orbitSpread.set(0);
    Object.assign(this, { time: 0, yaw: 0.5, yawSpeed: 0, scroll: plated ? 1 : 0, pointer: { x: 0, y: 0, sx: 0, sy: 0 } });
    const px = size / (5.9 * at.s), h = VIEW_H * px, cam = this.camera;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    cam.aspect = 1;
    cam.setViewOffset(h, h, h / 2 + at.x * px - size / 2, h / 2 - at.y * px - size / 2, size, size);
    for (let i = 0; i < 3; i++) this.tick(0);
    const picture = this.canvas.toDataURL('image/webp', 0.86);
    cam.clearViewOffset();
    this.resize();
    return picture;
  }

  /** Small pictures of each topping for the buttons, taken from the real models. Used by tools/pictures.mjs. */
  async thumbnails(pause, size = 168) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
    cam.position.set(0, 1.9, 3);
    cam.lookAt(0, 0, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.root.visible = false;
    this.key.position.set(-3.2, 8.5, 7.5);
    this.key.target.position.set(0, 0, 0);
    const out = {};
    const around = [[0, 0], [-0.95, 0.35], [0.9, 0.45], [-0.55, -0.85], [0.6, -0.8], [0.05, 1.05], [1.45, -0.15], [-1.5, -0.35]];
    const at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
    for (const [id, m] of Object.entries(this.models)) {
      let n = 0;
      const still = () => [0.35, 0.62, 0.48, 0.81, 0.2, 0.55, 0.7][n++ % 7];
      const count = m.r > 0.4 ? 1 : m.r > 0.28 ? 3 : m.r > 0.15 ? 4 : 8;
      const gap = count === 1 ? 0 : m.r * (count === 8 ? 1.35 : 1.05);
      const mesh = instanced(m, count);
      mesh.visible = true;
      for (let j = 0; j < count; j++) {
        at.set(around[j][0] * gap, (j === 0 && count > 1 ? m.r * 0.35 : 0) - (count === 1 ? m.h * 0.5 - m.sit : 0), around[j][1] * gap);
        mesh.setMatrixAt(j, m4.compose(at, m.pose(still), one));
      }
      mesh.scale.setScalar(0.62 / (count === 1 ? m.r * 1.15 : m.r * (count === 8 ? 2.75 : 2.1)));
      this.scene.add(mesh);
      this.renderer.render(this.scene, cam);
      out[id] = this.canvas.toDataURL('image/webp', 0.88);
      this.scene.remove(mesh);
      mesh.dispose();
      await pause();
    }
    this.root.visible = true;
    this.resize();
    return out;
  }
}
