/* Pots: Graham's euro money tracker.
   All money is stored in cents. Data lives on the device first and syncs to
   Supabase (table et_records) when signed in. */
'use strict';

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const EUR = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const fmt = c => EUR.format((c || 0) / 100);
const fmt0 = c => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round((c || 0) / 100));
const signed = c => (c > 0 ? '+' : c < 0 ? '−' : '') + fmt(Math.abs(c));
const cents = s => {
  let t = String(s ?? '').replace(/[€\s]/g, '');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const v = Math.round(parseFloat(t) * 100);
  return Number.isFinite(v) ? v : 0;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoOf(new Date());
const ymOf = d => d.slice(0, 7);
const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const monthName = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }); };
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });
const pct = (v, max) => max > 0 ? v / max : 0;
const bar = (v, max, color) => { const p = pct(v, max); const w = Math.max(0, Math.min(100, p * 100)); const c = color || (p > 1 ? 'var(--out)' : p >= .8 ? '#e08a00' : ''); return `<div class="bar"><i style="width:${w}%;${c ? 'background:' + c : ''}"></i></div>`; };
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  pay: '<path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5"/>',
  pots: '<path d="M5 8h14l-1.5 11a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2zM8 8V6a4 4 0 0 1 8 0v2"/>',
  treats: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M11 3v3"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  subs: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const svg = k => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

/* ---------- starting data (from the Payslip Money Sorter workbook) ---------- */
const ACCOUNTS = ['PTSB', 'Monzo', 'Credit Union', 'PTSB savings', 'Kai savings', 'Kai An Post', 'Nigeria', 'N26', 'bunq'];
const DEFAULT_SETTINGS = () => ({
  payday: 23,
  weeklyAllowance: 2500,
  smallSpend: 1500,
  challenge: { start: '2027-01-01', step: 200, weeks: 52 },
  sorter: {
    net: 274888,
    share: 0.5,
    leftA: { account: 'PTSB savings', pot: 'pot-ptsb' },
    leftB: { account: 'N26', pot: 'pot-n26' },
    items: [
      { id: 'i1', name: 'Rent', amt: 95000, account: 'PTSB' },
      { id: 'i2', name: 'Credit Union loan', amt: 31000, account: 'Credit Union' },
      { id: 'i3', name: 'Credit Union savings', amt: 4000, account: 'Credit Union', pot: 'pot-cu' },
      { id: 'i4', name: 'Car loan', amt: 33000, account: 'PTSB' },
      { id: 'i5', name: 'Child maintenance', amt: 12000, account: 'PTSB' },
      { id: 'i6', name: 'Groceries', amt: 20000, account: 'Monzo' },
      { id: 'i7', name: 'Electricity / heating', amt: 6000, account: 'Monzo' },
      { id: 'i8', name: 'Internet / phone', amt: 5500, account: 'Monzo' },
      { id: 'i9', name: 'Car insurance', amt: 9226, account: 'PTSB' },
      { id: 'i10', name: 'Car charging', amt: 5000, account: 'Monzo' },
      { id: 'i11', name: 'Personal / leisure', amt: 5000, account: 'Monzo' },
      { id: 'i12', name: 'Dental insurance', amt: 3000, account: 'PTSB' },
      { id: 'i13', name: 'Car maintenance', amt: 5000, account: 'PTSB savings', pot: 'pot-ptsb' },
      { id: 'i14', name: 'Long-term savings', amt: 20000, account: 'bunq', pot: 'pot-bunq' },
      { id: 'i15', name: 'Send to Nigeria', amt: 10000, account: 'Nigeria' },
      { id: 'i16', name: 'Kai savings', amt: 2000, account: 'Kai savings', pot: 'pot-kai' },
      { id: 'i17', name: 'Kai An Post savings', amt: 2000, account: 'Kai An Post', pot: 'pot-kaiap' }
    ]
  },
  // budget = monthly limit in cents (0 = none). treat = unplanned spending. spend = counts toward the weekly Spending allowance.
  cats: [
    { id: 'groc', name: 'Groceries', color: '#1f9d55', budget: 20000 },
    { id: 'bills', name: 'Bills & phone', color: '#2f6fe0', budget: 11500 },
    { id: 'charge', name: 'Car charging & fuel', color: '#0b8a8a', budget: 5000 },
    { id: 'coffee', name: 'Coffee', color: '#8a5a2b', budget: 1500, treat: true, spend: true },
    { id: 'take', name: 'Takeaways', color: '#e8590c', budget: 2000, treat: true, spend: true },
    { id: 'eat', name: 'Eating out', color: '#d6336c', budget: 0, treat: true, spend: true },
    { id: 'snack', name: 'Snacks & treats', color: '#f08c00', budget: 0, treat: true, spend: true },
    { id: 'fun', name: 'Fun & shopping', color: '#7048e8', budget: 1500, spend: true },
    { id: 'trans', name: 'Transport & parking', color: '#1971c2', budget: 0 },
    { id: 'health', name: 'Health', color: '#c2255c', budget: 0 },
    { id: 'kai', name: 'Kai', color: '#f59f00', budget: 0 },
    { id: 'home', name: 'Rent & home', color: '#495057', budget: 0 },
    { id: 'gifts', name: 'Gifts', color: '#ae3ec9', budget: 0 },
    { id: 'other', name: 'Other', color: '#868e96', budget: 0 }
  ],
  rules: {}
});
const DEFAULT_POTS = [
  { id: 'pot-bunq', name: 'bunq long-term', group: 'savings', color: '#5b3df5', tint: '#ece8ff', order: 1 },
  { id: 'pot-ptsb', name: 'PTSB savings', group: 'savings', color: '#0b6b62', tint: '#ddf6f2', order: 2 },
  { id: 'pot-n26', name: 'N26', group: 'savings', color: '#1a5bbf', tint: '#e3eefe', order: 3 },
  { id: 'pot-cu', name: 'Credit Union savings', group: 'savings', color: '#2b8a3e', tint: '#e3f6e6', order: 4 },
  { id: 'pot-kai', name: "Kai's savings", group: 'savings', color: '#b35c00', tint: '#fff0dc', order: 5 },
  { id: 'pot-kaiap', name: "Kai's An Post", group: 'savings', color: '#a8235a', tint: '#ffe8ef', order: 6 },
  { id: 'pot-holiday', name: 'Holiday', group: 'goal', bank: 'Monzo', target: 120000, by: '2027-12-31', color: '#0c7cbf', tint: '#e0f2fe', order: 11 },
  { id: 'pot-xmas', name: 'Christmas 2027', group: 'goal', bank: 'Monzo', target: 60000, by: '2027-12-01', color: '#c42b20', tint: '#ffe6e3', order: 12 },
  { id: 'pot-car', name: 'Car insurance & maintenance', group: 'goal', bank: 'Monzo', target: 60000, by: '2027-12-31', color: '#9a5b00', tint: '#fff4dd', order: 13 },
  { id: 'pot-bday', name: 'Birthdays', group: 'goal', bank: 'Monzo', target: 30000, by: '2027-12-31', color: '#ae3ec9', tint: '#f8e8fc', order: 14 }
];
const PALETTE = [['#5b3df5', '#ece8ff'], ['#0b6b62', '#ddf6f2'], ['#1a5bbf', '#e3eefe'], ['#2b8a3e', '#e3f6e6'], ['#b35c00', '#fff0dc'], ['#a8235a', '#ffe8ef'], ['#0c7cbf', '#e0f2fe'], ['#c42b20', '#ffe6e3'], ['#ae3ec9', '#f8e8fc'], ['#9a5b00', '#fff4dd']];

/* Auto-categorise: learned rules first, then these keyword lists (Irish shops). */
const KEYWORDS = {
  coffee: /starbucks|costa|insomnia|butlers|bewley|caffe nero|cafe nero|coffee|\bcafe\b|caf[eé]|barista|3fe|two boys|cloud picker|espresso/,
  take: /deliveroo|just ?eat|uber ?eats|mcdonald|supermac|burger king|\bkfc\b|domino|apache pizza|four star|chipper|takeaway|take away|chinese|kebab|subway|boojum|five guys|eddie rocket/,
  eat: /restaurant|nando|wagamama|\bpub\b|\bbar\b|bistro|brasserie|diner|grill|\binn\b|tapas/,
  snack: /vending|sweets|bakery|krispy|cinnabon|ice cream|gelato|newsagent/,
  groc: /tesco|lidl|aldi|dunnes|supervalu|centra|\bspar\b|londis|mace|costcutter|marks|m&s|fresh|grocer|butcher|asian market/,
  bills: /electric ?ireland|energia|bord g|flogas|sse airtricity|pinergy|virgin media|vodafone|\bthree\b|\beir\b|gomo|48 ?months|broadband|uisce|irish water|netflix|spotify|disney|icloud|apple\.com|google|youtube|prime video/,
  charge: /ecar|esb ?e?car|ionity|tesla|easygo|circle k|applegreen|maxol|texaco|top oil|charging|fuel|petrol|diesel/,
  trans: /leap|luas|irish rail|dublin bus|bus eireann|go-ahead|freenow|free now|bolt|uber(?! ?eats)|taxi|parking|parkingtag|eflow|toll|\bm50\b|aircoach/,
  health: /pharmacy|chemist|boots|life pharmacy|doctor|\bgp\b|dental|dentist|clinic|hospital|vhi|laya|irish life health|optician|specsavers/,
  fun: /amazon|penneys|primark|zara|h&m|argos|ikea|currys|harvey norman|temu|shein|smyths|tk ?maxx|cinema|odeon|omniplex|steam|playstation|xbox|nintendo|ticketmaster|gym|flyefit/,
  kai: /creche|school|childcare|toy|kids/,
  home: /\brent\b|landlord|mortgage|rtb/,
  gifts: /gift|card ?factory|flowers|florist/
};

/* ---------- local store + sync ---------- */
const CFG = window.POTS_CONFIG || {};
const SYNC = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
const sb = SYNC ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pots-auth' } }) : null;

let user = null;          // signed-in Supabase user
let recs = {};            // id -> {id, kind, data, deleted, updated_at, dirty, rev}
let cursor = '';          // last server updated_at pulled
let syncState = 'idle';   // idle | syncing | offline | error
let storeKey = 'pots-local';

function loadLocal() {
  try { const d = JSON.parse(localStorage.getItem(storeKey)) || {}; recs = d.recs || {}; cursor = d.cursor || ''; } catch { recs = {}; cursor = ''; }
}
function saveLocal() { try { localStorage.setItem(storeKey, JSON.stringify({ recs, cursor })); } catch (e) { toast('This device is out of storage space.'); } }
const live = kind => Object.values(recs).filter(r => r.kind === kind && !r.deleted).map(r => ({ id: r.id, ...r.data }));
const get = id => (recs[id] && !recs[id].deleted) ? recs[id].data : null;
function put(kind, id, data) {
  const old = recs[id];
  recs[id] = { id, kind, data, deleted: false, updated_at: old?.updated_at || '', dirty: true, rev: (old?.rev || 0) + 1 };
  saveLocal(); schedulePush();
}
function del(id) {
  const r = recs[id]; if (!r) return;
  recs[id] = { ...r, deleted: true, dirty: true, rev: (r.rev || 0) + 1 };
  saveLocal(); schedulePush();
}

let pushTimer = null;
function schedulePush() { if (!SYNC || !user) return; clearTimeout(pushTimer); pushTimer = setTimeout(() => sync(), 700); }

let syncing = null;
async function sync() {
  if (!SYNC || !user) return;
  if (syncing) { syncing.again = true; return syncing.p; }
  const job = { again: false };
  job.p = (async () => {
    setSync('syncing');
    try {
      do { job.again = false; await pushDirty(); await pull(); } while (job.again);
      setSync('idle');
    } catch (e) {
      console.warn('sync', e);
      setSync(navigator.onLine === false ? 'offline' : 'error');
    } finally { syncing = null; }
  })();
  syncing = job;
  return job.p;
}
async function pushDirty() {
  const dirty = Object.values(recs).filter(r => r.dirty);
  for (let i = 0; i < dirty.length; i += 200) {
    const chunk = dirty.slice(i, i + 200);
    const revs = chunk.map(r => r.rev);
    const { data, error } = await sb.from('et_records')
      .upsert(chunk.map(r => ({ user_id: user.id, id: r.id, kind: r.kind, data: r.data, deleted: !!r.deleted })), { onConflict: 'user_id,id' })
      .select('id,updated_at');
    if (error) throw error;
    const at = Object.fromEntries((data || []).map(x => [x.id, x.updated_at]));
    chunk.forEach((r, j) => { const cur = recs[r.id]; if (cur && cur.rev === revs[j]) { cur.dirty = false; if (at[r.id]) cur.updated_at = at[r.id]; } });
    saveLocal();
  }
}
async function pull() {
  let changed = false;
  for (;;) {
    let q = sb.from('et_records').select('id,kind,data,deleted,updated_at').order('updated_at', { ascending: true }).limit(1000);
    if (cursor) q = q.gt('updated_at', cursor);
    const { data, error } = await q;
    if (error) throw error;
    for (const row of data) {
      const cur = recs[row.id];
      if (!cur || !cur.dirty) { recs[row.id] = { id: row.id, kind: row.kind, data: row.data, deleted: row.deleted, updated_at: row.updated_at, dirty: false, rev: cur?.rev || 0 }; changed = true; }
      if (row.updated_at > cursor) cursor = row.updated_at;
    }
    if (data.length < 1000) break;
  }
  saveLocal();
  if (changed) softRender();
}
function setSync(s) { syncState = s; const el = $('syncdot'); if (el) el.outerHTML = syncBadge(); }
function syncBadge() {
  if (!SYNC) return '<span id="syncdot" class="pill warn" title="Sync is not set up">Offline mode</span>';
  const m = { idle: ['good', 'Synced'], syncing: ['', 'Syncing…'], offline: ['warn', 'Offline, will sync'], error: ['warn', 'Sync problem'] }[syncState];
  return `<span id="syncdot" class="pill ${m[0]}">${m[1]}</span>`;
}

function seedIfEmpty() {
  if (!recs.settings) put('settings', 'settings', DEFAULT_SETTINGS());
  for (const p of DEFAULT_POTS) if (!recs[p.id]) { const { id, ...d } = p; put('pot', id, { ...d, opening: 0, openingDate: today() }); }
  if (!recs.challenge) put('challenge', 'challenge', { done: {} });
}

