/* ---------- sample portfolio (the live app's own sample data) ---------- */
let RATE = 1700, euro = false;
const naira = n => (n < 0 ? '−' : '') + '₦' + Math.round(Math.abs(n)).toLocaleString('en-GB');
const M = n => { if (!euro) return naira(n); const v = Math.abs(n / RATE); return (n < 0 ? '−' : '') + '€' + (v >= 100 ? Math.round(v).toLocaleString('en-GB') : v.toFixed(2)); };
const other = n => { euro = !euro; const s = M(n); euro = !euro; return s; };
const short = n => { const v = euro ? n / RATE : n, c = euro ? '€' : '₦'; return c + (v >= 1e6 ? (v / 1e6).toFixed(1) + 'm' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : Math.round(v).toLocaleString('en-GB')); };
const signed = n => (n >= 0 ? '+\u2009' : '') + M(n), pc = n => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(1) + '%';
const LOGOS = /*LOGOS*/{};
const TYPES = {
  shares: { name: 'Shares', a: '#1a2bc4', b: '#6d9bff' }, funds: { name: 'Mutual funds', nav: 'Funds', a: '#00705f', b: '#4fe3bd' }, bonds: { name: 'Savings bonds', nav: 'Bonds', a: '#a80f3a', b: '#ff8ba0' },
  bills: { name: 'Treasury bills', nav: 'T-bills', a: '#55115c', b: '#dd90f2' }, cps: { name: 'Commercial papers', nav: 'CPs', a: '#33700a', b: '#c6ee45' }
};
const H = [];
const add = (type, o) => { o.type = type; H.push(o); };
[['ZENITHBANK', 'Zenith Bank', 'Meristem', 4000, 36.2, 48.5], ['GTCO', 'Guaranty Trust', 'Stanbic IBTC', 2500, 44.8, 58.9], ['UBA', 'United Bank for Africa', 'CardinalStone', 5000, 21.7, 26.4], ['SEPLAT', 'Seplat Energy', 'Meristem', 40, 3650, 4980], ['DANGCEM', 'Dangote Cement', 'CardinalStone', 150, 405, 462], ['MTNN', 'MTN Nigeria', 'Stanbic IBTC', 300, 248, 229.5], ['NESTLE', 'Nestlé Nigeria', 'Meristem', 25, 1180, 1045]]
  .forEach(([sym, name, by, qty, avg, px]) => add('shares', { sym, name, tag: sym, by, qty, avg, px, px0: px, get value() { return this.qty * this.px; }, get cost() { return this.qty * this.avg; } }));
const grow = (v, y, d) => v * (1 + y / 100 * d / 365);
[['ARM Money Market', 'ARM money', 'ARM', 'Money market', grow(332450, 21.09, 85), 295000, 21.09, 'Paid every 3 months and added to the balance'], ['Stanbic IBTC Money Market', 'Stanbic money', 'Stanbic IBTC', 'Money market', grow(250000, 19.5, 27), 250000, 19.5, 'Pays out every month'], ['Stanbic IBTC Nigerian Equity', 'Stanbic equity', 'Stanbic IBTC', 'Equity', 900 * 236.5, 900 * 182], ['ARM Fixed Income', 'ARM fixed', 'ARM', 'Fixed income', 1200 * 141.1, 1200 * 128.4, 0, 'Pays out every 3 months'], ['United Capital Balanced', 'UCap balanced', 'United Capital', 'Balanced', 2000 * 71.9, 2000 * 64.2, 0, 'Pays out every 6 months']]
  .forEach(([name, tag, by, kind, value, cost, yld, pays]) => add('funds', { name, tag, by, kind, value, cost, yld, pays }));
