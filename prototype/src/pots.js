/* ---------- sample data (the split rules and limits are the live app's; balances and spending are made up) ---------- */
const eur = n => (n < 0 ? '−' : '') + '€' + Math.abs(n).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur0 = n => Number.isInteger(n) ? '€' + n.toLocaleString('en-IE') : eur(n);
const JARS = [
  { id: 'bunq', name: 'bunq', what: 'long-term savings', a: '#0b4aa2', b: '#6fd0ff', put: [200, 200, 200, 200, 200, 200], full: 2500 },
  { id: 'ptsb', name: 'PTSB', what: 'short-term savings', a: '#0a645b', b: '#7fe6c6', put: [50, 62.4, 98.1, 50, 85.81, 85.81], full: 1000 },
  { id: 'n26', name: 'N26', what: 'rare payments', a: '#155e75', b: '#93ece6', put: [12.4, 48.1, 0, 35.81, 35.81], full: 250 },
  { id: 'cu', name: 'Credit Union', what: 'savings beside the loan', a: '#2a6f2e', b: '#cdeb74', put: [40, 40, 40, 40, 40, 40], full: 500 },
  { id: 'kai', name: 'Kai', what: 'savings account', a: '#b43a08', b: '#ffc970', put: [40, 40, 40, 20, 20, 20], full: 250 },
  { id: 'post', name: 'Kai An Post', what: 'savings account', a: '#a01c4a', b: '#ffa3b5', put: [20, 20, 20, 20, 20, 20], full: 250 },
  { id: 'hol', name: 'Holiday', what: 'Monzo goal', a: '#04608f', b: '#ffe08a', put: [100, 100, 100], goal: 1200, by: '2027-12-31' },
  { id: 'xmas', name: 'Christmas', what: 'Monzo goal', a: '#99131d', b: '#ffb59b', put: [50, 50, 50], goal: 600, by: '2027-12-01' },
  { id: 'car', name: 'Car', what: 'insurance and maintenance goal', a: '#7d4a00', b: '#ffd75e', put: [50, 50, 100], goal: 600, by: '2027-12-31' },
  { id: 'bday', name: 'Birthdays', what: 'Monzo goal', a: '#86226f', b: '#ffb8dc', put: [25, 25, 40], goal: 300, by: '2027-12-31' },
  { id: 'wk', name: '52 weeks', what: '€2 challenge, starts 1 January', a: '#7a5a00', b: '#ffe65e', put: [], goal: 2756, by: '2027-12-31' }
];
const bal = j => sum(j.put), cap = j => j.goal || j.full;
const CATS = {
  groc: ['Groceries', 200, '#1a7a3f', '#9be07a'], bills: ['Bills & phone', 115, '#1c55b8', '#7fc4ff'], charge: ['Car charging', 50, '#0a6f78', '#6fe3d3'], coffee: ['Coffee', 15, '#6d3f1c', '#e0a566'],
  take: ['Takeaways', 20, '#c23c0c', '#ffb14a'], fun: ['Fun & shopping', 15, '#8a2a86', '#f7a1d6'], eat: ['Eating out', 0, '#b01f4e', '#ff9aa8'], snack: ['Snacks', 0, '#a35c00', '#ffd257']
};
const TREATS = ['coffee', 'take', 'eat', 'snack'];
let tx = [['2026-12-24', 'Butlers Chocolate Cafe', 'coffee', 5.4], ['2026-12-23', 'Tesco', 'groc', 74.6], ['2026-12-22', "Supermac's", 'take', 12], ['2026-12-21', 'Centra', 'snack', 3.1], ['2026-12-19', 'Insomnia', 'coffee', 3.8], ['2026-12-18', 'ESB charge point', 'charge', 31.5], ['2026-12-16', 'Eir', 'bills', 55], ['2026-12-14', 'Electric Ireland', 'bills', 60], ['2026-12-13', 'Deliveroo', 'take', 23.5], ['2026-12-12', 'Milano', 'eat', 34], ['2026-12-10', 'Lidl', 'groc', 87.8], ['2026-12-09', 'Costa', 'coffee', 4.2], ['2026-12-07', 'Spar', 'snack', 1.8], ['2026-12-05', 'Penneys', 'fun', 9.99], ['2026-12-03', 'Applegreen', 'snack', 2.2]];
const spent = c => sum(tx.filter(t => t[2] === c), t => t[3]);
const TREND = [['Jul', 398.2], ['Aug', 455.7], ['Sep', 431.15], ['Oct', 388.4], ['Nov', 402.9]];
const ACC = [
  { id: 'PTSB', short: 'PTSB', a: '#0b4aa2', b: '#74c7ff', items: [['Rent', 950], ['Car loan', 330], ['Child maintenance', 120], ['Car insurance', 92.26], ['Dental insurance', 30]] },
  { id: 'Monzo', short: 'Monzo', a: '#c8361f', b: '#ffb08c', items: [['Groceries', 200], ['Electricity and heating', 60], ['Internet and phone', 55], ['Car charging', 50], ['Personal and leisure', 50]] },
  { id: 'Credit Union', short: 'Credit Union', a: '#2a6f2e', b: '#cdeb74', items: [['Loan', 310], ['Savings', 40]] },
  { id: 'bunq', short: 'bunq', a: '#0f7d86', b: '#8bf0df', items: [['Long-term savings', 200]] },
  { id: 'Nigeria', short: 'Nigeria', a: '#8a6500', b: '#ffe05a', items: [['Money sent home', 100]] },
  { id: 'PTSB savings', short: 'Savings', a: '#0a645b', b: '#7fe6c6', items: [['Car maintenance', 50], ['Half of what is left', 'left']] },
  { id: 'N26', short: 'N26', a: '#155e75', b: '#93ece6', items: [['Half of what is left', 'left']] },
  { id: 'Kai', short: 'Kai', a: '#b43a08', b: '#ffc970', items: [['Savings', 20]] },
  { id: 'Kai An Post', short: 'An Post', a: '#a01c4a', b: '#ffa3b5', items: [['Savings', 20]] }
];
const FIXED = sum(ACC, a => sum(a.items, i => i[1] === 'left' ? 0 : i[1]));
let net = 2748.88; const leftover = () => net - FIXED;
const part = i => i[1] === 'left' ? Math.max(0, leftover() / 2) : i[1];
const accSum = a => sum(a.items, part);
let SUBS = [
  { n: 'Netflix', p: 14.99, d: 3, from: 'Monzo', a: '#8f0f18', b: '#ff5b57' }, { n: 'Spotify', p: 11.99, d: 8, from: 'Monzo', a: '#12692f', b: '#5fdc7f' }, { n: 'iCloud+', p: 2.99, d: 11, from: 'N26', a: '#1b56b5', b: '#8dcbff' },
  { n: 'Flyefit', p: 34.99, d: 14, from: 'PTSB', a: '#9a4a00', b: '#ffbd4a' }, { n: 'Prime Video', p: 6.99, d: 19, from: 'Monzo', a: '#0b5c74', b: '#62d8ea' }, { n: 'Disney+', p: 10.99, d: 25, from: 'Monzo', a: '#1c2f8a', b: '#7f9bff' },
  { n: 'Domain name', p: 1.5, d: 5, from: 'N26', h: 'Closing Line Cap', a: '#0b4aa2', b: '#74c7ff' }, { n: 'Supabase', p: 25, d: 9, from: 'N26', h: 'KickVector', a: '#1a6b45', b: '#6fe3a2' }, { n: 'Vercel', p: 18.5, d: 17, from: 'N26', h: 'KickVector', a: '#2a6f2e', b: '#cdeb74' }, { n: 'Canva', p: 12, d: 22, from: 'Monzo', h: 'Tickwit', a: '#b43a08', b: '#ffc970' }
];
let tab = 'home', sel = 0, acc = 0, sub = 0, hustle = false;

