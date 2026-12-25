/* Naira in 3D. app.js works out every figure and hands over a plain description of the screen;
   this file only draws it. Every holding is one block: stacked in a tower for its type on the
   overview, spread out on its own page, and set along a road by date when it has a maturity.
   If the browser has no 3D, app.js carries on without it and every figure is still in the lists. */
import { THREE, Stage, block, face, clear, mix, sum, esc } from '../stage.js';

const SLOT = { funds: 0, bonds: 1, cps: 2, bills: 3, shares: 4 }, TIMED = ['bonds', 'bills', 'cps'], TAU = Math.PI * 2;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let S = null, M = { tab: '' }, was = '', table, road, now, blank;
const blocks = new Map(), pads = {}, ticks = [];

/* ---------- pieces ---------- */
function badge(h) {                                        // the company's logo on a white disc, or its initials
  const g = new THREE.Group(), rim = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .12, 48), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .3, clearcoat: .8 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = .42; rim.castShadow = true; g.add(rim);
  const paint = im => face([256, 256], (c, w) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, w);
    if (im) { const q = Math.min(w / im.width, w / im.height) * .8; return c.drawImage(im, (w - im.width * q) / 2, (w - im.height * q) / 2, im.width * q, im.height * q); }
    c.fillStyle = h.a; c.font = '800 104px Anybody, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(h.ini, w / 2, w / 2 + 8);
  });
  const mat = new THREE.MeshBasicMaterial({ map: paint(), toneMapped: false }), disc = new THREE.Mesh(new THREE.CircleGeometry(.36, 40), mat); disc.position.set(0, .42, .064); g.add(disc);
  const im = new Image(); im.onload = () => { if (!g.parent) return; mat.map.dispose(); mat.map = paint(im); mat.needsUpdate = true; S.draw(); }; im.src = h.logo; return g;
}
const keyOf = h => [h.name, h.logo || '', h.ini || '', h.a, h.b].join('|');
function make(t, h) {
  const g = new THREE.Group(), m = block(1, 1, h.a, h.b, { r: .055 }), o = { g, m, t, key: keyOf(h) }; g.add(m); g.userData.pick = { t, id: h.id };
  if (h.logo) g.add(o.badge = badge(h));
  o.pos = S.item({ x: 0, y: 5, z: 0, w: .001, h: .05, b: 0 }, c => {
    g.position.set(c.x, c.y, c.z); g.visible = c.w > .02; m.scale.set(Math.max(.001, c.w), 1, Math.max(.001, c.w)); m.userData.setH(Math.max(.01, c.h));
    if (o.badge) { o.badge.visible = c.b > .02; o.badge.scale.setScalar(Math.max(.001, c.b)); o.badge.position.y = c.h; }
  });
  o.pos.d = .72; o.tag = S.label(g, '', () => [0, o.pos.cur.h + (o.badge && o.badge.visible ? .92 : .12), 0], { on: false });
  S.root.add(g); return o;
}
const remove = (id, o) => { S.unlabel(o.tag); S.drop(o.pos); clear(o.g); blocks.delete(id); };
function sync() {
  const ids = new Set(); for (const t in M.types) M.types[t].list.forEach(h => ids.add(h.id));
  for (const [id, o] of blocks) if (!ids.has(id)) remove(id, o);
  for (const t in M.types) M.types[t].list.forEach(h => {
    const o = blocks.get(h.id); if (o && o.key === keyOf(h) && o.t === t) return;
    const n = make(t, h); if (o) { Object.assign(n.pos.cur, o.pos.cur); Object.assign(n.pos.tgt, o.pos.tgt); n.pos.apply(n.pos.cur); remove(h.id, o); }
    blocks.set(h.id, n);
  });
}