[['FGN Savings Bond Jun 2027', 'Jun 2027', 200000, 16.75, 2, '2025-06-11'], ['FGN Savings Bond Mar 2028', 'Mar 2028', 500000, 17.5, 2, '2026-03-11'], ['FGN Savings Bond Sep 2028', 'Sep 2028', 300000, 18.25, 3, '2025-09-10']].forEach(([name, tag, face, rate, years, issue], i) => {
  const cs = [...Array(years * 4)].map((_, k) => { const date = addMonths(issue, 3 * (k + 1)); return { n: k + 1, date, got: date <= TODAY && !(i === 1 && k === 2) }; });
  add('bonds', { name, tag, face, rate, issue, cs, each: face * rate / 400, mat: addMonths(issue, years * 12), value: face });
});
const disc = (type, L) => L.forEach(([name, tag, by, face, rate, days, issue]) => { const d = face * rate / 100 * days / 365, el = clamp(-daysTo(issue), 0, days); add(type, { name, tag, by, face, rate, days, issue, mat: addDays(issue, days), disc: d, cost: face - d, prog: el / days, value: face - d + d * el / days, yld: d / (face - d) * 365 / days * 100 }); });
disc('bills', [['91-day T-bill', '91-day', 'Central Bank of Nigeria', 400000, 15.6, 91, '2026-11-12'], ['182-day T-bill', '182-day', 'Central Bank of Nigeria', 500000, 16.9, 182, '2026-09-24'], ['364-day T-bill', '364-day', 'Central Bank of Nigeria', 1000000, 18.4, 364, '2026-05-07']]);
disc('cps', [['Flour Mills CP Series 7', 'Flour Mills', 'Flour Mills of Nigeria', 400000, 21.2, 268, '2026-06-20'], ['MTN Nigeria CP Series 9', 'MTN', 'MTN Nigeria', 500000, 19, 180, '2026-10-02'], ['Dangote Cement CP Series 12', 'Dangote', 'Dangote Cement', 750000, 20.5, 270, '2026-07-15']]);
H.forEach((h, i) => { h.i = i; });
const of = t => H.filter(h => h.type === t), val = t => sum(of(t), h => h.value), all = () => sum(H, h => h.value);

/* income already received in 2026 */
const income = [];
[['2026-03-18', 2800], ['2026-04-22', 10000], ['2026-04-28', 7000], ['2026-05-14', 16000], ['2026-05-29', 4500], ['2026-06-19', 2800], ['2026-09-11', 5000], ['2026-09-17', 2800], ['2026-10-09', 2500], ['2026-10-15', 4000], ['2026-12-12', 2800]].forEach(([d, v]) => income.push({ t: 'shares', d, v }));
[['2026-04-01', 10350], ['2026-07-01', 12480], ['2026-10-01', 14620]].forEach(([d, v]) => income.push({ t: 'funds', d, v }));
for (let m = 1; m <= 11; m++) { const d = `2026-${String(m).padStart(2, '0')}-28`; income.push({ t: 'funds', d, v: 4250 }); if (m % 3 === 0) income.push({ t: 'funds', d, v: 3100 }); if (m % 6 === 0) income.push({ t: 'funds', d, v: 2400 }); }
of('bonds').forEach(b => b.cs.forEach(c => c.got && c.date >= '2026-01-01' && income.push({ t: 'bonds', d: c.date, v: b.each })));
income.push({ t: 'bills', d: '2026-10-15', v: 300000 * .152 * 91 / 365 });
/* payouts on the calendar */
let pay = [];
of('bonds').forEach(b => b.cs.forEach(c => { if (!c.got && daysTo(c.date) <= 90) pay.push({ t: 'bonds', d: c.date, v: b.each, n: b.tag + ' bond coupon', s: `Coupon ${c.n} of ${b.cs.length}`, c, h: b.i }); }));
[...of('bills'), ...of('cps')].forEach(b => daysTo(b.mat) <= 90 && pay.push({ t: b.type, d: b.mat, v: b.face, inc: b.disc, n: b.name + ' matures', s: M(b.disc) + ' interest', h: b.i }));
pay.push({ t: 'shares', d: addDays(TODAY, 12), v: 1200, n: 'ZENITHBANK dividend', s: '₦0.30 a share', h: 0 }, { t: 'funds', d: '2026-12-28', v: 4250, n: 'Stanbic money market payout', s: 'About, from the last one', h: 8 }, { t: 'funds', d: '2026-12-28', v: 3100, n: 'ARM fixed income payout', s: 'Every 3 months', h: 10 }, { t: 'funds', d: '2026-12-28', v: 2400, n: 'UCap balanced payout', s: 'Every 6 months', h: 11 });
pay.sort((a, b) => a.d.localeCompare(b.d));

let tab = 'home'; const pick = { shares: 0, funds: 7, bonds: 12, bills: 15, cps: 18 };
let S = null, table, road, ticks = [], bits = [], tops = {}, now;

