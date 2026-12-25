/* Shared 3D stage for both prototypes: one canvas, spring motion, drag, tap and HTML labels.
   Draws only while something is moving, so it stays easy on a phone battery. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAY = 864e5, TODAY = '2026-12-25';
const at = iso => Date.parse(iso + 'T12:00:00Z');
const isoOf = ms => new Date(ms).toISOString().slice(0, 10);
const daysTo = iso => Math.round((at(iso) - at(TODAY)) / DAY);
const addDays = (iso, n) => isoOf(at(iso) + n * DAY);
const addMonths = (iso, n) => { const d = new Date(at(iso)); d.setUTCMonth(d.getUTCMonth() + n); return isoOf(d.getTime()); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nice = iso => +iso.slice(8) + ' ' + MON[+iso.slice(5, 7) - 1];
const niceY = iso => nice(iso) + ' ' + iso.slice(0, 4);

function mix(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }

class Stage {
  constructor(canvas, labels) {
    this.canvas = canvas; this.labelBox = labels; this.labels = []; this.items = new Set(); this.jobs = new Set();
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .55;
    this.cam = new THREE.PerspectiveCamera(26, 1, .1, 200);
    this.root = new THREE.Group(); this.scene.add(this.root);
    const sun = this.sun = new THREE.DirectionalLight('#fff4e0', 2.6); sun.position.set(-4, 9, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 }); this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#ffe2c4', .7));
    this.floorMat = new THREE.ShadowMaterial({ color: '#1b2b3a', opacity: .2 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 40), this.floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    this.view = this.item({ w: 6, h: 3, cy: 1, el: .3, cx: 0, cz: 0 }, () => {}); this.view.k = 60;
    this.turn = this.item({ y: 0 }, c => { this.root.rotation.y = c.y; });
    this.drag = 'turn'; this.limit = .6;
    this.pointer(); new ResizeObserver(() => this.size()).observe(canvas.parentElement); this.size();
  }
  size() {
    const b = this.canvas.parentElement.getBoundingClientRect(); if (!b.width || !b.height) return;
    this.W = b.width; this.H = b.height; this.r.setSize(b.width, b.height, false); this.cam.aspect = b.width / b.height; this.cam.updateProjectionMatrix();
    this.onsize && this.onsize(); this.draw();
  }
  // A springy set of numbers. apply(cur) puts them on screen.
  item(cur, apply) { const it = { cur: { ...cur }, tgt: { ...cur }, v: {}, apply, wait: 0, k: 95, d: .82 }; this.items.add(it); apply(it.cur); return it; }
  drop(it) { this.items.delete(it); }
  to(it, tgt, wait = 0) {
    Object.assign(it.tgt, tgt); it.wait = calm.matches ? 0 : wait; it.live = true;
    if (calm.matches) { Object.assign(it.cur, it.tgt); it.v = {}; it.live = false; it.apply(it.cur); }
    this.draw();
  }
  frame(v) { this.to(this.view, v); }
  job(fn) { this.jobs.add(fn); this.draw(); }           // fn(dt) returns true while it still has work
  draw() { if (!this.on) { this.on = true; this.last = 0; requestAnimationFrame(t => this.tick(t)); } }
  step(dt) {
    let busy = false;
    for (const it of this.items) {
      if (!it.live) continue;
      if (it.wait > 0) { it.wait -= dt * 1000; busy = true; continue; }
      let still = true; const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n, damp = 2 * Math.sqrt(it.k) * it.d;
      for (const p in it.tgt) {
        let c = it.cur[p], v = it.v[p] || 0;
        for (let i = 0; i < n; i++) { v += (it.k * (it.tgt[p] - c) - damp * v) * h; c += v * h; }
        if (Math.abs(it.tgt[p] - c) < .0008 && Math.abs(v) < .004) { c = it.tgt[p]; v = 0; } else still = false;
        it.cur[p] = c; it.v[p] = v;
      }
      it.apply(it.cur); if (still) it.live = false; else busy = true;
    }
    for (const j of this.jobs) if (j(dt)) busy = true; else this.jobs.delete(j);
    return busy;
  }
  tick(t) {
    const dt = this.last ? Math.min(.05, (t - this.last) / 1000) : .016; this.last = t;
    const busy = this.step(dt); this.render();
    if (busy || this.held) requestAnimationFrame(t => this.tick(t)); else this.on = false;
  }
  settle() { for (let i = 0; i < 600 && this.step(.03); i++); this.render(); }
  render() {
    const v = this.view.cur, tan = Math.tan(this.cam.fov * Math.PI / 360);
    const d = Math.max(v.h / 2 / tan, v.w / 2 / tan / this.cam.aspect);
    this.cam.position.set(v.cx, v.cy + Math.sin(v.el) * d, v.cz + Math.cos(v.el) * d); this.cam.lookAt(v.cx, v.cy, v.cz);
    this.before && this.before();
    this.r.render(this.scene, this.cam);
    const p = new THREE.Vector3();
    for (const l of this.labels) {
      let show = l.on !== false; for (let o = l.obj; o && show; o = o.parent) if (!o.visible) show = false;
      if (l.shown !== show) { l.el.style.opacity = show ? 1 : 0; l.el.style.visibility = show ? 'visible' : 'hidden'; l.shown = show; }
      if (!show) continue;
      l.obj.getWorldPosition(p); const o = l.off(); p.x += o[0]; p.y += o[1]; p.z += o[2]; p.project(this.cam);
      const w = l.el.offsetWidth / 2 + 4, x = clamp((p.x + 1) / 2 * this.W, w, Math.max(w, this.W - w)), y = (1 - p.y) / 2 * this.H;
      l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${l.under ? '0' : '-100%'})`;
    }
  }
  label(obj, html, off = () => [0, 0, 0], opt = {}) {
    const el = document.createElement('div'); el.className = 'tag ' + (opt.cls || ''); el.innerHTML = html; this.labelBox.append(el);
    const l = { obj, el, off, under: opt.under, on: opt.on }; this.labels.push(l); return l;
  }
  unlabel(l) { l.el.remove(); this.labels = this.labels.filter(x => x !== l); }
  pointer() {
    const c = this.canvas, ray = new THREE.Raycaster(), m = new THREE.Vector2(); let p = null;
    const hit = e => {
      const b = c.getBoundingClientRect(); m.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(m, this.cam);
      for (const h of ray.intersectObject(this.root, true)) { let o = h.object, seen = true; for (let q = o; q; q = q.parent) if (!q.visible) seen = false; if (!seen) continue; while (o && !o.userData.pick) o = o.parent; if (o) return o.userData.pick; }
      return null;
    };
    c.addEventListener('pointerdown', e => { p = { x: e.clientX, y: e.clientY, last: e.clientX, r0: this.turn.cur.y, vx: 0, moved: false }; });
    addEventListener('pointermove', e => {
      if (!p) { if (e.target === c && e.pointerType === 'mouse') c.style.cursor = hit(e) ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - p.x; if (!p.moved && Math.hypot(dx, e.clientY - p.y) < 6) return;
      p.moved = true; p.vx = e.clientX - p.last; p.last = e.clientX;
      if (this.drag === 'turn') { let y = p.r0 + dx * .009; if (this.limit) y = clamp(y, -this.limit, this.limit); this.turn.cur.y = this.turn.tgt.y = y; this.root.rotation.y = y; this.draw(); }
      else this.drag(dx, false);
    });
    const up = (e, cancel) => {
      if (!p) return; const q = p; p = null;
      if (!q.moved) { if (!cancel) { const k = hit(e); k && this.ontap && this.ontap(k); } return; }
      if (this.drag === 'turn') { let y = this.turn.cur.y + q.vx * .06; if (this.limit) y = clamp(y, -this.limit, this.limit); this.to(this.turn, { y }); } else this.drag(e.clientX - q.x, true);
    };
    addEventListener('pointerup', e => up(e, false)); addEventListener('pointercancel', e => up(e, true));
  }
}

/* A rounded block whose height can change without squashing its corners, shaded dark at the foot to light at the top. */
function block(w, d, low, high, opt = {}) {
  const r = opt.r ?? .07, g = new RoundedBoxGeometry(w, r * 2 + .001, d, 4, r), base = g.attributes.position.array.slice(), n = base.length / 3;
  const col = new Float32Array(n * 3), a = new THREE.Color(low), b = new THREE.Color(high);
  for (let i = 0; i < n; i++) { const c = base[i * 3 + 1] > 0 ? b : a; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .34, clearcoat: .6, clearcoatRoughness: .25 });
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
  m.userData.setH = h => {                               // the foot stays at y = 0
    const p = g.attributes.position.array, k = Math.max(h, .012), flat = Math.min(1, k / (r * 2));
    for (let i = 0; i < n; i++) { const y = base[i * 3 + 1]; p[i * 3 + 1] = flat < 1 ? (y + r) * flat : y > 0 ? y - r + k : y + r; }
    g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); m.userData.h = k;
  };
  m.userData.setH(opt.h ?? 1); return m;
}
function face(px, paint) {
  const c = document.createElement('canvas'); c.width = px[0]; c.height = px[1]; paint(c.getContext('2d'), px[0], px[1]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* The colour behind the stage cross-fades between places. */
let groundOn = 0;
function ground(colors, ink) {
  const css = `linear-gradient(180deg,${colors.join(',')})`; if (ground.now === css) return; ground.now = css;
  const next = $('g' + (groundOn ^= 1)), prev = $('g' + (groundOn ^ 1)); next.style.background = css; next.style.opacity = 1; prev.style.opacity = 0;
  document.documentElement.style.setProperty('--on', ink || '#fff');
  const m = document.querySelector('meta[name=theme-color]'); m && (m.content = colors[0].split(' ')[0]);
}
let sayT; function say(t) { const e = $('say'); e.textContent = t; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), 2600); }