/* ---------- scene pieces ---------- */
let S = null, jars = [], scenes = {}, cols = [], ring, treatPile = {};
const PAGE = '#eefaf3';
const grain = () => face([128, 128], (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 212 + Math.random() * 43; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });
const lathe = (pts, seg = 56) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const R = .455, FULL = .98, FOOT = .045;
const wave = (a, k) => .016 * Math.sin(a * 2 + k * 1.7) + .011 * Math.sin(a * 3 - k * 2.3);

function sandLayer(y0, y1, k, last) {                     // one month of deposits
  const seg = 48, pos = [], uv = [], idx = [], amp = Math.min(1, (y1 - y0) / .05);
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R; pos.push(x, y0 + (k ? wave(a, k - 1) : 0), z, x, y1 + wave(a, k) * amp, z); uv.push(i / 8, y0 * 3, i / 8, y1 * 3); }
  for (let i = 0; i < seg; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  if (last) { const c = pos.length / 3; pos.push(0, y1 + .05 * amp, 0); uv.push(0, 0); const s = c + 1; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.sin(a) * R, y1 + wave(a, k) * amp, Math.cos(a) * R); uv.push(Math.sin(a) * 2, Math.cos(a) * 2); } for (let i = 0; i < seg; i++) idx.push(c, s + i, s + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
let tex, glass, cork;
function makeJar(j, i) {
  const g = new THREE.Group(); g.userData.pick = { jar: i };
  const body = new THREE.Mesh(makeJar.g ||= lathe([[0, 0], [.44, 0], [.485, .02], [.5, .07], [.5, 1.0], [.485, 1.08], [.42, 1.16], [.4, 1.2], [.4, 1.29], [.425, 1.3], [.425, 1.325], [.385, 1.325]]), glass); body.renderOrder = 3; g.add(body);
  const sand = new THREE.Group(); g.add(sand);
  const lid = new THREE.Mesh(makeJar.l ||= lathe([[0, 0], [.36, 0], [.38, .06], [.44, .065], [.455, .085], [.455, .17], [.44, .19], [0, .19]]), j.goal ? new THREE.MeshPhysicalMaterial({ color: mix(j.a, j.b, .45), roughness: .35, clearcoat: .7 }) : cork); lid.castShadow = true; lid.position.y = 1.27; g.add(lid);
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.506, .506, .24, 24, 1, true, -.72, 1.44), new THREE.MeshStandardMaterial({ roughness: .8, map: face([460, 170], (c, w, h) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h); c.fillStyle = j.a; let s = 84; do c.font = `700 ${s}px Gabarito, sans-serif`; while (c.measureText(j.name).width > w - 50 && (s -= 3)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(j.name, w / 2, h / 2 + 4); }) }));
  paper.position.y = .84; paper.renderOrder = 4; g.add(paper);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, 1.2, 20), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); shade.position.y = .6; shade.castShadow = true; g.add(shade);
  const o = { j, g, sand, lid, lv: j.put.slice() };
  o.level = S.item({ v: 0 }, c => fill(o, c.v)); o.cap = S.item({ y: 1.27 }, c => { lid.position.y = c.y; lid.rotation.z = (c.y - 1.27) * .35; });
  o.pos = S.item({ x: 0, y: 0, z: 0, s: .001, r: 0 }, c => { g.position.set(c.x, c.y, c.z); g.scale.setScalar(Math.max(c.s, .001)); g.rotation.y = c.r; g.visible = c.s > .02; });
  S.root.add(g); return o;
}
function fill(o, v) {                                      // v = euros of sand showing
  const h = x => FOOT + Math.min(1, x / cap(o.j)) * FULL; o.sand.children.forEach(m => m.geometry.dispose()); let from = 0; const n = o.j.put.length;
  let used = 0;
  o.j.put.forEach((p, i) => {
    const to = Math.min(v, from + p); if (to - from < .01) { from += p; return; }
    const last = to >= v - .01 || i === n - 1; let m = o.sand.children[used];
    if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: tex, roughness: .95 })); o.sand.add(m); }
    m.geometry = sandLayer(h(from), h(to), i, last); m.material.color.copy(mix(o.j.a, o.j.b, n > 1 ? .12 + .88 * i / (n - 1) : .5)); m.visible = true; used++; from += p;
  });
  for (let i = used; i < o.sand.children.length; i++) { o.sand.children[i].visible = false; o.sand.children[i].geometry = new THREE.BufferGeometry(); }
  o.top = h(v);
}
function pour(o) {
  if (calm.matches) return;
  const n = 110, m = new THREE.InstancedMesh(new THREE.SphereGeometry(.019, 6, 5), new THREE.MeshStandardMaterial({ color: mix(o.j.a, o.j.b, .85), roughness: .8 }), n), q = new THREE.Object3D(); m.frustumCulled = false; o.g.add(m); let t = 0;
  const p = [...Array(n)].map((_, i) => ({ t: .25 + i / n * .95, x: (Math.random() - .5) * .16, z: (Math.random() - .5) * .16 }));
  S.job(dt => { t += dt; p.forEach((k, i) => { const u = t - k.t, y = 2.5 - 4.4 * u * u; q.position.set(k.x, u < 0 || y < o.top ? -9 : y, k.z); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.instanceMatrix.needsUpdate = true; if (t < 2) return true; o.g.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); return false; });
  S.to(o.cap, { y: 2.75 }); setTimeout(() => S.to(o.cap, { y: 1.27 }), 1650);
}

function buildTreat(kind) {
  const g = new THREE.Group(), M = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .45, clearcoat: .3, ...o }), add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  if (kind === 'coffee') {
    add(lathe([[0, 0], [.2, 0], [.27, .56], [.285, .57], [.27, .58]], 36), M('#fff8ec')); add(lathe([[.222, .14], [.232, .14], [.264, .42], [.254, .42]], 36), M('#8a4e22', { roughness: .9 })); add(lathe([[.29, .56], [.295, .6], [.26, .62], [.25, .66], [0, .66]], 36), M('#3a2114')); g.userData.h = .62;
  } else if (kind === 'take') {
    const b = block(.62, .46, '#c23c0c', '#ff9a3c', { r: .05, h: .34 }); g.add(b); const l = block(.68, .52, '#ffe6bf', '#fff6e2', { r: .035, h: .08 }); l.position.y = .33; g.add(l); add(new THREE.CylinderGeometry(.1, .1, .02, 24), M('#c23c0c'), .418); g.userData.h = .41;
  } else if (kind === 'eat') {
    add(lathe([[0, .02], [.24, .02], [.4, .07], [.42, .09], [.38, .09], [.24, .05], [0, .05]], 44), M('#ffffff')); add(lathe([[.3, .08], [.295, .16], [.25, .27], [.16, .35], [0, .38]], 40), M('#e8285f', { clearcoat: 1, roughness: .2 })); add(new THREE.SphereGeometry(.045, 16, 12), M('#ffd257', { metalness: .6, roughness: .3 }), .41); g.userData.h = .47;
  } else {
    const b = block(.66, .32, '#a35c00', '#ffc83a', { r: .05, h: .15 }); g.add(b); const s = block(.26, .325, '#7a1730', '#d13a5e', { r: .04, h: .156 }); g.add(s); g.userData.h = .155;
  }
  return g;
}
function addTreat(k, fall) {
  const list = treatPile[k] ||= [], g = buildTreat(k), y = sum(list, t => t.h), X = (TREATS.indexOf(k) - 1.5) * 1.02, o = { g, h: g.userData.h };
  g.userData.pick = { treat: k }; scenes.treats.add(g); const tilt = (list.length * 2.4 % 1 - .5) * .5;
  o.pos = S.item({ y: fall ? 4.5 : y, s: fall ? 1 : .001 }, c => { g.position.set(X, Math.max(y, c.y), 0); g.scale.setScalar(Math.max(.001, c.s)); g.rotation.y = tilt; }); o.pos.d = .55; o.pos.k = 130; o.y = y;
  list.push(o); if (fall) S.to(o.pos, { y, s: 1 }); return o;
}