/* ---------- derived numbers ---------- */
const S = () => ({ ...DEFAULT_SETTINGS(), ...(get('settings') || {}) });
const cats = () => S().cats;
const cat = id => cats().find(c => c.id === id) || { id: 'other', name: 'Other', color: '#868e96' };
const txs = () => live('tx').sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
const txIn = ym => txs().filter(t => ymOf(t.date) === ym);
const spentBy = list => { const by = {}; for (const t of list) if (t.type === 'out') by[t.cat] = (by[t.cat] || 0) + t.amt; return by; };
const sumOut = list => list.filter(t => t.type === 'out').reduce((a, t) => a + t.amt, 0);

function merchantKey(d) { return String(d).toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(card|pos|visa|debit|contactless|payment|purchase|ie|dublin|ireland|ltd|limited)\b/g, ' ').trim().split(/\s+/).slice(0, 2).join(' '); }
function guessCat(desc) {
  const s = S(), k = merchantKey(desc);
  if (k && s.rules[k] && s.cats.some(c => c.id === s.rules[k])) return s.rules[k];
  const d = String(desc).toLowerCase();
  for (const id in KEYWORDS) if (KEYWORDS[id].test(d) && s.cats.some(c => c.id === id)) return id;
  return 'other';
}
function learn(desc, catId) { const k = merchantKey(desc); if (!k) return; const s = S(); if (s.rules[k] === catId) return; s.rules = { ...s.rules, [k]: catId }; put('settings', 'settings', s); }

/* Payslip sorter maths, the same as the workbook. */
function sortPay(net, s = S()) {
  const items = s.sorter.items;
  const total = items.reduce((a, i) => a + i.amt, 0);
  const left = net - total;
  const toA = Math.round(left * s.sorter.share), toB = left - toA;
  const acc = {}; for (const a of ACCOUNTS) acc[a] = 0;
  for (const i of items) acc[i.account] = (acc[i.account] || 0) + i.amt;
  acc[s.sorter.leftA.account] = (acc[s.sorter.leftA.account] || 0) + toA;
  acc[s.sorter.leftB.account] = (acc[s.sorter.leftB.account] || 0) + toB;
  const pots = {};
  for (const i of items) if (i.pot) pots[i.pot] = (pots[i.pot] || 0) + i.amt;
  pots[s.sorter.leftA.pot] = (pots[s.sorter.leftA.pot] || 0) + toA;
  pots[s.sorter.leftB.pot] = (pots[s.sorter.leftB.pot] || 0) + toB;
  return { total, left, toA, toB, acc, pots };
}

