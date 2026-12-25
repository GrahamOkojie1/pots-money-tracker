/* Pots in 3D. app.js works out every figure and hands over a plain description of the screen;
   this file only draws it: savings jars, payslip columns, treats and the ring of subscriptions.
   If the browser has no 3D, app.js carries on without it and every figure is still in the lists. */
import { THREE, Stage, block, face, clear, mix, clamp, sum, esc, calm } from './stage.js';

let S = null, M = { tab: '' }, was = '', slide = 0, tex, glass, cork, shelf, steps, hub;
const jars = new Map(), cols = new Map(), piles = new Map(), coins = new Map();
const TAU = Math.PI * 2;

/* ---------- jars ---------- */
const lathe = (pts, seg = 56) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const R = .455, FULL = .98, FOOT = .045, LID = 1.27;
const wave = (a, k) => .016 * Math.sin(a * 2 + k * 1.7) + .011 * Math.sin(a * 3 - k * 2.3);
function sandLayer(y0, y1, k, last) {                     // one month of saving
  const seg = 48, pos = [], uv = [], idx = [], amp = Math.min(1, (y1 - y0) / .05);
  for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = Math.sin(a) * R, z = Math.cos(a) * R; pos.push(x, y0 + (k ? wave(a, k - 1) * Math.min(1, y0 / .1) : 0), z, x, y1 + wave(a, k) * amp, z); uv.push(i / 8, y0 * 3, i / 8, y1 * 3); }
  for (let i = 0; i < seg; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  if (last) { const c = pos.length / 3; pos.push(0, y1 + .05 * amp, 0); uv.push(0, 0); const s = c + 1; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; pos.push(Math.sin(a) * R, y1 + wave(a, k) * amp, Math.cos(a) * R); uv.push(Math.sin(a) * 2, Math.cos(a) * 2); } for (let i = 0; i < seg; i++) idx.push(c, s + i, s + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function jarLabel(j) {                                    // long names go on two lines
  return face([460, 190], (c, w, h) => {
    c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h); c.fillStyle = j.a; c.textAlign = 'center'; c.textBaseline = 'middle';
    const font = s => { c.font = `700 ${s}px Gabarito, sans-serif`; }, fits = (t, s) => { font(s); return c.measureText(t).width <= w - 46; };
    let size = 84; while (size > 58 && !fits(j.name, size)) size -= 3;
    if (fits(j.name, size)) return c.fillText(j.name, w / 2, h / 2 + 4);
    const words = j.name.split(/\s+/); let best = [j.name, ''], gap = 1e9;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), d = Math.abs(a.length - b.length); if (d < gap) { gap = d; best = [a, b]; } }
    size = 64; while (size > 26 && !(fits(best[0], size) && fits(best[1], size))) size -= 2; font(size);
    if (!best[1]) return c.fillText(best[0], w / 2, h / 2 + 4);
    c.fillText(best[0], w / 2, h / 2 - size * .5 + 2); c.fillText(best[1], w / 2, h / 2 + size * .5 + 4);
  });
}
const share = m => { m.userData.shared = true; return m; };
const jarKey = j => [j.name, j.a, j.b, j.goal].join('|');
function makeJar(j, i) {
  const g = new THREE.Group(); g.userData.pick = { jar: j.id };
  const body = share(new THREE.Mesh(makeJar.g ||= lathe([[0, 0], [.44, 0], [.485, .02], [.5, .07], [.5, 1.0], [.485, 1.08], [.42, 1.16], [.4, 1.2], [.4, 1.29], [.425, 1.3], [.425, 1.325], [.385, 1.325]]), glass)); body.renderOrder = 3; g.add(body);
  const sand = new THREE.Group(); g.add(sand);
  const lid = share(new THREE.Mesh(makeJar.l ||= lathe([[0, 0], [.36, 0], [.38, .06], [.44, .065], [.455, .085], [.455, .17], [.44, .19], [0, .19]]), j.goal ? new THREE.MeshPhysicalMaterial({ color: mix(j.a, j.b, .45), roughness: .35, clearcoat: .7 }) : cork)); lid.castShadow = true; g.add(lid);
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(.506, .506, .26, 24, 1, true, -.72, 1.44), new THREE.MeshStandardMaterial({ roughness: .8, map: jarLabel(j) })); paper.position.y = .84; paper.renderOrder = 4; g.add(paper);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, 1.2, 20), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); shade.position.y = .6; shade.castShadow = true; g.add(shade);
  const o = { j, g, sand, key: jarKey(j), bands: j.bands.join(), isNew: true };
  o.level = S.item({ v: 0 }, c => fill(o, c.v)); o.cap = S.item({ y: LID }, c => { lid.position.y = c.y; lid.rotation.z = (c.y - LID) * .35; });
  o.pos = S.item({ x: 0, y: 0, z: 0, s: .001, r: 0 }, c => { g.position.set(c.x, c.y, c.z); g.scale.setScalar(Math.max(c.s, .001)); g.rotation.y = c.r; g.visible = c.s > .02; });
  S.root.add(g); return o;
}
function fill(o, v) {                                      // v = cents of sand showing
  const h = x => FOOT + Math.min(1, x / o.j.cap) * FULL, L = o.j.bands, n = L.length; o.sand.children.forEach(m => m.geometry.dispose());
  let from = 0, used = 0; const lastOne = L.reduce((q, p, i) => p > 0 ? i : q, 0);
  L.forEach((p, i) => {
    const to = Math.min(v, from + p); if (p <= 0 || to - from < 1 || h(to) - h(from) < 1e-4) { from += p; return; }
    let m = o.sand.children[used]; if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: tex, roughness: .95 })); o.sand.add(m); }
    m.geometry = sandLayer(h(from), h(to), i, to >= v - 1 || i === lastOne); m.material.color.copy(mix(o.j.a, o.j.b, n > 1 ? .12 + .88 * i / (n - 1) : .5)); m.visible = true; used++; from += p;
  });
  for (let i = used; i < o.sand.children.length; i++) { o.sand.children[i].visible = false; o.sand.children[i].geometry = new THREE.BufferGeometry(); }
  o.top = h(v);
}
function pour(o) {
  if (calm.matches) return;
  const n = 110, m = new THREE.InstancedMesh(new THREE.SphereGeometry(.019, 6, 5), new THREE.MeshStandardMaterial({ color: mix(o.j.a, o.j.b, .85), roughness: .8 }), n), q = new THREE.Object3D(); m.frustumCulled = false; o.g.add(m); let t = 0;
  const p = [...Array(n)].map((_, i) => ({ t: .25 + i / n * .95, x: (Math.random() - .5) * .16, z: (Math.random() - .5) * .16 }));
  S.job(dt => { t += dt; p.forEach((k, i) => { const u = t - k.t, y = 2.5 - 4.4 * u * u; q.position.set(k.x, u < 0 || y < o.top ? -9 : y, k.z); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.instanceMatrix.needsUpdate = true; if (t < 2) return true; o.g.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); return false; });
  S.to(o.cap, { y: 2.75 }); clearTimeout(o.shut); o.shut = setTimeout(() => S.to(o.cap, { y: LID }), 1650);
}
function syncJars() {
  const ids = new Set(M.jars.map(j => j.id));
  for (const [id, o] of jars) if (!ids.has(id)) { S.drop(o.level, o.cap, o.pos); clear(o.g); jars.delete(id); }
  M.jars.forEach((j, i) => {
    let o = jars.get(j.id);
    if (o && o.key !== jarKey(j)) { const at = { ...o.pos.cur }, v = o.level.cur.v; S.drop(o.level, o.cap, o.pos); clear(o.g); o = makeJar(j, i); o.isNew = false; Object.assign(o.pos.cur, at); o.pos.apply(o.pos.cur); o.level.cur.v = o.level.tgt.v = v; o.bands = ''; jars.set(j.id, o); }
    if (!o) jars.set(j.id, o = makeJar(j, i));
    const old = o.level.tgt.v, v = sum(j.bands); o.j = j;
    if (o.isNew) { o.isNew = false; S.to(o.level, { v }, 200 + i * 60); }
    else if (o.bands !== j.bands.join()) { const more = M.tab === 'pots' && M.sel === j.id && v > old; fill(o, o.level.cur.v); if (more) pour(o); S.to(o.level, { v }, more ? 450 : 0); }
    o.bands = j.bands.join();
  });
}

/* ---------- payslip columns ---------- */
function syncCols() {
  const keyOf = c => c.id + '|' + c.a + '|' + c.items.length, keys = new Set(M.cols.map(keyOf));
  for (const [k, o] of cols) if (!keys.has(k)) { S.unlabel(o.tag); S.drop(o.hs, o.pos); clear(o.g); cols.delete(k); }
  M.cols.forEach(a => {
    if (cols.has(keyOf(a))) { cols.get(keyOf(a)).a = a; return; }
    const g = new THREE.Group(), n = a.items.length; g.userData.pick = { acc: a.id }; scenes.pay.add(g);
    const o = { a, g, bits: a.items.map((_, k) => { const m = block(.84, .84, mix(a.a, a.b, k / Math.max(n, 2) * .9), mix(a.a, a.b, (k + 1) / Math.max(n, 2) * .9), { r: .05 }); g.add(m); return m; }) };
    o.hs = S.item(Object.fromEntries(a.items.map((_, k) => ['h' + k, 0])), c => { let y = 0; o.bits.forEach((m, k) => { const h = c['h' + k]; m.visible = h > .004; m.userData.setH(Math.max(.004, h - .012)); m.position.y = y; y += Math.max(0, h); }); o.top = y; });
    o.pos = S.item({ x: 0, z: 0, l: 0 }, c => g.position.set(c.x, c.l, c.z)); o.tag = S.label(g, '', () => o.back ? [0, o.top + .12, 0] : [0, 0, .6]); cols.set(keyOf(a), o);
  });
  return M.cols.map(a => cols.get(keyOf(a)));
}

/* ---------- treats: one object for each ---------- */
function buildTreat(kind, a, b) {
  const g = new THREE.Group(), P = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .45, clearcoat: .3, ...o }), add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  if (kind === 'coffee') {
    add(lathe([[0, 0], [.2, 0], [.27, .56], [.285, .57], [.27, .58]], 36), P('#fff8ec')); add(lathe([[.222, .14], [.232, .14], [.264, .42], [.254, .42]], 36), P('#8a4e22', { roughness: .9 })); add(lathe([[.29, .56], [.295, .6], [.26, .62], [.25, .66], [0, .66]], 36), P('#3a2114')); g.userData.h = .62;
  } else if (kind === 'take') {
    g.add(block(.62, .46, '#c23c0c', '#ff9a3c', { r: .05, h: .34 })); const l = block(.68, .52, '#ffe6bf', '#fff6e2', { r: .035, h: .08 }); l.position.y = .33; g.add(l); add(new THREE.CylinderGeometry(.1, .1, .02, 24), P('#c23c0c'), .418); g.userData.h = .41;
  } else if (kind === 'eat') {
    add(lathe([[0, .02], [.24, .02], [.4, .07], [.42, .09], [.38, .09], [.24, .05], [0, .05]], 44), P('#ffffff')); add(lathe([[.3, .08], [.295, .16], [.25, .27], [.16, .35], [0, .38]], 40), P('#e8285f', { clearcoat: 1, roughness: .2 })); add(new THREE.SphereGeometry(.045, 16, 12), P('#ffd257', { metalness: .6, roughness: .3 }), .41); g.userData.h = .47;
  } else if (kind === 'snack') {
    g.add(block(.66, .32, '#a35c00', '#ffc83a', { r: .05, h: .15 })); g.add(block(.26, .325, '#7a1730', '#d13a5e', { r: .04, h: .156 })); g.userData.h = .155;
  } else {                                                 // any category you marked as a treat yourself: a wrapped parcel
    g.add(block(.52, .52, a, b, { r: .05, h: .36 })); g.add(block(.12, .53, '#fff3cf', '#ffffff', { r: .02, h: .366 })); g.userData.h = .365;
  }
  return g;
}
const TALL = 14;                                           // more than this in a pile and the pile stops growing
function syncTreats() {
  const ids = new Set(M.treats.map(t => t.id)), n = M.treats.length;
  for (const [id, p] of piles) if (!ids.has(id)) { S.unlabel(p.tag); p.list.forEach(o => { S.drop(o.pos); clear(o.g); }); p.foot.removeFromParent(); piles.delete(id); }
  M.treats.forEach((t, i) => {
    let p = piles.get(t.id); const first = !p, x = (i - (n - 1) / 2) * 1.02;
    if (!p) { const foot = new THREE.Object3D(); scenes.treats.add(foot); piles.set(t.id, p = { list: [], foot, tag: S.label(foot, '', () => [0, p.low ? -.42 : 0, 0], { under: true }) }); }
    p.foot.position.set(x, 0, .55); p.tag.el.innerHTML = `${esc(t.name)}<b>${esc(t.text)}</b>`; p.x = x;
    p.low = i % 2 === 1 && S.W / n < 84;                   // on a narrow phone every other label drops a row
    const want = t.items.slice(0, TALL), keep = new Set(want), gone = p.list.filter(o => !keep.has(o.id));
    gone.forEach(o => { S.drop(o.pos); clear(o.g); }); p.list = p.list.filter(o => keep.has(o.id));
    let y = 0;
    p.list.forEach(o => { o.y = y; y += o.h; });
    want.filter(id => !p.list.some(o => o.id === id)).forEach((id, k) => {
      const g = buildTreat(t.kind, t.a, t.b), o = { id, g, h: g.userData.h, y }, fall = !first && was === 'treats'; g.userData.pick = { treat: t.id }; scenes.treats.add(g); const tilt = (p.list.length * 2.4 % 1 - .5) * .5;
      o.pos = S.item({ y: fall ? 4.5 : y, s: fall ? 1 : .001 }, c => { g.position.set(p.x, Math.max(o.y, c.y), 0); g.scale.setScalar(Math.max(.001, c.s)); g.rotation.y = tilt; }); o.pos.d = .55; o.pos.k = 130; y += o.h; p.list.push(o);
    });
    p.high = y;
  });
}