function build() {
  tex = grain(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  glass = new THREE.MeshPhysicalMaterial({ color: '#eafcff', transparent: true, opacity: .2, roughness: .04, clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
  cork = new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: .95, map: tex });
  jars = JARS.map(makeJar);
  // shelf for the overview
  scenes.shelf = new THREE.Group(); S.root.add(scenes.shelf);
  scenes.steps = [.2, 1.02, 1.84].map((h, i) => { const m = block(1, 1.25, ['#a5e3d0', '#7fd3c0', '#62c2b0'][i], '#ffffff', { r: .09, h }); m.position.z = .9 - i * 1.3; scenes.shelf.add(m); return m; });
  // payslip columns
  scenes.pay = new THREE.Group(); S.root.add(scenes.pay);
  cols = ACC.map((a, i) => {
    const g = new THREE.Group(); g.userData.pick = { acc: i }; scenes.pay.add(g); const n = a.items.length;
    const o = { a, g, bits: a.items.map((it, k) => { const m = block(.84, .84, mix(a.a, a.b, k / Math.max(n, 2) * .9), mix(a.a, a.b, (k + 1) / Math.max(n, 2) * .9), { r: .05 }); g.add(m); return m; }) };
    o.hs = S.item(Object.fromEntries(a.items.map((_, k) => ['h' + k, 0])), c => { let y = 0; o.bits.forEach((m, k) => { const h = c['h' + k]; m.visible = h > .004; m.userData.setH(Math.max(.004, h - .012)); m.position.y = y; y += Math.max(0, h); }); o.top = y; });
    o.pos = S.item({ x: 0, z: 0, l: 0 }, c => g.position.set(c.x, c.l, c.z)); o.tag = S.label(g, '', () => i < 4 ? [0, o.top + .12, 0] : [0, 0, .6], { under: i > 3 }); return o;
  });
  // treats
  scenes.treats = new THREE.Group(); S.root.add(scenes.treats);
  tx.slice().reverse().forEach(t => TREATS.includes(t[2]) && addTreat(t[2]));
  scenes.treatTags = TREATS.map((k, i) => { const p = new THREE.Object3D(); p.position.set((i - 1.5) * 1.02, 0, .55); scenes.treats.add(p); return S.label(p, '', () => [0, 0, 0], { under: true }); });
  // subscription ring
  scenes.subs = new THREE.Group(); S.root.add(scenes.subs);
  for (let d = 0; d < 30; d++) { const a = d / 30 * Math.PI * 2, m = block(d % 5 ? .07 : .1, d % 5 ? .3 : .46, d ? '#0b4aa2' : '#e08a00', d ? '#8fd4ff' : '#ffe05a', { r: .02, h: d ? .08 : .3 }); m.position.set(Math.sin(a) * 2, 0, Math.cos(a) * 2); m.rotation.y = a; scenes.subs.add(m); }
  const t0 = new THREE.Object3D(); t0.position.set(0, 0, 2.3); scenes.subs.add(t0); S.label(t0, 'Today', () => [0, 0, 0], { under: true });
  const hub = new THREE.Object3D(); scenes.subs.add(hub); hub.position.y = .1; scenes.hub = S.label(hub, '', () => [0, 0, -.4], { cls: 'hub' });
  SUBS.forEach((s, i) => {
    const r = .19 + Math.sqrt(s.p) * .042, g = new THREE.Group(), side = new THREE.MeshPhysicalMaterial({ color: mix(s.a, s.b, .35), roughness: .3, clearcoat: .8 });
    const f = new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .8, map: face([256, 256], (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); q.addColorStop(0, s.a); q.addColorStop(1, s.b); c.fillStyle = q; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2); c.rotate(Math.PI / 2); c.translate(-w / 2, -h / 2); }) });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .13, 48), side); coin.rotation.x = Math.PI / 2; coin.position.y = r; coin.castShadow = true; g.add(coin);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r * .9, 40), f); f.map = face([256, 256], (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); q.addColorStop(0, s.a); q.addColorStop(1, s.b); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 150px Gabarito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.n[0], w / 2, h / 2 + 10); }); disc.position.set(0, r, .068); g.add(disc);
    g.userData.pick = { sub: i }; scenes.subs.add(g); s.o = { g, r };
    s.o.pos = S.item({ a: s.d / 30 * Math.PI * 2, y: .08, s: .001 }, c => { g.position.set(Math.sin(c.a) * 2.15, c.y, Math.cos(c.a) * 2.15); g.scale.setScalar(Math.max(.001, c.s)); g.visible = c.s > .02; });
    s.o.tag = S.label(g, `${esc(s.n)}<b>${eur(s.p)}</b>`, () => [0, r * 2 + .1, 0], { on: false });
  });
  S.before = () => { const y = -S.root.rotation.y; if (scenes.subs.visible) SUBS.forEach(s => s.o.g.rotation.y = y); };
  S.ontap = k => { if ('jar' in k) { sel = k.jar; go('pots'); } else if ('acc' in k) { acc = k.acc; go('pay'); } else if ('sub' in k) { sub = k.sub; go('subs'); face1(); } else if (k.treat) treat(k.treat); };
  S.onsize = () => place();
}