const pots = () => live('pot').sort((a, b) => (a.order || 99) - (b.order || 99));
const moves = potId => live('move').filter(m => m.pot === potId).sort((a, b) => b.date.localeCompare(a.date));
const potBalance = p => (p.opening || 0) + moves(p.id).reduce((a, m) => a + m.amt, 0);
const monthsLeft = by => { if (!by) return 0; const n = new Date(), d = new Date(by + 'T12:00:00'); return Math.max(1, (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth() + (d.getDate() >= n.getDate() ? 1 : 0)); };

function challengeInfo() {
  const s = S(), ch = get('challenge') || { done: {} }, c = s.challenge;
  const start = new Date(c.start + 'T12:00:00');
  const weeks = [];
  let saved = 0, dueSoFar = 0;
  const now = new Date(); now.setHours(23, 59, 59);
  for (let n = 1; n <= c.weeks; n++) {
    const d = new Date(start); d.setDate(start.getDate() + 7 * (n - 1));
    const amt = c.step * n, done = !!ch.done[n];
    if (done) saved += amt;
    if (d <= now) dueSoFar += amt;
    weeks.push({ n, date: isoOf(d), amt, done, due: d <= now });
  }
  const total = weeks.reduce((a, w) => a + w.amt, 0);
  const next = weeks.find(w => !w.done);
  return { weeks, saved, total, dueSoFar, next, started: new Date() >= start };
}

function savingsTotals() {
  const ps = pots();
  const sav = ps.filter(p => p.group === 'savings'), goals = ps.filter(p => p.group === 'goal');
  const savTotal = sav.reduce((a, p) => a + potBalance(p), 0);
  const goalTotal = goals.reduce((a, p) => a + potBalance(p), 0);
  const ch = challengeInfo();
  const ym = ymOf(today());
  const thisMonth = live('move').filter(m => ymOf(m.date) === ym).reduce((a, m) => a + m.amt, 0) + ch.weeks.filter(w => w.done && ymOf(w.date) === ym).reduce((a, w) => a + w.amt, 0);
  return { sav, goals, savTotal, goalTotal, ch, total: savTotal + goalTotal + ch.saved, thisMonth };
}

function daysToPayday() {
  const s = S(), n = new Date(); n.setHours(0, 0, 0, 0);
  let d = new Date(n.getFullYear(), n.getMonth(), Math.min(s.payday, 28));
  if (d < n) d = new Date(n.getFullYear(), n.getMonth() + 1, Math.min(s.payday, 28));
  return Math.round((d - n) / 864e5);
}
function weekStart(iso) { const d = new Date(iso + 'T12:00:00'); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return isoOf(d); }

/* ---------- UI state ---------- */
let tab = 'home', ym = ymOf(today()), addMode = 'type', draft = null, csv = null, editing = null, sorterNet = null, sorterShare = null, receiptMsg = '';

function render() {
  const app = $('app');
  if (SYNC && !user) { app.innerHTML = loginView(); return; }
  destroyCharts();
  const views = { home: homeView, pay: payView, pots: potsView, treats: treatsView, subs: subsView, add: addView, list: listView, settings: settingsView, charts: chartsView };
  app.innerHTML = `<main>${views[tab]()}</main>
  <nav class="tabs" aria-label="Sections">${[['home', 'Home'], ['pay', 'Payslip'], ['pots', 'Pots'], ['treats', 'Treats'], ['subs', 'Subs'], ['add', 'Add']].map(([k, n]) => `<button data-a="tab" data-id="${k}" class="${tab === k ? 'on' : ''}" ${tab === k ? 'aria-current="page"' : ''}>${svg(k)}${n}</button>`).join('')}</nav>`;
  if (tab === 'charts') drawCharts();
}
// Re-render without stealing focus from a field the user is typing in.
function softRender() { const a = document.activeElement; if (a && a.matches('input,select,textarea') && a.closest('main')) return; render(); }

function header(title, sub) {
  return `<header class="top"><div><div class="sub">${esc(sub || new Date().toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' }))}</div><h1>${esc(title)}</h1></div>
  <div class="row">${syncBadge()}<button class="iconbtn" data-a="tab" data-id="charts" aria-label="Charts">${svg('chart')}</button><button class="iconbtn" data-a="tab" data-id="list" aria-label="History">${svg('list')}</button><button class="iconbtn" data-a="tab" data-id="settings" aria-label="Settings">${svg('gear')}</button></div></header>`;
}
function monthSwitch() {
  return `<div class="row" style="margin-bottom:12px"><button class="link" data-a="month" data-id="-1" aria-label="Previous month">‹ Prev</button><b>${esc(monthName(ym))}</b><button class="link" data-a="month" data-id="1" aria-label="Next month">Next ›</button></div>`;
}

/* ---------- Home ---------- */
function homeView() {
  const s = S(), cm = ymOf(today()), list = txIn(cm), by = spentBy(list), spent = sumOut(list);
  const budgeted = s.cats.filter(c => c.budget > 0);
  const budget = budgeted.reduce((a, c) => a + c.budget, 0);
  const usedBudget = budgeted.reduce((a, c) => a + (by[c.id] || 0), 0);
  const left = budget - usedBudget;
  const pay = live('payslip').filter(p => p.month === cm)[0];
  const paidIn = (pay ? pay.net : 0) + list.filter(t => t.type === 'in').reduce((a, t) => a + t.amt, 0);
  const [y, m] = cm.split('-').map(Number), daysLeft = new Date(y, m, 0).getDate() - new Date().getDate() + 1;
  const tot = savingsTotals();
  const alerts = budgeted.map(c => ({ c, v: by[c.id] || 0 })).filter(x => x.v >= x.c.budget * .8).sort((a, b) => pct(b.v, b.c.budget) - pct(a.v, a.c.budget));
  const ch = tot.ch, due = ch.weeks.filter(w => w.due && !w.done), subsSoon = subsDueSoon();
  const lastPay = live('payslip').sort((a, b) => b.month.localeCompare(a.month))[0];
  const treatNow = sumOut(list.filter(t => cat(t.cat).treat)), treatPrev = sumOut(txIn(addMonths(cm, -1)).filter(t => cat(t.cat).treat));
  const goalTiles = tot.goals.length ? [{ name: 'Monzo 2027 goals', val: tot.goalTotal, color: '#0c7cbf', tint: '#e0f2fe' }] : [];
  return `${header('Hi Graham')}
  <div class="grid">
  <section class="hero">
    <div style="font-size:14px;opacity:.92">Left to spend this month</div>
    <div class="big num">${left < 0 ? fmt(-left) + ' over' : fmt(left)}</div>
    <div style="font-size:14px;opacity:.92">${budget ? `of ${fmt(budget)} monthly budgets` : 'Set monthly limits in Settings'} · ${daysToPayday()} days to payday</div>
    <div class="bar ${usedBudget > budget ? 'over' : ''}"><i style="width:${Math.min(100, pct(usedBudget, budget) * 100)}%"></i></div>
    <div class="stats"><div><span>Paid in</span><b>${fmt(paidIn)}</b></div><div><span>Spent</span><b>${fmt(spent)}</b></div><div><span>Per day left</span><b>${fmt(Math.max(0, left) / Math.max(1, daysLeft))}</b></div></div>
  </section>
  <section class="card">
    <div class="row"><h2>Savings running totals</h2><button class="link" data-a="tab" data-id="pots">All pots</button></div>
    <div class="tiles">${[...tot.sav.map(p => ({ id: p.id, name: p.name, val: potBalance(p), color: p.color, tint: p.tint })), ...goalTiles, { name: '52-week challenge', val: ch.saved, color: '#1f9d55', tint: '#dcf5e9' }]
      .map(t => `<button class="tile" data-a="tab" data-id="pots" style="background:${esc(t.tint)}"><div class="name">${esc(t.name)}</div><div class="val" style="color:${esc(t.color)}">${fmt(t.val)}</div></button>`).join('')}</div>
    <div class="gap"></div><div class="mute">Saved in total: <b style="color:var(--ink)">${fmt(tot.total)}</b>${tot.thisMonth ? ` · <span class="${tot.thisMonth >= 0 ? 'in' : 'out'}">${signed(tot.thisMonth)} this month</span>` : ''}</div>
  </section>
  <section class="card">
    <h2>Alerts</h2>
    ${alerts.map(({ c, v }) => `<div class="alert ${v > c.budget ? 'bad' : 'warn'}"><span class="dot"></span><div><b>${esc(c.name)}: ${v > c.budget ? 'over by ' + fmt(v - c.budget) : fmt(v) + ' of ' + fmt(c.budget)}</b><div class="mute">${Math.round(pct(v, c.budget) * 100)}% of the monthly limit used</div></div></div>`).join('')}
    ${subsSoon.map(({ s, d, n }) => `<button class="alert ${n <= 1 ? 'warn' : 'info'} alertbtn" data-a="tab" data-id="subs" data-mode="${hustleOf(s) ? 'hustles' : 'personal'}">${logoFor(s.name, s.logo, s.color)}<div><b>${hustleOf(s) ? esc(hustleOf(s).name) + ': ' : ''}${esc(s.name)} ${fmt(s.amt)} ${whenText(n)}</b><div class="mute">${esc(shortDate(d))}${s.account ? ' · from ' + esc(s.account) : ''}</div></div></button>`).join('')}
    ${due.length ? `<div class="alert info"><span class="dot"></span><div><b>52-week challenge: ${due.length} week${due.length > 1 ? 's' : ''} to tick</b><div class="mute">${fmt(due.reduce((a, w) => a + w.amt, 0))} to put aside</div></div></div>` : ''}
    ${!lastPay || lastPay.month < cm && new Date().getDate() >= s.payday ? `<div class="alert info"><span class="dot"></span><div><b>Log this month's payslip</b><div class="mute">So your pots get their share</div></div></div>` : ''}
    ${(() => { const lb = localStorage.getItem('pots-last-backup'); return (!lb || (Date.now() - new Date(lb + 'T12:00:00')) / 864e5 > 30) && txs().length ? `<div class="alert info"><span class="dot"></span><div><b>Time for a backup</b><div class="mute">${lb ? 'Last one ' + esc(shortDate(lb)) : 'None yet'}. Settings › Download backup, once a month</div></div></div>` : ''; })()}
    ${!alerts.length && !due.length && !subsSoon.length ? '<div class="alert good"><span class="dot"></span><div><b>All budgets on track</b><div class="mute">You will see a warning here at 80% of any limit</div></div></div>' : ''}
  </section>
  <section class="card">
    <div class="row"><h2>Treats this month</h2><button class="link" data-a="tab" data-id="treats">Details</button></div>
    <div class="big ${treatPrev && treatNow > treatPrev ? 'out' : ''}">${fmt(treatNow)}</div>
    <div class="mute">${treatPrev ? (treatNow > treatPrev ? fmt(treatNow - treatPrev) + ' more than' : fmt(treatPrev - treatNow) + ' less than') + ' last month so far' : 'Coffee, takeaways, eating out and snacks'}</div>
  </section>
  <section class="card span">
    <div class="row"><h2>Latest spending</h2><span class="row"><button class="link" data-a="tab" data-id="charts">Charts</button><button class="link" data-a="tab" data-id="list">History</button></span></div>
    <div class="list">${txs().slice(0, 6).map(t => txRow(t)).join('') || '<div class="empty">Nothing added yet. Tap Add to log spending, upload a bank CSV or snap a receipt.</div>'}</div>
  </section>
  </div>`;
}
function txRow(t, edit) {
  const c = cat(t.cat);
  return `<div class="item"><div class="row"><span class="ellip"><span class="swatch" style="background:${t.type === 'in' ? 'var(--in)' : esc(c.color)}"></span>${esc(t.desc)}</span><span class="amt ${t.type === 'in' ? 'in' : 'out'}">${t.type === 'in' ? '+' : '−'}${fmt(t.amt)}</span></div>
  <div class="row"><span class="mute">${esc(shortDate(t.date))} · ${t.type === 'in' ? 'Money in' : esc(c.name)}</span>${edit ? `<span class="row">${t.type === 'out' ? `<select class="small" style="width:auto;min-height:36px;padding:4px 8px" data-recat="${esc(t.id)}" aria-label="Category">${catOpts(t.cat)}</select>` : ''}<button class="link bad" data-a="deltx" data-id="${esc(t.id)}">Delete</button></span>` : ''}</div></div>`;
}
const catOpts = sel => cats().map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('');

/* ---------- Payslip sorter ---------- */
function payView() {
  const s = S(), net = sorterNet ?? s.sorter.net, share = sorterShare ?? s.sorter.share, ss = { ...s, sorter: { ...s.sorter, share } };
  const r = sortPay(net, ss);
  const max = Math.max(...Object.values(r.acc), 1);
  const colors = { 'PTSB': '#495057', 'Monzo': '#e8590c', 'Credit Union': '#2b8a3e', 'PTSB savings': '#0b6b62', 'Kai savings': '#b35c00', 'Kai An Post': '#a8235a', 'Nigeria': '#1f9d55', 'N26': '#1a5bbf', 'bunq': '#5b3df5' };
  const log = live('payslip').sort((a, b) => b.month.localeCompare(a.month));
  const cm = ymOf(today());
  return `${header('Payslip sorter', 'Type your net pay and it sorts itself')}
  <div class="grid">
  <section class="card">
    <label for="net">This month's net pay (€)</label>
    <input id="net" inputmode="decimal" value="${esc((net / 100).toFixed(2))}" data-live="net">
    <label>Share of leftover to PTSB savings (rest to N26)</label>
    <div class="pills">${[0.5, 0.6, 0.7].map(v => `<button data-a="share" data-id="${v}" class="${Math.abs(share - v) < .001 ? 'on' : ''}">${v * 100}%</button>`).join('')}<input aria-label="Custom share percent" style="width:90px" inputmode="numeric" value="${Math.round(share * 100)}" data-live="share"></div>
    <div class="gap"></div>
    <div class="row"><span>Commitments</span><b class="amt">${fmt(r.total)}</b></div>
    <div class="row"><span>Left over to split</span><b class="amt ${r.left < 0 ? 'out' : 'in'}">${fmt(r.left)}</b></div>
    ${r.left < 0 ? '<div class="alert bad"><span class="dot"></span><div><b>Over budget</b><div class="mute">Commitments are more than your pay this month</div></div></div>' : '<div class="alert good"><span class="dot"></span><div><b>All covered</b><div class="mute">' + fmt(r.toA) + ' to PTSB savings, ' + fmt(r.toB) + ' to N26</div></div></div>'}
  </section>
  <section class="card">
    <h2>Payday transfers</h2>
    <table><thead><tr><th>Account</th><th class="r">Amount</th><th class="r">%</th></tr></thead><tbody>
    ${ACCOUNTS.filter(a => r.acc[a]).map(a => `<tr><td><span class="swatch" style="background:${colors[a] || '#888'}"></span>${esc(a)}<div class="bar" style="height:6px"><i style="width:${Math.max(0, r.acc[a] / max * 100)}%;background:${colors[a] || '#888'}"></i></div></td><td class="r amt">${fmt(r.acc[a])}</td><td class="r mute">${net ? Math.round(r.acc[a] / net * 100) : 0}%</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="r amt">${fmt(Object.values(r.acc).reduce((a, b) => a + b, 0))}</td><td class="r">${Math.round(Object.values(r.acc).reduce((a, b) => a + b, 0)) === net ? '✓' : '!'}</td></tr>
    </tbody></table>
  </section>
  <form class="card" data-f="logpay">
    <h2>Log a payslip</h2>
    <div class="mute">Saves the month and adds each savings share to its pot's running total.</div>
    <div class="two"><div><label for="pm">Month</label><input id="pm" type="month" name="month" value="${esc(cm)}" required></div><div><label for="pd">Pay date</label><input id="pd" type="date" name="payDate" value="${esc(cm + '-' + pad(Math.min(s.payday, 28)))}"></div></div>
    <div class="two"><div><label for="pg">Gross pay (€)</label><input id="pg" name="gross" inputmode="decimal"></div><div><label for="po">Overtime (€)</label><input id="po" name="overtime" inputmode="decimal"></div></div>
    <label for="pn">Notes</label><input id="pn" name="notes">
    <div class="gap"></div><button class="pri wide">Log ${esc(fmt(net))} net pay</button>
  </form>
  <section class="card">
    <h2>Monthly log</h2>
    <div class="list">${log.map(p => `<div class="item"><div class="row"><b>${esc(monthName(p.month))}</b><span class="amt in">${fmt(p.net)}</span></div><div class="row"><span class="mute">${p.gross ? 'Gross ' + fmt(p.gross) + ' · ' : ''}${p.overtime ? 'Overtime ' + fmt(p.overtime) + ' · ' : ''}left over ${fmt(p.left)}</span><button class="link bad" data-a="delpay" data-id="${esc(p.id)}">Delete</button></div>${p.notes ? `<div class="mute">${esc(p.notes)}</div>` : ''}</div>`).join('') || '<div class="empty">No payslips logged yet.</div>'}</div>
  </section>
  <form class="card span" data-f="sorter">
    <details><summary>Edit monthly commitments</summary>
    <div class="mute">Change an amount or which account it is paid into. Leave the name empty to remove a line.</div>
    ${s.sorter.items.map((i, n) => `<div class="three" style="margin-top:8px"><input name="n${n}" value="${esc(i.name)}" aria-label="Item"><input name="a${n}" inputmode="decimal" value="${(i.amt / 100).toFixed(2)}" aria-label="Amount"><select name="c${n}" aria-label="Account">${ACCOUNTS.map(a => `<option${a === i.account ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div>`).join('')}
    <div class="three" style="margin-top:8px"><input name="newn" placeholder="New item" aria-label="New item"><input name="newa" inputmode="decimal" placeholder="€" aria-label="New amount"><select name="newc" aria-label="New account">${ACCOUNTS.map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
    <div class="gap"></div><button class="pri wide">Save commitments</button></details>
  </form>
  </div>`;
}

/* ---------- Pots ---------- */
function potsView() {
  const tot = savingsTotals();
  const potCard = p => {
    const bal = potBalance(p), ms = moves(p.id), cmv = ms.filter(m => ymOf(m.date) === ymOf(today())).reduce((a, m) => a + m.amt, 0);
    const isGoal = p.group === 'goal';
    const left = Math.max(0, (p.target || 0) - bal), ml = monthsLeft(p.by);
    const open = editing === p.id;
    return `<section class="card" style="border-top:6px solid ${esc(p.color)}">
      <div class="row top"><div class="ellip"><h3 style="color:${esc(p.color)}">${esc(p.name)}</h3><div class="mute">${esc(p.bank || (isGoal ? 'Goal' : 'Savings'))}</div></div><button class="link" data-a="editpot" data-id="${esc(p.id)}">${open ? 'Close' : 'Edit'}</button></div>
      <div class="big" style="color:${esc(p.color)}">${fmt(bal)}</div>
      ${isGoal && p.target ? `${bar(bal, p.target, p.color)}<div class="row"><span class="mute">${Math.round(pct(bal, p.target) * 100)}% of ${fmt(p.target)}</span><span class="mute">${left ? fmt(left) + ' to go' : 'Goal reached'}</span></div>
        ${left && p.by ? `<div class="alert info"><span class="dot"></span><div><b>Save ${fmt(Math.ceil(left / ml))} a month</b><div class="mute">to reach it by ${esc(new Date(p.by + 'T12:00:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' }))} (${ml} month${ml > 1 ? 's' : ''})</div></div></div>` : ''}` : `<div class="mute">${cmv ? `<span class="${cmv > 0 ? 'in' : 'out'}">${signed(cmv)}</span> this month · ` : ''}started at ${fmt(p.opening || 0)} on ${esc(shortDate(p.openingDate || today()))}</div>`}
      <form data-f="move" data-id="${esc(p.id)}" style="margin-top:8px"><div class="movegrid"><input name="amt" inputmode="decimal" placeholder="€ amount" aria-label="Amount" required><button class="pri" name="dir" value="in">Add</button><button name="dir" value="out">Take out</button></div></form>
      ${open ? potEditor(p, ms) : ''}
    </section>`;
  };
  const ch = tot.ch;
  return `${header('Pots', 'Running totals of everything you save')}
  <div class="grid">
  <section class="hero" style="background:#1f9d55">
    <div style="font-size:14px;opacity:.92">Saved in total</div><div class="big num">${fmt(tot.total)}</div>
    <div class="stats"><div><span>Savings pots</span><b>${fmt(tot.savTotal)}</b></div><div><span>2027 goals</span><b>${fmt(tot.goalTotal)}</b></div><div><span>52 weeks</span><b>${fmt(ch.saved)}</b></div></div>
  </section>
  ${pots().length && !pots().some(p => p.opening) ? '<div class="note info span">First time here? Tap Edit on each pot and type its current balance. From then on the app keeps the running total for you.</div>' : ''}
  </div>
  <h2 style="margin:18px 0 10px">Savings accounts</h2><div class="grid">${tot.sav.map(potCard).join('')}</div>
  <h2 style="margin:18px 0 10px">Monzo goals for 2027 <span class="mute">${fmt(tot.goalTotal)} of ${fmt(tot.goals.reduce((a, p) => a + (p.target || 0), 0))}</span></h2><div class="grid">${tot.goals.map(potCard).join('')}</div>
  <h2 style="margin:18px 0 10px">52-week savings challenge</h2>
  <div class="grid"><section class="card span">
    <div class="row top"><div><div class="big in">${fmt(ch.saved)}</div><div class="mute">of ${fmt(ch.total)} · ${fmt(ch.total - ch.saved)} to go</div></div>
    <span class="pill ${ch.saved >= ch.dueSoFar ? 'good' : 'warn'}">${!ch.started ? 'Starts ' + esc(shortDate(S().challenge.start)) : ch.saved >= ch.dueSoFar ? 'On track' : fmt(ch.dueSoFar - ch.saved) + ' behind'}</span></div>
    ${bar(ch.saved, ch.total, '#1f9d55')}
    <div class="mute" style="margin:8px 0">Every Friday from ${esc(shortDate(S().challenge.start))}: week 1 is ${fmt(S().challenge.step)}, then ${fmt(S().challenge.step)} more each week. Tap a week when you've put it aside.${ch.next ? ` Next: week ${ch.next.n}, ${fmt(ch.next.amt)} on ${esc(shortDate(ch.next.date))}.` : ''}</div>
    <div class="weeks">${ch.weeks.map(w => `<button data-a="week" data-id="${w.n}" class="${w.done ? 'done' : w.due ? 'due' : ''}" aria-pressed="${w.done}" aria-label="Week ${w.n}, ${fmt(w.amt)}, ${shortDate(w.date)}"><b>${w.n}</b>${fmt0(w.amt)}</button>`).join('')}</div>
  </section>
  <form class="card" data-f="newpot"><h2>Add a pot</h2>
    <label for="np">Name</label><input id="np" name="name" required>
    <div class="two"><div><label for="ng">Type</label><select id="ng" name="group"><option value="savings">Savings account</option><option value="goal">Goal with a target</option></select></div><div><label for="nb">Bank</label><input id="nb" name="bank"></div></div>
    <div class="two"><div><label for="nt">Target (€, goals)</label><input id="nt" name="target" inputmode="decimal"></div><div><label for="nd">Target date</label><input id="nd" type="date" name="by"></div></div>
    <label for="no">Current balance (€)</label><input id="no" name="opening" inputmode="decimal">
    <div class="gap"></div><button class="pri wide">Add pot</button></form>
  </div>`;
}
function potEditor(p, ms) {
  return `<form data-f="pot" data-id="${esc(p.id)}" style="margin-top:12px;border-top:1px solid var(--line);padding-top:6px">
    <label>Name</label><input name="name" value="${esc(p.name)}" required>
    <div class="two"><div><label>Current balance on (date)</label><input type="date" name="openingDate" value="${esc(p.openingDate || today())}"></div><div><label>Balance that day (€)</label><input name="opening" inputmode="decimal" value="${((p.opening || 0) / 100).toFixed(2)}"></div></div>
    <div class="mute">Moves dated before that day are not counted twice: type the balance after them.</div>
    ${p.group === 'goal' ? `<div class="two"><div><label>Target (€)</label><input name="target" inputmode="decimal" value="${((p.target || 0) / 100).toFixed(2)}"></div><div><label>Target date</label><input type="date" name="by" value="${esc(p.by || '')}"></div></div>` : ''}
    <label>Colour</label><div class="pills">${PALETTE.map(([c]) => `<label class="check" style="margin:0"><input type="radio" name="color" value="${c}"${c === p.color ? ' checked' : ''}><span class="swatch" style="background:${c};width:22px;height:22px"></span></label>`).join('')}</div>
    <div class="gap"></div><div class="two"><button class="pri">Save</button><button type="button" class="link bad" data-a="delpot" data-id="${esc(p.id)}">Delete pot</button></div>
    <h3 style="margin-top:12px">History</h3>
    <div class="list">${ms.map(m => `<div class="item row"><span class="mute">${esc(shortDate(m.date))} · ${esc(m.note || (m.amt > 0 ? 'Added' : 'Taken out'))}</span><span class="row"><b class="amt ${m.amt > 0 ? 'in' : 'out'}">${signed(m.amt)}</b>${m.payslip ? '' : `<button type="button" class="link bad" data-a="delmove" data-id="${esc(m.id)}" aria-label="Delete">✕</button>`}</span></div>`).join('') || '<div class="empty">No moves yet.</div>'}</div>
  </form>`;
}

/* ---------- Treats ---------- */
function treatsView() {
  const s = S(), cm = ymOf(today()), pm = addMonths(cm, -1);
  const now = txIn(cm).filter(t => t.type === 'out'), prev = txIn(pm).filter(t => t.type === 'out');
  const treatCats = s.cats.filter(c => c.treat);
  const tNow = now.filter(t => cat(t.cat).treat), tPrev = prev.filter(t => cat(t.cat).treat);
  const dayOfMonth = new Date().getDate();
  const prevSameDay = tPrev.filter(t => +t.date.slice(8) <= dayOfMonth);
  const wk = weekStart(today());
  const weekSpend = txs().filter(t => t.type === 'out' && t.date >= wk && cat(t.cat).spend);
  const wSum = sumOut(weekSpend), allowance = s.weeklyAllowance;
  const daysInWeekLeft = 7 - ((new Date().getDay() + 6) % 7);
  const small = now.filter(t => t.amt < s.smallSpend), smallPrev = prev.filter(t => t.amt < s.smallSpend);
  const coffee = tNow.filter(t => t.cat === 'coffee');
  return `${header('Treats', 'Unplanned spending: coffee, takeaways and the little things')}
  <div class="grid">
  <section class="hero" style="background:#e8590c">
    <div style="font-size:14px;opacity:.92">Spending money left this week</div>
    <div class="big num">${wSum > allowance ? fmt(wSum - allowance) + ' over' : fmt(allowance - wSum)}</div>
    <div style="font-size:14px;opacity:.92">${fmt(wSum)} of your ${fmt(allowance)} weekly allowance · ${daysInWeekLeft} day${daysInWeekLeft > 1 ? 's' : ''} left</div>
    <div class="bar ${wSum > allowance ? 'over' : ''}"><i style="width:${Math.min(100, pct(wSum, allowance) * 100)}%"></i></div>
    <div class="stats"><div><span>Treats this month</span><b>${fmt(sumOut(tNow))}</b></div><div><span>Same point last month</span><b>${fmt(sumOut(prevSameDay))}</b></div><div><span>Last month total</span><b>${fmt(sumOut(tPrev))}</b></div></div>
  </section>
  <section class="card">
    <h2>This month vs last month</h2>
    <table><thead><tr><th>Treat</th><th class="r">Times</th><th class="r">Now</th><th class="r">Last</th></tr></thead><tbody>
    ${treatCats.map(c => { const a = tNow.filter(t => t.cat === c.id), b = tPrev.filter(t => t.cat === c.id), sa = sumOut(a), sb2 = sumOut(b); return `<tr><td><span class="swatch" style="background:${esc(c.color)}"></span>${esc(c.name)}</td><td class="r">${a.length}</td><td class="r amt ${sb2 && sa > sb2 ? 'out' : ''}">${fmt(sa)}</td><td class="r mute">${fmt(sb2)}</td></tr>`; }).join('')}
    </tbody></table>
    ${coffee.length ? `<div class="alert info"><span class="dot"></span><div><b>${coffee.length} coffee${coffee.length > 1 ? 's' : ''} this month, ${fmt(Math.round(sumOut(coffee) / coffee.length))} each on average</b><div class="mute">Halving them would keep about ${fmt(Math.round(sumOut(coffee) / dayOfMonth * 30 / 2))} a month for your goals</div></div></div>` : ''}
  </section>
  <section class="card">
    <h2>Small spends under ${fmt(s.smallSpend)}</h2>
    <div class="big">${fmt(sumOut(small))}</div>
    <div class="mute">${small.length} small payment${small.length === 1 ? '' : 's'} this month · ${fmt(sumOut(smallPrev))} from ${smallPrev.length} last month</div>
    <div class="mute" style="margin-top:6px">These add up quietly, whatever their category.</div>
  </section>
  <section class="card span">
    <h2>Recent treats</h2>
    <div class="list">${tNow.slice(0, 15).map(t => txRow(t)).join('') || '<div class="empty">No treats logged this month.</div>'}</div>
  </section>
  </div>`;
}

/* ---------- Add ---------- */
function addView() {
  const d = draft || { type: 'out', amt: '', desc: '', date: today(), cat: '' };
  return `${header('Add', 'Type it, upload a bank CSV or snap a receipt')}
  <div class="seg" role="tablist">${[['type', 'Type'], ['csv', 'Bank CSV'], ['receipt', 'Receipt']].map(([k, n]) => `<button role="tab" aria-selected="${addMode === k}" data-a="addmode" data-id="${k}" class="${addMode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="grid">
  ${addMode === 'type' ? `<form class="card" data-f="tx">
    <div class="seg"><button type="button" data-a="txtype" data-id="out" class="${d.type === 'out' ? 'on' : ''}">Money out</button><button type="button" data-a="txtype" data-id="in" class="${d.type === 'in' ? 'on' : ''}">Money in</button></div>
    <label for="ta">Amount (€)</label><input id="ta" name="amt" inputmode="decimal" required value="${esc(d.amt)}" autocomplete="off">
    <label for="td">What was it?</label><input id="td" name="desc" required value="${esc(d.desc)}" placeholder="e.g. Costa coffee" data-live="desc" autocomplete="off">
    ${d.type === 'out' ? `<label for="tc">Category</label><select id="tc" name="cat"><option value="">Sort it for me${d.desc ? ' (' + esc(cat(guessCat(d.desc)).name) + ')' : ''}</option>${catOpts(d.cat)}</select>` : ''}
    <label for="tt">Date</label><input id="tt" type="date" name="date" required value="${esc(d.date)}">
    <div class="gap"></div><button class="pri wide">Save</button>
  </form>` : ''}
  ${addMode === 'csv' ? `<section class="card span">
    <h2>Upload a bank CSV</h2>
    <div class="mute">Export a statement as CSV from Monzo, PTSB, Revolut, N26 or bunq, then pick the file. Rows that are already in the app are skipped.</div>
    <label for="file">CSV file</label><input type="file" id="file" accept=".csv,text/csv">
    ${csv ? csvView() : ''}
  </section>` : ''}
  ${addMode === 'receipt' ? `<section class="card">
    <h2>Snap a receipt</h2>
    <div class="mute">Read on this phone, free; the photo is not uploaded anywhere. It works best with a flat receipt in good light. Check the numbers before saving.</div>
    <label for="photo">Receipt photo</label><input type="file" id="photo" accept="image/*" capture="environment">
    <div class="mute" id="rmsg" style="margin-top:8px">${esc(receiptMsg)}</div>
  </section>` : ''}
  </div>`;
}
function csvView() {
  const n = csv.rows.filter(r => r.on).length;
  return `<div class="note info" style="margin-top:12px">${esc(csv.msg)}</div>
  <div class="list">${csv.rows.map((r, i) => `<div class="item"><label class="check" style="margin:0"><input type="checkbox" data-row="${i}"${r.on ? ' checked' : ''}><span class="ellip" style="flex:1">${esc(shortDate(r.date))} · ${esc(r.desc)}${r.dup ? ' <span class="warn">(already in)</span>' : ''}</span><b class="amt ${r.type === 'in' ? 'in' : 'out'}">${r.type === 'in' ? '+' : '−'}${fmt(r.amt)}</b></label>${r.type === 'out' ? `<select data-rowcat="${i}" aria-label="Category" style="margin-top:6px">${catOpts(r.cat)}</select>` : ''}</div>`).join('')}</div>
  <div class="gap"></div><div class="two"><button class="pri" data-a="import">Import ${n}</button><button data-a="cancelcsv">Cancel</button></div>`;
}

/* ---------- History ---------- */
function listView() {
  const l = txIn(ym), by = spentBy(l);
  return `${header('History', 'Every transaction, month by month')}${monthSwitch()}
  <div class="grid">
  <section class="card"><div class="row"><div><div class="mute">Spent</div><div class="big out">${fmt(sumOut(l))}</div></div><div style="text-align:right"><div class="mute">Money in</div><div class="big in">${fmt(l.filter(t => t.type === 'in').reduce((a, t) => a + t.amt, 0))}</div></div></div>
    <div class="list" style="margin-top:10px">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const c = cat(id); return `<div class="item"><div class="row"><span><span class="swatch" style="background:${esc(c.color)}"></span>${esc(c.name)}</span><b class="amt">${fmt(v)}</b></div>${c.budget ? bar(v, c.budget, c.color) + `<div class="mute">${fmt(c.budget)} limit</div>` : ''}</div>`; }).join('') || '<div class="empty">Nothing spent this month.</div>'}</div>
  </section>
  <section class="card"><div class="row"><h2>Transactions</h2>${l.length ? '<button class="link" data-a="export">Export CSV</button>' : ''}</div>
    <div class="mute">Change a category and the app remembers it for that shop next time.</div>
    <div class="list">${l.map(t => txRow(t, true)).join('') || '<div class="empty">No transactions this month.</div>'}</div></section>
  </div>`;
}

/* ---------- Settings ---------- */
function settingsView() {
  const s = S();
  return `${header('Settings', 'Budgets, allowances and your account')}
  <form class="grid" data-f="settings">
  <section class="card">
    <h2>Account and sync</h2>
    ${SYNC ? `<div>Signed in as <b>${esc(user?.email)}</b></div><div class="mute">Your data syncs between your iPhone and iPad through your own Supabase database.</div><div class="gap"></div><div class="two"><button type="button" data-a="syncnow">Sync now</button><button type="button" data-a="signout">Sign out</button></div>` : '<div class="note">Sync is not set up yet, so data stays on this device only.</div>'}
    <h2 style="margin-top:16px">Allowances</h2>
    <div class="two"><div><label for="wa">Weekly Spending allowance (€)</label><input id="wa" name="weeklyAllowance" inputmode="decimal" value="${(s.weeklyAllowance / 100).toFixed(2)}"></div><div><label for="ss">Small spend is under (€)</label><input id="ss" name="smallSpend" inputmode="decimal" value="${(s.smallSpend / 100).toFixed(2)}"></div></div>
    <div class="two"><div><label for="pdy">Payday (day of month)</label><input id="pdy" name="payday" inputmode="numeric" value="${s.payday}"></div><div><label for="cs">52-week challenge starts</label><input id="cs" type="date" name="chStart" value="${esc(s.challenge.start)}"></div></div>
    <h2 style="margin-top:16px">Backup</h2>
    <div class="two"><button type="button" data-a="backup">Download backup</button><label class="check" style="margin:0"><span class="link" style="color:var(--acc);font-weight:600">Restore backup</span><input type="file" id="restore" accept=".json,application/json" style="position:absolute;opacity:0;width:1px"></label></div>
  </section>
  <section class="card">
    <h2>Categories and monthly limits</h2>
    <div class="mute">Treat = unplanned spending (shows on Treats). Weekly = counts toward the weekly allowance. Alerts appear at 80% of a limit.</div>
    <table><thead><tr><th>Category</th><th>Limit €</th><th>Treat</th><th>Weekly</th></tr></thead><tbody>
    ${s.cats.map((c, i) => `<tr><td><input name="cn${i}" value="${esc(c.name)}" aria-label="Category name"></td><td><input name="cb${i}" inputmode="decimal" placeholder="None" value="${c.budget ? (c.budget / 100).toFixed(2) : ''}" aria-label="${esc(c.name)} monthly limit" style="max-width:100px"></td><td><input type="checkbox" name="ct${i}"${c.treat ? ' checked' : ''} aria-label="${esc(c.name)} is a treat"></td><td><input type="checkbox" name="cw${i}"${c.spend ? ' checked' : ''} aria-label="${esc(c.name)} counts toward weekly allowance"></td></tr>`).join('')}
    </tbody></table>
    <label for="newcat">Add a category</label><input id="newcat" name="newcat" placeholder="e.g. Haircuts">
  </section>
  <div class="span"><button class="pri wide">Save settings</button></div>
  </form>`;
}

/* ---------- Login ---------- */
let loginMsg = '', loginMode = 'in';
function loginView() {
  return `<main><form class="card login" data-f="login">
    <img class="logo" src="icons/icon-192.png" alt="">
    <h1>${loginMode === 'in' ? 'Sign in to Pots' : 'Create your login'}</h1>
    <div class="mute">${loginMode === 'in' ? 'Use the same email and password on your iPhone and iPad.' : 'Do this once. Then use the same login on your other device.'}</div>
    <label for="em">Email</label><input id="em" type="email" name="email" autocomplete="username" required>
    <label for="pw">Password</label><input id="pw" type="password" name="password" autocomplete="${loginMode === 'in' ? 'current-password' : 'new-password'}" minlength="8" required>
    <div class="gap"></div><button class="pri wide">${loginMode === 'in' ? 'Sign in' : 'Create login'}</button>
    <button type="button" class="link wide" data-a="loginmode">${loginMode === 'in' ? 'First time? Create your login' : 'Already have a login? Sign in'}</button>
    ${loginMsg ? `<div class="note" style="margin-top:10px">${esc(loginMsg)}</div>` : ''}
  </form></main>`;
}

/* ---------- CSV import ---------- */
function parseCSV(text) {
  const first = text.split('\n')[0], sep = (first.split(';').length > first.split(',').length) ? ';' : ',';
  const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; } else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  return out.filter(r => r.some(x => x.trim()));
}
function isoDate(s) {
  s = String(s || '').trim(); let m = s.match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m && +m[2] <= 12 && +m[1] <= 31) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(+m[2]) + '-' + pad(+m[1]);
  m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/); if (m) { const d = new Date(m[1] + ' ' + m[2] + ' ' + m[3]); if (!isNaN(d)) return isoOf(d); }
  return null;
}
function loadCSV(text) {
  const rows = parseCSV(text.replace(/^\uFEFF/, ''));
  const h = (rows.shift() || []).map(x => x.trim().toLowerCase());
  const find = (...ks) => { for (const k of ks) { const i = h.findIndex(x => x === k); if (i >= 0) return i; } for (const k of ks) { const i = h.findIndex(x => x.includes(k)); if (i >= 0) return i; } return -1; };
  const iD = find('date', 'completed date', 'transaction date', 'posted transactions date', 'started date', 'booking date');
  const iName = find('name', 'payee', 'merchant', 'counterparty', 'partner name');
  const iT = find('description', 'details', 'narrative', 'reference', 'transaction details', 'payment reference');
  const iA = find('amount', 'amount (eur)', 'local amount');
  const iOut = find('debit', 'money out', 'paid out', 'debit amount'), iIn = find('credit', 'money in', 'paid in', 'credit amount');
  const iF = h.indexOf('fee'), iS = h.findIndex(x => x === 'state' || x === 'status');
  const single = iOut < 0 && iIn < 0;
  if (iD < 0 || (iT < 0 && iName < 0) || (single && iA < 0)) { csv = { rows: [], msg: 'This file has no date, description and amount columns I recognise. Try the CSV export option in your banking app.' }; return render(); }
  const have = {}; for (const t of txs()) { const k = t.date + t.type + t.amt; have[k] = (have[k] || 0) + 1; }
  const list = [];
  for (const r of rows) {
    const date = isoDate(r[iD]); if (!date) continue;
    if (iS >= 0 && /pending|revert|declin|fail/i.test(r[iS])) continue;
    let v = single ? cents(r[iA]) : (iIn >= 0 ? Math.abs(cents(r[iIn])) : 0) - (iOut >= 0 ? Math.abs(cents(r[iOut])) : 0);
    if (iF >= 0) v -= Math.abs(cents(r[iF]));
    if (!v) continue;
    const name = (iName >= 0 ? r[iName] : '') || '', det = (iT >= 0 ? r[iT] : '') || '';
    const desc = (name.trim() || det.trim() || 'Bank transaction').slice(0, 80);
    const type = v > 0 ? 'in' : 'out', amt = Math.abs(v), k = date + type + amt, dup = have[k] > 0; if (dup) have[k]--;
    const isTransfer = /\bpot\b|transfer|savings|to self|top.?up|n26|bunq|ptsb|monzo|revolut|credit union/i.test(name + ' ' + det);
    list.push({ date, desc, type, amt, cat: type === 'out' ? guessCat(name + ' ' + det) : '', dup, on: !dup && type === 'out' && !isTransfer, transfer: isTransfer });
  }
  list.sort((a, b) => b.date.localeCompare(a.date));
  csv = { rows: list, msg: list.length + ' rows found. Money in and moves between your own accounts are unticked, so pay and pot transfers are not counted as spending. Check the categories, then import.' };
  render();
}

/* ---------- Receipt reading (Tesseract, on the device) ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load')); document.head.appendChild(s); }); }
async function shrink(file) {
  const img = await createImageBitmap(file).catch(() => null); if (!img) return file;
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.3)'; g.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}
function parseReceipt(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const money = l => [...l.replace(/(\d)\s*[,.]\s*(\d{2})(?!\d)/g, '$1.$2').matchAll(/(\d{1,5}\.\d{2})(?!\d)/g)].map(m => Math.round(parseFloat(m[1]) * 100));
  let total = 0;
  for (const l of lines) {
    if (/sub.?total|vat|tax|change|saving|discount|points/i.test(l)) continue;
    if (/total|amount due|to pay|balance due|grand|card|visa|mastercard|debit|contactless|€\s*\d/i.test(l)) { const v = money(l); if (v.length) total = Math.max(...v) > total && /total|due|pay/i.test(l) ? Math.max(...v) : (total || Math.max(...v)); }
  }
  if (!total) { const all = lines.flatMap(money).filter(v => v < 500000); if (all.length) total = Math.max(...all); }
  let date = null; for (const l of lines) { const m = l.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m) { date = isoDate(m[0]); if (date) break; } }
  const merchant = (lines.find(l => /[a-z]{3,}/i.test(l) && !/receipt|invoice|tel|www|vat|^\d/i.test(l)) || 'Receipt').replace(/[^\w&'.\- ]/g, '').trim().slice(0, 60);
  return { total, date, merchant };
}
async function readReceipt(file) {
  receiptMsg = 'Getting the reader ready (first time only, about 10 MB)…'; render();
  try {
    if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    receiptMsg = 'Reading the receipt…'; render();
    const img = await shrink(file);
    const { data } = await window.Tesseract.recognize(img, 'eng');
    const r = parseReceipt(data.text || '');
    if (!r.total) throw new Error('no total');
    draft = { type: 'out', amt: (r.total / 100).toFixed(2), desc: r.merchant, date: r.date && r.date <= today() ? r.date : today(), cat: guessCat(r.merchant) };
    receiptMsg = ''; addMode = 'type'; render(); toast('Receipt read. Check the amount, then Save.');
  } catch (e) {
    receiptMsg = e.message === 'load' ? 'Could not download the receipt reader. Check your internet connection and try again.' : 'Could not find a total on that photo. Try again closer up, or type it in.';
    render();
  }
}

/* ---------- Subscriptions ---------- */
// Each subscription is a record of kind 'sub'. Logos are small pictures kept inside the record
// (or a web address for a site's icon), so they sync like everything else.
const CYCLES = { week: ['Weekly', 'a week'], month: ['Monthly', 'a month'], quarter: ['Every 3 months', 'every 3 months'], half: ['Every 6 months', 'every 6 months'], year: ['Yearly', 'a year'] };
const PER_MONTH = { week: 52 / 12, month: 1, quarter: 1 / 3, half: 1 / 6, year: 1 / 12 };
const REMIND_CHOICES = [0, 1, 2, 3, 5, 7, 14];
const remindLabel = n => n === 0 ? 'On the day' : n === 1 ? '1 day before' : n + ' days before';
// Websites used to find a logo when one isn't uploaded.
const SUB_PRESETS = [
  ['Netflix', 'netflix.com', 'bills'], ['Spotify', 'spotify.com', 'bills'], ['Disney+', 'disneyplus.com', 'bills'], ['Prime Video', 'primevideo.com', 'bills'],
  ['Apple / iCloud', 'apple.com', 'bills'], ['YouTube Premium', 'youtube.com', 'bills'], ['Google One', 'one.google.com', 'bills'], ['NOW', 'nowtv.com', 'bills'],
  ['Xbox Game Pass', 'xbox.com', 'fun'], ['PlayStation Plus', 'playstation.com', 'fun'], ['Audible', 'audible.com', 'fun'], ['ChatGPT', 'chatgpt.com', 'bills'],
  ['Claude', 'claude.ai', 'bills'], ['Microsoft 365', 'microsoft.com', 'bills'], ['Flyefit', 'flyefit.ie', 'fun'], ['Virgin Media', 'virginmedia.ie', 'bills']
];
const ACCOUNT_SITES = { 'PTSB': 'ptsb.ie', 'PTSB savings': 'ptsb.ie', 'Monzo': 'monzo.com', 'N26': 'n26.com', 'bunq': 'bunq.com', 'Credit Union': 'creditunion.ie', 'Kai An Post': 'anpost.com', 'Revolut': 'revolut.com', 'AIB': 'aib.ie', 'Bank of Ireland': 'bankofireland.com' };
const siteIcon = domain => 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(String(domain).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''));
const cleanSite = s => String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');

// Side hustles: each subscription can belong to one (field 'hustle'); none means Personal.
// A hustle's paying account and logo live in settings.hustles[id] so they sync.
const HUSTLES = [
  { id: 'clc', name: 'Closing Line Cap', color: '#1a5bbf' },
  { id: 'kickvector', name: 'KickVector', color: '#2b8a3e' },
  { id: 'tickwit', name: 'Tickwit', color: '#b35c00' }
];
const HUSTLE_PRESETS = [
  ['Supabase', 'supabase.com', 'bills'], ['Vercel', 'vercel.com', 'bills'], ['Netlify', 'netlify.com', 'bills'], ['GitHub', 'github.com', 'bills'],
  ['Cloudflare', 'cloudflare.com', 'bills'], ['Domain name', 'namecheap.com', 'bills'], ['Google Workspace', 'workspace.google.com', 'bills'], ['Claude', 'claude.ai', 'bills'],
  ['ChatGPT', 'chatgpt.com', 'bills'], ['OpenAI API', 'openai.com', 'bills'], ['Canva', 'canva.com', 'bills'], ['Stripe', 'stripe.com', 'bills']
];
const hustleOf = s => HUSTLES.find(h => h.id === (s && s.hustle)) || null;
const hustleSet = id => ((S().hustles || {})[id]) || {};
const hustleLogo = h => hustleSet(h.id).logo || (hustleSet(h.id).site ? siteIcon(hustleSet(h.id).site) : '');
const hustleAcct = h => hustleSet(h.id).account || '';

let subEditing = null, subDraftLogo = null, subFilter = 'all', subPreset = null, subMode = 'personal', subNewHustle = '';

const subs = () => live('sub').sort((a, b) => (a.paused - b.paused) || nextDue(a).localeCompare(nextDue(b)) || a.name.localeCompare(b.name));
const personalSubs = () => subs().filter(s => !hustleOf(s));
const hustleSubs = id => subs().filter(s => s.hustle === id);
const subAccounts = () => [...new Set([...ACCOUNTS.filter(a => a !== 'Nigeria'), 'Revolut', ...(S().subAccounts || []), ...live('sub').map(x => x.account).filter(Boolean)])];
// Payment day n cycles after the first payment date, keeping the same day of the month (31st -> 30th, 28th...).
function dueAfter(first, cycle, n) {
  const d = new Date(first + 'T12:00:00');
  if (cycle === 'week') { d.setDate(d.getDate() + 7 * n); return isoOf(d); }
  const months = { month: 1, quarter: 3, half: 6, year: 12 }[cycle] * n, day = d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
  t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return isoOf(t);
}
// Next payment on or after a date (today by default).
function nextDue(s, from = today()) {
  if (!s.first) return '9999-12-31';
  let n = 0, d = s.first;
  while (d < from && n < 5000) d = dueAfter(s.first, s.cycle, ++n);
  return d;
}
function paymentsBetween(s, from, to) {
  const out = []; if (!s.first) return out;
  for (let n = 0, d = s.first; d <= to && n < 5000; d = dueAfter(s.first, s.cycle, ++n)) if (d >= from) out.push(d);
  return out;
}
const daysUntil = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
const whenText = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? (-n) + ' days ago' : 'in ' + n + ' days';
const monthlyCost = s => Math.round(s.amt * (PER_MONTH[s.cycle] || 1));
const subPaidId = (s, date) => 't-sub-' + s.id + '-' + date;
// Subscriptions whose reminder window has opened (and that aren't logged as paid yet).
function subsDueSoon(list = subs()) {
  return list.filter(s => !s.paused).map(s => ({ s, d: nextDue(s), n: daysUntil(nextDue(s)) }))
    .filter(x => x.n <= (x.s.remind ?? 3) && !get(subPaidId(x.s, x.d)));
}
function logoFor(name, logo, color) {
  const letter = esc((String(name).trim()[0] || '?').toUpperCase());
  return `<span class="logo" style="background:${esc(color || '#5b3df5')};color:#fff"><b>${letter}</b>${logo ? `<img src="${esc(logo)}" alt="" referrerpolicy="no-referrer" onload="this.className='ok'" onerror="this.remove()">` : ''}</span>`;
}
const acctLogo = a => (S().acctLogos || {})[a] || (ACCOUNT_SITES[a] ? siteIcon(ACCOUNT_SITES[a]) : '');
const acctChip = a => a ? `<span class="acct">${logoFor(a, acctLogo(a), '#495057')}${esc(a)}</span>` : '';

const subSwitch = () => `<div class="seg" role="group" aria-label="Whose subscriptions">${[['personal', 'Personal'], ['hustles', 'Side hustles']].map(([k, n]) => `<button data-a="submode" data-id="${k}" class="${subMode === k ? 'on' : ''}" aria-pressed="${subMode === k}">${n}</button>`).join('')}</div>`;
function subsView() {
  return `${header('Subscriptions', 'What renews, and when')}${subSwitch()}${subMode === 'hustles' ? hustlesView() : personalSubsView()}`;
}
function personalSubsView() {
  const all = personalSubs(), on = all.filter(s => !s.paused);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0);
  const end30 = isoOf(new Date(Date.now() + 30 * 864e5));
  const next30 = on.reduce((a, s) => a + paymentsBetween(s, today(), end30).length * s.amt, 0);
  const soon = subsDueSoon(all);
  const byAcct = {}; for (const s of on) byAcct[s.account || 'Not set'] = (byAcct[s.account || 'Not set'] || 0) + monthlyCost(s);
  const shown = subFilter === 'all' ? all : all.filter(s => (s.account || 'Not set') === subFilter);
  return `<div class="grid">
  <section class="hero" style="background:#0b6b62">
    <div style="font-size:14px;opacity:.92">Subscriptions cost you</div>
    <div class="big num">${fmt(month)}<span style="font-size:20px;font-weight:600"> a month</span></div>
    <div style="font-size:14px;opacity:.92">${fmt(month * 12)} a year · ${on.length} active${all.length > on.length ? ', ' + (all.length - on.length) + ' paused' : ''}</div>
    <div class="stats"><div><span>Next 30 days</span><b>${fmt(next30)}</b></div><div><span>Due soon</span><b>${soon.length}</b></div><div><span>Next one</span><b>${on.length ? esc(shortDate(nextDue(on[0]))) : '–'}</b></div></div>
  </section>
  <section class="card">
    <h2>Reminders</h2>
    ${soon.map(({ s, d, n }) => `<div class="alert ${n <= 1 ? 'warn' : 'info'}"><span class="dot"></span><div style="flex:1;min-width:0"><b>${esc(s.name)} ${fmt(s.amt)} ${whenText(n)}</b><div class="mute">${esc(shortDate(d))}${s.account ? ' · from ' + esc(s.account) : ''}</div></div><button class="small" data-a="subpaid" data-id="${esc(s.id)}">Paid</button></div>`).join('') || '<div class="alert good"><span class="dot"></span><div><b>Nothing due right now</b><div class="mute">Each subscription warns you here as many days ahead as you choose</div></div></div>'}
    <div class="gap"></div>
    <div class="mute">To get a notification on your phone, add the reminders to your Calendar. Each payment gets an alert at your chosen lead time and repeats with the subscription.</div>
    <div class="two" style="margin-top:8px"><div><label for="rt">Alert time</label><input id="rt" type="time" value="${esc(S().remindTime || '09:00')}" data-live="remindtime"></div><div style="align-self:end"><button class="pri wide" data-a="subcal" data-id="" ${on.length ? '' : 'disabled'}>Add all to Calendar</button></div></div>
  </section>
  <section class="card">
    <h2>Paid from</h2>
    <div class="list">${Object.entries(byAcct).sort((a, b) => b[1] - a[1]).map(([a, v]) => `<div class="item row"><button class="link acctbtn" data-a="subfilter" data-id="${esc(subFilter === a ? 'all' : a)}" aria-pressed="${subFilter === a}">${acctChip(a)}</button><span class="amt">${fmt(v)}<span class="mute"> /mo</span></span></div>`).join('') || '<div class="empty">Add a subscription to see which account pays for what.</div>'}</div>
    <details style="margin-top:6px"><summary>Account logos</summary>
      <div class="mute">Upload a logo for an account, or leave it to use the bank's own website icon.</div>
      ${subAccounts().map(a => `<div class="item row" style="padding:6px 0">${acctChip(a)}<span class="row"><label class="link filebtn">Upload<input type="file" accept="image/*" data-acctlogo="${esc(a)}"></label>${(S().acctLogos || {})[a] ? `<button class="link bad" data-a="acctlogodel" data-id="${esc(a)}">Reset</button>` : ''}</span></div>`).join('')}
      <form data-f="newacct" class="two" style="margin-top:8px"><input name="name" placeholder="Another card or account" aria-label="New account" required><button>Add account</button></form>
    </details>
  </section>
  </div>
  <div class="row" style="margin:18px 0 10px"><h2 style="margin:0">Your subscriptions ${subFilter !== 'all' ? `<span class="mute">from ${esc(subFilter)}</span>` : ''}</h2>${subFilter !== 'all' ? '<button class="link" data-a="subfilter" data-id="all">Show all</button>' : `<button class="link" data-a="subedit" data-id="new" data-h="">+ Add</button>`}</div>
  <div class="grid">
  ${subEditing === 'new' && !subNewHustle ? subEditor(null) : ''}
  ${shown.map(s => subEditing === s.id ? subEditor(s) : subCard(s)).join('')}
  ${!all.length && !(subEditing === 'new' && !subNewHustle) ? `<section class="card span"><div class="empty">No subscriptions yet. Tap + Add, or pick one:</div><div class="pills" style="margin-top:8px">${SUB_PRESETS.slice(0, 8).map(([n]) => `<button data-a="subpreset" data-id="${esc(n)}" data-h="">${esc(n)}</button>`).join('')}</div></section>` : ''}
  </div>`;
}
function hustlesView() {
  const all = subs().filter(hustleOf), on = all.filter(s => !s.paused);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0), soon = subsDueSoon(all);
  return `<div class="grid">
  <section class="hero" style="background:#1b1840">
    <div style="font-size:14px;opacity:.92">Side hustles cost you</div>
    <div class="big num">${fmt(month)}<span style="font-size:20px;font-weight:600"> a month</span></div>
    <div style="font-size:14px;opacity:.92">${fmt(month * 12)} a year · ${on.length} active · ${soon.length} due soon</div>
    <div class="stats">${HUSTLES.map(h => `<div><span>${esc(h.name)}</span><b>${fmt(hustleSubs(h.id).filter(s => !s.paused).reduce((a, s) => a + monthlyCost(s), 0))}</b></div>`).join('')}</div>
  </section>
  </div>
  ${HUSTLES.map(hustleSection).join('')}`;
}
function hustleSection(h) {
  const list = hustleSubs(h.id), on = list.filter(s => !s.paused), soon = subsDueSoon(list), acct = hustleAcct(h), set = hustleSet(h.id);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0);
  const end30 = isoOf(new Date(Date.now() + 30 * 864e5));
  const next30 = on.reduce((a, s) => a + paymentsBetween(s, today(), end30).length * s.amt, 0);
  const adding = subEditing === 'new' && subNewHustle === h.id;
  return `<div class="hustlehead" id="hustle-${h.id}">${logoFor(h.name, hustleLogo(h), h.color)}<div class="ellip" style="flex:1"><h2 style="margin:0">${esc(h.name)}</h2><div class="mute">${fmt(month)} a month · ${fmt(month * 12)} a year · ${on.length} active${list.length > on.length ? ', ' + (list.length - on.length) + ' paused' : ''}</div></div><button class="link" data-a="subedit" data-id="new" data-h="${h.id}">+ Add</button></div>
  <div class="grid">
  <section class="card hustlecard" style="border-top:4px solid ${h.color}">
    <div class="row"><div><div class="mute">Paid from</div>${acct ? acctChip(acct) : '<b>Not set yet</b>'}</div><div style="text-align:right"><div class="mute">Next 30 days</div><b>${fmt(next30)}</b></div></div>
    <div class="gap"></div>
    ${soon.map(({ s, d, n }) => `<div class="alert ${n <= 1 ? 'warn' : 'info'}"><span class="dot"></span><div style="flex:1;min-width:0"><b>${esc(s.name)} ${fmt(s.amt)} ${whenText(n)}</b><div class="mute">${esc(shortDate(d))}${s.account ? ' · from ' + esc(s.account) : ''}</div></div><button class="small" data-a="subpaid" data-id="${esc(s.id)}">Paid</button></div>`).join('') || `<div class="alert good"><span class="dot"></span><div><b>Nothing due for ${esc(h.name)}</b><div class="mute">${on.length ? 'Next payment ' + esc(shortDate(nextDue(on[0]))) : 'Add its subscriptions to get reminders'}</div></div></div>`}
    <button class="wide" style="margin-top:8px" data-a="subcal" data-id="${h.id}" ${on.length ? '' : 'disabled'}>Add ${esc(h.name)} reminders to Calendar</button>
    <details style="margin-top:6px"><summary>Logo and paying account</summary>
      <label for="ha-${h.id}">Paid from</label>
      <select id="ha-${h.id}" data-hustleacct="${h.id}"><option value="">Not set</option>${subAccounts().map(a => `<option${a === acct ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
      <div class="mute" style="margin-top:4px">New ${esc(h.name)} subscriptions use this account. Changing it also moves the ones paid from the old account.</div>
      <label>Logo</label>
      <div class="row" style="justify-content:flex-start">${logoFor(h.name, hustleLogo(h), h.color)}<label class="link filebtn">Upload picture<input type="file" accept="image/*" data-hustlelogo="${h.id}"></label>${set.logo || set.site ? `<button type="button" class="link bad" data-a="hustlelogodel" data-id="${h.id}">Remove</button>` : ''}</div>
      <form data-f="hustlesite" data-id="${h.id}" class="two" style="margin-top:6px"><input name="site" placeholder="or its website, e.g. ${esc(h.id)}.com" aria-label="${esc(h.name)} website for the logo" value="${esc(set.site || '')}" autocomplete="off"><button>Use website logo</button></form>
      <form data-f="newacct" class="two" style="margin-top:8px"><input name="name" placeholder="Another card or account" aria-label="New account" required><button>Add account</button></form>
    </details>
  </section>
  ${adding ? subEditor(null) : ''}
  ${list.map(s => subEditing === s.id ? subEditor(s) : subCard(s)).join('')}
  ${!list.length && !adding ? `<section class="card"><div class="empty">No ${esc(h.name)} subscriptions yet. Tap + Add, or pick one:</div><div class="pills" style="margin-top:8px">${HUSTLE_PRESETS.slice(0, 6).map(([n]) => `<button data-a="subpreset" data-id="${esc(n)}" data-h="${h.id}">${esc(n)}</button>`).join('')}</div></section>` : ''}
  </div>`;
}
function subCard(s) {
  const d = nextDue(s), n = daysUntil(d), paid = !!get(subPaidId(s, d));
  return `<section class="card subcard${s.paused ? ' paused' : ''}">
    <div class="row top"><div class="row" style="justify-content:flex-start;min-width:0">${logoFor(s.name, s.logo, s.color)}<div class="ellip"><h3 style="margin:0">${esc(s.name)}</h3><div class="mute">${fmt(s.amt)} ${esc(CYCLES[s.cycle]?.[1] || '')}${s.cycle !== 'month' ? ' · ' + fmt(monthlyCost(s)) + '/mo' : ''}</div></div></div>
    <button class="link" data-a="subedit" data-id="${esc(s.id)}">Edit</button></div>
    <div class="row" style="margin-top:10px"><div><div class="mute">${s.paused ? 'Paused' : 'Next payment'}</div><b>${s.paused ? 'No reminders' : esc(new Date(d + 'T12:00:00').toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + whenText(n)}</b></div>${acctChip(s.account)}</div>
    <div class="row" style="margin-top:8px"><span class="pill">🔔 ${esc(remindLabel(s.remind ?? 3))}</span>${s.paused ? '' : paid ? '<span class="pill good">Logged as paid</span>' : n <= (s.remind ?? 3) ? `<button class="small" data-a="subpaid" data-id="${esc(s.id)}">Mark paid</button>` : ''}</div>
  </section>`;
}
function subEditor(s) {
  const nh = HUSTLES.find(h => h.id === subNewHustle);
  const x = s || { name: '', amt: 0, cycle: 'month', first: today(), account: (nh && hustleAcct(nh)) || 'Monzo', remind: 3, cat: 'bills', site: '', hustle: subNewHustle, ...(subPreset || {}) };
  const presets = x.hustle ? HUSTLE_PRESETS : SUB_PRESETS;
  const logo = subDraftLogo ?? x.logo ?? '';
  const r = x.remind ?? 3;
  return `<form class="card span" data-f="sub" data-id="${esc(s ? s.id : '')}">
    <h2>${s ? 'Edit ' + esc(s.name) : 'Add a subscription' + (hustleOf(x) ? ' for ' + esc(hustleOf(x).name) : '')}</h2>
    ${s ? '' : `<div class="pills">${presets.map(([n]) => `<button type="button" data-a="subpreset" data-id="${esc(n)}" data-h="${esc(x.hustle || '')}">${esc(n)}</button>`).join('')}</div>`}
    <div class="two"><div><label for="sn">Name</label><input id="sn" name="name" required value="${esc(x.name)}" autocomplete="off"></div><div><label for="sa">Amount (€)</label><input id="sa" name="amt" inputmode="decimal" required value="${x.amt ? (x.amt / 100).toFixed(2) : ''}" autocomplete="off"></div></div>
    <div class="two"><div><label for="sc">How often</label><select id="sc" name="cycle">${Object.entries(CYCLES).map(([k, [n]]) => `<option value="${k}"${k === x.cycle ? ' selected' : ''}>${n}</option>`).join('')}</select></div><div><label for="sf">A payment date (any past or next one)</label><input id="sf" type="date" name="first" required value="${esc(x.first)}"></div></div>
    <div class="two"><div><label for="sp">Paid from</label><select id="sp" name="account">${subAccounts().map(a => `<option${a === x.account ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div><div><label for="sk">Spending category</label><select id="sk" name="cat">${catOpts(x.cat || 'bills')}</select></div></div>
    <label for="sh">Belongs to</label><select id="sh" name="hustle"><option value="">Personal</option>${HUSTLES.map(h => `<option value="${h.id}"${h.id === x.hustle ? ' selected' : ''}>${esc(h.name)} (side hustle)</option>`).join('')}</select>
    <label>Remind me</label>
    <div class="pills">${REMIND_CHOICES.map(n => `<button type="button" data-a="subremind" data-id="${n}" class="${n === r ? 'on' : ''}">${n === 0 ? 'On the day' : n + (n === 1 ? ' day' : ' days')}</button>`).join('')}<input name="remind" aria-label="Days before, your own number" style="width:84px" inputmode="numeric" value="${r}"></div>
    <div class="mute" style="margin-top:4px">Type any number of days before the payment.</div>
    <label>Logo</label>
    <div class="row" style="justify-content:flex-start">${logoFor(x.name || '?', logo, x.color)}<label class="link filebtn">Upload picture<input type="file" accept="image/*" id="sublogo"></label>${logo ? '<button type="button" class="link bad" data-a="sublogodel">Remove</button>' : ''}</div>
    <div class="two" style="margin-top:6px"><input name="site" placeholder="or its website, e.g. netflix.com" aria-label="Website for the logo" value="${esc(x.site || '')}" autocomplete="off"><button type="button" data-a="sublogosite">Use website logo</button></div>
    <input type="hidden" name="logo" value="${esc(logo)}">
    <label class="check" style="margin-top:12px"><input type="checkbox" name="paused"${x.paused ? ' checked' : ''}>Paused or cancelled (keeps it here, stops reminders)</label>
    <label for="snote">Notes</label><input id="snote" name="notes" value="${esc(x.notes || '')}" placeholder="e.g. Family plan, cancel before trial ends">
    <div class="gap"></div>
    <div class="two"><button class="pri">Save</button><button type="button" data-a="subcancel">Cancel</button></div>
    ${s ? `<div class="row" style="margin-top:8px"><button type="button" class="link" data-a="subcalone" data-id="${esc(s.id)}">Add to Calendar</button><button type="button" class="link bad" data-a="delsub" data-id="${esc(s.id)}">Delete</button></div>` : ''}
  </form>`;
}

// Make a small square logo picture so it stays light to sync.
async function logoFromFile(file) {
  const img = await createImageBitmap(file).catch(() => null); if (!img) throw new Error('img');
  const size = 128, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), k = Math.min(size / img.width, size / img.height);
  const w = img.width * k, h = img.height * k;
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return c.toDataURL('image/jpeg', .85);
}

// Calendar file: one repeating all-day event per subscription, with an alert at the chosen lead time.
function subsICS(list, calName = 'Subscriptions') {
  const [hh, mm] = (S().remindTime || '09:00').split(':').map(Number);
  const dt = iso => iso.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const txt = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const rule = s => {
    const day = +s.first.slice(8);
    if (s.cycle === 'week') return 'FREQ=WEEKLY';
    const iv = { month: 1, quarter: 3, half: 6, year: 12 }[s.cycle];
    return 'FREQ=MONTHLY;INTERVAL=' + iv + (day > 28 ? ';BYMONTHDAY=' + (day === 31 ? -1 : day) : '');
  };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pots//Subscriptions//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + txt(calName)];
  for (const s of list) {
    const d = nextDue(s), end = isoOf(new Date(new Date(d + 'T12:00:00').getTime() + 864e5));
    const mins = (s.remind ?? 3) * 1440 - (hh * 60 + mm);
    lines.push('BEGIN:VEVENT', 'UID:pots-sub-' + s.id + '@pots', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + dt(d), 'DTEND;VALUE=DATE:' + dt(end), 'RRULE:' + rule(s),
      'SUMMARY:' + txt((hustleOf(s) ? hustleOf(s).name + ': ' : '') + s.name + ' ' + fmt(s.amt) + (s.account ? ' (' + s.account + ')' : '')),
      'DESCRIPTION:' + txt(fmt(s.amt) + ' ' + (CYCLES[s.cycle]?.[1] || '') + (s.account ? ', paid from ' + s.account : '') + (s.notes ? '. ' + s.notes : '')),
      'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + txt(s.name + ' ' + fmt(s.amt) + ' ' + (s.remind ? 'in ' + s.remind + ' day' + (s.remind > 1 ? 's' : '') : 'today')),
      'TRIGGER:' + (mins > 0 ? '-PT' + mins + 'M' : 'PT' + (-mins) + 'M'), 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
async function shareCalendar(list, name, calName) {
  const text = subsICS(list, calName), file = new File([text], name, { type: 'text/calendar' });
  // On iPhone the share sheet hands the file straight to Calendar; elsewhere it downloads.
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  download(name, text, 'text/calendar');
}

/* ---------- Charts ---------- */
// Chart.js is bundled in vendor/ and loaded the first time Charts opens, so it works offline.
let chartRange = 6, potsMode = 'savings', chartsFresh = true;
const charts = [];
const destroyCharts = () => { while (charts.length) charts.pop().destroy(); };
const monthsTo = (end, n) => Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1));
const monthEnd = m => { const [y, mo] = m.split('-').map(Number); return isoOf(new Date(y, mo, 0)); };
const monthShort = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('en-IE', { month: 'short' }) + (mo === 1 ? ' ' + String(y).slice(2) : ''); };
const paidInFor = m => { const p = live('payslip').find(p => p.month === m); return (p ? p.net : 0) + txIn(m).filter(t => t.type === 'in').reduce((a, t) => a + t.amt, 0); };
// Balance of a pot at the end of a month; null before its starting balance was typed.
const potBalanceAt = (p, end) => (p.openingDate || '') > end ? null : (p.opening || 0) + moves(p.id).filter(m => m.date <= end).reduce((a, m) => a + m.amt, 0);
const challengeAt = end => challengeInfo().weeks.filter(w => w.done && w.date <= end).reduce((a, w) => a + w.amt, 0);

function chartsView() {
  const s = S(), list = txIn(ym), by = spentBy(list), spent = sumOut(list);
  const catRows = Object.entries(by).map(([id, v]) => ({ c: cat(id), v })).sort((a, b) => b.v - a.v);
  const budgeted = s.cats.filter(c => c.budget > 0);
  const months = monthsTo(ym, chartRange);
  const seg = (items, cur, act) => `<div class="seg" role="tablist">${items.map(([k, n]) => `<button role="tab" aria-selected="${cur == k}" class="${cur == k ? 'on' : ''}" data-a="${act}" data-id="${k}">${n}</button>`).join('')}</div>`;
  const overs = budgeted.filter(c => (by[c.id] || 0) > c.budget).length;
  return `${header('Charts', 'Where your money goes')}
  ${monthSwitch()}
  <div class="grid">
  <section class="card">
    <h2>Spending by category</h2><div class="mute">${esc(monthName(ym))} · ${fmt(spent)} spent</div>
    ${catRows.length ? `<div class="chartbox donut"><canvas id="ch-cat" role="img" aria-label="Spending by category for ${esc(monthName(ym))}: ${esc(catRows.slice(0, 5).map(x => x.c.name + ' ' + fmt(x.v)).join(', '))}"></canvas></div>
    <div class="list legend">${catRows.map(x => `<div class="item row"><span class="ellip"><span class="swatch" style="background:${esc(x.c.color)}"></span>${esc(x.c.name)}</span><span class="amt">${fmt(x.v)} <span class="mute">${Math.round(pct(x.v, spent) * 100)}%</span></span></div>`).join('')}</div>`
      : '<div class="empty">No spending logged in this month yet.</div>'}
  </section>
  <section class="card">
    <h2>Budget vs actual</h2><div class="mute">${esc(monthName(ym))} · ${budgeted.length ? (overs ? overs + ' over the limit' : 'all within the limit') : ''}</div>
    ${budgeted.length ? `<div class="chartbox" style="height:${60 + budgeted.length * 46}px"><canvas id="ch-budget" role="img" aria-label="Monthly limit against amount spent for each category"></canvas></div>
    <div class="mute">Purple is under 80% of the limit, amber 80% or more, red over.</div>`
      : '<div class="empty">No monthly limits set. Add them in Settings.</div>'}
  </section>
  <section class="card span">
    <div class="charthead"><div><h2>Monthly spending</h2><div class="mute">${esc(monthName(months[0]))} to ${esc(monthName(ym))}</div></div>${seg([[6, '6 months'], [12, '12 months']], chartRange, 'chrange')}</div>
    <div class="chartbox tall"><canvas id="ch-trend" role="img" aria-label="Money spent, money paid in and treats per month"></canvas></div>
  </section>
  <section class="card span">
    <div class="charthead"><div><h2>Pot balances over time</h2><div class="mute">Balance at the end of each month, from the day you typed each pot's balance</div></div>${seg([['savings', 'Savings'], ['goal', 'Goals'], ['total', 'Total']], potsMode, 'potsmode')}</div>
    <div class="chartbox tall"><canvas id="ch-pots" role="img" aria-label="Pot balances at the end of each month"></canvas></div>
  </section>
  </div>`;
}

function drawCharts() {
  if (!window.Chart) { drawCharts.p = drawCharts.p || loadScript('vendor/chart.umd.min.js').catch(e => { drawCharts.p = null; throw e; }); drawCharts.p.then(() => { if (tab === 'charts') drawCharts(); }, () => toast('Could not load the charts. Try again with signal.')); return; }
  destroyCharts();
  const C = window.Chart, s = S();
  C.defaults.font.family = 'Inter, -apple-system, system-ui, sans-serif';
  C.defaults.color = '#5b5880';
  C.defaults.borderColor = '#e6e3f5';
  C.defaults.animation = chartsFresh ? { duration: 450 } : false;
  chartsFresh = false;
  const money = { callback: v => fmt0(v) };
  const tip = { callbacks: { label: c => `${c.dataset.label || c.label}: ${fmt(c.parsed.y ?? c.parsed.x ?? c.parsed)}` }, padding: 10, cornerRadius: 10, backgroundColor: '#1b1840' };
  const legend = { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14 } };
  const add = (id, cfg) => { const el = $(id); if (el) charts.push(new C(el, cfg)); };

  // 1. Spending by category (doughnut)
  const by = spentBy(txIn(ym)), rows = Object.entries(by).map(([id, v]) => ({ c: cat(id), v })).sort((a, b) => b.v - a.v);
  const spent = rows.reduce((a, x) => a + x.v, 0);
  add('ch-cat', {
    type: 'doughnut',
    data: { labels: rows.map(x => x.c.name), datasets: [{ data: rows.map(x => x.v), backgroundColor: rows.map(x => x.c.color), borderColor: '#fff', borderWidth: 2, hoverOffset: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { display: false }, tooltip: { ...tip, callbacks: { label: c => `${c.label}: ${fmt(c.parsed)} (${Math.round(pct(c.parsed, spent) * 100)}%)` } } } },
    plugins: [{ id: 'centre', afterDraw(ch) { const { ctx, chartArea: a } = ch; const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2; ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#5b5880'; ctx.font = '500 12px Inter, system-ui'; ctx.fillText('Spent', x, y - 12); ctx.fillStyle = '#1b1840'; ctx.font = '800 20px Outfit, system-ui'; ctx.fillText(fmt0(spent), x, y + 12); ctx.restore(); } }]
  });

  // 2. Budget vs actual (horizontal bars)
  const bud = s.cats.filter(c => c.budget > 0);
  add('ch-budget', {
    type: 'bar',
    data: {
      labels: bud.map(c => c.name),
      datasets: [
        { label: 'Limit', data: bud.map(c => c.budget), backgroundColor: '#ece8ff', borderColor: '#c9bffc', borderWidth: 1, borderRadius: 8, barPercentage: .9, categoryPercentage: .8 },
        { label: 'Spent', data: bud.map(c => by[c.id] || 0), backgroundColor: bud.map(c => { const v = by[c.id] || 0; return v > c.budget ? '#c42b20' : v >= c.budget * .8 ? '#e08a00' : '#5b3df5'; }), borderRadius: 8, barPercentage: .9, categoryPercentage: .8 }
      ]
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: { beginAtZero: true, ticks: money }, y: { grid: { display: false } } }, plugins: { legend, tooltip: { ...tip, callbacks: { label: c => `${c.dataset.label}: ${fmt(c.parsed.x)}`, afterBody: it => { const c = bud[it[0].dataIndex], v = by[c.id] || 0; return v > c.budget ? `Over by ${fmt(v - c.budget)}` : `${fmt(c.budget - v)} left`; } } } } }
  });

  // 3. Monthly spending trend (lines)
  const months = monthsTo(ym, chartRange), labels = months.map(monthShort);
  const budgetTotal = bud.reduce((a, c) => a + c.budget, 0);
  const line = (label, data, color, extra = {}) => ({ label, data, borderColor: color, backgroundColor: color, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: color, borderWidth: 2.5, tension: .3, spanGaps: true, ...extra });
  add('ch-trend', {
    type: 'line',
    data: {
      labels, datasets: [
        line('Spent', months.map(m => sumOut(txIn(m))), '#5b3df5', { fill: true, backgroundColor: 'rgba(91,61,245,.12)' }),
        line('Paid in', months.map(paidInFor), '#0d7a4f'),
        line('Treats', months.map(m => sumOut(txIn(m).filter(t => cat(t.cat).treat))), '#e8590c'),
        ...(budgetTotal ? [line('Monthly limits', months.map(() => budgetTotal), '#9a93c9', { borderDash: [6, 5], pointRadius: 0, borderWidth: 1.5 })] : [])
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, ticks: money }, x: { grid: { display: false } } }, plugins: { legend, tooltip: tip } }
  });

  // 4. Pot balances over time (lines)
  const tot = savingsTotals(), ends = months.map(monthEnd);
  let sets;
  if (potsMode === 'total') {
    const sum = list => ends.map(e => { const v = list.map(p => potBalanceAt(p, e)).filter(v => v !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; });
    const sav = sum(tot.sav), goal = sum(tot.goals), ch = ends.map(challengeAt);
    sets = [
      line('Saved in total', ends.map((e, i) => sav[i] === null && goal[i] === null && !ch[i] ? null : (sav[i] || 0) + (goal[i] || 0) + ch[i]), '#1f9d55', { fill: true, backgroundColor: 'rgba(31,157,85,.12)' }),
      line('Savings pots', sav, '#5b3df5'),
      line('2027 goals', goal, '#0c7cbf'),
      line('52-week challenge', ch, '#e08a00')
    ];
  } else {
    const list = potsMode === 'goal' ? tot.goals : tot.sav;
    sets = list.map(p => line(p.name, ends.map(e => potBalanceAt(p, e)), p.color));
    if (potsMode === 'goal') for (const p of list) if (p.target) sets.push(line(p.name + ' target', ends.map(() => p.target), p.color, { borderDash: [4, 4], borderWidth: 1, pointRadius: 0, pointHoverRadius: 0 }));
  }
  add('ch-pots', {
    type: 'line',
    data: { labels, datasets: sets },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, ticks: money }, x: { grid: { display: false } } }, plugins: { legend: { ...legend, labels: { ...legend.labels, filter: i => !/ target$/.test(i.text) } }, tooltip: { ...tip, filter: i => i.parsed.y !== null } } }
  });
}

/* ---------- actions ---------- */
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'tab') { tab = id; editing = null; if (b.dataset.mode) subMode = b.dataset.mode; if (id === 'list' || id === 'charts') { ym = ymOf(today()); chartsFresh = true; } render(); window.scrollTo(0, 0); }
  else if (a === 'chrange') { chartRange = +id; render(); }
  else if (a === 'potsmode') { potsMode = id; render(); }
  else if (a === 'month') { ym = addMonths(ym, +id); render(); }
  else if (a === 'share') { sorterShare = +id; render(); }
  else if (a === 'addmode') { addMode = id; render(); }
  else if (a === 'txtype') { const f = b.closest('form'); draft = { ...(draft || {}), ...Object.fromEntries(new FormData(f)), type: id }; render(); }
  else if (a === 'editpot') { editing = editing === id ? null : id; render(); }
  else if (a === 'week') { const ch = get('challenge') || { done: {} }; const done = { ...ch.done }; if (done[id]) delete done[id]; else done[id] = true; put('challenge', 'challenge', { done }); render(); }
  else if (a === 'deltx' || a === 'delpay' || a === 'delpot' || a === 'delmove') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = a === 'delmove' ? '✕' : a === 'delpot' ? 'Delete pot' : 'Delete'; } }, 3000); return; }
    if (a === 'delpay') for (const m of live('move').filter(m => m.payslip === id)) del(m.id);
    if (a === 'delpot') { for (const m of moves(id)) del(m.id); editing = null; }
    del(id); render(); toast('Deleted');
  }
  else if (a === 'import') {
    const at = Date.now(); let n = 0;
    for (const r of csv.rows.filter(r => r.on)) { put('tx', 't-' + uid(), { type: r.type, desc: r.desc, amt: r.amt, cat: r.cat, date: r.date, at: at + n++, src: 'csv' }); }
    toast(n + ' imported'); if (n) ym = csv.rows.filter(r => r.on).map(r => r.date).sort().pop().slice(0, 7);
    csv = null; tab = 'list'; render();
  }
  else if (a === 'cancelcsv') { csv = null; render(); }
  else if (a === 'submode') { subMode = id; subEditing = null; subDraftLogo = null; subPreset = null; subFilter = 'all'; render(); }
  else if (a === 'subedit') { subEditing = id; subDraftLogo = null; subPreset = null; if (id === 'new') subNewHustle = b.dataset.h || ''; render(); if (id === 'new') document.querySelector('[data-f=sub]')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'subcancel') { subEditing = null; subDraftLogo = null; subPreset = null; render(); }
  else if (a === 'subpreset') {
    const [name, site, c] = [...SUB_PRESETS, ...HUSTLE_PRESETS].find(x => x[0] === id) || [id, '', 'bills'];
    const f = document.querySelector('[data-f=sub]'), d = f ? Object.fromEntries(new FormData(f)) : {};
    if (!f) subNewHustle = b.dataset.h || '';
    subPreset = { ...(f ? { amt: Math.abs(cents(d.amt)), cycle: d.cycle, first: d.first, account: d.account, remind: Math.max(0, parseInt(d.remind) || 0), notes: d.notes, hustle: d.hustle || '' } : {}), name, site, cat: c };
    subDraftLogo = siteIcon(site); subEditing = 'new'; render(); $('sa')?.focus();
  }
  else if (a === 'subremind') { const f = b.closest('form'); f.remind.value = id; f.querySelectorAll('[data-a=subremind]').forEach(x => x.classList.toggle('on', x === b)); }
  else if (a === 'sublogosite' || a === 'sublogodel') {
    const f = b.closest('form'), site = cleanSite(f.site.value);
    if (a === 'sublogosite' && !site) return toast('Type the website first, e.g. netflix.com');
    subDraftLogo = a === 'sublogodel' ? '' : siteIcon(site);
    const d = Object.fromEntries(new FormData(f));
    subPreset = { name: d.name, amt: Math.abs(cents(d.amt)), cycle: d.cycle, first: d.first, account: d.account, cat: d.cat, remind: Math.max(0, parseInt(d.remind) || 0), notes: d.notes, site, paused: !!d.paused, hustle: d.hustle || '' };
    if (subEditing !== 'new') { const cur = get(subEditing); if (cur) subPreset = { ...cur, ...subPreset }; }
    render();
  }
  else if (a === 'subpaid') {
    const sub = get(id); if (!sub) return;
    const x = { id, ...sub }, d = nextDue(x);
    put('tx', subPaidId(x, d), { type: 'out', desc: sub.name, amt: sub.amt, cat: sub.cat || 'bills', date: d < today() ? d : today(), at: Date.now(), src: 'sub', sub: id });
    toast(sub.name + ' ' + fmt(sub.amt) + ' logged as spending'); render();
  }
  else if (a === 'subcal') {
    const h = HUSTLES.find(x => x.id === id);
    if (h) await shareCalendar(hustleSubs(h.id).filter(s => !s.paused), h.id + '-subscriptions.ics', h.name + ' subscriptions');
    else await shareCalendar(personalSubs().filter(s => !s.paused), 'subscriptions.ics');
  }
  else if (a === 'hustlelogodel') { const s = S(), all = { ...(s.hustles || {}) }; all[id] = { ...(all[id] || {}), logo: '', site: '' }; put('settings', 'settings', { ...s, hustles: all }); render(); }
  else if (a === 'subcalone') { const sub = get(id); if (sub) await shareCalendar([{ id, ...sub }], sub.name.replace(/[^\w]+/g, '-').toLowerCase() + '.ics'); }
  else if (a === 'subfilter') { subFilter = id; render(); }
  else if (a === 'acctlogodel') { const s = S(), l = { ...(s.acctLogos || {}) }; delete l[id]; put('settings', 'settings', { ...s, acctLogos: l }); render(); }
  else if (a === 'delsub') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000); return; }
    del(id); subEditing = null; render(); toast('Subscription deleted');
  }
  else if (a === 'export') {
    const q = s => '"' + String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
    const lines = ['Date,Description,Amount,Category'];
    for (const t of txs().slice().reverse()) lines.push([t.date, q(t.desc), (t.type === 'in' ? '' : '-') + (t.amt / 100).toFixed(2), q(t.type === 'in' ? 'Money in' : cat(t.cat).name)].join(','));
    download('pots-transactions.csv', lines.join('\n'), 'text/csv');
  }
  else if (a === 'backup') { localStorage.setItem('pots-last-backup', today()); download('pots-backup-' + today() + '.json', JSON.stringify(Object.values(recs).filter(r => !r.deleted).map(({ id, kind, data }) => ({ id, kind, data }))), 'application/json'); }
  else if (a === 'syncnow') { await sync(); toast(syncState === 'idle' ? 'All synced' : 'Could not sync just now'); }
  else if (a === 'signout') { await sb.auth.signOut(); }
  else if (a === 'loginmode') { loginMode = loginMode === 'in' ? 'up' : 'in'; loginMsg = ''; render(); }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.live === 'net') { sorterNet = Math.abs(cents(t.value)); updatePay(); }
  else if (t.dataset.live === 'share') { const v = Math.max(0, Math.min(100, Number(t.value) || 0)); sorterShare = v / 100; updatePay(); }
  else if (t.dataset.live === 'desc') { const sel = $('tc'); if (sel && sel.options[0]) sel.options[0].textContent = 'Sort it for me' + (t.value ? ' (' + cat(guessCat(t.value)).name + ')' : ''); }
});
// Redraw the sorter but keep the cursor in the box being typed in.
function updatePay() { const a = document.activeElement, idv = a?.id || (a?.dataset.live === 'share' ? '__share' : null), pos = a?.selectionStart; render(); const el = idv === '__share' ? document.querySelector('[data-live=share]') : idv ? $(idv) : null; if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { } } }

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'file' && t.files[0]) t.files[0].text().then(loadCSV);
  else if (t.id === 'photo' && t.files[0]) readReceipt(t.files[0]);
  else if (t.id === 'restore' && t.files[0]) t.files[0].text().then(txt => {
    try { const list = JSON.parse(txt); if (!Array.isArray(list)) throw 0; for (const r of list) if (r.id && r.kind && r.data) put(r.kind, r.id, r.data); toast(list.length + ' items restored'); render(); } catch { toast('That is not a Pots backup file.'); }
  });
  else if (t.id === 'sublogo' && t.files[0]) logoFromFile(t.files[0]).then(url => {
    const f = t.closest('form'), d = Object.fromEntries(new FormData(f));
    subDraftLogo = url; subPreset = { name: d.name, amt: Math.abs(cents(d.amt)), cycle: d.cycle, first: d.first, account: d.account, cat: d.cat, remind: Math.max(0, parseInt(d.remind) || 0), notes: d.notes, site: d.site, paused: !!d.paused, hustle: d.hustle || '' };
    if (subEditing !== 'new') { const cur = get(subEditing); if (cur) subPreset = { ...cur, ...subPreset }; }
    render();
  }).catch(() => toast('Could not read that picture'));
  else if (t.dataset.acctlogo && t.files[0]) logoFromFile(t.files[0]).then(url => { const s = S(); put('settings', 'settings', { ...s, acctLogos: { ...(s.acctLogos || {}), [t.dataset.acctlogo]: url } }); toast('Logo saved'); render(); }).catch(() => toast('Could not read that picture'));
  else if (t.dataset.hustlelogo && t.files[0]) logoFromFile(t.files[0]).then(url => { const id = t.dataset.hustlelogo, s = S(), all = { ...(s.hustles || {}) }; all[id] = { ...(all[id] || {}), logo: url }; put('settings', 'settings', { ...s, hustles: all }); toast('Logo saved'); render(); }).catch(() => toast('Could not read that picture'));
  else if (t.dataset.hustleacct) {
    const id = t.dataset.hustleacct, h = HUSTLES.find(x => x.id === id), s = S(), all = { ...(s.hustles || {}) }, old = (all[id] || {}).account || '';
    all[id] = { ...(all[id] || {}), account: t.value }; put('settings', 'settings', { ...s, hustles: all });
    let n = 0;
    if (t.value) for (const x of hustleSubs(id)) if (!x.account || x.account === old) { const { id: xid, ...data } = x; if (data.account !== t.value) { put('sub', xid, { ...data, account: t.value }); n++; } }
    toast(h.name + (t.value ? ' paid from ' + t.value : ' paying account cleared') + (n ? '. ' + n + ' subscription' + (n > 1 ? 's' : '') + ' moved.' : '')); render();
  }
  else if (t.id === 'rt' && t.value) { put('settings', 'settings', { ...S(), remindTime: t.value }); toast('Calendar alerts at ' + t.value + '. Add them to Calendar again to update.'); }
  else if (t.dataset.row) { csv.rows[t.dataset.row].on = t.checked; const b = document.querySelector('[data-a=import]'); if (b) b.textContent = 'Import ' + csv.rows.filter(r => r.on).length; }
  else if (t.dataset.rowcat) { const r = csv.rows[t.dataset.rowcat]; r.cat = t.value; learn(r.desc, t.value); }
  else if (t.dataset.recat) { const x = get(t.dataset.recat); if (x) { put('tx', t.dataset.recat, { ...x, cat: t.value }); learn(x.desc, t.value); toast('Saved. ' + merchantKey(x.desc) + ' will go to ' + cat(t.value).name + ' from now on.'); render(); } }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, k = f.dataset.f, d = Object.fromEntries(new FormData(f));
  if (k === 'login') {
    loginMsg = ''; const btn = f.querySelector('button.pri'); btn.disabled = true;
    const fn = loginMode === 'in' ? sb.auth.signInWithPassword({ email: d.email, password: d.password }) : sb.auth.signUp({ email: d.email, password: d.password });
    const { data, error } = await fn;
    if (error) loginMsg = error.message;
    else if (loginMode === 'up' && !data.session) loginMsg = 'Check your email and tap the confirmation link, then come back and sign in.';
    btn.disabled = false; if (loginMsg) render();
  }
  else if (k === 'tx') {
    const amt = Math.abs(cents(d.amt)); if (!amt) return toast('Type an amount');
    const type = draft?.type || 'out', c = type === 'in' ? '' : (d.cat || guessCat(d.desc));
    if (d.cat) learn(d.desc, d.cat);
    put('tx', 't-' + uid(), { type, desc: d.desc.trim().slice(0, 80), amt, cat: c, date: d.date, at: Date.now() });
    draft = null; toast((type === 'in' ? 'Money in' : cat(c).name) + ': ' + fmt(amt) + ' saved');
    const cc = cat(c), list = txIn(ymOf(d.date)), v = spentBy(list)[c] || 0;
    if (type === 'out' && cc.budget && v >= cc.budget * .8) setTimeout(() => toast(v > cc.budget ? cc.name + ' is over its limit by ' + fmt(v - cc.budget) : cc.name + ': ' + Math.round(v / cc.budget * 100) + '% of the limit used'), 2700);
    render();
  }
  else if (k === 'logpay') {
    const s = S(), net = sorterNet ?? s.sorter.net, share = sorterShare ?? s.sorter.share;
    if (!net) return toast('Type your net pay first');
    const r = sortPay(net, { ...s, sorter: { ...s.sorter, share } }), id = 'pay-' + d.month;
    for (const m of live('move').filter(m => m.payslip === id)) del(m.id);
    for (const [pot, amt] of Object.entries(r.pots)) if (amt && get(pot)) put('move', 'mv-' + d.month + '-' + pot, { pot, amt, date: d.payDate || d.month + '-' + pad(s.payday), note: 'Payslip ' + monthName(d.month), payslip: id });
    put('payslip', id, { month: d.month, payDate: d.payDate, gross: cents(d.gross), overtime: cents(d.overtime), net, left: r.left, share, split: r.acc, notes: d.notes.trim() });
    put('settings', 'settings', { ...s, sorter: { ...s.sorter, net, share } }); sorterNet = sorterShare = null;
    toast(monthName(d.month) + ' logged. Pots updated.'); render();
  }
  else if (k === 'sorter') {
    const s = S(), items = [];
    s.sorter.items.forEach((it, n) => { const name = (d['n' + n] || '').trim(); if (name) items.push({ ...it, name, amt: Math.abs(cents(d['a' + n])), account: d['c' + n] }); });
    if ((d.newn || '').trim()) items.push({ id: 'i' + uid(), name: d.newn.trim(), amt: Math.abs(cents(d.newa)), account: d.newc, pot: { 'bunq': 'pot-bunq', 'N26': 'pot-n26', 'PTSB savings': 'pot-ptsb', 'Kai savings': 'pot-kai', 'Kai An Post': 'pot-kaiap' }[d.newc] });
    put('settings', 'settings', { ...s, sorter: { ...s.sorter, items } }); toast('Commitments saved'); render();
  }
  else if (k === 'move') {
    const amt = Math.abs(cents(d.amt)); if (!amt) return;
    const out = e.submitter?.value === 'out';
    put('move', 'mv-' + uid(), { pot: f.dataset.id, amt: out ? -amt : amt, date: today(), note: out ? 'Taken out' : 'Added' });
    toast((out ? 'Took ' : 'Added ') + fmt(amt)); render();
  }
  else if (k === 'pot') {
    const p = get(f.dataset.id); if (!p) return;
    const pal = PALETTE.find(x => x[0] === d.color) || [p.color, p.tint];
    put('pot', f.dataset.id, { ...p, name: d.name.trim() || p.name, opening: cents(d.opening), openingDate: d.openingDate || today(), target: d.target !== undefined ? Math.abs(cents(d.target)) : p.target, by: d.by !== undefined ? d.by : p.by, color: pal[0], tint: pal[1] });
    // Moves dated before the balance date are already inside the typed balance.
    for (const m of moves(f.dataset.id)) if (m.date < (d.openingDate || today())) del(m.id);
    editing = null; toast('Pot saved'); render();
  }
  else if (k === 'newpot') {
    const pal = PALETTE[pots().length % PALETTE.length];
    put('pot', 'pot-' + uid(), { name: d.name.trim(), group: d.group, bank: d.bank.trim(), target: Math.abs(cents(d.target)), by: d.by, opening: cents(d.opening), openingDate: today(), color: pal[0], tint: pal[1], order: 50 + pots().length });
    toast('Pot added'); render();
  }
  else if (k === 'sub') {
    const amt = Math.abs(cents(d.amt)); if (!amt) return toast('Type the amount');
    const old = f.dataset.id ? get(f.dataset.id) : null, sid = f.dataset.id || 'sub-' + uid();
    const pal = PALETTE[(live('sub').length) % PALETTE.length];
    put('sub', sid, { ...(old || { color: pal[0] }), name: d.name.trim().slice(0, 40), amt, cycle: CYCLES[d.cycle] ? d.cycle : 'month', first: d.first || today(), account: d.account, cat: d.cat, remind: Math.min(365, Math.max(0, parseInt(d.remind) || 0)), logo: d.logo || '', site: cleanSite(d.site), paused: !!d.paused, notes: (d.notes || '').trim().slice(0, 120), hustle: HUSTLES.some(h => h.id === d.hustle) ? d.hustle : '' });
    subMode = HUSTLES.some(h => h.id === d.hustle) ? 'hustles' : 'personal'; subNewHustle = '';
    subEditing = null; subDraftLogo = null; subPreset = null; toast(old ? 'Saved' : 'Subscription added'); render();
  }
  else if (k === 'hustlesite') {
    const site = cleanSite(d.site); if (!site) return toast('Type the website first, e.g. ' + f.dataset.id + '.com');
    const s = S(), all = { ...(s.hustles || {}) }; all[f.dataset.id] = { ...(all[f.dataset.id] || {}), site, logo: '' }; put('settings', 'settings', { ...s, hustles: all }); toast('Logo saved'); render();
  }
  else if (k === 'newacct') {
    const name = d.name.trim().slice(0, 30); if (!name) return;
    const s = S(); put('settings', 'settings', { ...s, subAccounts: [...new Set([...(s.subAccounts || []), name])] }); toast(name + ' added'); render();
  }
  else if (k === 'settings') {
    const s = S();
    const c2 = s.cats.map((c, i) => ({ ...c, name: (d['cn' + i] || '').trim() || c.name, budget: Math.abs(cents(d['cb' + i])), treat: !!d['ct' + i], spend: !!d['cw' + i] }));
    if ((d.newcat || '').trim()) c2.push({ id: 'c' + uid(), name: d.newcat.trim().slice(0, 30), color: PALETTE[c2.length % PALETTE.length][0], budget: 0 });
    put('settings', 'settings', { ...s, cats: c2, weeklyAllowance: Math.abs(cents(d.weeklyAllowance)), smallSpend: Math.abs(cents(d.smallSpend)) || 1500, payday: Math.min(31, Math.max(1, parseInt(d.payday) || 23)), challenge: { ...s.challenge, start: d.chStart || s.challenge.start } });
    toast('Settings saved'); render();
  }
});

/* ---------- start ---------- */
async function startSession(u) {
  user = u;
  storeKey = 'pots-' + u.id;
  loadLocal();
  render();
  try { await pull(); } catch (e) { console.warn(e); setSync(navigator.onLine === false ? 'offline' : 'error'); }
  seedIfEmpty();
  render();
  sync();
}
async function start() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  if (!SYNC) { loadLocal(); seedIfEmpty(); render(); return; }
  sb.auth.onAuthStateChange((ev, session) => {
    const u = session?.user || null;
    if (u && u.id !== user?.id) startSession(u);
    else if (!u && user) { user = null; recs = {}; cursor = ''; render(); }
  });
  const { data } = await sb.auth.getSession();
  if (data.session) await startSession(data.session.user); else render();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  window.addEventListener('online', () => sync());
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}
start();
