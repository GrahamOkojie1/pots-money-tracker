/* Naira: Graham's Nigerian investments (shares, mutual funds, FGN savings
   bonds, treasury bills, commercial papers). Values in naira with a euro
   equivalent. Works on the device first (localStorage) and syncs through the
   same Supabase table and login as Pots (records of kind ng-…).
   Charts are 3D (../chart3d.js). */
'use strict';

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
const addMonths = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1 + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return isoOf(new Date(t.getFullYear(), t.getMonth(), Math.min(d, last))); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const num = v => { const n = parseFloat(String(v ?? '').replace(/[₦€,\s]/g, '')); return isFinite(n) ? n : 0; };
const fd = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
const fds = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ymOf = iso => iso.slice(0, 7);
const monthsFrom = (startYm, n) => Array.from({ length: n }, (_, i) => ymOf(addMonths(startYm + '-01', i)));
const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' }) + (m === 1 ? ' ' + String(y).slice(2) : ''); };
const sum = (a, f = x => x) => a.reduce((t, x) => t + (f(x) || 0), 0);

const N = n => (n < 0 ? '−' : '') + '₦' + Math.round(Math.abs(n)).toLocaleString('en-GB');
const N2 = n => '₦' + Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NS = n => (n >= 0 ? '+' : '−') + N(Math.abs(n));
const Nk = n => { const a = Math.abs(n), s = n < 0 ? '−₦' : '₦'; return a >= 1e9 ? s + +(a / 1e9).toFixed(1) + 'bn' : a >= 1e6 ? s + +(a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'm' : a >= 1e3 ? s + Math.round(a / 1e3) + 'k' : s + Math.round(a); };
const rate = () => S().rate > 0 ? S().rate : 1700;
const E = n => { const v = n / rate(), a = Math.abs(v); return (v < 0 ? '−' : '') + '€' + (a >= 100 ? Math.round(a).toLocaleString('en-GB') : a.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); };
const ES = n => (n >= 0 ? '+' : '−') + E(Math.abs(n));
const P = n => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(1) + '%';
const pc = n => n >= 0 ? 'good' : 'bad';
const lum = c => { const n = parseInt(String(c).slice(1, 7), 16); return isFinite(n) ? ((n >> 16 & 255) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255 : 1; };
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }
const siteIcon = d => 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(String(d).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''));

const ASSETS = {
  shares: { name: 'Shares', short: 'Shares', color: '#FF5A36', soft: '#FFE1D8' },
  funds: { name: 'Mutual funds', short: 'Funds', color: '#00B3A4', soft: '#CDF2EE' },
  bonds: { name: 'Savings bonds', short: 'Bonds', color: '#3D7BFF', soft: '#DCE7FF' },
  bills: { name: 'Treasury bills', short: 'T-bills', color: '#FFC23D', soft: '#FFF0C7' },
  cps: { name: 'Commercial papers', short: 'CP', color: '#9BD94A', soft: '#E6F6D2' }
};
const PALETTE = ['#FF5A36', '#FFC23D', '#00B3A4', '#3D7BFF', '#9BD94A', '#FF7EB6', '#36C5F0', '#FF9F1C', '#7E5BEF', '#C6F432', '#FFE14D', '#13161F'];
const PROV_TYPES = { broker: 'Stockbroker', fund: 'Fund manager', issuer: 'Issuer', bank: 'Bank or platform' };
const KINDS = { set: 'ng-set', prov: 'ng-prov', share: 'ng-share', div: 'ng-div', fund: 'ng-fund', dist: 'ng-dist', flow: 'ng-mmtx', bond: 'ng-bond', bill: 'ng-bill', cp: 'ng-cp' };

/* ---------- local store + sync (same table and login as Pots) ---------- */
const CFG = window.POTS_CONFIG || {};
const SYNC = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
const sb = SYNC ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pots-auth' } }) : null;
let user = null, recs = {}, cursor = '', syncState = 'idle', storeKey = 'naira-local';

function loadLocal() { try { const d = JSON.parse(localStorage.getItem(storeKey)) || {}; recs = d.recs || {}; cursor = d.cursor || ''; } catch { recs = {}; cursor = ''; } }
function saveLocal() { try { localStorage.setItem(storeKey, JSON.stringify({ recs, cursor })); } catch { toast('This device is out of storage space.'); } }
const live = kind => Object.values(recs).filter(r => r.kind === kind && !r.deleted).map(r => ({ id: r.id, ...r.data }));
const get = id => (recs[id] && !recs[id].deleted) ? { id, ...recs[id].data } : null;
function put(kind, id, data) {
  const old = recs[id]; const { id: _x, ...clean } = data;
  recs[id] = { id, kind, data: clean, deleted: false, updated_at: old?.updated_at || '', dirty: true, rev: (old?.rev || 0) + 1 };
  saveLocal(); schedulePush();
}
function del(id) { const r = recs[id]; if (!r) return; recs[id] = { ...r, deleted: true, dirty: true, rev: (r.rev || 0) + 1 }; saveLocal(); schedulePush(); }
let pushTimer = null;
function schedulePush() { if (!SYNC || !user) return; clearTimeout(pushTimer); pushTimer = setTimeout(sync, 700); }
let syncing = null;
async function sync() {
  if (!SYNC || !user) return;
  if (syncing) { syncing.again = true; return syncing.p; }
  const job = { again: false };
  job.p = (async () => {
    setSync('syncing');
    try { do { job.again = false; await pushDirty(); await pull(); } while (job.again); setSync('idle'); }
    catch (e) { console.warn('sync', e); setSync(navigator.onLine === false ? 'offline' : 'error'); }
    finally { syncing = null; }
  })();
  syncing = job; return job.p;
}
async function pushDirty() {
  const dirty = Object.values(recs).filter(r => r.dirty);
  for (let i = 0; i < dirty.length; i += 200) {
    const chunk = dirty.slice(i, i + 200), revs = chunk.map(r => r.rev);
    const { data, error } = await sb.from('et_records').upsert(chunk.map(r => ({ user_id: user.id, id: r.id, kind: r.kind, data: r.data, deleted: !!r.deleted })), { onConflict: 'user_id,id' }).select('id,updated_at');
    if (error) throw error;
    const at = Object.fromEntries((data || []).map(x => [x.id, x.updated_at]));
    chunk.forEach((r, j) => { const cur = recs[r.id]; if (cur && cur.rev === revs[j]) { cur.dirty = false; if (at[r.id]) cur.updated_at = at[r.id]; } });
    saveLocal();
  }
}
async function pull() {
  let changed = false;
  for (;;) {
    let q = sb.from('et_records').select('id,kind,data,deleted,updated_at').like('kind', 'ng-%').order('updated_at', { ascending: true }).limit(1000);
    if (cursor) q = q.gt('updated_at', cursor);
    const { data, error } = await q; if (error) throw error;
    for (const row of data) {
      const cur = recs[row.id];
      if (!cur || !cur.dirty) { recs[row.id] = { id: row.id, kind: row.kind, data: row.data, deleted: row.deleted, updated_at: row.updated_at, dirty: false, rev: cur?.rev || 0 }; changed = true; }
      if (row.updated_at > cursor) cursor = row.updated_at;
    }
    if (data.length < 1000) break;
  }
  saveLocal(); if (changed) { softRender(); if (Object.values(recs).some(r => r.kind === KINDS.share && r.dirty === false && !LIVE.px[String(r.data?.sym || '').toUpperCase()])) pullLive(); }
}
function setSync(s) { syncState = s; const el = $('syncdot'); if (el) el.outerHTML = syncBadge(); }
function syncBadge() {
  if (!SYNC) return '<span id="syncdot" class="sync warn">This device only</span>';
  const m = { idle: ['ok', 'Synced'], syncing: ['', 'Syncing…'], offline: ['warn', 'Offline'], error: ['warn', 'Sync problem'] }[syncState];
  return `<span id="syncdot" class="sync ${m[0]}">${m[1]}</span>`;
}

/* ---------- live NGX prices ----------
   A server job copies prices from ngnmarket.com into the table ng_prices every
   20 minutes in trading hours (supabase/functions/ngx-prices). The app only
   reads that table, so the API key never reaches the phone. Shares use the
   live price when there is one, and the price you typed otherwise. */
let LIVE = { px: {}, status: null, at: '' };
function loadLive() { try { LIVE = { px: {}, status: null, at: '', ...(JSON.parse(localStorage.getItem('naira-live')) || {}) }; } catch { } }
function saveLive() { try { localStorage.setItem('naira-live', JSON.stringify(LIVE)); } catch { } }
async function pullLive() {
  if (!SYNC || !user) return;
  const syms = [...new Set(shares().map(s => String(s.sym || '').toUpperCase()).filter(Boolean))];
  try {
    const [{ data: st }, { data: rows }] = await Promise.all([
      sb.from('ng_price_status').select('ran_at,ok,count,note').eq('id', 1).maybeSingle(),
      syms.length ? sb.from('ng_prices').select('symbol,name,price,prev_close,change_pct,last_updated,fetched_at').in('symbol', syms) : Promise.resolve({ data: [] })
    ]);
    const px = {}; for (const r of rows || []) px[r.symbol] = { price: +r.price, chg: r.change_pct == null ? null : +r.change_pct, at: r.last_updated || r.fetched_at };
    LIVE = { px, status: st || null, at: new Date().toISOString() }; saveLive(); softRender();
  } catch (e) { console.warn('live prices', e); }
}
async function refreshLive(btn) {
  if (!SYNC || !user) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  try {
    const r = await fetch(CFG.supabaseUrl + '/functions/v1/ngx-prices', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey }, body: '{"source":"app"}' });
    const j = await r.json().catch(() => ({}));
    await pullLive();
    toast(j.ok ? (j.skipped ? 'Prices are up to date' : 'Prices updated') : 'Live prices are not available right now');
  } catch { toast('Could not reach the price service. Check your connection.'); }
  render();
}
const liveOf = s => (s.live !== false && LIVE.px[String(s.sym || '').toUpperCase()]) || null;
const timeOf = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
function liveBanner() {
  if (!SYNC) return '';
  const st = LIVE.status, any = shares().some(s => s.live !== false);
  if (!any) return '';
  const last = Object.values(LIVE.px).map(p => p.at).sort().pop();
  let msg;
  if (st && st.note === 'No ngnmarket key yet') msg = '<b>Live prices are set up and waiting for the ngnmarket key.</b> Until then the app uses the prices you type.';
  else if (last) msg = `<b>Live NGX prices</b>, last trade update ${esc(timeOf(last))}. They refresh every 20 minutes while the NGX is open (9am to 4pm Lagos time, Monday to Friday).${st && !st.ok && st.note ? ' <span class="bad">Last check failed: ' + esc(st.note) + '.</span>' : ''}`;
  else msg = '<b>Live NGX prices</b> will show here after the next check.' + (st && !st.ok && st.note ? ' <span class="bad">Last check failed: ' + esc(st.note) + '.</span>' : '');
  return `<div class="alert livebar"><span class="dot pulse" style="background:${last ? '#0A7F4F' : '#C9CCD3'}"></span><div style="flex:1">${msg}<div class="mute" style="margin-top:2px">Prices from <a href="https://ngnmarket.com" target="_blank" rel="noopener">NGN Market</a>, about 20 minutes behind the market.</div></div><button class="small" data-a="livenow">Refresh</button></div>`;
}

/* ---------- data ---------- */
const DEFAULT_SET = { rate: 1700, rateDate: '', rateAuto: true };
const S = () => ({ ...DEFAULT_SET, ...(get('ng-settings') || {}) });
const provs = () => live(KINDS.prov).sort((a, b) => a.name.localeCompare(b.name));
const prov = id => get(id) || { name: 'Not set', color: '#E8E2D4' };
const shares = () => live(KINDS.share).sort((a, b) => a.sym.localeCompare(b.sym));
const funds = () => live(KINDS.fund).sort((a, b) => a.name.localeCompare(b.name));
const bonds = () => live(KINDS.bond).sort((a, b) => a.issue.localeCompare(b.issue));
const bills = () => live(KINDS.bill).sort((a, b) => matOf(a).localeCompare(matOf(b)));
const cps = () => live(KINDS.cp).sort((a, b) => matOf(a).localeCompare(matOf(b)));
const divs = () => live(KINDS.div).sort((a, b) => b.date.localeCompare(a.date));
const divGot = d => d.got !== false;
const paidDivs = () => divs().filter(divGot);
// Regular fund payouts: every payEvery months from payNext, about payAmt each.
// A payout ticked as received becomes a normal payout record with plan = fund id @ date.
function fundPlan(f, from, to) {
  if (!(f.payEvery > 0) || !f.payNext) return [];
  const got = new Set(dists().filter(d => d.plan).map(d => d.plan)), out = [];
  for (let i = 0, d = f.payNext; d <= to && i < 400; i++, d = addMonths(f.payNext, f.payEvery * i)) if (d >= from) out.push({ date: d, amt: f.payAmt || 0, key: f.id + '@' + d, got: got.has(f.id + '@' + d) });
  return out;
}
const dists = () => live(KINDS.dist).sort((a, b) => b.date.localeCompare(a.date));