/* ---------- where everything stands on each screen ---------- */
let wasTab = '';
function place(slide = 0) {
  if (!S) return; const fresh = wasTab !== tab, wide = S.W / S.H, tall = wide < 1.05; wasTab = tab;
  scenes.steps.forEach((m, i) => { m.scale.x = tall ? 5.1 : 7.6; m.visible = i < 2 || tall; });
  scenes.shelf.visible = tab === 'home'; scenes.pay.visible = tab === 'pay'; scenes.treats.visible = tab === 'treats'; scenes.subs.visible = tab === 'subs';
  if (fresh) S.to(S.turn, { y: 0 });
  S.drag = tab === 'pots' ? swipe : 'turn'; S.limit = tab === 'subs' ? 0 : .6;
  jars.forEach((o, i) => {
    if (tab === 'home') { const rows = tall ? [[7, 8, 9, 10], [3, 4, 5, 6], [0, 1, 2]] : [[6, 7, 8, 9, 10], [0, 1, 2, 3, 4, 5]], q = rows.findIndex(r => r.includes(i)), n = rows[q].length, k = rows[q].indexOf(i); S.to(o.pos, { x: (k - (n - 1) / 2) * 1.2, y: [.2, 1.02, 1.84][q], z: .9 - q * 1.3, s: 1, r: 0 }, fresh ? i * 35 : 0); }
    else if (tab === 'pots') { const d = i - sel + slide, q = Math.min(1, Math.abs(d)); S.to(o.pos, { x: d * 1.3 + Math.sign(d) * q * .35, y: 0, z: -q * 1.1, s: Math.abs(d) > 5 ? 0 : 1.55 - q * .6, r: -clamp(d, -1, 1) * .3 }); }
    else S.to(o.pos, { s: 0 }, i * 12);
    if (!('done' in o)) { o.done = 1; S.to(o.level, { v: bal(o.j) }, 200 + i * 60); }
  });
  if (tab === 'home') S.frame(tall ? { w: 5.5, h: 4.9, cy: 1.35, el: .3, cx: 0, cz: 0 } : { w: 8.6, h: 3.7, cy: 1.05, el: .3, cx: 0, cz: 0 });
  if (tab === 'pots') S.frame({ w: wide > 1.1 ? 5.6 : 3.3, h: 3.25, cy: 1.25, el: .14, cx: 0, cz: 0 });
  if (tab === 'pay') {
    cols.forEach((o, i) => { const b = i < 4; S.to(o.pos, { x: b ? (i - 1.5) * 1.22 : (i - 6) * 1.02, z: b ? -.9 : 1.1, l: i === acc ? .14 : 0 }); S.to(o.hs, Object.fromEntries(o.a.items.map((it, k) => ['h' + k, Math.max(.03, part(it) / 430)])), fresh ? i * 60 : 0); o.tag.el.innerHTML = `${esc(o.a.short)}<b>${Math.round(accSum(o.a)).toLocaleString('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })}</b>`; });
    S.frame({ w: 5.7, h: 5.5, cy: 1.75, el: .36, cx: 0, cz: 0 });
  } else if (fresh) cols.forEach(o => S.to(o.hs, Object.fromEntries(o.a.items.map((_, k) => ['h' + k, 0]))));
  if (tab === 'treats') { TREATS.forEach((k, i) => { (treatPile[k] || []).forEach((o, n) => S.to(o.pos, { s: 1, y: o.y }, fresh ? n * 90 + i * 60 : 0)); scenes.treatTags[i].el.innerHTML = `${CATS[k][0]}<b>${eur(spent(k))}</b>`; }); const h = Math.max(...TREATS.map(k => sum(treatPile[k] || [], o => o.h))); S.frame({ w: 4.4, h: Math.max(3, h + 1.25), cy: h / 2 - .1, el: .2, cx: 0, cz: 0 }); }
  else if (fresh) TREATS.forEach(k => (treatPile[k] || []).forEach(o => { o.pos.cur.s = o.pos.tgt.s = .001; o.pos.apply(o.pos.cur); }));
  if (tab === 'subs') {
    SUBS.forEach((s, i) => { const on = !!s.h === hustle; S.to(s.o.pos, { a: s.d / 30 * Math.PI * 2, y: on && i === sub ? .4 : .08, s: on ? 1 : 0 }, fresh ? i * 45 : 0); s.o.tag.on = on && i === sub; });
    scenes.hub.el.innerHTML = `<b>${eur(subTotal())}</b>a month`; S.frame({ w: 5.5, h: 4.6, cy: .4, el: .66, cx: 0, cz: .1 });
  } else if (fresh) SUBS.forEach(s => S.to(s.o.pos, { s: 0 }));
  S.draw();
}
function face1() {                                       // bring the chosen subscription round to the front
  if (!S) return; let y = -SUBS[sub].d / 30 * Math.PI * 2; const c = S.turn.cur.y; while (y - c > Math.PI) y -= Math.PI * 2; while (y - c < -Math.PI) y += Math.PI * 2; S.to(S.turn, { y });
}
function swipe(dx, end) { const u = dx / (S.W / 3.2); if (end) { sel = clamp(sel - (Math.abs(u) > .18 ? Math.sign(u) * Math.max(1, Math.round(Math.abs(u))) : 0), 0, JARS.length - 1); go('pots'); } else { place(clamp(u, sel - JARS.length + .7, sel + .3)); } }