/* ---------- scene: every holding is one block. It is stacked in a tower, then walks out to stand alone ---------- */
function build() {
  table = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [2.35, 0], [2.45, .03], [2.48, .09], [2.45, .15], [2.38, .18], [0, .18]].map(p => new THREE.Vector2(p[0], p[1])), 90), new THREE.MeshPhysicalMaterial({ color: '#fff8ea', roughness: .4, clearcoat: .5 }));
  table.receiveShadow = table.castShadow = true; S.root.add(table); table.a = S.item({ s: .001 }, c => { table.scale.set(Math.max(.001, c.s), 1, Math.max(.001, c.s)); table.visible = c.s > .02; });
  road = block(1, 1, '#d9cfe4', '#ffffff', { r: .04, h: .1 }); road.castShadow = false; S.root.add(road); road.visible = false;
  now = new THREE.Object3D(); S.root.add(now); now.tag = S.label(now, 'Today', () => [0, 0, 0], { under: true, on: false });
  Object.entries(TYPES).forEach(([t, T]) => {
    const L = of(t), n = L.length;
    L.forEach((h, k) => {
      const g = new THREE.Group(), m = block(1, 1, mix(T.a, T.b, k / n * .9), mix(T.a, T.b, (k + 1) / n), { r: .055 }); g.add(m); S.root.add(g);
      const o = h.o = { g, m };
      if (h.sym) {
        const c = o.badge = new THREE.Group(), rim = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .12, 48), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .3, clearcoat: .8 })); rim.rotation.x = Math.PI / 2; rim.position.y = .42; rim.castShadow = true; c.add(rim);
        const mat = new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false }), disc = new THREE.Mesh(new THREE.CircleGeometry(.36, 40), mat); disc.position.set(0, .42, .064); c.add(disc);
        const im = new Image(); im.onload = () => { mat.map = face([256, 256], (x, w) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, w); const q = Math.min(w / im.width, w / im.height) * .8; x.drawImage(im, (w - im.width * q) / 2, (w - im.height * q) / 2, im.width * q, im.height * q); }); mat.needsUpdate = true; S.draw(); }; im.src = LOGOS[h.sym] || '';
        g.add(c);
      }
      o.pos = S.item({ x: 0, y: 6, z: 0, w: .95, h: .05, b: 0 }, c => { g.position.set(c.x, c.y, c.z); g.visible = c.w > .02; m.scale.set(Math.max(.001, c.w), 1, Math.max(.001, c.w)); m.userData.setH(Math.max(.01, c.h)); if (o.badge) { o.badge.visible = c.b > .02; o.badge.scale.setScalar(Math.max(.001, c.b)); o.badge.position.y = c.h; } });
      o.pos.d = .72;
      o.tag = S.label(g, '', () => [0, o.pos.cur.h + (o.badge && o.badge.visible ? .92 : .12), 0], { on: false });
    });
    tops[t] = S.label(L[n - 1].o.g, '', () => [0, L[n - 1].o.pos.cur.h + .12, 0], { on: false });
    L.forEach(h => { h.o.g.userData.pick = { h: h.i, t }; });
  });
  for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, .012, .03), new THREE.MeshBasicMaterial({ color: '#b9a9c9' })); S.root.add(p); p.visible = false; const o = new THREE.Object3D(); p.add(o); ticks.push({ p, tag: S.label(o, '', () => [-2.55, .05, 0], { on: false, cls: 'plain' }) }); }
  S.before = () => { const y = -S.root.rotation.y; if (tab === 'shares') of('shares').forEach(h => { h.o.badge.rotation.y = y; }); };
  S.ontap = k => { if (tab === 'home') go(k.t); else { pick[tab] = k.h; go(tab); } };
  S.onsize = () => place();
}
let was = '';
function place() {
  if (!S) return; const fresh = was !== tab, wide = S.W / S.H > 1.05; was = tab; const keys = Object.keys(TYPES), timed = ['bonds', 'bills', 'cps'].includes(tab);
  if (fresh) S.to(S.turn, { y: 0 }); S.limit = tab === 'home' ? 0 : .6;
  S.to(table.a, { s: tab === 'home' ? 1 : 0 }); road.visible = timed; now.tag.on = timed; ticks.forEach(k => { k.p.visible = false; k.tag.on = false; });
  keys.forEach((t, q) => {
    const L = of(t), a = { funds: 0, bonds: 1, cps: 2, bills: 3, shares: 4 }[t] / 5 * Math.PI * 2; tops[t].on = tab === 'home'; tops[t].el.innerHTML = `${TYPES[t].nav || TYPES[t].name}<b>${short(val(t))}</b>`;
    if (tab === 'home') { let y = .18; L.forEach((h, k) => { const H0 = Math.max(.05, h.value / 560000); S.to(h.o.pos, { x: Math.sin(a) * 1.42, z: Math.cos(a) * 1.42, y, w: .98, h: H0 - .012, b: 0 }, fresh ? q * 60 + k * 45 : 0); h.o.tag.on = false; y += H0; }); return; }
    if (t !== tab) { L.forEach(h => { S.to(h.o.pos, { w: 0, b: 0, h: .02 }); h.o.tag.on = false; }); return; }
    const mx = Math.max(...L.map(h => h.px0 ? h.px0 * h.qty : h.value)), n = L.length;
    L.forEach((h, k) => {
      const on = h.i === pick[t]; let x, z, hh;
      if (timed) { const far = Math.max(...L.map(h => daysTo(h.mat))) * 1.08; x = (k - 1) * 1.3 + .2; z = 2.6 - daysTo(h.mat) / far * 5.6; hh = h.value / mx * 1.5; }
      else { const r1 = Math.ceil(n / 2) , b = wide ? true : k < r1, c = wide ? n : b ? r1 : n - r1, kk = wide ? k : b ? k : k - r1; x = (kk - (c - 1) / 2) * 1.25; z = wide ? 0 : b ? -1.15 : 1.25; hh = Math.max(.08, h.value / mx * (wide ? 2.1 : 1.65)); }
      S.to(h.o.pos, { x, z, y: (timed ? .1 : 0) + (on ? .12 : 0), w: .95, h: hh, b: h.sym ? 1 : 0 }, fresh ? k * 55 : 0);
      h.o.tag.on = !h.sym || on; h.o.tag.el.innerHTML = timed && tab !== 'bonds' ? `${esc(h.tag)}<b>${nice(h.mat)}</b>` : `${esc(h.tag)}<b>${short(h.value)}</b>`;
    });
    if (timed) {
      road.scale.set(4.3, 1, 7.1); road.position.set(.2, 0, -.2); now.position.set(.2, 0, 3.4); const far = Math.max(...L.map(h => daysTo(h.mat))) * 1.08, stepM = far > 400 ? 6 : far > 120 ? 2 : 1;
      let d = '2027-01-01', i = 0; while (i < 7) { const z = 2.6 - daysTo(d) / far * 5.6; if (z < -3.6) break; const T = ticks[i++]; T.p.visible = true; T.p.scale.x = 4.3; T.p.position.set(.2, .106, z); T.tag.on = daysTo(d) > far * .06; T.tag.el.textContent = MON[+d.slice(5, 7) - 1] + (stepM === 6 ? ' ' + d.slice(2, 4) : ''); d = addMonths(d, stepM); }
    }
  });
  if (tab === 'home') S.frame({ w: 5.5, h: wide ? 6.4 : 5.5, cy: wide ? 1.75 : 1.5, el: .42, cx: 0, cz: 0 });
  else if (timed) S.frame({ w: 6.6, h: wide ? 6.8 : 6, cy: wide ? .7 : .45, el: .62, cx: -.15, cz: 0 });
  else S.frame(wide ? { w: n7(tab) * 1.25 + .6, h: 4.2, cy: 1.4, el: .2, cx: 0, cz: 0 } : { w: tab === 'shares' ? 5.3 : 4.5, h: 5.6, cy: 1.2, el: .46, cx: 0, cz: 0 });
  S.draw();
}
const n7 = t => of(t).length;
function hop(t) { if (!S || calm.matches) return; of(t).forEach((h, k) => { h.o.pos.v.y = 3.2 + k * .5; h.o.pos.live = true; }); S.draw(); }