function shareCalc(s) {
  const lv = liveOf(s), px = lv ? lv.price : s.px;
  const value = s.qty * px, cost = s.qty * s.avg, pl = value - cost;
  return { ...s, typedPx: s.px, px, lv, pxAt: lv ? lv.at : s.pxDate, value, cost, pl, plp: cost ? pl / cost * 100 : 0 };
}
// Money market funds hold a naira balance, not units priced like shares. The value is rebuilt from
// dated entries: top ups and redemptions (KINDS.flow), distributions (KINDS.dist, re = added to the
// balance, otherwise paid to the bank), and the last value typed from the manager's app (val, valDate).
// Between entries it grows day by day at the rate the last distribution really paid, or at the
// estimated yield when no distribution covers a normal period yet.
const isMM = f => f.type === 'Money market';
const flows = () => live(KINDS.flow);
const reinvests = f => f.reinv ?? !(f.payEvery > 0);
// Funds saved before this model had units: units x price carries over as an opening balance.
function mmOpening(f) {
  if (f.open === null) return null;
  const amount = (f.qty || 0) * (f.px || 0);
  return amount > 0 ? { t: 'open', date: f.pxDate || today(), at: '', amount, cost: f.qty * f.avg } : null;
}
function mmCalc(f) {
  const t = today(), open = mmOpening(f);
  const rows = [...flows().filter(x => x.fund === f.id).map(x => ({ ...x, t: x.dir })), ...dists().filter(x => x.fund === f.id).map(x => ({ ...x, t: 'dist' }))]
    .map(x => ({ ...x, at: x.at || '', inOpen: !!open && x.date < open.date }));
  const ev = rows.filter(x => !x.inOpen && x.date <= t);
  if (open) ev.push(open);
  if (f.valDate) ev.push({ t: 'val', date: f.valDate, at: f.valAt || '', amount: f.val });
  const order = (a, b) => a.date.localeCompare(b.date) || (a.t === 'open' ? -1 : b.t === 'open' ? 1 : a.at.localeCompare(b.at));
  ev.sort(order);
  // base = confirmed balance; growDays and periodDays = naira x days since the last checkpoint / distribution
  let base = 0, cost = 0, last = '', start = '', typed = '', growDays = 0, periodDays = 0, real = 0;
  const growth = () => growDays * (real || (f.yld || 0) / 100) / 365;
  for (const e of [...ev, { t: 'end', date: t }]) {
    if (last) { const d = Math.max(0, daysBetween(last, e.date)) * Math.max(0, base); growDays += d; periodDays += d; }
    last = e.date; if (!start) start = e.date;
    if (e.t === 'open') { base += e.amount; cost += e.cost; }
    else if (e.t === 'in') { base += e.amount; cost += e.amount; }
    else if (e.t === 'out') {
      const v = base + growth();
      if (e.all || v <= 0) { base = 0; cost = 0; growDays = 0; } else { cost *= Math.max(0, 1 - e.amount / v); base -= e.amount; }
    }
    else if (e.t === 'val') { base = e.amount; growDays = 0; typed = e.date; }
    else if (e.t === 'dist') {
      const days = daysBetween(start, e.date);
      if (f.payEvery > 0 && days >= 20 && days <= f.payEvery * 46 && periodDays > 0) { const y = e.amount * 365 / periodDays; if (y < 1) real = y; }
      // A typed value already holds the income earned up to that day, so only the rest is new.
      base += typed ? (days > 0 ? e.amount * Math.min(1, daysBetween(typed, e.date) / days) : 0) : e.amount;
      if (!e.re) base -= e.amount;
      growDays = 0; periodDays = 0; start = e.date; typed = '';
    }
  }
  const value = Math.max(0, base + growth()), pl = value - cost, rate_ = real * 100 || f.yld || 0;
  return { ...f, mm: true, value, cost, pl, plp: cost ? pl / cost * 100 : 0, grown: growth(), real: real * 100, rate: rate_, open,
    hist: [...rows, ...(open ? [open] : [])].sort((a, b) => order(b, a)), nextAmt: f.payAmt || (f.payEvery > 0 ? value * rate_ / 100 * f.payEvery / 12 : 0) };
}
function fundCalc(s) { if (isMM(s)) return mmCalc(s); const value = s.qty * s.px, cost = s.qty * s.avg, pl = value - cost; return { ...s, value, cost, pl, plp: cost ? pl / cost * 100 : 0 }; }
const bondEnd = b => addMonths(b.issue, Math.round(b.years * 12));
function coupons(b) {
  const n = Math.round(b.years * 4), amt = b.face * b.rate / 100 / 4, t = today(), out = [];
  for (let i = 1; i <= n; i++) { const date = addMonths(b.issue, 3 * i); const got = !!(b.got || {})[i]; out.push({ i, date, amt, got, past: date <= t, last: i === n, state: got ? 'got' : date <= t ? 'due' : 'future' }); }
  return out;
}
function bondCalc(b) {
  const cs = coupons(b), paid = sum(cs.filter(c => c.got), c => c.amt), total = sum(cs, c => c.amt), end = bondEnd(b), matured = today() >= end;
  return { ...b, cs, paid, total, rem: total - paid, end, matured, value: matured ? 0 : b.face, each: b.face * b.rate / 100 / 4, next: cs.find(c => !c.got) };
}
const matOf = x => addDays(x.issue, x.days);
function discCalc(x) {
  const mat = matOf(x), disc = x.face * x.rate / 100 * x.days / 365, cost = x.face - disc, t = today();
  const el = Math.max(0, Math.min(x.days, daysBetween(x.issue, t))), matured = t >= mat;
  return { ...x, mat, disc, cost, matured, left: Math.max(0, daysBetween(t, mat)), prog: el / x.days, earned: disc * el / x.days, value: matured ? 0 : cost + disc * el / x.days, yld: cost ? disc / cost * 365 / x.days * 100 : 0 };
}
function totals() {
  const sh = shares().map(shareCalc), fu = funds().map(fundCalc), bo = bonds().map(bondCalc), bi = bills().map(discCalc), cp = cps().map(discCalc);
  const by = {
    shares: { value: sum(sh, x => x.value), cost: sum(sh, x => x.cost), n: sh.length },
    funds: { value: sum(fu, x => x.value), cost: sum(fu, x => x.cost), n: fu.length },
    bonds: { value: sum(bo, x => x.value), cost: sum(bo, x => x.value), n: bo.filter(x => !x.matured).length },
    bills: { value: sum(bi, x => x.value), cost: sum(bi.filter(x => !x.matured), x => x.cost), n: bi.filter(x => !x.matured).length },
    cps: { value: sum(cp, x => x.value), cost: sum(cp.filter(x => !x.matured), x => x.cost), n: cp.filter(x => !x.matured).length }
  };
  const value = sum(Object.values(by), x => x.value), cost = sum(Object.values(by), x => x.cost);
  return { sh, fu, bo, bi, cp, by, value, cost };
}
// Every payment received, for the income charts: dividends, fund payouts, coupons ticked, bills/CP interest at maturity.
function incomeEvents() {
  const t = today(), shareOf = Object.fromEntries(shares().map(s => [s.id, s])), fundOf = Object.fromEntries(funds().map(f => [f.id, f]));
  const ev = [];
  for (const d of paidDivs()) ev.push({ type: 'Dividends', date: d.date, amt: d.amount, what: (shareOf[d.share] || {}).sym || 'Dividend' });
  for (const d of dists()) ev.push({ type: 'Fund payouts', date: d.date, amt: d.amount, what: (fundOf[d.fund] || {}).name || 'Fund payout' });
  for (const b of bonds()) for (const c of coupons(b)) if (c.got) ev.push({ type: 'Coupons', date: c.date, amt: c.amt, what: b.name });
  for (const x of [...bills(), ...cps()].map(discCalc)) if (x.matured) ev.push({ type: 'Bills & CP interest', date: x.mat, amt: x.disc, what: x.name });
  return ev.filter(e => e.date <= t);
}
const INCOME_COLORS = { 'Dividends': ASSETS.shares.color, 'Fund payouts': ASSETS.funds.color, 'Coupons': ASSETS.bonds.color, 'Bills & CP interest': ASSETS.bills.color };

/* ---------- 3D charts ---------- */
const C3D_THEME = { font: 'Inter, system-ui, sans-serif', text: '#4A4F5C', strong: '#13161F', grid: 'rgba(19,22,31,.14)', wall: 'rgba(19,22,31,.035)', floor: 'rgba(19,22,31,.07)', tipBg: '#13161F', edge: 'rgba(19,22,31,.6)' };
let pending = [], mounted = [], fresh = true;
function chart(id, kind, cfg, cls = '') { pending.push({ id, kind, cfg }); return `<div id="${id}" class="chart ${cls}"></div>`; }
function mountCharts() {
  while (mounted.length) mounted.pop().destroy();
  if (!window.Chart3D) { pending = []; return; }
  for (const p of pending) { const el = $(p.id); if (el) mounted.push(Chart3D[p.kind](el, { theme: C3D_THEME, fmt: N, fmtAxis: Nk, minSpan: 1000, animate: fresh, ...p.cfg })); }
  pending = []; fresh = false;
}