/* ---------- words and controls ---------- */
const subList = () => SUBS.filter(s => !!s.h === hustle).sort((a, b) => a.d - b.d), subTotal = () => sum(subList(), s => s.p);
const NAV = { home: ['Home', '<path d="M4 11l8-7 8 7v9H4z"/>'], pay: ['Payslip', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'], pots: ['Pots', '<path d="M8 3h8v3l2 3v10a2 2 0 01-2 2H8a2 2 0 01-2-2V9l2-3z"/><path d="M6 14h12"/>'], treats: ['Treats', '<path d="M5 8h11v6a5 5 0 01-5 5h-1a5 5 0 01-5-5z"/><path d="M16 9h2a2.5 2.5 0 010 5h-2"/>'], subs: ['Subs', '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'] };
const line = (a, b, l, small, r, rs = '', act = '') => `<${act ? 'button' : 'div'} class="line" style="--a:${a};--b:${b}" ${act}><span class="c"></span><span><strong>${l}</strong>${small ? `<small>${small}</small>` : ''}</span><span class="r"><span class="fig">${r}</span>${rs ? `<small>${rs}</small>` : ''}</span></${act ? 'button' : 'div'}>`;
const head = (t, f, p) => $('head').innerHTML = `<h1>${t}</h1><span class="fig">${f}</span><p>${p}</p>`;
const NOTE = '<p class="note">Prototype. Balances and spending are sample figures. Nothing here changes your real app.</p>';

const VIEWS = {
  home() {
    ground(['#06465c', '#12857f 46%', '#9fdcc0 80%', PAGE]); const lim = Object.entries(CATS).filter(([, c]) => c[1]), used = sum(lim, ([k]) => spent(k)), tot = sum(lim, ([, c]) => c[1]), left = tot - used;
    head('Left to spend in December', left < 0 ? eur(left) : eur(left), `${eur(sum(JARS, bal))} saved in your jars. Tap one to open it.`);
    const mx = Math.max(...TREND.map(t => t[1]), sum(tx, t => t[3]));
    return `<section><div class="top"><h2>Monthly limits</h2><span class="quiet">${eur(used)} of ${eur0(tot)}</span></div>
      <div class="rows">${lim.sort((x, y) => spent(y[0]) / y[1][1] - spent(x[0]) / x[1][1]).map(([k, c]) => { const v = spent(k), p = v / c[1]; return `<div style="--a:${c[2]};--b:${c[3]};padding:9px 0;display:grid;gap:7px"><div class="top"><strong style="font-weight:600">${c[0]}</strong><span>${p > 1 ? `<b>${eur(v - c[1])} over</b>` : p > .999 ? 'All used' : `${eur(c[1] - v)} left`}</span></div><div class="meter"><i style="width:${Math.min(100, p * 100)}%"></i></div></div>`; }).join('')}</div></section>
     <section><h2>Latest spending</h2><div class="rows">${tx.slice(0, 5).map(t => line(CATS[t[2]][2], CATS[t[2]][3], esc(t[1]), `${CATS[t[2]][0]}, ${nice(t[0])}`, eur(t[3]))).join('')}</div></section>
     <section><h2>Spending by month</h2><div class="cols">${[...TREND, ['Dec', sum(tx, t => t[3])]].map((t, i) => `<div><span>${Math.round(t[1])}</span><i style="height:${t[1] / mx * 116}px;background:linear-gradient(0deg,#06465c,${i === 5 ? '#ffcf3f' : '#6fd3b8'})"></i>${t[0]}</div>`).join('')}</div><p class="quiet">Euro a month, with December so far.</p></section>${NOTE}`;
  },
  pay() {
    ground(['#0a3f86', '#2b86cf 44%', '#a7dcec 78%', PAGE]); const l = leftover(), a = ACC[acc];
    head(l < 0 ? 'Short this month' : 'Left after everything is paid', eur(Math.abs(l)), l < 0 ? 'Your commitments are more than this wage.' : 'Split evenly between PTSB savings and N26.');
    return `<section class="field"><label for="net"><h2>Net pay this month</h2></label><div class="money">€<input id="net" inputmode="decimal" autocomplete="off" value="${net.toFixed(2)}"></div>
      <input type="range" id="netr" min="2400" max="3800" step="1" value="${net}" aria-label="Net pay" style="--a:#0a3f86;--b:#74c7ff;--p:${(net - 2400) / 14}%"><p class="quiet">Drag to try a month with overtime. ${eur(FIXED)} is already committed.</p></section>
     <section id="accd"><div class="top"><h2>${esc(a.id)}</h2><span class="fig" style="font-size:23px">${eur(accSum(a))}</span></div><div class="rows">${a.items.map((it, k) => line('#' + mix(a.a, a.b, k / Math.max(2, a.items.length) * .9).getHexString(), '#' + mix(a.a, a.b, (k + 1) / Math.max(2, a.items.length) * .9).getHexString(), esc(it[0]), '', eur(part(it)))).join('')}</div></section>
     <section><h2>Where it all goes</h2><div class="rows">${ACC.map((x, i) => line(x.a, x.b, esc(x.id), '', eur(accSum(x)), '', `data-a="acc" data-i="${i}" aria-pressed="${i === acc}"`)).join('')}</div></section>${NOTE}`;
  },
  pots() {
    const j = JARS[sel], b = bal(j), c = cap(j), m = j.goal ? Math.max(1, Math.round(daysTo(j.by) / 30.4)) : 0; ground([j.a, '#' + mix(j.a, j.b, .5).getHexString() + ' 46%', '#' + mix(j.b, PAGE, .45).getHexString() + ' 80%', PAGE]);
    head(`${esc(j.name)}: ${esc(j.what)}`, eur(b), j.goal ? `${Math.round(b / c * 100)}% of ${eur0(c)}` : `The jar is full at ${eur0(c)}`);
    const names = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].slice(-Math.min(6, j.put.length)), n = j.put.length;
    return `<section><div class="top"><h2>Pour money in</h2></div><div class="btns">${[2, 10, 20, 50].map((v, i) => `<button class="${i === 2 ? 'go' : 'alt'}" data-a="pour" data-v="${v}">${eur0(v)}</button>`).join('')}<button class="alt" data-a="undo" ${j.undo ? '' : 'disabled'}>Undo</button></div>
      ${j.goal ? `<p class="quiet">${b >= c ? 'This goal is reached.' : `${eur((c - b) / m)} a month reaches ${eur0(c)} by ${niceY(j.by)}.`}</p>` : ''}</section>
     ${n ? `<section><h2>Each band is a month</h2><div class="rows">${j.put.map((v, i) => [v, i]).reverse().map(([v, i]) => line('#' + mix(j.a, j.b, n > 1 ? .12 + .88 * i / (n - 1) : .5).getHexString(), '#' + mix(j.a, j.b, n > 1 ? .12 + .88 * i / (n - 1) : .5).getHexString(), names[i] || 'December', '', eur(v))).join('')}</div></section>` : `<section><h2>Nothing in yet</h2><p class="quiet">Week 1 is €2, week 2 is €4, and so on up to €104 in week 52.</p></section>`}
     <section><h2>All jars</h2><div class="rows">${JARS.map((x, i) => line(x.a, x.b, esc(x.name), esc(x.what), eur(bal(x)), x.goal ? `of ${eur0(x.goal)}` : '', `data-a="jar" data-i="${i}" aria-pressed="${i === sel}"`)).join('')}</div></section>${NOTE}`;
  },
  treats() {
    ground(['#a3271a', '#ee6a45 44%', '#ffc9a0 78%', PAGE]); const tot = sum(TREATS, spent), wk = sum(tx.filter(t => t[0] >= '2026-12-21' && (TREATS.includes(t[2]) || t[2] === 'fun')), t => t[3]), al = 25;
    head('Treats in December', eur(tot), `${tx.filter(t => TREATS.includes(t[2])).length} of them. One object for each.`);
    return `<section><h2>Had another?</h2><div class="btns">${[['coffee', 'Coffee €3.80'], ['take', 'Takeaway €12'], ['eat', 'Meal out €28'], ['snack', 'Snack €2.20']].map(([k, l], i) => `<button class="${i ? 'alt' : 'go'}" data-a="treat" data-k="${k}">${l}</button>`).join('')}</div></section>
     <section style="--a:#a3271a;--b:#ffb14a"><div class="top"><h2>This week's allowance</h2><span class="fig" style="font-size:23px">${wk > al ? eur(wk - al) + ' over' : eur(al - wk) + ' left'}</span></div><div class="meter"><i style="width:${Math.min(100, wk / al * 100)}%"></i></div><p class="quiet">${eur(wk)} of ${eur0(al)}, Monday to Sunday.</p></section>
     <section><h2>Where they went</h2><div class="rows">${tx.filter(t => TREATS.includes(t[2])).slice(0, 8).map(t => line(CATS[t[2]][2], CATS[t[2]][3], esc(t[1]), `${CATS[t[2]][0]}, ${nice(t[0])}`, eur(t[3]))).join('')}</div></section>${NOTE}`;
  },
  subs() {
    ground(['#0a5570', '#1fa3b5 44%', '#a9e8dd 78%', PAGE]); const L = subList(), s = SUBS[sub], nx = L[0];
    head(`${esc(nx.n)} renews in ${nx.d} days`, eur(nx.p), `From ${esc(nx.from)} on ${nice(addDays(TODAY, nx.d))}. Turn the ring to look ahead.`);
    return `<section><div class="pick" style="justify-self:start"><button data-a="hus" data-v="0" aria-pressed="${!hustle}">Personal</button><button data-a="hus" data-v="1" aria-pressed="${hustle}">Side hustles</button></div>
      <div class="top"><h2>${esc(s.n)}</h2><span class="fig" style="font-size:23px">${eur(s.p)}</span></div><p class="quiet">${s.h ? esc(s.h) + '. ' : ''}Renews ${nice(addDays(TODAY, s.d))}, paid from ${esc(s.from)}. ${eur(s.p * 12)} a year.</p><div class="btns"><button class="go" data-a="paid">Mark paid</button></div></section>
     <section><div class="top"><h2>Next 30 days</h2><span class="quiet">${eur(sum(L.filter(x => x.d <= 30), x => x.p))}</span></div><div class="rows">${L.map(x => line(x.a, x.b, esc(x.n), `${x.h ? esc(x.h) + ', ' : ''}${nice(addDays(TODAY, x.d))}`, eur(x.p), `in ${x.d} days`, `data-a="sub" data-i="${SUBS.indexOf(x)}" aria-pressed="${SUBS.indexOf(x) === sub}"`)).join('')}</div></section>${NOTE}`;
  }
};
function go(t, quiet) {
  const moved = tab !== t; tab = t; const f = document.activeElement, key = f && f.closest('#panel') && f.dataset.a ? [f.dataset.a, f.dataset.i, f.dataset.v, f.dataset.k] : null;
  $('panel').innerHTML = VIEWS[t]();
  if (key) { const b = [...$('panel').querySelectorAll('[data-a]')].find(e => e.dataset.a === key[0] && e.dataset.i === key[1] && e.dataset.v === key[2] && e.dataset.k === key[3]); b && b.focus({ preventScroll: true }); }
  $('nav').innerHTML = Object.entries(NAV).map(([k, v]) => `<button data-a="tab" data-k="${k}" ${k === t ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v[1]}</svg>${v[0]}</button>`).join('');
  $('prev').hidden = t !== 'pots' || sel === 0; $('next').hidden = t !== 'pots' || sel === JARS.length - 1;
  place(); if (moved && !quiet) { scrollTo({ top: 0 }); history.replaceState(null, '', '#' + t); }
}
function treat(k) {
  const v = { coffee: ['Insomnia', 3.8], take: ['Takeaway', 12], eat: ['Meal out', 28], snack: ['Snack', 2.2] }[k]; spend(v[0], k, v[1]);
}
function spend(n, k, v) {
  tx.unshift([TODAY, n, k, v]); if (S && TREATS.includes(k)) addTreat(k, tab === 'treats'); go(tab);
  const c = CATS[k]; say(c[1] ? (spent(k) > c[1] ? `${c[0]} is ${eur(spent(k) - c[1])} over its limit` : `${eur(c[1] - spent(k))} left for ${c[0].toLowerCase()}`) : `${eur(v)} added to ${c[0].toLowerCase()}`);
}
const ACT = {
  tab: d => { $('nav').querySelector(`[data-k=${d.k}]`); go(d.k); $('nav').querySelector('[aria-current]').focus({ preventScroll: true }); }, prev: () => { sel = Math.max(0, sel - 1); go('pots'); }, next: () => { sel = Math.min(JARS.length - 1, sel + 1); go('pots'); },
  jar: d => { sel = +d.i; go('pots'); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); }, acc: d => { acc = +d.i; go('pay'); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); },
  pour: d => { const j = JARS[sel], v = +d.v; if (!j.put.length) j.put.push(0); j.put[j.put.length - 1] += v; (j.undo ||= []).push(v); go('pots'); if (S) { pour(jars[sel]); S.to(jars[sel].level, { v: bal(j) }, 450); } say(`${eur0(v)} in ${j.name}. ${eur(bal(j))} now.`); },
  undo: () => { const j = JARS[sel], v = j.undo.pop(); if (!j.undo.length) j.undo = null; j.put[j.put.length - 1] -= v; if (j.put.length === 1 && !j.put[0]) j.put = []; go('pots'); S && S.to(jars[sel].level, { v: bal(j) }); say(`${eur0(v)} taken back out`); },
  treat: d => treat(d.k), sub: d => { sub = +d.i; go('subs'); face1(); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); }, hus: d => { hustle = d.v === '1'; sub = SUBS.indexOf(subList()[0]); go('subs'); },
  paid: () => { const s = SUBS[sub]; s.d += 30; say(`${s.n} paid. Next one ${nice(addDays(TODAY, s.d))}.`); go('subs'); },
  add: () => { $('addf').innerHTML = `<h2 id="sheett">Add spending</h2><div class="field"><label for="amt">Amount</label><div class="money">€<input id="amt" inputmode="decimal" autocomplete="off" placeholder="0.00" required></div></div><fieldset class="chips"><legend>What was it?</legend>${Object.entries(CATS).map(([k, c], i) => `<label style="--a:${c[2]}"><input type="radio" name="cat" value="${k}" ${i ? '' : 'checked'}><span>${c[0]}</span></label>`).join('')}</fieldset><div class="btns"><button class="go" value="ok">Add</button><button class="alt" value="no" formnovalidate>Cancel</button></div>`; $('sheet').showModal(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACT[b.dataset.a](b.dataset); });