/* ---------- words and controls ---------- */
const NAV = { home: ['Overview', '<path d="M5 20V10M12 20V4M19 20v-7"/>'], shares: ['Shares', '<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>'], funds: ['Funds', '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/>'], bonds: ['Bonds', '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M8 8h8M8 12h4M15 14v6l2-1.5L19 20v-6"/>'], bills: ['T-bills', '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'], cps: ['CPs', '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 13h6M9 17h4"/>'] };
const line = (a, b, l, small, r, rs = '', act = '') => `<${act ? 'button' : 'div'} class="line" style="--a:${a};--b:${b}" ${act}><span class="c"></span><span><strong>${l}</strong>${small ? `<small>${small}</small>` : ''}</span><span class="r"><span class="fig">${r}</span>${rs ? `<small>${rs}</small>` : ''}</span></${act ? 'button' : 'div'}>`;
const head = (t, f, p) => $('head').innerHTML = `<h1>${t}</h1><span class="fig">${f}</span><p>${p}</p>`;
const NOTE = '<p class="note">Prototype with a sample portfolio and sample prices. Nothing here changes your real app.</p>';
const pair = L => `<div class="pair">${L.map(([k, v]) => `<div><span>${k}</span><span class="fig" style="color:var(--ink)">${v}</span></div>`).join('')}</div>`;
const shade = h => { const T = TYPES[h.type], L = of(h.type), k = L.indexOf(h), n = L.length; return ['#' + mix(T.a, T.b, k / n * .9).getHexString(), '#' + mix(T.a, T.b, (k + 1) / n).getHexString()]; };
function payRows(L) {
  return L.length ? `<div class="rows">${L.map(p => { const n = daysTo(p.d), T = TYPES[p.t]; return `<div class="duo" style="${n <= 0 ? '' : 'grid-template-columns:auto minmax(0,1fr) auto;'}--a:${T.a};--b:${T.b}"><span class="c"></span><span><strong>${esc(p.n)}</strong><small>${n < 0 ? 'Was due ' + nice(p.d) : `${nice(p.d)}, in ${n} days`}</small></span><span class="fig">${M(p.v)}</span>${n <= 0 ? `<button class="go" data-a="got" data-i="${pay.indexOf(p)}" aria-label="Mark ${esc(p.n)} as received">Received</button>` : ''}</div>`; }).join('')}</div>` : '<p class="quiet">Nothing due in the next 90 days.</p>';
}
function homeView() {
  ground(['#ff8a24', '#ffbd3d 46%', '#ffe59a 78%', '#ffffff'], '#2a0f3d'); const tot = all();
  head('Your investments in Nigeria', M(tot), `About ${other(tot)}. Tap a tower to see what is in it.`);
  const inc = sum(income, e => e.v), months = MON.map((m, i) => { const L = income.filter(e => +e.d.slice(5, 7) === i + 1); return { m, by: Object.keys(TYPES).map(t => [t, sum(L.filter(e => e.t === t), e => e.v)]).filter(x => x[1]), v: sum(L, e => e.v) }; }), mx = Math.max(...months.map(m => m.v)), top = months.reduce((a, b) => b.v > a.v ? b : a);
  return `<section><h2>Where it is invested</h2><div class="rows">${Object.entries(TYPES).map(([t, T]) => line(T.a, T.b, T.name, `${of(t).length} holdings`, M(val(t)), Math.round(val(t) / tot * 100) + '%', `data-a="tab" data-k="${t}"`)).join('')}</div></section>
   <section><h2>Payouts to look out for</h2>${payRows(pay)}</section>
   <section><div class="top"><h2>Income received in 2026</h2><span class="fig" style="font-size:23px">${M(inc)}</span></div><div class="cols">${months.map(m => `<div><i style="height:${m.v / mx * 140}px">${m.by.map(([t, v]) => `<u style="height:${v / m.v * 100}%;background:linear-gradient(0deg,${TYPES[t].a},${TYPES[t].b})"></u>`).join('')}</i>${m.m[0]}</div>`).join('')}</div>
    <p class="quiet">${top.m === 'Dec' ? 'December' : top.m} was the best month, with ${M(top.v)}.</p><div class="rows">${['shares', 'funds', 'bonds', 'bills'].map(t => line(TYPES[t].a, TYPES[t].b, { shares: 'Dividends', funds: 'Fund payouts', bonds: 'Bond coupons', bills: 'T-bill interest' }[t], '', M(sum(income.filter(e => e.t === t), e => e.v)))).join('')}</div></section>
   <section class="field"><label for="rate"><h2>Exchange rate</h2></label><div class="money"><span style="white-space:nowrap">€1 = ₦</span><input id="rate" inputmode="decimal" autocomplete="off" value="${RATE}"></div></section>${NOTE}`;
}
function typeView(t) {
  const T = TYPES[t], L = of(t), v = val(t), h = H[pick[t]], [a, b] = shade(h); ground([T.a, '#' + mix(T.a, T.b, .55).getHexString() + ' 46%', '#' + mix(T.b, '#ffffff', .55).getHexString() + ' 78%', '#ffffff']);
  let sub, one, rows;
  if (t === 'shares' || t === 'funds') {
    const c = sum(L, x => x.cost), g = h.value - h.cost; sub = `${signed(v - c)} on what you paid, ${pc((v - c) / c * 100)}`;
    rows = x => [esc(x.name), t === 'shares' ? `${x.qty.toLocaleString('en-GB')} at ₦${x.px.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, ${esc(x.by)}` : `${x.kind}, ${esc(x.by)}`, M(x.value), pc((x.value - x.cost) / x.cost * 100)];
    one = t === 'shares' ? `${pair([['Paid', M(h.cost)], ['Worth', M(h.value)], ['Gain', `${signed(g)}`]])}
      <div class="field" style="--a:${T.a};--b:${T.b}"><div class="top"><label for="px">Try a share price</label><strong class="fig" id="pxv" style="font-size:20px">₦${h.px.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div><input type="range" id="px" min="${(h.px0 * .5).toFixed(2)}" max="${(h.px0 * 1.5).toFixed(2)}" step="${(h.px0 / 200).toFixed(3)}" value="${h.px}" style="--p:${(h.px / h.px0 - .5) * 100}%"><div class="btns"><button class="alt" data-a="reset" ${h.px === h.px0 ? 'disabled' : ''}>Back to ₦${h.px0.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</button></div></div>`
      : `${pair([['Put in', M(h.cost)], ['Worth', M(h.value)], h.yld ? ['Yield', h.yld + '%'] : ['Gain', signed(g)]])}${h.pays ? `<p class="quiet">${h.pays}.</p>` : ''}<div class="btns"><button class="go" data-a="top" data-v="50000">Top up ₦50,000</button><button class="alt" data-a="top" data-v="-50000" ${h.value > 50000 ? '' : 'disabled'}>Redeem ₦50,000</button></div>`;
  } else if (t === 'bonds') {
    const got = sum(L, x => x.cs.filter(c => c.got).length * x.each); sub = `${M(got)} in coupons so far. The road shows when each bond pays back.`;
    rows = x => [esc(x.name), `${x.rate}% a year, ends ${niceY(x.mat)}`, M(x.face), `${M(x.each)} a quarter`]; const nx = h.cs.find(c => !c.got);
    one = `${pair([['Invested', M(h.face)], ['Each quarter', M(h.each)], ['Coupons still to come', M(h.cs.filter(c => !c.got).length * h.each)]])}<div class="dots" style="--a:${a};--b:${b}">${h.cs.map(c => c.got ? `<span class="got" title="${niceY(c.date)}">${c.n}</span>` : c.date <= TODAY ? `<button class="due" data-a="cou" data-n="${c.n}" aria-label="Mark coupon ${c.n} as received">${c.n}</button>` : `<span title="${niceY(c.date)}">${c.n}</span>`).join('')}</div><p class="quiet">${nx ? (nx.date <= TODAY ? `Coupon ${nx.n} was due ${nice(nx.date)}. Tap it when it lands.` : `Next coupon ${niceY(nx.date)}.`) : ''}</p>`;
  } else {
    const nx = L.reduce((p, q) => p.mat < q.mat ? p : q); sub = `Next to mature is ${esc(nx.tag)} on ${nice(nx.mat)}, paying ${M(nx.face)}.`;
    rows = x => [esc(x.name), `${niceY(x.mat)}, in ${daysTo(x.mat)} days`, M(x.value), `pays ${M(x.face)}`];
    one = `${pair([['You paid', M(h.cost)], ['It pays back', M(h.face)], ['True yield', h.yld.toFixed(1) + '%']])}<div style="--a:${T.a};--b:${T.b};display:grid;gap:8px"><div class="meter"><i style="width:${h.prog * 100}%"></i></div><div class="top quiet"><span>${niceY(h.issue)}</span><span>${niceY(h.mat)}</span></div></div><p class="quiet">${M(h.value - h.cost)} earned of ${M(h.disc)} interest. ${daysTo(h.mat)} days left.</p>`;
  }
  head(T.name, M(v), sub);
  return `<section id="one"><div class="top"><h2>${esc(h.name)}</h2></div>${one}</section>
   <section id="list"><h2>All ${T.name.toLowerCase()}</h2><div class="rows">${L.map(x => { const r = rows(x), s = shade(x); return line(s[0], s[1], r[0], r[1], r[2], r[3], `data-a="one" data-i="${x.i}" aria-pressed="${x === h}"`); }).join('')}</div></section>
   <section id="due"><h2>Coming up</h2>${payRows(pay.filter(p => p.t === t))}</section>${NOTE}`;
}
const view = () => tab === 'home' ? homeView() : typeView(tab);
function go(t) {
  const moved = tab !== t, f = document.activeElement, key = f && f.closest('#panel') && f.dataset.a ? [f.dataset.a, f.dataset.i, f.dataset.v] : null; tab = t; $('panel').innerHTML = view();
  if (key && !moved) { const b = [...$('panel').querySelectorAll('[data-a]')].find(e => e.dataset.a === key[0] && e.dataset.i === key[1] && e.dataset.v === key[2]); b && b.focus({ preventScroll: true }); }
  $('nav').innerHTML = Object.entries(NAV).map(([k, v]) => `<button data-a="tab" data-k="${k}" ${k === t ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v[1]}</svg>${v[0]}</button>`).join('');
  $('cur').textContent = euro ? 'Show in naira' : 'Show in euro'; place(); if (moved) { scrollTo({ top: 0 }); history.replaceState(null, '', '#' + t); }
}
function received(p) {
  pay.splice(pay.indexOf(p), 1); if (p.c) p.c.got = true; income.push({ t: p.t, d: p.d <= '2026-12-31' ? p.d : TODAY, v: p.inc || p.v }); go(tab); hop(p.t); say(`${M(p.v)} received. Added to your 2026 income.`);
}
const up = () => scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
const ACT = {
  tab: d => { go(d.k); $('nav').querySelector('[aria-current]').focus({ preventScroll: true }); }, cur: () => { euro = !euro; go(tab); }, one: d => { pick[tab] = +d.i; go(tab); up(); },
  got: d => received(pay[+d.i]), cou: d => { const b = H[pick.bonds], p = pay.find(p => p.h === b.i && p.c && p.c.n === +d.n); p && received(p); },
  top: d => { const h = H[pick.funds], v = +d.v, share = v > 0 ? v : h.cost * v / h.value; h.value += v; h.cost += share; go(tab); say(v > 0 ? `₦50,000 added to ${h.name}` : `₦50,000 taken out of ${h.name}`); },
  reset: () => { const h = H[pick.shares]; h.px = h.px0; go(tab); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACT[b.dataset.a](b.dataset); });