/* ---------- subscriptions: the next 30 days as a ring ---------- */
const coinR = p => .19 + Math.sqrt(Math.min(p, 9000) / 100) * .042;
function coinFace(m, s) {
  const paint = im => face([256, 256], (c, w, h) => {
    const q = c.createLinearGradient(0, h, 0, 0); q.addColorStop(0, s.a); q.addColorStop(1, s.b); c.fillStyle = q; c.fillRect(0, 0, w, h);
    if (im) { c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, h / 2, w * .4, 0, TAU); c.fill(); c.save(); c.clip(); const k = Math.min(w * .52 / im.width, w * .52 / im.height); c.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); c.restore(); return; }
    c.fillStyle = '#fff'; c.font = '700 150px Gabarito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((s.name.trim()[0] || '?').toUpperCase(), w / 2, h / 2 + 10);
  });
  m.map = paint();
  // Only pictures kept inside the record can go on a coin; a logo from a website shows in the list instead.
  if (/^data:image\//.test(s.logo || '')) { const im = new Image(); im.onload = () => { m.map.dispose(); m.map = paint(im); m.needsUpdate = true; S.draw(); }; im.src = s.logo; }
}
function syncCoins() {
  const keyOf = s => [s.id, s.name, s.amt, s.a, (s.logo || '').length].join('|'), keys = new Set(M.subs.map(keyOf)), day = {};
  for (const [k, o] of coins) if (!keys.has(k)) { S.unlabel(o.tag); S.drop(o.pos); clear(o.g); coins.delete(k); }
  M.subs.forEach((s, i) => {
    let o = coins.get(keyOf(s));
    if (!o) {
      const r = coinR(s.amt), g = new THREE.Group(), coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .13, 48), new THREE.MeshPhysicalMaterial({ color: mix(s.a, s.b, .35), roughness: .3, clearcoat: .8 })); coin.rotation.x = Math.PI / 2; coin.position.y = r; coin.castShadow = true; g.add(coin);
      const mat = new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .8 }); coinFace(mat, s); const disc = new THREE.Mesh(new THREE.CircleGeometry(r * .9, 40), mat); disc.position.set(0, r, .068); g.add(disc);
      g.userData.pick = { sub: s.id }; scenes.subs.add(g); o = { g, r };
      o.pos = S.item({ a: s.d / 30 * TAU, y: .08, s: .001, q: 2.15 }, c => { g.position.set(Math.sin(c.a) * c.q, c.y, Math.cos(c.a) * c.q); g.scale.setScalar(Math.max(.001, c.s)); g.visible = c.s > .02; });
      o.tag = S.label(g, '', () => [0, r * 2 + .1, 0], { on: false }); coins.set(keyOf(s), o);
    }
    const k = day[s.d] = (day[s.d] ?? -1) + 1, on = s.d < 30, sel = s.id === M.sub;   // two on one day stand one behind the other
    S.to(o.pos, { a: s.d / 30 * TAU, q: 2.15 - k * .42, y: on && sel ? .4 : .08, s: on ? 1 : 0 }, was !== 'subs' ? i * 45 : 0);
    o.tag.el.innerHTML = `${esc(s.name)}<b>${esc(s.text)}</b>`; o.tag.on = on && sel;
  });
}