/* ---------- logos ---------- */
function logo(name, pic, color, size = '') {
  const letters = esc(String(name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?');
  return `<span class="logo ${size}" style="background:${esc(color || '#E8E2D4')}">${letters}${pic ? `<img src="${esc(pic)}" alt="" referrerpolicy="no-referrer" onload="this.className='ok'" onerror="this.remove()">` : ''}</span>`;
}
// Company logos are files in naira/logos, named by NGX ticker. With no file for a ticker, the initials show.
const shareLogo = x => logo(x.name || x.sym, 'logos/' + encodeURIComponent(String(x.sym || '').trim().toUpperCase()) + '.webp', x.color || ASSETS.shares.color, 'lg co');
const provPic = p => p.logo || (p.site ? siteIcon(p.site) : '');
const provLogo = (id, size) => { const p = prov(id); return logo(p.name, provPic(p), p.color, size); };
const provChip = id => id ? `<span class="chip">${provLogo(id, 'sm')}<span class="ellip">${esc(prov(id).name)}</span></span>` : '<span class="mute">No provider</span>';
const provOpts = (sel, types) => `<option value="">Choose…</option>${provs().filter(p => !types || types.includes(p.type)).map(p => `<option value="${esc(p.id)}"${p.id === sel ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}`;

/* ---------- views ---------- */
let page = 'home', edit = null, priceFor = null, divFor = null, tx = null, histAll = {}, incomeRange = 12, loginMode = 'in', loginMsg = '';
const PAGES = [['home', 'Overview', '#FFFFFF'], ['shares', 'Shares', ASSETS.shares.color], ['funds', 'Funds', ASSETS.funds.color], ['bonds', 'Bonds', ASSETS.bonds.color], ['bills', 'T-bills', ASSETS.bills.color], ['cps', 'CP', ASSETS.cps.color]];
const svg = n => ({
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
}[n]);

function render() {
  const app = $('app');
  if (SYNC && !user) { app.innerHTML = loginView(); return; }
  pending = [];
  const views = { home: homeView, shares: sharesView, funds: fundsView, bonds: bondsView, bills: () => discView('bills'), cps: () => discView('cps'), settings: settingsView };
  const body = (views[page] || homeView)();
  const nav = PAGES.map(([k, n, c]) => `<button class="navlink" data-a="page" data-id="${k}" ${page === k ? 'aria-current="page"' : ''} style="${page === k ? 'background:' + c : ''}"><span class="dot" style="background:${c}"></span>${n}</button>`).join('');
  app.innerHTML = `<header class="top"><div class="in">
    <div class="brand"><img src="icons/icon-192.png" alt=""><div><b>Naira</b><span>Investments · Nigeria</span></div></div>
    ${syncBadge()}<button class="ratechip num" data-a="page" data-id="settings" aria-label="Exchange rate, change in Settings">€1 = ₦${rate().toLocaleString('en-GB')}</button>
    <button class="iconbtn" data-a="page" data-id="settings" aria-label="Settings">${svg('gear')}</button>
    <nav class="topnav" aria-label="Investment pages">${nav}</nav></div></header>
  <main>${body}</main>
  <nav class="tabs" aria-label="Investment pages">${PAGES.map(([k, n, c]) => `<button data-a="page" data-id="${k}" style="--c:${c}" ${page === k ? 'aria-current="page"' : ''}><span class="dot" style="background:${c}"></span>${n}</button>`).join('')}</nav>`;
  mountCharts();
}
function softRender() { const a = document.activeElement; if (a && a.matches('input,select,textarea') && a.closest('main')) return; render(); }

function loginView() {
  return `<main><form class="card login" data-f="login">
    <img src="icons/icon-192.png" alt="">
    <h1>${loginMode === 'in' ? 'Sign in to Naira' : 'Create your login'}</h1>
    <p class="mute" style="margin-top:6px">Same email and password as Pots. Your investments sync between iPhone and iPad.</p>
    <label for="em">Email</label><input id="em" type="email" name="email" autocomplete="username" required>
    <label for="pw">Password</label><input id="pw" type="password" name="password" autocomplete="${loginMode === 'in' ? 'current-password' : 'new-password'}" minlength="8" required>
    <div class="gap"></div><button class="pri" style="width:100%">${loginMode === 'in' ? 'Sign in' : 'Create login'}</button>
    <button type="button" class="link" style="width:100%;margin-top:6px" data-a="loginmode">${loginMode === 'in' ? 'First time? Create your login' : 'Already have a login? Sign in'}</button>
    ${loginMsg ? `<div class="alert warn" style="margin-top:10px">${esc(loginMsg)}</div>` : ''}
  </form></main>`;
}

function pageHead(title, sub, color, actions = '') {
  return `<div class="pagehead"><div><div class="row start"><span class="dot" style="width:16px;height:16px;background:${color}"></span><span class="lbl">${esc(sub)}</span></div><h1 style="margin-top:6px">${esc(title)}</h1></div>${actions}</div>`;
}
const stat = (label, v, sub, cls = '') => `<div class="stat"><span class="lbl">${label}</span><b class="num ${cls}">${v}</b>${sub ? `<span class="mute num">${sub}</span>` : ''}</div>`;
const emptyStart = () => !shares().length && !funds().length && !bonds().length && !bills().length && !cps().length;

/* Overview */
function homeView() {
  const T = totals(), t = today(), yr = t.slice(0, 4);
  const ev = incomeEvents(), thisYear = sum(ev.filter(e => e.date.startsWith(yr)), e => e.amt);
  const gain = sum(T.sh, x => x.pl) + sum(T.fu, x => x.pl);
  const up = upcoming(90);
  const months = monthsFrom(ymOf(addMonths(t, -(incomeRange - 1))), incomeRange);
  const types = Object.keys(INCOME_COLORS);
  const byProv = {};
  for (const x of T.sh) byProv[x.broker] = (byProv[x.broker] || 0) + x.value;
  for (const x of T.fu) byProv[x.manager] = (byProv[x.manager] || 0) + x.value;
  for (const x of [...T.bo, ...T.bi, ...T.cp]) if (x.value) byProv[x.provider] = (byProv[x.provider] || 0) + x.value;
  const provRows = Object.entries(byProv).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return `${pageHead('Your investments', 'Overview', '#fff')}
  ${emptyStart() ? `<section class="card" style="background:${ASSETS.bills.soft}"><h2>Start here</h2><p style="margin-top:6px">Add your stockbrokers, fund managers and banks under Settings › Providers, then add each holding on its page. Or load the sample portfolio to see how it all looks, and remove it later in one tap.</p><div class="row start wrap" style="margin-top:12px"><button class="pri" data-a="sample">Load sample portfolio</button><button data-a="page" data-id="settings">Add providers</button></div></section>` : ''}
  <section class="hero" style="background:#13161F;color:#fff">
    <div><span class="lbl" style="color:#C9CCD3">Total value</span><div class="big num">${N(T.value)}</div><div class="eur num" style="color:#FFC23D">≈ ${E(T.value)}</div></div>
    <div class="stats" style="color:var(--ink)">
      ${stat('Shares & funds gain', NS(gain), ES(gain), pc(gain))}
      ${stat('Income in ' + yr, N(thisYear), E(thisYear))}
      ${stat('Due next 90 days', N(sum(up, u => u.amt)), up.length + ' payment' + (up.length === 1 ? '' : 's'))}
    </div>
  </section>
  <div class="tiles">${Object.entries(ASSETS).map(([k, a]) => `<button class="tile" data-a="page" data-id="${k}" style="background:${a.color}"><span class="lbl" style="color:var(--ink)">${a.name}</span><b class="num">${N(T.by[k].value)}</b><span class="num" style="font-weight:600">${E(T.by[k].value)} · ${T.by[k].n} held</span></button>`).join('')}</div>
  <div class="grid2">
    <section class="card"><h2>Where it's invested</h2><p class="mute">Share of today's value by type</p>
      ${T.value ? chart('ch-alloc', 'donut', { label: 'Investments by type', center: ['Total', Nk(T.value)], items: Object.entries(ASSETS).map(([k, a]) => ({ label: a.name, value: T.by[k].value, color: a.color })), tip: it => E(it.value) }, 'donut') : '<p class="empty">Nothing invested yet.</p>'}
    </section>
    <section class="card"><div class="sechead"><div><h2>Income received</h2><p class="mute">Dividends, fund payouts, coupons and interest</p></div><div class="seg">${[6, 12].map(n => `<button class="${incomeRange === n ? 'on' : ''}" data-a="incrange" data-id="${n}">${n} months</button>`).join('')}</div></div>
      ${ev.length ? chart('ch-income', 'bars', { label: 'Income received per month', labels: months.map(monthLabel), series: types.map(ty => ({ name: ty, color: INCOME_COLORS[ty], values: months.map(m => sum(ev.filter(e => e.type === ty && ymOf(e.date) === m), e => e.amt)) })), hideZero: true, tip: (i, j) => E(sum(ev.filter(e => e.type === types[j] && ymOf(e.date) === months[i]), e => e.amt)) }, 'tall') : '<p class="empty">Payments you log or tick will show here.</p>'}
    </section>
  </div>
  <div class="grid2">
    <section class="card"><h2>Payouts calendar</h2><p class="mute">Dividends, fund payouts, coupons and maturities from the dates you entered. Each one shows on its day; tick it when the money lands.</p><div class="gap"></div>${upcomingList(up)}</section>
    <section class="card"><h2>By provider</h2><p class="mute">Today's value with each broker, fund manager and issuer</p>
      ${provRows.length ? chart('ch-prov', 'bars', { label: 'Value by provider', labels: provRows.map(([id]) => prov(id).name), series: [{ name: 'Value', color: '#13161F', colors: provRows.map(([id], i) => prov(id).color || PALETTE[i % PALETTE.length]), values: provRows.map(([, v]) => v) }], tip: i => E(provRows[i][1]) }) : '<p class="empty">Link holdings to providers to see this.</p>'}
      <div class="list">${provRows.map(([id, v]) => `<div class="item row">${provChip(id)}<span class="num"><b>${N(v)}</b> <span class="mute">${E(v)}</span></span></div>`).join('')}</div>
    </section>
  </div>
  <p class="foot">${SYNC ? 'Share prices are live from <a href="https://ngnmarket.com" target="_blank" rel="noopener">NGN Market</a> when available (about 20 minutes behind), otherwise the ones you type. Fund prices are the ones you type, with the date. Money market values are estimated between the values you type.' : 'Share and fund prices are the ones you type in, with the date.'} The euro figures use €1 = ₦${rate().toLocaleString('en-GB')}${S().rateDate ? ' (' + fd(S().rateDate) + ')' : ''}.</p>`;
}
// Every scheduled payout not yet ticked as received: up to 120 days overdue, and the next `days` days.
function upcoming(days) {
  const t = today(), end = addDays(t, days), back = addDays(t, -120), out = [];
  for (const b of bonds()) for (const c of coupons(b)) if (!c.got && c.date <= end && c.date >= back) out.push({ kind: 'coupon', id: b.id, i: c.i, date: c.date, amt: c.amt + (c.last ? b.face : 0), what: b.name, sub: c.last ? `Last coupon + ${N(b.face)} back` : `Coupon ${c.i} of ${Math.round(b.years * 4)}`, color: b.color || ASSETS.bonds.color });
  for (const [k, list] of [['bills', bills()], ['cps', cps()]]) for (const x of list.map(discCalc)) if (!x.got && x.mat >= back && x.mat <= end) out.push({ kind: k, id: x.id, date: x.mat, amt: x.face, what: x.name, sub: `${ASSETS[k].short} matures · ${N(x.disc)} interest`, color: x.color || ASSETS[k].color });
  const shareOf = Object.fromEntries(shares().map(x => [x.id, x]));
  for (const d of divs()) if (!divGot(d) && d.date <= end) { const sh = shareOf[d.share] || { sym: '?' }; out.push({ kind: 'div', id: d.id, date: d.date, amt: d.amount, what: sh.sym + ' dividend', sub: d.per ? N2(d.per) + ' a share' : 'Declared dividend', color: sh.color || ASSETS.shares.color }); }
  for (const f of funds().map(fundCalc)) for (const o of fundPlan(f, back, end)) if (!o.got) { const amt = f.mm ? f.nextAmt : o.amt; out.push({ kind: 'plan', id: f.id, date: o.date, amt, what: f.name, sub: (f.mm ? 'Income distribution' : 'Fund payout') + (amt ? ' (about)' : '') + (f.mm && reinvests(f) ? ', stays in the fund' : ''), color: f.color || ASSETS.funds.color }); }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function upcomingList(up) {
  if (!up.length) return '<div class="alert ok"><span class="dot" style="background:#0A7F4F"></span><div><b>Nothing due in the next 90 days</b></div></div>';
  const t = today(), due = up.filter(u => u.date <= t), soon = up.filter(u => u.date > t);
  const row = u => { const n = daysBetween(t, u.date); const btn = u.kind === 'coupon' ? `data-a="coupon" data-id="${esc(u.id)}" data-i="${u.i}"` : `data-a="recv" data-k="${u.kind}" data-id="${esc(u.id)}" data-date="${u.date}"`;
    return `<div class="item row ${n <= 0 ? 'duenow' : ''}"><div class="row start" style="min-width:0"><span class="dot" style="background:${esc(u.color)};width:14px;height:14px"></span><div style="min-width:0"><b class="ellip" style="display:block">${esc(u.what)}</b><span class="mute">${esc(u.sub)} · ${n < 0 ? 'was due ' + fds(u.date) : n === 0 ? 'due today' : fds(u.date) + ', in ' + n + ' day' + (n === 1 ? '' : 's')}</span></div></div><div style="text-align:right;flex:none"><b class="num">${u.amt ? N(u.amt) : '–'}</b><div class="mute num">${u.amt ? E(u.amt) : ''}</div>${n <= 0 ? `<button class="small pri" ${btn}>Received</button>` : ''}</div></div>`; };
  return `${due.length ? `<p class="lbl" style="margin:4px 0 6px">Due now · tick when it lands</p><div class="list">${due.map(row).join('')}</div>` : ''}${soon.length ? `<p class="lbl" style="margin:${due.length ? 14 : 4}px 0 6px">Coming up</p><div class="list">${soon.map(row).join('')}</div>` : ''}`;
}

/* Shares */
function sharesView() {
  const list = shares().map(shareCalc), a = ASSETS.shares, yr = today().slice(0, 4);
  const value = sum(list, x => x.value), cost = sum(list, x => x.cost), pl = value - cost;
  const dvAll = divs(), dv = dvAll.filter(divGot), dvYear = sum(dv.filter(d => d.date.startsWith(yr)), d => d.amount);
  const brokers = [...new Set(list.map(x => x.broker))];
  const months = monthsFrom(ymOf(addMonths(today(), -11)), 12);
  return `${pageHead('Shares', 'NGX shares', a.color, `<button class="pri" data-a="edit" data-k="share" data-id="new">+ Add a share</button>`)}
  ${edit && edit.k === 'share' && edit.id === 'new' ? shareForm(null) : ''}
  ${list.length ? liveBanner() : ''}
  <section class="hero" style="background:${a.color}">
    <div><span class="lbl" style="color:var(--ink)">Shares value today</span><div class="big num">${N(value)}</div><div class="eur num">≈ ${E(value)}</div></div>
    <div class="stats">${stat('Paid', N(cost), E(cost))}${stat('Gain or loss', NS(pl), cost ? P(pl / cost * 100) : '', pc(pl))}${stat('Dividends ' + yr, N(dvYear), E(dvYear))}</div>
  </section>
  ${list.length ? `<section class="card"><h2>Paid vs worth today</h2><p class="mute">Back row is what you paid, front row is today's value</p>
    ${chart('ch-sh', 'bars', { label: 'Cost and value of each share', labels: list.map(x => x.sym), series: [{ name: 'Paid', color: '#E8E2D4', values: list.map(x => x.cost) }, { name: 'Worth today', color: a.color, colors: list.map(x => x.color || a.color), values: list.map(x => x.value) }], tip: i => [`${P(list[i].plp)} · ${NS(list[i].pl)}`, E(list[i].value)] }, 'tall')}</section>` : ''}
  ${brokers.length ? `<section class="sec"><h2>By stockbroker</h2><div class="grid3">${brokers.map(b => { const l = list.filter(x => x.broker === b), v = sum(l, x => x.value), c = sum(l, x => x.cost); return `<div class="card flat"><div class="row start">${provLogo(b, 'lg')}<div style="min-width:0"><h3 class="ellip">${esc(prov(b).name)}</h3><p class="mute">${l.map(x => esc(x.sym)).join(' · ')}</p></div></div><div class="kv"><div><small>Value</small><b class="num">${N(v)}</b><small>${E(v)}</small></div><div><small>Gain</small><b class="num ${pc(v - c)}">${NS(v - c)}</b><small>${c ? P((v - c) / c * 100) : ''}</small></div></div></div>`; }).join('')}</div></section>` : ''}
  <section class="sec"><h2>Holdings</h2><div class="grid3">
    ${list.map(x => edit && edit.k === 'share' && edit.id === x.id ? shareForm(x) : shareCard(x)).join('') || '<div class="card flat"><p class="empty">No shares yet. Tap + Add a share.</p></div>'}
  </div></section>
  <section class="card"><div class="sechead"><div><h2>Dividends</h2><p class="mute">Received in the last 12 months, by share. Add a declared dividend with its payment date and it shows on that day.</p></div>${list.length ? `<button data-a="divfor" data-id="">+ Add a dividend</button>` : ''}</div>
    ${divFor !== null ? divForm() : ''}
    ${dv.length ? chart('ch-div', 'bars', { label: 'Dividends per month by share', labels: months.map(monthLabel), series: list.filter(x => dv.some(d => d.share === x.id)).map(x => ({ name: x.sym, color: x.color || a.color, values: months.map(m => sum(dv.filter(d => d.share === x.id && ymOf(d.date) === m), d => d.amount)) })) }, 'tall') : '<p class="empty">No dividends logged yet.</p>'}
    <div class="list">${dvAll.slice(0, 40).map(d => { const s = get(d.share) || { sym: '?' }, got = divGot(d), due = !got && d.date <= today(); return `<div class="item row"><div><b>${esc(s.sym)}</b> ${got ? '' : `<span class="pill ${due ? 'due' : 'soon'}">${due ? 'Due' : 'Coming'}</span> `}<span class="mute">${got ? '' : 'pays '}${fd(d.date)}${d.per ? ' · ' + N2(d.per) + ' a share' : ''}</span></div><div class="row"><span class="num"><b>${N(d.amount)}</b> <span class="mute">${E(d.amount)}</span></span>${got ? '' : `<button class="small${due ? ' pri' : ''}" data-a="recv" data-k="div" data-id="${esc(d.id)}">Received</button>`}<button class="link bad" data-a="del" data-id="${esc(d.id)}" aria-label="Delete this dividend">✕</button></div></div>`; }).join('')}</div>
  </section>`;
}
function shareCard(x) {
  return `<article class="card" style="border-top:10px solid ${esc(x.color || ASSETS.shares.color)}">
    <div class="row"><div class="row start" style="min-width:0">${shareLogo(x)}<div style="min-width:0"><h3 class="ellip">${esc(x.sym)}</h3><p class="mute ellip">${esc(x.name || '')}</p></div></div><button class="link" data-a="edit" data-k="share" data-id="${esc(x.id)}">Edit</button></div>
    <div style="margin-top:8px">${provChip(x.broker)}</div>
    <div class="kv"><div><small>Units</small><b class="num">${x.qty.toLocaleString('en-GB')}</b></div><div${x.lv ? ' class="livecell"' : ''}><small>${x.lv ? '<span class="livetag">Live</span>' : 'Price'}</small><b class="num">${N2(x.px)}</b><small class="num">${x.lv ? (x.lv.chg != null ? `<span class="${pc(x.lv.chg)}">${P(x.lv.chg)}</span> today` : esc(timeOf(x.lv.at))) : (x.pxDate ? 'typed ' + fds(x.pxDate) : '')}</small></div><div><small>Value</small><b class="num">${N(x.value)}</b><small>${E(x.value)}</small></div><div><small>Gain</small><b class="num ${pc(x.pl)}">${P(x.plp)}</b><small class="num">${NS(x.pl)}</small></div></div>
    ${priceFor === x.id ? priceForm({ ...x, px: x.typedPx }, 'share') : `<div class="row start wrap" style="margin-top:12px"><button class="small" data-a="price" data-id="${esc(x.id)}">${x.lv ? 'Backup price' : 'Update price'}</button><button class="small" data-a="divfor" data-id="${esc(x.id)}">Add dividend</button></div>`}
  </article>`;
}
function priceForm(x, k) {
  return `<form data-f="price" data-id="${esc(x.id)}" data-k="${k}" class="two" style="margin-top:12px;align-items:end"><div><label for="np-${esc(x.id)}" style="margin-top:0">${k === 'share' ? (x.lv ? 'Backup price, used when live is off' : 'Price per share') : 'Unit price'} (₦)</label><input id="np-${esc(x.id)}" name="px" inputmode="decimal" value="${x.px}" required></div><div class="row"><button class="pri small">Save</button><button type="button" class="small" data-a="price" data-id="">Cancel</button></div></form>`;
}
function shareForm(x) {
  if (x && 'typedPx' in x) x = { ...x, px: x.typedPx };
  const s = x || { sym: '', name: '', broker: '', qty: '', avg: '', px: '', color: PALETTE[shares().length % PALETTE.length] };
  return `<form class="card" data-f="share" data-id="${esc(x ? x.id : '')}" style="grid-column:1/-1"><h2>${x ? 'Edit ' + esc(x.sym) : 'Add a share'}</h2>
    <div class="two"><div><label for="f-sym">Ticker</label><input id="f-sym" name="sym" required value="${esc(s.sym)}" placeholder="e.g. ZENITHBANK" autocapitalize="characters" autocomplete="off"></div><div><label for="f-nm">Company</label><input id="f-nm" name="name" value="${esc(s.name)}" placeholder="e.g. Zenith Bank" autocomplete="off"></div></div>
    <label for="f-br">Stockbroker</label><select id="f-br" name="broker">${provOpts(s.broker, ['broker', 'bank'])}</select>
    <div class="three"><div><label for="f-q">Units</label><input id="f-q" name="qty" inputmode="decimal" required value="${s.qty}"></div><div><label for="f-a">Average paid (₦)</label><input id="f-a" name="avg" inputmode="decimal" required value="${s.avg}"></div><div><label for="f-p">Price now (₦)</label><input id="f-p" name="px" inputmode="decimal" required value="${s.px}"></div></div>
    ${SYNC ? `<label class="check"><input type="checkbox" name="live"${s.live !== false ? ' checked' : ''}>Use the live NGX price when there is one (the price above is the backup)</label>` : ''}
    ${colorPick(s.color)}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="cancel">Cancel</button>${x ? `<button type="button" class="link bad" data-a="del" data-id="${esc(x.id)}">Delete share</button>` : ''}</div>
  </form>`;
}
function divForm() {
  const list = shares();
  return `<form data-f="div" class="card flat" style="margin:12px 0;background:var(--cream)"><h3>Add a dividend</h3>
    <div class="two"><div><label for="d-s">Share</label><select id="d-s" name="share" required>${list.map(s => `<option value="${esc(s.id)}"${s.id === divFor ? ' selected' : ''}>${esc(s.sym)}</option>`).join('')}</select></div><div><label for="d-d">Paid on</label><input id="d-d" type="date" name="date" value="${today()}" required></div></div>
    <div class="two"><div><label for="d-p">Per share (₦)</label><input id="d-p" name="per" inputmode="decimal" placeholder="e.g. 4.00"></div><div><label for="d-t">or total received (₦)</label><input id="d-t" name="amount" inputmode="decimal" placeholder="after tax"></div></div>
    <p class="mute" style="margin-top:6px">Type the amount per share (it's multiplied by your units) or the total that lands in your account.</p>
    <label class="check"><input type="checkbox" name="coming">Not paid yet: it's declared and pays on this date. It goes on the payouts calendar and you tick it when it lands.</label>
    <div class="gap"></div><div class="row start"><button class="pri">Save</button><button type="button" data-a="divfor" data-id="__close">Cancel</button></div></form>`;
}
const colorPick = sel => `<label>Colour</label><div class="pills">${PALETTE.map(c => `<label class="check" style="margin:0;gap:0"><input type="radio" name="color" value="${c}"${c === sel ? ' checked' : ''} style="position:absolute;opacity:0;width:1px;height:1px"><span class="dot" style="width:30px;height:30px;border-width:${c === sel ? 4 : 2}px;background:${c}" title="${c}"></span></label>`).join('')}</div>`;

/* Mutual funds */
const PAY_EVERY = { 1: 'month', 3: '3 months', 6: '6 months', 12: 'year' };
function fundsView() {
  const list = funds().map(fundCalc), a = ASSETS.funds, yr = today().slice(0, 4);
  const mm = list.filter(x => x.mm), ut = list.filter(x => !x.mm), utDs = dists().filter(d => !mm.some(x => x.id === d.fund));
  const value = sum(list, x => x.value), cost = sum(list, x => x.cost), pl = value - cost;
  const ds = dists(), dsYear = sum(ds.filter(d => d.date.startsWith(yr)), d => d.amount);
  const mgrs = [...new Set(list.map(x => x.manager))];
  return `${pageHead('Mutual funds', 'Money market and unit trusts', a.color, `<button class="pri" data-a="edit" data-k="fund" data-id="new">+ Add a fund</button>`)}
  ${edit && edit.k === 'fund' && edit.id === 'new' ? fundForm(null) : ''}
  <section class="hero" style="background:${a.color}">
    <div><span class="lbl" style="color:var(--ink)">Funds value today</span><div class="big num">${N(value)}</div><div class="eur num">≈ ${E(value)}</div></div>
    <div class="stats">${stat('Paid', N(cost), E(cost))}${stat('Gain or loss', NS(pl), cost ? P(pl / cost * 100) : '', pc(pl))}${stat('Payouts ' + yr, N(dsYear), E(dsYear))}</div>
  </section>
  ${list.length ? `<div class="grid2"><section class="card"><h2>Fund mix</h2><p class="mute">Share of the funds' value</p>${chart('ch-fmix', 'donut', { label: 'Value of each fund', center: ['Funds', Nk(value)], items: list.map(x => ({ label: x.name, value: x.value, color: x.color || a.color })), tip: it => E(it.value) }, 'donut')}</section>
  <section class="card"><h2>Paid vs worth today</h2><p class="mute">Back row is what you paid, front row is today's value</p>${chart('ch-fu', 'bars', { label: 'Cost and value of each fund', labels: list.map(x => x.name.replace(/ Fund$/, '')), series: [{ name: 'Paid', color: '#E8E2D4', values: list.map(x => x.cost) }, { name: 'Worth today', color: a.color, colors: list.map(x => x.color || a.color), values: list.map(x => x.value) }], tip: i => [`${P(list[i].plp)} · ${NS(list[i].pl)}`, E(list[i].value)] })}</section></div>` : ''}
  ${mgrs.length ? `<section class="sec"><h2>By fund company</h2><div class="grid3">${mgrs.map(m => { const l = list.filter(x => x.manager === m), v = sum(l, x => x.value); return `<div class="card flat"><div class="row start">${provLogo(m, 'lg')}<div style="min-width:0"><h3 class="ellip">${esc(prov(m).name)}</h3><p class="mute">${l.length} fund${l.length === 1 ? '' : 's'}</p></div></div><div class="kv"><div><small>Value</small><b class="num">${N(v)}</b><small>${E(v)}</small></div><div><small>Payouts ${yr}</small><b class="num">${N(sum(ds.filter(d => l.some(x => x.id === d.fund) && d.date.startsWith(yr)), d => d.amount))}</b></div></div></div>`; }).join('')}</div></section>` : ''}
  ${list.length ? '' : '<div class="card flat"><p class="empty">No funds yet. Tap + Add a fund.</p></div>'}
  ${mm.length ? `<section class="sec"><h2>Money market funds</h2><p class="mute">A naira balance you can top up or redeem any time</p><div class="grid2 mmgrid">${mm.map(x => edit && edit.k === 'fund' && edit.id === x.id ? fundForm(x) : mmCard(x)).join('')}</div></section>` : ''}
  ${ut.length ? `<section class="sec"><h2>Unit trusts</h2><p class="mute">Funds held as units with a price</p><div class="grid3">${ut.map(x => edit && edit.k === 'fund' && edit.id === x.id ? fundForm(x) : fundCard(x, ds)).join('')}</div></section>` : ''}
  ${ut.length || utDs.length ? `<section class="card"><div class="sechead"><div><h2>Unit trust payouts</h2><p class="mute">Interest or dividends paid out by your unit trusts (not reinvested). Set a fund's regular payouts under Edit and they show on the payouts calendar.</p></div>${ut.length ? `<button data-a="distfor" data-id="">+ Log a payout</button>` : ''}</div>
    ${divFor !== null && page === 'funds' ? distForm() : ''}
    <div class="list">${utDs.slice(0, 30).map(d => { const f = get(d.fund) || { name: '?' }; return `<div class="item row"><div style="min-width:0"><b class="ellip" style="display:block">${esc(f.name)}</b><span class="mute">${fd(d.date)}</span></div><div class="row"><span class="num"><b>${N(d.amount)}</b> <span class="mute">${E(d.amount)}</span></span><button class="link bad" data-a="del" data-id="${esc(d.id)}" aria-label="Delete this payout">✕</button></div></div>`; }).join('') || '<p class="empty">No payouts logged yet.</p>'}</div>
  </section>` : ''}`;
}
// Income paid on 1 Oct belongs to Q3, so look two weeks back for the quarter.
const quarterOf = iso => { const [y, m] = addDays(iso, -15).split('-').map(Number); return `Q${Math.ceil(m / 3)}-${y}`; };
function mmRow(x, h) {
  const name = h.t === 'open' ? 'Opening balance' : h.t === 'in' ? h.note || 'Top up' : h.t === 'out' ? h.note || 'Redemption' : (x.payEvery === 3 ? quarterOf(h.date) + ' income distribution' : 'Income distribution');
  const sub = h.t === 'open' ? 'carried over from your units' : h.t === 'dist' ? (h.re ? 'added to the balance' : 'paid to your bank') : h.t === 'out' && h.all ? 'emptied the fund' : '';
  return `<div class="item row"><div style="min-width:0"><b style="display:block">${esc(name)}</b><span class="mute">${fd(h.date)}${sub ? ' · ' + sub : ''}${h.inOpen ? ' · already in the opening balance' : ''}</span></div><div class="row" style="flex:none"><b class="num ${h.t === 'out' ? 'bad' : h.t === 'dist' ? 'good' : ''}">${h.t === 'out' ? '−' : h.t === 'open' ? '' : '+'}${N2(h.amount)}</b>${h.t === 'open' ? `<button class="link bad" data-a="delopen" data-id="${esc(x.id)}" aria-label="Remove the opening balance">✕</button>` : `<button class="link" data-a="tx" data-t="${h.t}" data-id="${esc(x.id)}" data-tx="${esc(h.id)}" aria-label="Edit ${esc(name)}, ${fd(h.date)}">Edit</button>`}</div></div>`;
}
function mmCard(x) {
  const nx = fundPlan(x, addDays(today(), -120), addDays(today(), 800)).find(o => !o.got), col = esc(x.color || ASSETS.funds.color), all = histAll[x.id], id = esc(x.id);
  const act = (t, label, cls = '') => `<button class="small ${cls}" data-a="tx" data-t="${t}" data-id="${id}">${label}</button>`;
  const how = [x.valDate ? `Last value you typed: ${N2(x.val)} on ${fd(x.valDate)}.` : '', x.grown >= .01 ? `Includes about ${N2(x.grown)} earned since the last entry, at ${x.real ? `the ${x.real.toFixed(1)}% a year your last distribution really paid` : `the estimated ${x.rate}% a year`}.` : ''].filter(Boolean).join(' ');
  return `<article class="card" style="border-top:10px solid ${col}">
    <div class="row"><div style="min-width:0"><h3>${esc(x.name)}</h3><p class="mute">Money market</p></div><button class="link" data-a="edit" data-k="fund" data-id="${id}">Edit</button></div>
    <div class="row start wrap" style="margin-top:8px">${provChip(x.manager)}${x.yld ? `<span class="pill yld num">Estimated yield ${x.yld}%</span>` : ''}</div>
    <div style="margin-top:14px"><span class="lbl">Current value</span><div class="mmval num">${N2(x.value)}</div><div class="mute num">≈ ${E(x.value)}</div></div>
    ${how ? `<p class="mute num" style="margin-top:6px">${how}</p>` : ''}
    <div class="kv"><div><small>You put in</small><b class="num">${N(x.cost)}</b></div><div><small>Growth</small><b class="num ${pc(x.pl)}">${NS(x.pl)}</b><small class="num">${x.cost ? P(x.plp) : ''}</small></div><div><small>Distributions</small><b class="num">${N(sum(x.hist.filter(h => h.t === 'dist'), h => h.amount))}</b></div></div>
    <div class="row start wrap" style="margin-top:12px">${act('in', 'Top up', 'pri')}${act('out', 'Redeem')}${act('dist', 'Add distribution')}${act('val', 'Update value')}</div>
    ${tx && tx.fund === x.id ? txForm(x) : ''}
    ${nx ? `<div class="alert soonbar"><span class="dot" style="background:${col}"></span><div>Distributes every ${PAY_EVERY[x.payEvery] || x.payEvery + ' months'}. Next: <b>${fd(nx.date)}</b>${x.nextAmt ? ', about <b class="num">' + N(x.nextAmt) + '</b>' : ''}</div></div>` : ''}
    <h3 style="margin-top:18px">Transaction history</h3>
    ${x.open ? '<p class="mute" style="margin-top:4px">To use your real history instead, add your past top ups and distributions with their dates, then remove the opening balance.</p>' : ''}
    <div class="list">${(all ? x.hist : x.hist.slice(0, 6)).map(h => mmRow(x, h)).join('') || '<p class="empty">Nothing yet. Tap Top up to add your first deposit.</p>'}</div>
    ${x.hist.length > 6 ? `<button class="link" data-a="histall" data-id="${id}">${all ? 'Show fewer' : `Show all ${x.hist.length}`}</button>` : ''}
  </article>`;
}
const TX = { in: ['Top up', 'Amount added (₦)', 'Date'], out: ['Redeem', 'Amount taken out (₦)', 'Date'], dist: ['Income distribution', 'Amount distributed (₦)', 'Paid on'], val: ['Update the current value', "Current value in the fund's app (₦)", 'As of'] };
function txForm(x) {
  const [title, amtLabel, dateLabel] = TX[tx.t], o = tx.id ? get(tx.id) || {} : {}, re = tx.id ? !!o.re : reinvests(x);
  const amt = tx.id ? o.amount : tx.t === 'dist' && tx.plan && x.nextAmt ? x.nextAmt.toFixed(2) : '', date = o.date || (tx.date && tx.date <= today() ? tx.date : today());
  return `<form data-f="tx" class="card flat" style="margin-top:12px;background:var(--cream)"><h3>${tx.id ? 'Edit: ' : ''}${title}</h3>
    <div class="two"><div><label for="x-a">${amtLabel}</label><input id="x-a" name="amount" inputmode="decimal" required value="${amt}"></div><div><label for="x-d">${dateLabel}</label><input id="x-d" type="date" name="date" value="${date}" max="${today()}" required></div></div>
    ${tx.plan ? '<p class="mute" style="margin-top:6px">The amount is an estimate. Change it to what the fund really paid.</p>' : ''}
    ${tx.t === 'dist' ? `<label for="x-r">Where did it go?</label><select id="x-r" name="re"><option value="1"${re ? ' selected' : ''}>Added to the fund balance</option><option value=""${re ? '' : ' selected'}>Paid to my bank</option></select>` : ''}
    ${tx.t === 'in' || tx.t === 'out' ? `<label for="x-n">Note</label><input id="x-n" name="note" maxlength="60" value="${esc(o.note || '')}" placeholder="optional" autocomplete="off">` : ''}
    ${tx.t === 'out' ? `<label class="check"><input type="checkbox" name="all"${o.all ? ' checked' : ''}>I took everything out</label>` : ''}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="tx" data-t="">Cancel</button>${tx.id ? `<button type="button" class="link bad" data-a="del" data-id="${esc(tx.id)}">Delete</button>` : ''}</div></form>`;
}
function fundCard(x, ds) {
  const paid = sum(ds.filter(d => d.fund === x.id), d => d.amount);
  return `<article class="card" style="border-top:10px solid ${esc(x.color || ASSETS.funds.color)}">
    <div class="row"><div style="min-width:0"><h3>${esc(x.name)}</h3><p class="mute">${esc(x.type || 'Fund')}</p></div><button class="link" data-a="edit" data-k="fund" data-id="${esc(x.id)}">Edit</button></div>
    <div style="margin-top:8px">${provChip(x.manager)}</div>
    <div class="kv"><div><small>Units</small><b class="num">${x.qty.toLocaleString('en-GB')}</b></div><div><small>Unit price</small><b class="num">${N2(x.px)}</b><small>${x.pxDate ? fds(x.pxDate) : ''}</small></div><div><small>Value</small><b class="num">${N(x.value)}</b><small>${E(x.value)}</small></div><div><small>Gain</small><b class="num ${pc(x.pl)}">${P(x.plp)}</b><small class="num">${NS(x.pl)}</small></div>${paid ? `<div><small>Payouts</small><b class="num">${N(paid)}</b></div>` : ''}</div>
    ${(() => { const nx = fundPlan(x, addDays(today(), -120), addDays(today(), 800)).find(o => !o.got); return nx ? `<div class="alert soonbar"><span class="dot" style="background:${esc(x.color || ASSETS.funds.color)}"></span><div>Pays every ${PAY_EVERY[x.payEvery] || x.payEvery + ' months'}. Next: <b>${fd(nx.date)}</b>${nx.amt ? ', about <b class="num">' + N(nx.amt) + '</b>' : ''}</div></div>` : ''; })()}
    ${priceFor === x.id ? priceForm(x, 'fund') : `<div class="row start wrap" style="margin-top:12px"><button class="small" data-a="price" data-id="${esc(x.id)}">Update price</button><button class="small" data-a="distfor" data-id="${esc(x.id)}">Log payout</button></div>`}
  </article>`;
}
function fundForm(x) {
  const nq = addMonths(today().slice(0, 4) + '-01-01', Math.ceil((+today().slice(5, 7)) / 3) * 3);
  const s = x || { name: '', manager: '', type: 'Money market', qty: '', avg: '', px: '', payEvery: 3, payNext: nq, color: PALETTE[(funds().length + 2) % PALETTE.length] };
  const m = isMM(s), only = on => on ? '' : ' hidden disabled';
  return `<form class="card" data-f="fund" data-id="${esc(x ? x.id : '')}" style="grid-column:1/-1"><h2>${x ? 'Edit fund' : 'Add a fund'}</h2>
    <label for="g-n">Fund name</label><input id="g-n" name="name" required value="${esc(s.name)}" placeholder="e.g. ARM Money Market Fund" autocomplete="off">
    <div class="two"><div><label for="g-m">Fund company</label><select id="g-m" name="manager">${provOpts(s.manager, ['fund', 'bank'])}</select></div><div><label for="g-t">Type</label><select id="g-t" name="type">${['Money market', 'Fixed income', 'Equity', 'Balanced', 'Dollar fund', 'Other'].map(t => `<option${t === s.type ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <fieldset data-only="mm"${only(m)}>
      ${x ? '' : `<div class="two"><div><label for="g-i">First deposit (₦)</label><input id="g-i" name="first" inputmode="decimal" required placeholder="e.g. 20,000"></div><div><label for="g-id">Deposited on</label><input id="g-id" type="date" name="firstDate" value="${today()}" max="${today()}" required></div></div>`}
      <div class="two"><div><label for="g-y">Estimated yield (% a year)</label><input id="g-y" name="yld" inputmode="decimal" value="${s.yld || ''}" placeholder="e.g. 21.09"></div><div><label for="g-r">Distributions are</label><select id="g-r" name="reinv"><option value="1"${reinvests(x || {}) ? ' selected' : ''}>Added to the balance</option><option value=""${reinvests(x || {}) ? '' : ' selected'}>Paid to my bank</option></select></div></div>
      <p class="mute" style="margin-top:6px">No units needed: ${x ? 'use Top up, Redeem and Update value on the fund itself.' : 'add later top ups and past distributions on the fund after you save.'}</p>
    </fieldset>
    <fieldset data-only="units"${only(!m)}><div class="three"><div><label for="g-q">Units</label><input id="g-q" name="qty" inputmode="decimal" required value="${s.qty}"></div><div><label for="g-a">Average paid per unit (₦)</label><input id="g-a" name="avg" inputmode="decimal" required value="${s.avg}"></div><div><label for="g-p">Unit price now (₦)</label><input id="g-p" name="px" inputmode="decimal" required value="${s.px}"></div></div></fieldset>
    <h3 style="margin-top:16px">Regular payouts</h3><p class="mute">Each payout or income distribution shows on the payouts calendar on its date. Tick it when it lands.</p>
    <div class="three"><div><label for="g-e">Pays out</label><select id="g-e" name="payEvery"><option value="0">Doesn't pay out</option>${Object.entries(PAY_EVERY).map(([k, n]) => `<option value="${k}"${+k === +(s.payEvery || 0) ? ' selected' : ''}>Every ${n}</option>`).join('')}</select></div><div><label for="g-nx">Next payout date</label><input id="g-nx" type="date" name="payNext" value="${esc(s.payNext || '')}"></div><div><label for="g-pa">About how much (₦)</label><input id="g-pa" name="payAmt" inputmode="decimal" value="${s.payAmt || ''}" placeholder="optional"></div></div>
    ${colorPick(s.color)}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="cancel">Cancel</button>${x ? `<button type="button" class="link bad" data-a="del" data-id="${esc(x.id)}">Delete fund</button>` : ''}</div>
  </form>`;
}
function distForm() {
  return `<form data-f="dist" class="card flat" style="margin:12px 0;background:var(--cream)"><h3>Log a payout</h3>
    <div class="two"><div><label for="p-f">Fund</label><select id="p-f" name="fund" required>${funds().filter(f => !isMM(f)).map(f => `<option value="${esc(f.id)}"${f.id === divFor ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div><div><label for="p-d">Paid on</label><input id="p-d" type="date" name="date" value="${today()}" required></div></div>
    <label for="p-a">Amount received (₦)</label><input id="p-a" name="amount" inputmode="decimal" required>
    <div class="gap"></div><div class="row start"><button class="pri">Save</button><button type="button" data-a="divfor" data-id="__close">Cancel</button></div></form>`;
}

/* FGN savings bonds */
function bondsView() {
  const list = bonds().map(bondCalc), a = ASSETS.bonds, live_ = list.filter(x => !x.matured);
  const value = sum(live_, x => x.face), paid = sum(list, x => x.paid), rem = sum(live_, x => x.rem);
  const start = ymOf(today()), months = monthsFrom(start, 12);
  return `${pageHead('Savings bonds', 'FGN savings bonds', a.color, `<button class="pri" data-a="edit" data-k="bond" data-id="new">+ Add a bond</button>`)}
  ${edit && edit.k === 'bond' && edit.id === 'new' ? bondForm(null) : ''}
  <section class="hero" style="background:${a.color};color:#fff">
    <div><span class="lbl" style="color:#fff">Invested in bonds</span><div class="big num">${N(value)}</div><div class="eur num">≈ ${E(value)}</div></div>
    <div class="stats" style="color:var(--ink)">${stat('Coupons received', N(paid), E(paid))}${stat('Coupons to come', N(rem), E(rem))}${stat('Next coupon', live_.length && live_.some(x => x.next) ? fds(live_.filter(x => x.next).map(x => x.next.date).sort()[0]) : '–', '')}</div>
  </section>
  ${live_.length ? `<section class="card"><h2>Coupons in the next 12 months</h2><p class="mute">Each bond pays every 3 months from its issue date</p>${chart('ch-cpn', 'bars', { label: 'Coupon payments per month', labels: months.map(monthLabel), series: live_.map(b => ({ name: b.name, color: b.color || a.color, values: months.map(m => sum(b.cs.filter(c => ymOf(c.date) === m && c.date >= today()), c => c.amt)) })), hideZero: true }, 'tall')}</section>` : ''}
  <section class="sec">${list.map(b => edit && edit.k === 'bond' && edit.id === b.id ? bondForm(b) : bondCard(b)).join('') || '<div class="card flat"><p class="empty">No bonds yet. Tap + Add a bond.</p></div>'}</section>`;
}
function bondCard(b) {
  const c = b.color || ASSETS.bonds.color, n = b.cs.length;
  return `<article class="card" style="--c:${esc(c)}">
    <div class="row"><div class="row start" style="min-width:0">${provLogo(b.provider, 'lg')}<div style="min-width:0"><h3>${esc(b.name)}</h3><p class="mute num">${b.rate}% a year · ${b.years} years · ${fd(b.issue)} to ${fd(b.end)}</p></div></div><div class="row">${b.matured ? '<span class="pill done">Matured</span>' : ''}<button class="link" data-a="edit" data-k="bond" data-id="${esc(b.id)}">Edit</button></div></div>
    <div class="kv"><div><small>Invested</small><b class="num">${N(b.face)}</b><small>${E(b.face)}</small></div><div><small>Each coupon</small><b class="num">${N(b.each)}</b><small>${E(b.each)}</small></div><div><small>Total interest</small><b class="num">${N(b.total)}</b><small>${n} coupons</small></div><div style="background:${ASSETS.bonds.soft}"><small>Received</small><b class="num">${N(b.paid)}</b><small>${b.cs.filter(x => x.got).length} of ${n}</small></div><div><small>To come</small><b class="num">${N(b.rem)}</b><small>${E(b.rem)}</small></div></div>
    <div class="bar" style="--c:${esc(c)}"><i style="width:${Math.round(b.paid / (b.total || 1) * 100)}%"></i></div>
    <p class="lbl" style="margin-top:14px">Coupons · tap to tick when it lands</p>
    <div class="coupons">${b.cs.map(x => `<button class="coupon ${x.state}" ${x.got ? `style="background:${esc(c)};color:${lum(c) < .55 ? '#fff' : '#13161F'}"` : ''} data-a="coupon" data-id="${esc(b.id)}" data-i="${x.i}" aria-pressed="${x.got}" aria-label="Coupon ${x.i}, ${fd(x.date)}, ${N(x.amt)}${x.got ? ', received' : x.past ? ', due' : ''}"><b>${x.got ? '✓ ' : ''}${fds(x.date)}</b>${x.date.slice(0, 4)}${x.last ? ' · + capital' : ''}</button>`).join('')}</div>
  </article>`;
}
function bondForm(x) {
  const s = x || { name: '', provider: '', face: '', rate: '', years: 2, issue: today(), color: PALETTE[(bonds().length + 3) % PALETTE.length] };
  return `<form class="card" data-f="bond" data-id="${esc(x ? x.id : '')}"><h2>${x ? 'Edit bond' : 'Add a savings bond'}</h2>
    <label for="b-n">Name</label><input id="b-n" name="name" required value="${esc(s.name)}" placeholder="e.g. FGN Savings Bond Mar 2028" autocomplete="off">
    <div class="two"><div><label for="b-p">Bought through</label><select id="b-p" name="provider">${provOpts(s.provider)}</select></div><div><label for="b-f">Amount invested (₦)</label><input id="b-f" name="face" inputmode="decimal" required value="${s.face}"></div></div>
    <div class="three"><div><label for="b-r">Coupon rate (% a year)</label><input id="b-r" name="rate" inputmode="decimal" required value="${s.rate}"></div><div><label for="b-y">Term</label><select id="b-y" name="years">${[2, 3].map(y => `<option value="${y}"${+s.years === y ? ' selected' : ''}>${y} years</option>`).join('')}</select></div><div><label for="b-i">Settlement date</label><input id="b-i" type="date" name="issue" required value="${esc(s.issue)}"></div></div>
    <p class="mute" style="margin-top:6px">Coupons are worked out every 3 months from the settlement date: amount × rate ÷ 4.</p>
    ${x ? '' : '<label class="check"><input type="checkbox" name="pastgot" checked>Mark coupons before today as received</label>'}
    ${colorPick(s.color)}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="cancel">Cancel</button>${x ? `<button type="button" class="link bad" data-a="del" data-id="${esc(x.id)}">Delete bond</button>` : ''}</div>
  </form>`;
}

/* Treasury bills and commercial papers (both bought at a discount) */
function discView(k) {
  const a = ASSETS[k], isCP = k === 'cps', all = (isCP ? cps() : bills()).map(discCalc);
  const on = all.filter(x => !x.matured), done = all.filter(x => x.matured).sort((p, q) => q.mat.localeCompare(p.mat));
  const value = sum(on, x => x.value), face = sum(on, x => x.face), earned = sum(on, x => x.earned), yr = today().slice(0, 4);
  const doneYear = sum(done.filter(x => x.mat.startsWith(yr)), x => x.disc);
  const months = monthsFrom(ymOf(today()), 12);
  const one = isCP ? 'commercial paper' : 'treasury bill';
  return `${pageHead(a.name, isCP ? 'Company notes' : 'FGN treasury bills', a.color, `<button class="pri" data-a="edit" data-k="${k}" data-id="new">+ Add a ${isCP ? 'CP' : 'T-bill'}</button>`)}
  ${edit && edit.k === k && edit.id === 'new' ? discForm(k, null) : ''}
  <section class="hero" style="background:${a.color}">
    <div><span class="lbl" style="color:var(--ink)">Worth today</span><div class="big num">${N(value)}</div><div class="eur num">≈ ${E(value)}</div></div>
    <div class="stats">${stat('Paid back at maturity', N(face), E(face))}${stat('Interest built up', N(earned), E(earned))}${stat('Interest paid ' + yr, N(doneYear), E(doneYear))}</div>
  </section>
  ${on.length ? `<section class="card"><h2>Maturity ladder</h2><p class="mute">Money coming back each month over the next year</p>${chart('ch-' + k, 'bars', { label: 'Amount maturing per month', labels: months.map(monthLabel), series: on.map(x => ({ name: x.name, color: x.color || a.color, values: months.map(m => ymOf(x.mat) === m ? x.face : 0) })), hideZero: true }, 'tall')}</section>` : ''}
  <section class="sec"><h2>Running</h2><div class="grid3">${on.map(x => edit && edit.k === k && edit.id === x.id ? discForm(k, x) : discCard(k, x)).join('') || `<div class="card flat"><p class="empty">No ${one}s running. Tap + Add.</p></div>`}</div></section>
  ${done.length ? `<section class="sec"><h2>Matured</h2><div class="grid3">${done.map(x => edit && edit.k === k && edit.id === x.id ? discForm(k, x) : discCard(k, x)).join('')}</div></section>` : ''}`;
}
function discCard(k, x) {
  const c = x.color || ASSETS[k].color, isCP = k === 'cps';
  return `<article class="card" style="border-top:10px solid ${esc(c)}">
    <div class="row"><div class="row start" style="min-width:0">${provLogo(isCP ? x.issuer : x.provider, 'lg')}<div style="min-width:0"><h3>${esc(x.name)}</h3><p class="mute num">${x.rate}% discount · ${x.days} days${isCP && x.provider ? ' · via ' + esc(prov(x.provider).name) : ''}</p></div></div><button class="link" data-a="edit" data-k="${k}" data-id="${esc(x.id)}">Edit</button></div>
    <div class="kv"><div><small>Paid</small><b class="num">${N(x.cost)}</b><small>${fds(x.issue)}</small></div><div><small>Back at maturity</small><b class="num">${N(x.face)}</b><small>${fd(x.mat)}</small></div><div style="background:${ASSETS[k].soft}"><small>Interest</small><b class="num">${N(x.disc)}</b><small>${x.yld.toFixed(1)}% true yield</small></div><div><small>${x.matured ? 'Status' : 'Days left'}</small><b class="num">${x.matured ? 'Paid out' : x.left}</b><small>${x.matured ? E(x.disc) + ' earned' : E(x.value) + ' now'}</small></div></div>
    <div class="bar" style="--c:${esc(c)}"><i style="width:${Math.round(x.prog * 100)}%"></i></div>
    ${x.matured ? `<div class="row start wrap" style="margin-top:12px">${x.got ? '<span class="pill done">✓ Money received</span>' : `<button class="small pri" data-a="recv" data-k="${k}" data-id="${esc(x.id)}">Mark received</button>`}<button class="small" data-a="roll" data-k="${k}" data-id="${esc(x.id)}">Roll over</button><button class="small link bad" data-a="del" data-id="${esc(x.id)}">Remove</button></div>` : ''}
  </article>`;
}
function discForm(k, x) {
  const isCP = k === 'cps', n = (isCP ? cps() : bills()).length;
  const s = x || { name: '', provider: '', issuer: '', face: '', rate: '', days: isCP ? 270 : 364, issue: today(), color: PALETTE[(n + (isCP ? 4 : 1)) % PALETTE.length] };
  return `<form class="card" data-f="disc" data-k="${k}" data-id="${esc(x && !x._roll ? x.id : '')}" style="grid-column:1/-1"><h2>${x && !x._roll ? 'Edit' : x ? 'Roll over' : 'Add'} ${isCP ? 'commercial paper' : 'treasury bill'}</h2>
    <label for="t-n">Name</label><input id="t-n" name="name" required value="${esc(s.name)}" placeholder="${isCP ? 'e.g. Dangote Cement CP Series 12' : 'e.g. 364-day T-bill'}" autocomplete="off">
    <div class="two">${isCP ? `<div><label for="t-is">Issuer</label><select id="t-is" name="issuer">${provOpts(s.issuer, ['issuer'])}</select></div>` : ''}<div><label for="t-p">Bought through</label><select id="t-p" name="provider">${provOpts(s.provider)}</select></div>${isCP ? '' : '<div></div>'}</div>
    <div class="two"><div><label for="t-f">Face value, paid back at maturity (₦)</label><input id="t-f" name="face" inputmode="decimal" required value="${s.face}"></div><div><label for="t-r">Discount rate (%)</label><input id="t-r" name="rate" inputmode="decimal" required value="${s.rate}"></div></div>
    <label>Tenor</label><div class="pills">${(isCP ? [90, 180, 270] : [91, 182, 364]).map(d => `<button type="button" data-a="tenor" data-id="${d}" class="${+s.days === d ? 'on' : ''}">${d} days</button>`).join('')}<input name="days" aria-label="Days, your own number" inputmode="numeric" style="width:96px" value="${s.days}"></div>
    <label for="t-i">Settlement date</label><input id="t-i" type="date" name="issue" required value="${esc(s.issue)}">
    <p class="mute" style="margin-top:6px">You pay face value minus face × rate × days ÷ 365, and get the face value back at maturity.</p>
    ${colorPick(s.color)}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="cancel">Cancel</button>${x && !x._roll ? `<button type="button" class="link bad" data-a="del" data-id="${esc(x.id)}">Delete</button>` : ''}</div>
  </form>`;
}

/* Settings */
function settingsView() {
  const s = S(), list = provs();
  return `${pageHead('Settings', 'Naira', '#13161F')}
  <div class="grid2">
  <form class="card" data-f="rate"><h2>Euro exchange rate</h2><p class="mute">Used for every euro figure in the app.</p>
    <label for="r-r">Naira per €1</label><input id="r-r" name="rate" inputmode="decimal" value="${s.rate}" required>
    <p class="mute" style="margin-top:6px">${s.rateDate ? 'Last set ' + fd(s.rateDate) + (s.rateSrc ? ' from ' + esc(s.rateSrc) : '') : 'Not checked yet.'}</p>
    <label class="check"><input type="checkbox" name="rateAuto"${s.rateAuto ? ' checked' : ''}>Update it once a day when online</label>
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="fetchrate">Get today's rate</button></div>
    <p class="foot" style="margin-top:8px">Daily reference rate from <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">ExchangeRate-API</a>. Your bank's rate will differ a little.</p>
  </form>
  <section class="card"><h2>Account and sync</h2>${SYNC ? `<p class="mute" style="margin-top:4px">Status: ${{ idle: 'synced', syncing: 'syncing…', offline: 'offline, will sync later', error: 'sync problem, will retry' }[syncState]}</p>` : ''}
    ${SYNC ? `<p style="margin-top:6px">Signed in as <b>${esc(user?.email || '')}</b>, the same login as Pots. Changes sync to your other devices.</p><div class="gap"></div><button data-a="signout">Sign out</button>` : '<p class="mute">Sync is not set up, so data stays on this device.</p>'}
    <h3 style="margin-top:18px">Backup</h3><p class="mute">Download everything as a file, or restore one.</p>
    <div class="row start wrap" style="margin-top:8px"><button data-a="backup">Download backup</button><label class="filebtn" style="border:2px solid var(--ink);border-radius:999px;min-height:44px;padding:0 16px;font-weight:700;margin:0">Restore<input type="file" accept="application/json,.json" id="restore"></label></div>
    <h3 style="margin-top:18px">Sample portfolio</h3>
    <div class="row start wrap" style="margin-top:8px"><button data-a="sample">Load sample</button><button class="link bad" data-a="unsample">Remove sample data</button></div>
  </section>
  </div>
  <section class="sec"><div class="sechead"><div><h2>Providers</h2><p class="mute">Stockbrokers, fund managers, issuers and banks. Add a logo by uploading a picture or typing their website.</p></div><button class="pri" data-a="edit" data-k="prov" data-id="new">+ Add provider</button></div>
    ${edit && edit.k === 'prov' && edit.id === 'new' ? provForm(null) : ''}
    <div class="grid3">${list.map(p => edit && edit.k === 'prov' && edit.id === p.id ? provForm(p) : `<div class="card flat"><div class="row"><div class="row start" style="min-width:0">${logo(p.name, provPic(p), p.color, 'lg')}<div style="min-width:0"><h3 class="ellip">${esc(p.name)}</h3><p class="mute">${esc(PROV_TYPES[p.type] || '')}</p></div></div><button class="link" data-a="edit" data-k="prov" data-id="${esc(p.id)}">Edit</button></div></div>`).join('') || '<div class="card flat"><p class="empty">No providers yet.</p></div>'}</div>
  </section>
  <section class="card flat"><h2>Prices</h2><p style="margin-top:6px">${SYNC ? `Share prices come live from <a href="https://ngnmarket.com" target="_blank" rel="noopener">NGN Market</a>: a server job checks every 20 minutes while the NGX is open, and its key stays on the server. A share uses the price you typed when there's no live price, or when you switch live off for it (Edit). ${LIVE.status && LIVE.status.ran_at ? 'Last check ' + esc(timeOf(LIVE.status.ran_at)) + (LIVE.status.ok ? ', ' + LIVE.status.count + ' NGX prices.' : ': ' + esc(LIVE.status.note || 'failed') + '.') : ''}` : 'Share prices are typed in by you, because sync is off on this device.'} Unit trust prices are typed in by you; the SEC only publishes them weekly. Money market funds have a balance instead: type the value from the fund's app now and then, and Naira estimates the days in between.</p>${SYNC ? '<div class="gap"></div><button class="small" data-a="livenow">Check prices now</button>' : ''}</section>`;
}
let provDraftLogo = null;
function provForm(p) {
  const s = p || { name: '', type: 'broker', site: '', color: PALETTE[provs().length % PALETTE.length] };
  const pic = provDraftLogo ?? s.logo ?? '';
  return `<form class="card" data-f="prov" data-id="${esc(p ? p.id : '')}" style="grid-column:1/-1"><h2>${p ? 'Edit ' + esc(p.name) : 'Add a provider'}</h2>
    <div class="two"><div><label for="v-n">Name</label><input id="v-n" name="name" required value="${esc(s.name)}" placeholder="e.g. Meristem Securities" autocomplete="off"></div><div><label for="v-t">Type</label><select id="v-t" name="type">${Object.entries(PROV_TYPES).map(([k, n]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <label>Logo</label><div class="row start wrap">${logo(s.name || '?', pic || (s.site ? siteIcon(s.site) : ''), s.color, 'lg')}<label class="filebtn link" style="text-decoration:underline;font-weight:600;margin:0">Upload picture<input type="file" accept="image/*" id="provlogo"></label>${pic ? '<button type="button" class="link bad" data-a="provlogodel">Remove picture</button>' : ''}</div>
    <label for="v-s">or their website</label><input id="v-s" name="site" value="${esc(s.site || '')}" placeholder="e.g. meristemng.com" autocomplete="off">
    <input type="hidden" name="logo" value="${esc(pic)}">
    ${colorPick(s.color)}
    <div class="gap"></div><div class="row start wrap"><button class="pri">Save</button><button type="button" data-a="cancel">Cancel</button>${p ? `<button type="button" class="link bad" data-a="del" data-id="${esc(p.id)}">Delete provider</button>` : ''}</div>
  </form>`;
}

/* ---------- sample portfolio (from the mock-up) ---------- */
function loadSample() {
  const P = (key, name, type, color) => { put(KINDS.prov, 'ng-p-' + key, { name, type, color, sample: true }); return 'ng-p-' + key; };
  const ms = P('ms', 'Meristem Securities', 'broker', '#FF7EB6'), si = P('si', 'Stanbic IBTC Stockbrokers', 'broker', '#36C5F0'), cs = P('cs', 'CardinalStone', 'broker', '#FF9F1C');
  const arm = P('arm', 'ARM Investment Managers', 'fund', '#C6F432'), sa = P('sa', 'Stanbic IBTC Asset Management', 'fund', '#36C5F0'), uc = P('uc', 'United Capital Asset Management', 'fund', '#FF7EB6');
  const dmo = P('dmo', 'Debt Management Office', 'issuer', '#3D7BFF'), cbn = P('cbn', 'Central Bank of Nigeria', 'issuer', '#00B3A4');
  const dc = P('dc', 'Dangote Cement', 'issuer', '#FF6B35'), mtn = P('mtn', 'MTN Nigeria', 'issuer', '#FFD60A'), fm = P('fm', 'Flour Mills of Nigeria', 'issuer', '#7ED957');
  const pd = isoOf(new Date(Date.now() - 2 * 864e5));
  const sh = [['ZENITHBANK', 'Zenith Bank', ms, 4000, 36.2, 48.5, '#FF5A36'], ['GTCO', 'Guaranty Trust Holding', si, 2500, 44.8, 58.9, '#FFC23D'], ['MTNN', 'MTN Nigeria', si, 300, 248, 229.5, '#FFE14D'], ['DANGCEM', 'Dangote Cement', cs, 150, 405, 462, '#9BD94A'], ['UBA', 'United Bank for Africa', cs, 5000, 21.7, 26.4, '#36C5F0'], ['NESTLE', 'Nestlé Nigeria', ms, 25, 1180, 1045, '#FF7EB6'], ['SEPLAT', 'Seplat Energy', ms, 40, 3650, 4980, '#00B3A4']];
  for (const [sym, name, broker, qty, avg, px, color] of sh) put(KINDS.share, 'ng-s-' + sym, { sym, name, broker, qty, avg, px, pxDate: pd, color, sample: true });
  const dv = [['2026-03-18', 'SEPLAT', 70], ['2026-04-22', 'UBA', 2], ['2026-04-28', 'GTCO', 2.8], ['2026-05-14', 'ZENITHBANK', 4], ['2026-05-29', 'DANGCEM', 30], ['2026-06-19', 'SEPLAT', 70], ['2026-09-11', 'UBA', 1], ['2026-09-17', 'SEPLAT', 70], ['2026-10-09', 'GTCO', 1], ['2026-10-15', 'ZENITHBANK', 1], ['2026-12-12', 'SEPLAT', 70]];
  put(KINDS.div, 'ng-d-samplenext', { share: 'ng-s-ZENITHBANK', date: addDays(today(), 12), per: 0.3, amount: 0.3 * 4000, got: false, sample: true });
  dv.forEach(([date, sym, per], i) => { const s = sh.find(x => x[0] === sym); put(KINDS.div, 'ng-d-sample' + i, { share: 'ng-s-' + sym, date, per, amount: per * s[3], sample: true }); });
  const fu = [['ARM Money Market Fund', arm, 'Money market', 0, 0, 0, '#C6F432'], ['ARM Fixed Income Fund', arm, 'Fixed income', 1200, 128.4, 141.1, '#7ED957'], ['Stanbic IBTC Money Market Fund', sa, 'Money market', 0, 0, 0, '#36C5F0'], ['Stanbic IBTC Nigerian Equity Fund', sa, 'Equity', 900, 182, 236.5, '#3D7BFF'], ['United Capital Balanced Fund', uc, 'Balanced', 2000, 64.2, 71.9, '#FF7EB6']];
  const plans = { 0: [3, '2027-01-01', 0], 1: [3, '2026-12-28', 3100], 2: [1, '2026-12-28', 0], 4: [6, '2026-12-28', 2400] };
  fu.forEach(([name, manager, type, qty, avg, px, color], i) => { const pl = plans[i] || [0, '', 0]; put(KINDS.fund, 'ng-f-sample' + i, { name, manager, type, qty, avg, px, pxDate: pd, color, payEvery: pl[0], payNext: pl[1], payAmt: pl[2], ...(type === 'Money market' ? { open: null, yld: i ? 19.5 : 21.09, reinv: !i } : {}), sample: true }); });
  [[0, 'in', '2026-01-05', 250000, 'First deposit'], [0, 'in', '2026-05-12', 75000, ''], [0, 'out', '2026-08-20', 30000, ''], [2, 'in', '2025-12-28', 250000, 'First deposit']].forEach(([f, dir, date, amount, note], i) => put(KINDS.flow, 'ng-m-sample' + i, { fund: 'ng-f-sample' + f, dir, date, amount, note, sample: true }));
  [['2026-04-01', 10350], ['2026-07-01', 12480], ['2026-10-01', 14620]].forEach(([date, amount], i) => put(KINDS.dist, 'ng-x-q' + i, { fund: 'ng-f-sample0', date, amount, re: true, sample: true }));
  for (let m = 1; m <= 11; m++) { const d = `2026-${pad(m)}-28`; del('ng-x-a' + m); put(KINDS.dist, 'ng-x-s' + m, { fund: 'ng-f-sample2', date: d, amount: 4250, sample: true }); if (m % 3 === 0) put(KINDS.dist, 'ng-x-f' + m, { fund: 'ng-f-sample1', date: d, amount: 3100, sample: true }); if (m % 6 === 0) put(KINDS.dist, 'ng-x-u' + m, { fund: 'ng-f-sample4', date: d, amount: 2400, sample: true }); }
  const bo = [['FGN Savings Bond Mar 2028', 500000, 17.5, 2, '2026-03-11', '#3D7BFF'], ['FGN Savings Bond Sep 2028', 300000, 18.25, 3, '2025-09-10', '#36C5F0'], ['FGN Savings Bond Jun 2027', 200000, 16.75, 2, '2025-06-11', '#7E5BEF']];
  bo.forEach(([name, face, rate, years, issue, color], i) => { const b = { name, provider: dmo, face, rate, years, issue, color, sample: true, got: {} }; coupons(b).forEach(c => { if (c.past) b.got[c.i] = true; }); if (i === 0) delete b.got[3]; put(KINDS.bond, 'ng-b-sample' + i, b); });
  [['364-day T-bill', 1000000, 18.4, 364, '2026-05-07', '#FFC23D'], ['182-day T-bill', 500000, 16.9, 182, '2026-09-24', '#FF9F1C'], ['91-day T-bill', 400000, 15.6, 91, '2026-11-12', '#FFE14D'], ['91-day T-bill (Jul)', 300000, 15.2, 91, '2026-07-16', '#FFE14D']]
    .forEach(([name, face, rate, days, issue, color], i) => put(KINDS.bill, 'ng-t-sample' + i, { name, provider: cbn, face, rate, days, issue, color, sample: true }));
  [['Dangote Cement CP Series 12', dc, 750000, 20.5, 270, '2026-07-15', '#FF6B35'], ['MTN Nigeria CP Series 9', mtn, 500000, 19, 180, '2026-10-02', '#FFD60A'], ['Flour Mills CP Series 7', fm, 400000, 21.2, 268, '2026-06-20', '#7ED957']]
    .forEach(([name, issuer, face, rate, days, issue, color], i) => put(KINDS.cp, 'ng-c-sample' + i, { name, issuer, provider: cs, face, rate, days, issue, color, sample: true }));
}

/* ---------- exchange rate ---------- */
async function fetchRate(quiet) {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/EUR', { cache: 'no-store' });
    const j = await r.json(); const v = j && j.rates && j.rates.NGN;
    if (!(v > 0)) throw new Error('no rate');
    put(KINDS.set, 'ng-settings', { ...S(), rate: Math.round(v * 100) / 100, rateDate: today(), rateSrc: 'ExchangeRate-API' });
    if (!quiet) toast('€1 = ₦' + v.toLocaleString('en-GB', { maximumFractionDigits: 2 })); softRender();
  } catch (e) { if (!quiet) toast('Could not get the rate. Check your connection.'); }
}

/* ---------- actions ---------- */
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
async function smallLogo(file) {
  const img = await createImageBitmap(file).catch(() => null); if (!img) return '';
  const k = Math.min(1, 160 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
const go = p => { page = p; edit = null; priceFor = null; divFor = null; tx = null; fresh = true; render(); window.scrollTo(0, 0); };
const showTx = () => { const f = document.querySelector('form[data-f=tx]'); if (f) { f.scrollIntoView({ block: 'center', behavior: 'smooth' }); f.amount.focus({ preventScroll: true }); } };
const formData = f => Object.fromEntries(new FormData(f));

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'page') go(id);
  else if (a === 'edit') { edit = { k: b.dataset.k, id }; provDraftLogo = null; priceFor = null; tx = null; render(); document.querySelector('form.card[data-f]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  else if (a === 'cancel') { edit = null; provDraftLogo = null; render(); }
  else if (a === 'price') { priceFor = id || null; render(); if (id) $('np-' + id)?.select(); }
  else if (a === 'divfor' || a === 'distfor') { divFor = id === '__close' ? null : id; render(); document.querySelector('form[data-f=div],form[data-f=dist]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  else if (a === 'tx') { tx = b.dataset.t ? { t: b.dataset.t, fund: id, id: b.dataset.tx || '' } : null; render(); showTx(); }
  else if (a === 'histall') { histAll[id] = !histAll[id]; render(); }
  else if (a === 'incrange') { incomeRange = +id; fresh = true; render(); }
  else if (a === 'coupon') {
    const bd = get(id); if (!bd) return; const i = b.dataset.i, got = { ...(bd.got || {}) };
    if (got[i]) delete got[i]; else got[i] = true;
    const { id: _, ...rest } = bd; put(KINDS.bond, id, { ...rest, got }); toast(got[i] ? 'Coupon marked as received' : 'Coupon unticked'); render();
  }
  else if (a === 'recv') {
    const k = b.dataset.k, x = get(id); if (!x) return; const { id: _, ...rest } = x;
    if (k === 'div') { put(KINDS.div, id, { ...rest, got: true }); toast('Dividend marked as received'); }
    else if (k === 'bills' || k === 'cps') { put(k === 'cps' ? KINDS.cp : KINDS.bill, id, { ...rest, got: true }); toast('Marked as received'); }
    else if (k === 'plan' && isMM(x)) { go('funds'); tx = { t: 'dist', fund: id, id: '', date: b.dataset.date, plan: id + '@' + b.dataset.date }; render(); showTx(); return; }
    else if (k === 'plan') { const date = b.dataset.date; put(KINDS.dist, 'ng-x-' + uid(), { fund: id, date, amount: x.payAmt || 0, plan: id + '@' + date }); toast(x.payAmt ? 'Payout logged. Change the amount on Funds if it differed.' : 'Payout ticked. Add the amount on Funds.'); }
    render();
  }
  else if (a === 'livenow') refreshLive(b);
  else if (a === 'tenor') { const f = b.closest('form'); f.days.value = id; f.querySelectorAll('[data-a=tenor]').forEach(x => x.classList.toggle('on', x === b)); }
  else if (a === 'roll') { const x = get(id); if (!x) return; const { id: _, ...rest } = x; edit = { k: b.dataset.k, id: 'new' }; render(); const f = document.querySelector('form[data-f=disc]'); if (f) { const m = matOf(x); f.name.value = x.name; f.face.value = x.face; f.rate.value = x.rate; f.days.value = x.days; f.issue.value = m; if (f.provider) f.provider.value = x.provider || ''; if (f.issuer) f.issuer.value = x.issuer || ''; f.scrollIntoView({ block: 'start' }); } }
  else if (a === 'del' || a === 'delopen') {
    if (!b.dataset.sure) { b.dataset.sure = 1; const t = b.textContent; b.textContent = 'Tap again to ' + (a === 'del' ? 'delete' : 'remove'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = t; } }, 3000); return; }
    if (a === 'delopen') { const x = get(id); if (x) put(KINDS.fund, id, { ...x, open: null }); toast('Opening balance removed'); render(); return; }
    const r = recs[id];
    if (r && r.kind === KINDS.share) for (const d of divs().filter(d => d.share === id)) del(d.id);
    if (r && r.kind === KINDS.fund) for (const d of [...dists(), ...flows()].filter(d => d.fund === id)) del(d.id);
    del(id); edit = null; tx = null; toast('Deleted'); render();
  }
  else if (a === 'sample') { loadSample(); fresh = true; go('home'); toast('Sample portfolio loaded'); pullLive(); }
  else if (a === 'unsample') { let n = 0; for (const r of Object.values(recs)) if (!r.deleted && r.data && r.data.sample) { del(r.id); n++; } toast(n ? 'Sample data removed' : 'No sample data'); render(); }
  else if (a === 'fetchrate') fetchRate(false);
  else if (a === 'backup') download('naira-backup-' + today() + '.json', JSON.stringify(Object.values(recs).filter(r => !r.deleted).map(({ id, kind, data }) => ({ id, kind, data }))));
  else if (a === 'signout') { sb.auth.signOut(); }
  else if (a === 'loginmode') { loginMode = loginMode === 'in' ? 'up' : 'in'; loginMsg = ''; render(); }
  else if (a === 'provlogodel') { provDraftLogo = ''; const f = b.closest('form'); const keep = formData(f); render(); const g = document.querySelector('form[data-f=prov]'); if (g) { g.name.value = keep.name; g.site.value = keep.site; } }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'provlogo' && t.files[0]) {
    const f = t.closest('form'), keep = formData(f);
    provDraftLogo = await smallLogo(t.files[0]); render();
    const g = document.querySelector('form[data-f=prov]'); if (g) { g.name.value = keep.name; g.site.value = keep.site; g.type.value = keep.type; }
  }
  if (t.id === 'restore' && t.files[0]) {
    try {
      const rows = JSON.parse(await t.files[0].text()); let n = 0;
      for (const r of rows) if (r && r.id && String(r.kind).startsWith('ng-')) { put(r.kind, r.id, r.data || {}); n++; }
      toast(n + ' items restored'); render();
    } catch { toast('That file is not a Naira backup.'); }
  }
  if (t.id === 'g-t') t.form.querySelectorAll('fieldset[data-only]').forEach(s => { s.hidden = s.disabled = (s.dataset.only === 'mm') !== (t.value === 'Money market'); });
  if (t.name === 'color' && t.type === 'radio') t.closest('.pills').querySelectorAll('.dot').forEach(d => d.style.borderWidth = d.previousElementSibling.checked ? '4px' : '2px');
});

document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-f]'); if (!f) return; e.preventDefault();
  const k = f.dataset.f, d = formData(f), id = f.dataset.id;
  if (k === 'login') {
    loginMsg = ''; const btn = f.querySelector('button.pri'); btn.disabled = true;
    const { data, error } = await (loginMode === 'in' ? sb.auth.signInWithPassword({ email: d.email, password: d.password }) : sb.auth.signUp({ email: d.email, password: d.password }));
    if (error) loginMsg = error.message; else if (loginMode === 'up' && !data.session) loginMsg = 'Check your email and tap the confirmation link, then sign in.';
    btn.disabled = false; if (loginMsg) render(); return;
  }
  const old = id ? (get(id) || {}) : {}; const { id: _o, ...base } = old;
  if (k === 'share') {
    const rec = { ...base, sym: d.sym.trim().toUpperCase().slice(0, 16), name: d.name.trim().slice(0, 60), broker: d.broker, qty: num(d.qty), avg: num(d.avg), px: num(d.px), color: d.color || base.color };
    if (SYNC) rec.live = !!d.live;
    if (!base.px || base.px !== rec.px) rec.pxDate = today();
    put(KINDS.share, id || 'ng-s-' + uid(), rec); edit = null; toast('Saved'); pullLive();
  }
  else if (k === 'fund') {
    const rec = { ...base, name: d.name.trim().slice(0, 80), manager: d.manager, type: d.type, color: d.color || base.color, payEvery: +d.payEvery || 0, payNext: d.payNext || '', payAmt: num(d.payAmt) };
    if (rec.payEvery && !rec.payNext) { toast('Add the next payout date'); return; }
    const fid = id || 'ng-f-' + uid();
    if (isMM(rec)) {
      Object.assign(rec, { yld: num(d.yld), reinv: !!d.reinv });
      if (!id) {
        const first = num(d.first); if (!(first > 0)) { toast('Type the first deposit'); return; }
        Object.assign(rec, { qty: 0, avg: 0, px: 0, open: null });
        put(KINDS.flow, 'ng-m-' + uid(), { fund: fid, dir: 'in', date: d.firstDate, at: new Date().toISOString(), amount: first, note: 'First deposit' });
      }
    } else {
      Object.assign(rec, { qty: num(d.qty), avg: num(d.avg), px: num(d.px) });
      for (const key of ['open', 'val', 'valDate', 'valAt']) delete rec[key];
      if (!base.px || base.px !== rec.px) rec.pxDate = today();
    }
    put(KINDS.fund, fid, rec); edit = null; toast('Saved');
  }
  else if (k === 'tx') {
    const x = get(tx?.fund); if (!x) return;
    const amount = num(d.amount), at = new Date().toISOString(), o = tx.id ? get(tx.id) || {} : {}, tag = x.sample ? { sample: true } : {};
    if (!(amount > 0)) { toast('Type an amount'); return; }
    if (tx.t === 'val') put(KINDS.fund, x.id, { ...x, val: amount, valDate: d.date, valAt: at });
    else if (tx.t === 'dist') put(KINDS.dist, tx.id || 'ng-x-' + uid(), { at, ...tag, ...o, ...(tx.plan ? { plan: tx.plan } : {}), fund: x.id, date: d.date, amount, re: !!d.re });
    else {
      const has = mmCalc(x).value + (o.dir === 'out' ? o.amount : 0);
      if (tx.t === 'out' && !d.all && d.date === today() && amount > has) { toast('That is more than the fund holds. Update the value first, or tick that you took everything out.'); return; }
      put(KINDS.flow, tx.id || 'ng-m-' + uid(), { at, ...tag, ...o, fund: x.id, dir: tx.t, date: d.date, amount, note: d.note.trim(), all: tx.t === 'out' && !!d.all });
    }
    toast({ in: 'Top up saved', out: 'Redemption saved', dist: 'Distribution saved', val: 'Value updated' }[tx.t]); tx = null;
  }
  else if (k === 'price') {
    const x = get(id); if (!x) return; const { id: _, ...rest } = x;
    put(f.dataset.k === 'share' ? KINDS.share : KINDS.fund, id, { ...rest, px: num(d.px), pxDate: today() }); priceFor = null; toast('Price updated');
  }
  else if (k === 'div') {
    const s = get(d.share); const per = num(d.per), amount = num(d.amount) || per * (s ? s.qty : 0);
    if (!amount) { toast('Type the amount per share or the total'); return; }
    put(KINDS.div, 'ng-d-' + uid(), { share: d.share, date: d.date, per: per || null, amount, got: !d.coming }); divFor = null; toast(d.coming ? 'Added to the payouts calendar' : 'Dividend logged');
  }
  else if (k === 'dist') { const amount = num(d.amount); if (!amount) return; put(KINDS.dist, 'ng-x-' + uid(), { fund: d.fund, date: d.date, amount }); divFor = null; toast('Payout logged'); }
  else if (k === 'bond') {
    const rec = { ...base, name: d.name.trim().slice(0, 80), provider: d.provider, face: num(d.face), rate: num(d.rate), years: +d.years || 2, issue: d.issue, color: d.color || base.color, got: base.got || {} };
    if (!id && d.pastgot) coupons(rec).forEach(c => { if (c.past) rec.got[c.i] = true; });
    put(KINDS.bond, id || 'ng-b-' + uid(), rec); edit = null; toast('Saved');
  }
  else if (k === 'disc') {
    const kk = f.dataset.k, days = Math.max(1, parseInt(d.days) || 91);
    const rec = { ...base, name: d.name.trim().slice(0, 80), provider: d.provider || '', face: num(d.face), rate: num(d.rate), days, issue: d.issue, color: d.color || base.color };
    if (kk === 'cps') rec.issuer = d.issuer || '';
    put(kk === 'cps' ? KINDS.cp : KINDS.bill, id || (kk === 'cps' ? 'ng-c-' : 'ng-t-') + uid(), rec); edit = null; toast('Saved');
  }
  else if (k === 'prov') {
    const rec = { ...base, name: d.name.trim().slice(0, 60), type: d.type, site: d.site.trim().slice(0, 120), logo: d.logo || '', color: d.color || base.color };
    put(KINDS.prov, id || 'ng-p-' + uid(), rec); edit = null; provDraftLogo = null; toast('Saved');
  }
  else if (k === 'rate') { const v = num(d.rate); if (!(v > 0)) return; put(KINDS.set, 'ng-settings', { ...S(), rate: v, rateDate: today(), rateSrc: 'you', rateAuto: !!d.rateAuto }); toast('Rate saved'); }
  render();
});

/* ---------- start ---------- */
async function startSession(u) {
  user = u; storeKey = 'naira-' + u.id; loadLocal(); render();
  try { await pull(); } catch (e) { console.warn(e); setSync(navigator.onLine === false ? 'offline' : 'error'); }
  render(); sync(); dailyRate(); pullLive();
}
function dailyRate() { const s = S(); if (s.rateAuto && s.rateDate !== today() && navigator.onLine !== false) fetchRate(true); }
async function start() {
  loadLive();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  if (!SYNC) { loadLocal(); render(); dailyRate(); return; }
  sb.auth.onAuthStateChange((ev, session) => {
    const u = session?.user || null;
    if (u && u.id !== user?.id) startSession(u);
    else if (!u && user) { user = null; recs = {}; cursor = ''; render(); }
  });
  const { data } = await sb.auth.getSession();
  if (data.session) await startSession(data.session.user); else render();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync(); pullLive(); } });
  setInterval(() => { if (document.visibilityState === 'visible') pullLive(); }, 5 * 60000);
  window.addEventListener('online', () => sync());
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}
start();