$('panel').addEventListener('input', e => {
  if (e.target.id === 'rate') { const v = parseFloat(e.target.value.replace(/,/g, '')); if (v > 0) { RATE = v; const t = all(); head('Your investments in Nigeria', M(t), `About ${other(t)}. Tap a tower to see what is in it.`); if (euro) place(); } return; }
  if (e.target.id !== 'px') return; const h = H[pick.shares]; h.px = +e.target.value; const tmp = document.createElement('div'); tmp.innerHTML = typeView('shares');   // keep the slider itself in place while it is dragged
  $('one').querySelector('.pair').replaceWith(tmp.querySelector('#one .pair')); $('list').replaceWith(tmp.querySelector('#list')); $('pxv').textContent = tmp.querySelector('#pxv').textContent; e.target.style.setProperty('--p', (h.px / h.px0 - .5) * 100 + '%'); $('one').querySelector('[data-a=reset]').disabled = Math.abs(h.px - h.px0) < h.px0 / 400; place();
});
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (NAV[t]) go(t); });

const first = location.hash.slice(1); tab = NAV[first] ? first : 'home'; go(tab);
Promise.race([document.fonts.load('800 16px Anybody'), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  try { S = new Stage($('gl'), $('tags')); build(); was = ''; go(tab); window.__stage = S; }
  catch (err) { console.error(err); S = null; $('tags').insertAdjacentHTML('beforeend', '<p class="nogl">This browser can\'t show the 3D view. Every figure is listed below.</p>'); }
});