$('addf').addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'no') return; const v = Math.round(parseFloat($('amt').value.replace(',', '.')) * 100) / 100; if (!(v > 0)) { e.preventDefault(); $('amt').focus(); return say('Type an amount first'); } const k = new FormData($('addf')).get('cat'); setTimeout(() => spend(CATS[k][0], k, v)); });
$('panel').addEventListener('input', e => {
  if (e.target.id !== 'net' && e.target.id !== 'netr') return; const v = parseFloat(String(e.target.value).replace(',', '.')); if (!(v >= 0 && v < 20000)) return; net = v;
  const id = e.target.id, raw = e.target.value, s = e.target.selectionStart, tmp = document.createElement('div'); tmp.innerHTML = VIEWS.pay();   // refresh the figures, leave the control being used alone
  const old = [...$('panel').children], neu = [...tmp.children]; old.slice(1).forEach((o, i) => o.replaceWith(neu[i + 1]));
  if (id === 'netr') $('net').value = net.toFixed(2); else $('netr').value = net; $('netr').style.setProperty('--p', clamp((net - 2400) / 14, 0, 100) + '%'); place();
});
addEventListener('keydown', e => { if (tab !== 'pots' || e.target.closest('input,dialog')) return; if (e.key === 'ArrowLeft') ACT.prev(); if (e.key === 'ArrowRight') ACT.next(); });
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (VIEWS[t]) go(t); });

const first = location.hash.slice(1); go(VIEWS[first] ? first : 'home', true);
Promise.race([Promise.all([document.fonts.load('700 40px Gabarito'), document.fonts.load('600 14px "Reddit Sans"')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  try { S = new Stage($('gl'), $('tags')); build(); wasTab = ''; go(tab, true); window.__stage = S; }
  catch (err) { console.error(err); S = null; $('tags').insertAdjacentHTML('beforeend', '<p class="nogl">This browser can\'t show the 3D view. Every figure is listed below.</p>'); }
});