/* ---------- setting the stage ---------- */
function build() {
  table = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [2.35, 0], [2.45, .03], [2.48, .09], [2.45, .15], [2.38, .18], [0, .18]].map(p => new THREE.Vector2(p[0], p[1])), 90), new THREE.MeshPhysicalMaterial({ color: '#fff8ea', roughness: .4, clearcoat: .5 }));
  table.receiveShadow = table.castShadow = true; S.root.add(table);
  table.a = S.item({ s: .001 }, c => { table.scale.set(Math.max(.001, c.s), 1, Math.max(.001, c.s)); table.visible = c.s > .02; });
  road = block(1, 1, '#d9cfe4', '#ffffff', { r: .04, h: .1 }); road.castShadow = false; road.visible = false; S.root.add(road);
  now = new THREE.Object3D(); S.root.add(now); now.tag = S.label(now, 'Today', () => [0, 0, 0], { under: true, on: false });
  blank = new THREE.Object3D(); S.root.add(blank); blank.tag = S.label(blank, 'Nothing here yet', () => [0, .5, 0], { on: false });
  for (const t in SLOT) {                                  // the place each tower stands on, there even before you own any
    const a = SLOT[t] / 5 * TAU, T = M.types[t], g = new THREE.Group(), m = block(1.12, 1.12, T.a, T.b, { r: .02, h: .045 }); g.add(m); g.userData.pick = { t };
    S.root.add(g);
    const p = pads[t] = { g, top: .1 }; p.at = { x: Math.sin(a) * 1.42, y: .18, z: Math.cos(a) * 1.42 };
    p.a = S.item({ s: .001, ...p.at }, c => { g.position.set(c.x, c.y, c.z); g.scale.set(Math.max(.001, c.s), 1, Math.max(.001, c.s)); g.visible = c.s > .02; });
    p.tag = S.label(g, '', () => [0, p.top, 0], { on: false });
  }
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1, .012, .03), new THREE.MeshBasicMaterial({ color: '#b9a9c9' })), o = new THREE.Object3D(); p.visible = false; S.root.add(p); S.root.add(o);
    ticks.push({ p, o, tag: S.label(o, '', () => [0, .05, 0], { on: false, cls: 'plain' }) });
  }
  S.before = () => { const y = -S.root.rotation.y; if (M.tab === 'shares') for (const o of blocks.values()) if (o.badge) o.badge.rotation.y = y; };
  S.ontap = k => S.pick && S.pick(k); S.onsize = () => M.tab && place();
}
const daysTo = d => Math.round((d - new Date().setHours(12, 0, 0, 0)) / 864e5);
function place() {
  const tab = M.tab, fresh = was !== tab, wide = S.W / S.H > 1.05, timed = TIMED.includes(tab), home = tab === 'home';
  if (fresh) S.to(S.turn, { y: 0 }); S.limit = home ? 0 : .6;
  S.to(table.a, { s: home ? 1 : 0 });
  ticks.forEach(k => { k.p.visible = false; k.tag.on = false; });
  const most = Math.max(1, ...Object.values(M.types).map(T => sum(T.list, h => h.value)));
  let q = 0;
  for (const t in M.types) {
    const T = M.types[t], L = T.list, a = SLOT[t] / 5 * TAU, p = pads[t], wait = q++ * 60;
    S.to(p.a, home ? { s: 1, ...p.at } : t === tab && !L.length ? { s: 1.7, x: 0, y: 0, z: 0 } : { s: 0 }, home && fresh ? wait : 0); p.tag.on = home; p.tag.el.innerHTML = `${esc(T.nav)}<b>${esc(T.text)}</b>`;
    if (home) {
      let y = .225; L.forEach((h, k) => { const o = blocks.get(h.id), H = Math.max(.05, h.value / most * 2.5); S.to(o.pos, { x: Math.sin(a) * 1.42, z: Math.cos(a) * 1.42, y, w: .98, h: H - .012, b: 0 }, fresh ? wait + k * 45 : 0); o.tag.on = false; y += H; });
      p.top = y - .18 + .1;
    } else if (t !== tab) L.forEach(h => { const o = blocks.get(h.id); S.to(o.pos, { w: 0, b: 0, h: .02 }); o.tag.on = false; });
  }
  const L = home ? [] : M.types[tab].list, n = L.length; road.visible = now.tag.on = timed && n > 0; blank.tag.on = !home && !n; if (blank.tag.on) return S.frame({ w: 3.6, h: 3.4, cy: .7, el: .4, cx: 0, cz: 0 });
  if (home) return S.frame({ w: 5.5, h: wide ? 6.4 : 5.6, cy: wide ? 1.75 : 1.5, el: .42, cx: 0, cz: 0 });
  const top = Math.max(1, ...L.map(h => h.value));
  const crowd = timed && n > 5;                             // too many dates to label at once: name the chosen one
  const put = (h, k, x, z, H, y) => { const o = blocks.get(h.id), on = h.id === M.sel; S.to(o.pos, { x, z, y: y + (on ? .12 : 0), w: .95, h: Math.max(.08, H), b: h.logo ? 1 : 0 }, fresh ? k * 55 : 0); o.tag.on = on || !h.logo && !crowd; o.tag.el.innerHTML = `${esc(h.tag)}<b>${esc(h.text)}</b>`; };
  if (!timed) {
    const rows = wide ? Math.ceil(n / 7) : n <= 3 ? 1 : Math.max(2, Math.ceil(n / 4)), cols = Math.max(1, Math.ceil(n / Math.max(1, rows))), gap = rows > 2 ? 2 : 2.4;
    L.forEach((h, k) => { const r = Math.floor(k / cols), c = Math.min(cols, n - r * cols); put(h, k, (k % cols - (c - 1) / 2) * 1.25, (r - (rows - 1) / 2) * gap, h.value / top * (rows < 2 ? 2.1 : 1.65), 0); });
    return S.frame(rows < 2 ? { w: Math.max(3.2, cols * 1.25 + .6), h: 4.2, cy: 1.4, el: .2, cx: 0, cz: 0 } : { w: Math.max(4.5, cols * 1.25 + .3 + (rows - 2) * .45), h: 3.2 + 1.2 * rows, cy: 1.2, el: .46, cx: 0, cz: 0 });
  }
  // The road runs from today at the front to the last maturity at the back; neighbours in time take different lanes.
  const lanes = Math.max(3, Math.min(5, n)), W = lanes * 1.3 + .4, far = Math.max(30, ...L.map(h => h.days)) * 1.08, zOf = d => 2.6 - d / far * 5.6;
  L.forEach((h, k) => put(h, k, (k % lanes - (Math.min(n, lanes) - 1) / 2) * 1.3 + .2, zOf(Math.max(0, h.days)), h.value / top * 1.5, .1));
  road.scale.set(W, 1, 7.1); road.position.set(.2, 0, -.2); now.position.set(.2, 0, 3.4);
  const step = [1, 2, 3, 6, 12, 24].find(s => far / 30.4 / s <= 7) || 60, t0 = new Date(); let d = new Date(t0.getFullYear(), t0.getMonth() + 1, 1, 12);
  while (step > 1 && d.getMonth() % Math.min(step, 12)) d.setMonth(d.getMonth() + 1);
  for (const k of ticks) {
    const z = zOf(daysTo(d)); if (z < -3.6 || !n) break; k.p.visible = true; k.p.scale.x = W; k.p.position.set(.2, .106, z); k.o.position.set(.2 - W / 2 - .38, .1, z);
    k.tag.on = daysTo(d) > far * .06; k.tag.el.textContent = MON[d.getMonth()] + (step >= 6 || far > 400 ? ' ' + String(d.getFullYear()).slice(2) : ''); d.setMonth(d.getMonth() + step);
  }
  S.frame({ w: W + 2.3, h: wide ? 6.8 : 6, cy: wide ? .7 : .45, el: .62, cx: -.15, cz: 0 });
}
// app.js calls this with every change; the same blocks move to their new places.
function show(m) { M = m; if (!m.tab) { was = ''; return; } sync(); place(); was = m.tab; }

const fonts = document.fonts ? Promise.all([document.fonts.load('800 40px Anybody'), document.fonts.load('800 40px Anybody', '₦'), document.fonts.load('600 14px "Reddit Sans"')]) : Promise.resolve();
Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  try { M = { tab: '', types: window.NAIRA_TYPES }; S = new Stage(document.getElementById('gl'), document.getElementById('tags')); build(); window.Naira3D = { show, stage: S, onpick: f => { S.pick = f; } }; }
  catch (e) { console.warn('3D', e); window.Naira3D = null; document.body.classList.add('flat'); }
  dispatchEvent(new Event('scene-ready'));
});