/* ---------- setting the stage ---------- */
const scenes = {};
function build() {
  tex = face([128, 128], (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 212 + Math.random() * 43; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.userData.shared = true;
  glass = new THREE.MeshPhysicalMaterial({ color: '#eafcff', transparent: true, opacity: .2, roughness: .04, clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
  cork = new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: .95, map: tex });
  shelf = new THREE.Group(); S.root.add(shelf);
  steps = [.2, 1.02, 1.84].map((h, i) => { const m = block(1, 1.25, ['#a5e3d0', '#7fd3c0', '#62c2b0'][i], '#ffffff', { r: .09, h }); m.position.z = .9 - i * 1.3; shelf.add(m); return m; });
  for (const k of ['pay', 'treats', 'subs']) { scenes[k] = new THREE.Group(); scenes[k].visible = false; S.root.add(scenes[k]); }
  for (let d = 0; d < 30; d++) { const a = d / 30 * TAU, m = block(d % 5 ? .07 : .1, d % 5 ? .3 : .46, d ? '#0b4aa2' : '#e08a00', d ? '#8fd4ff' : '#ffe05a', { r: .02, h: d ? .08 : .3 }); m.position.set(Math.sin(a) * 2, 0, Math.cos(a) * 2); m.rotation.y = a; scenes.subs.add(m); }
  const t0 = new THREE.Object3D(); t0.position.set(0, 0, 2.3); scenes.subs.add(t0); S.label(t0, 'Today', () => [0, 0, 0], { under: true });
  const h = new THREE.Object3D(); h.position.y = .1; scenes.subs.add(h); hub = S.label(h, '', () => [0, 0, -.4], { cls: 'hub' });
  S.before = () => { if (scenes.subs.visible) { const y = -S.root.rotation.y; for (const o of coins.values()) o.g.rotation.y = y; } };
  S.ontap = k => S.pick && S.pick(k);
  S.onsize = () => place();
}
function shelfRows(n, tall) {                              // first pots at the back, goals at the front
  const T = Math.min(tall ? 3 : 2, Math.max(1, Math.ceil(n / 2))), base = Math.floor(n / T), extra = n % T, rows = []; let at = 0;
  for (let b = 0; b < T; b++) { const c = base + (b >= T - extra ? 1 : 0); rows.unshift([...Array(c)].map((_, k) => at + k)); at += c; }
  return rows;
}
function place() {
  if (!S || !S.W) return; const tab = M.tab, fresh = was !== tab, wide = S.W / S.H, tall = wide < 1.05;
  shelf.visible = tab === 'home'; for (const k in scenes) scenes[k].visible = tab === k;
  if (!tab) return;
  if (fresh && tab !== 'subs') S.to(S.turn, { y: 0 });
  S.drag = tab === 'pots' ? swipe : 'turn'; S.limit = tab === 'subs' ? 0 : .6;
  const L = M.jars, rows = shelfRows(L.length, tall), most = Math.max(1, ...rows.map(r => r.length)), sel = Math.max(0, L.findIndex(j => j.id === M.sel)), wideShelf = Math.max(tall ? 5.1 : 7.6, most * 1.2 + .35);
  steps.forEach((m, i) => { m.scale.x = wideShelf; m.visible = i < rows.length; });
  L.forEach((j, i) => {
    const o = jars.get(j.id);
    if (tab === 'home') { const q = rows.findIndex(r => r.includes(i)), n = rows[q].length, k = rows[q].indexOf(i); S.to(o.pos, { x: (k - (n - 1) / 2) * 1.2, y: [.2, 1.02, 1.84][q], z: .9 - q * 1.3, s: 1, r: 0 }, fresh ? i * 35 : 0); }
    else if (tab === 'pots') { const d = i - sel + slide, q = Math.min(1, Math.abs(d)); S.to(o.pos, { x: d * 1.3 + Math.sign(d) * q * .35, y: 0, z: -q * 1.1, s: Math.abs(d) > 5 ? 0 : 1.55 - q * .6, r: -clamp(d, -1, 1) * .3 }); }
    else S.to(o.pos, { s: 0 }, i * 12);
  });
  if (tab === 'home') S.frame({ w: wideShelf + (tall ? .4 : 1), h: tall ? 4.9 : 3.7, cy: tall ? 1.35 : 1.05, el: .3, cx: 0, cz: 0 });
  if (tab === 'pots') S.frame({ w: wide > 1.1 ? 5.6 : 3.3, h: 3.25, cy: 1.25, el: .14, cx: 0, cz: 0 });
  if (tab === 'pay') {
    const list = syncCols(), n = list.length, nb = n > 5 ? Math.floor(n / 2) : 0, most = Math.max(...M.cols.map(c => sum(c.items)), 100000), per = 3.54 / most;
    list.forEach((o, i) => { const b = i < nb, c = b ? nb : n - nb, k = b ? i : i - nb; o.back = b; o.tag.under = !b; S.to(o.pos, { x: (k - (c - 1) / 2) * (c > 4 ? 1.02 : 1.22), z: b ? -.9 : nb ? 1.1 : 0, l: o.a.id === M.acc ? .14 : 0 }); S.to(o.hs, Object.fromEntries(o.a.items.map((v, q) => ['h' + q, v > 0 ? Math.max(.03, v * per) : 0])), fresh ? i * 60 : 0); o.tag.el.innerHTML = `${esc(o.a.short)}<b>${esc(o.a.text)}</b>`; });
    S.frame({ w: Math.max(5.7, (n - nb) * 1.02 + .5), h: wide > .75 ? 6.3 : 5.5, cy: wide > .75 ? 1.5 : 1.75, el: .36, cx: 0, cz: 0 });
  } else if (fresh) for (const o of cols.values()) S.to(o.hs, Object.fromEntries(o.bits.map((_, k) => ['h' + k, 0])));
  if (tab === 'treats') { let h = 0, i = 0; for (const p of piles.values()) { p.list.forEach((o, n) => S.to(o.pos, { s: 1, y: o.y }, fresh ? n * 60 + i * 60 : 0)); h = Math.max(h, p.high); i++; } S.frame({ w: Math.max(3.4, piles.size * 1.02 + .34), h: Math.max(3, h + 1.25), cy: Math.max(.7, h / 2 - .1), el: .2, cx: 0, cz: 0 }); }
  else if (fresh) for (const p of piles.values()) p.list.forEach(o => { o.pos.cur.s = o.pos.tgt.s = .001; o.pos.apply(o.pos.cur); });
  if (tab === 'subs') { hub.el.innerHTML = M.hub; S.frame({ w: 5.5, h: 4.6, cy: .4, el: .66, cx: 0, cz: .1 }); }
  else if (fresh) for (const o of coins.values()) S.to(o.pos, { s: 0 });
  S.draw();
}
function turnTo(d) {                                       // bring the chosen subscription round to the front
  let y = -d / 30 * TAU; const c = S.turn.cur.y; while (y - c > Math.PI) y -= TAU; while (y - c < -Math.PI) y += TAU; S.to(S.turn, { y });
}
function swipe(dx, end) {
  const L = M.jars, sel = Math.max(0, L.findIndex(j => j.id === M.sel)), u = dx / (S.W / 3.2);
  if (!end) { slide = clamp(u, sel - L.length + .7, sel + .3); return place(); }
  slide = 0; const to = clamp(sel - (Math.abs(u) > .18 ? Math.sign(u) * Math.max(1, Math.round(Math.abs(u))) : 0), 0, L.length - 1);
  if (to === sel) place(); else S.pick && S.pick({ jar: L[to].id });
}

function show(m) {
  const oldSub = M.sub; M = m;
  if (!m.tab) { place(); was = ''; return; }
  syncJars(); if (m.treats) syncTreats(); if (m.subs) syncCoins();
  place();
  if (m.tab === 'subs' && (was !== 'subs' || oldSub !== m.sub)) { const s = m.subs.find(x => x.id === m.sub); turnTo(s && s.d < 30 ? s.d : 0); }
  was = m.tab;
}

const fonts = document.fonts ? Promise.all([document.fonts.load('700 40px Gabarito'), document.fonts.load('600 14px "Reddit Sans"')]) : Promise.resolve();
Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  try { S = new Stage(document.getElementById('gl'), document.getElementById('tags')); build(); window.Pots3D = { show, stage: S, onpick: f => { S.pick = f; } }; }
  catch (e) { console.warn('3D', e); window.Pots3D = null; document.body.classList.add('flat'); }
  dispatchEvent(new Event('scene-ready'));
});
