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
// The 2027 savings challenge: 40 boxes, €10,000 in all. Tick one, in any order, each time that amount is saved.
const BOXES = [
  400, 400, 150, 350, 150,
  250, 350, 350, 350, 400,
  400, 400, 100, 100, 350,
  400, 150, 250, 350, 250,
  250, 100, 250, 100, 100,
  250, 100, 150, 400, 150,
  150, 350, 150, 150, 100,
  400, 250, 350, 250, 100
].map(v => v * 100);
const BOXES_YEAR = 2027;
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
    // Records of the Naira investments app (kind ng-…) share the table but stay out of Pots.
    let q = sb.from('et_records').select('id,kind,data,deleted,updated_at').not('kind', 'like', 'ng-%').order('updated_at', { ascending: true }).limit(1000);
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
  if (!SYNC) return '<span id="syncdot" class="sync">This device only</span>';
  const m = { idle: ['ok', 'Synced'], syncing: ['busy', 'Syncing…'], offline: ['warn', 'Offline, will sync'], error: ['warn', 'Sync problem'] }[syncState];
  return `<span id="syncdot" class="sync ${m[0]}">${m[1]}</span>`;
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

// Each ticked box keeps the day it was ticked, so it lands in the right month. Record: challenge-2027 {done: {box: date}}.
function boxInfo() {
  const done = (get(BOXES_ID) || { done: {} }).done;
  const boxes = BOXES.map((amt, i) => ({ n: i + 1, amt, date: done[i + 1] || '', done: !!done[i + 1] }));
  const ticked = boxes.filter(b => b.done), total = BOXES.reduce((a, v) => a + v, 0), saved = ticked.reduce((a, b) => a + b.amt, 0);
  const now = new Date(), y = now.getFullYear(), months = y < BOXES_YEAR ? 12 : y > BOXES_YEAR ? 0 : 12 - now.getMonth();
  return { boxes, ticked, total, saved, left: total - saved, months };
}

function savingsTotals() {
  const ps = pots();
  const sav = ps.filter(p => p.group === 'savings'), goals = ps.filter(p => p.group === 'goal');
  const savTotal = sav.reduce((a, p) => a + potBalance(p), 0);
  const goalTotal = goals.reduce((a, p) => a + potBalance(p), 0);
  const ch = challengeInfo(), bx = boxInfo();
  const ym = ymOf(today());
  const thisMonth = live('move').filter(m => ymOf(m.date) === ym).reduce((a, m) => a + m.amt, 0) + ch.weeks.filter(w => w.done && ymOf(w.date) === ym).reduce((a, w) => a + w.amt, 0) + bx.ticked.filter(b => ymOf(b.date) === ym).reduce((a, b) => a + b.amt, 0);
  return { sav, goals, savTotal, goalTotal, ch, bx, total: savTotal + goalTotal + ch.saved + bx.saved, thisMonth };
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
let potSel = '', accSel = '', treatSel = '', subSel = '', undo = null;

const SCENES = ['home', 'pay', 'pots', 'treats', 'subs'], PAGE = '#eefaf3', reduce = matchMedia('(prefers-reduced-motion: reduce)');
const { mix, pair, ground } = Look;
const NAV = [['home', 'Home'], ['pay', 'Payslip'], ['pots', 'Pots'], ['treats', 'Treats'], ['subs', 'Subs']];
const head = (title, fig, sub) => { $('head').innerHTML = `<h1>${esc(title)}</h1>${fig ? `<span class="fig">${esc(fig)}</span>` : ''}<p>${esc(sub)}</p>`; };
const ab = c => { const [a, b] = pair(c); return `--a:${a};--b:${b}`; };
const line = (a, b, name, small, right, rs = '', act = '') => `<${act ? 'button' : 'div'} class="line" style="--a:${a};--b:${b}" ${act}><span class="c"></span><span><strong>${esc(name)}</strong>${small ? `<small>${esc(small)}</small>` : ''}</span><span class="r"><span class="fig">${right}</span>${rs ? `<small>${esc(rs)}</small>` : ''}</span></${act ? 'button' : 'div'}>`;
const up = () => window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });

function render() {
  const out = SYNC && !user, panel = $('panel'), f = document.activeElement, tool = f && f.closest('#tools') ? f.dataset.id : '';
  document.body.classList.remove('signed-out', 'scene', 'tool-page');
  document.body.classList.add(out ? 'signed-out' : SCENES.includes(tab) ? 'scene' : 'tool-page');
  $('tools').innerHTML = out ? '' : `${syncBadge()}${[['charts', 'chart', 'Charts'], ['list', 'list', 'History'], ['settings', 'gear', 'Settings']].map(([k, i, n]) => `<button class="tool" data-a="tab" data-id="${k}" aria-label="${n}" ${tab === k ? 'aria-current="page"' : ''}>${svg(i)}</button>`).join('')}<button class="act" data-a="tab" data-id="add">Add<span class="wide-only"> spending</span></button>`;
  if (out) { destroyCharts(); ground(['#06465c', '#12857f']); $('head').innerHTML = ''; $('nav').innerHTML = ''; panel.innerHTML = loginView(); show3d(); return; }
  destroyCharts();
  // Keep the keyboard's place and any opened drawers when the figures refresh.
  const key = f && f.closest('#panel') && f.dataset.a && !f.dataset.sure ? ['a', 'id', 'v'].map(k => f.dataset[k]) : null;
  const open = panel.dataset.tab === tab ? [...panel.querySelectorAll('details[open]>summary')].map(s => s.textContent) : [];
  const views = { home: homeView, pay: payView, pots: potsView, treats: treatsView, subs: subsView, add: addView, list: listView, settings: settingsView, charts: chartsView };
  if (!SCENES.includes(tab)) ground(['#06465c', '#12857f']);
  panel.innerHTML = views[tab](); panel.dataset.tab = tab;
  panel.querySelectorAll('details>summary').forEach(s => { if (open.includes(s.textContent)) s.parentElement.open = true; });
  if (key) [...panel.querySelectorAll('[data-a]')].find(b => b.dataset.a === key[0] && b.dataset.id === key[1] && b.dataset.v === key[2])?.focus({ preventScroll: true });
  const navFocus = f && f.closest('#nav') ? f.dataset.id : '';
  $('nav').innerHTML = NAV.map(([k, n]) => `<button data-a="tab" data-id="${k}" ${tab === k ? 'aria-current="page"' : ''}>${svg(k)}${n}</button>`).join('');
  if (navFocus) $('nav').querySelector(`[data-id="${navFocus}"]`)?.focus({ preventScroll: true });
  if (tool) $('tools').querySelector(`[data-id="${tool}"]`)?.focus({ preventScroll: true });
  if (tab !== 'pots') $('prev').hidden = $('next').hidden = true;
  if (tab === 'charts') drawCharts();
  if (tab === 'subs' && subMode === 'hustles') drawHustleCharts();
  show3d();
}
// Re-render without stealing focus from a field the user is typing in.
function softRender() { const a = document.activeElement; if (a && a.matches('input,select,textarea') && a.closest('main')) return; render(); }

/* ---------- what the 3D view shows (drawn by pots3d.js) ---------- */
const CHALLENGE = 'challenge', BOXES_ID = 'challenge-2027';
const CHALLENGE_LOOK = { [CHALLENGE]: ['#7a5a00', '#ffe65e'], [BOXES_ID]: ['#8a1538', '#ffbf73'] };
// Every jar on the shelf: the pots, then the 52-week and 2027 challenges. Each band of sand is a month.
function jarList() {
  const list = pots().map(p => { const bal = potBalance(p), rows = bandRows(p.opening ? [{ name: 'Balance on ' + shortDate(p.openingDate || today()), amt: p.opening }] : [], moves(p.id)); return { p, id: p.id, name: p.name, color: p.color, goal: p.group === 'goal', bal, rows, cap: p.group === 'goal' && p.target ? p.target : roundUp(bal) }; });
  const ch = challengeInfo();
  list.push({ id: CHALLENGE, name: '52 weeks', color: '#1f9d55', goal: true, bal: ch.saved, rows: bandRows([], ch.weeks.filter(w => w.done)), cap: ch.total || 1, kind: 'Weekly challenge' });
  const bx = boxInfo();
  list.push({ id: BOXES_ID, name: '2027 challenge', color: '#8a1538', goal: true, bal: bx.saved, rows: bandRows([], bx.ticked), cap: bx.total, kind: '40 boxes, any order' });
  return list.map(j => { const [a, b] = CHALLENGE_LOOK[j.id] || pair(j.color); return { ...j, a, b }; });
}
// A savings account has no target, so its jar fills towards the next round number.
const roundUp = c => [10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000, 10000000, 50000000].find(v => v >= c * 1.12) || c * 1.2;
function bandRows(first, list) {
  const by = {}; for (const m of list) by[ymOf(m.date)] = (by[ymOf(m.date)] || 0) + m.amt;
  let rows = [...first, ...Object.keys(by).sort().map(k => ({ name: monthName(k), amt: by[k] }))];
  if (rows.length > 13) { const cut = rows.length - 12; rows = [{ name: 'Before ' + rows[cut].name, amt: rows.slice(0, cut).reduce((a, r) => a + r.amt, 0) }, ...rows.slice(cut)]; }
  // Money taken out comes off the top bands first, the way sand would.
  rows.forEach((r, i) => { r.band = Math.max(0, r.amt); let need = Math.max(0, -r.amt); for (let k = i - 1; k >= 0 && need > 0; k--) { const t = Math.min(need, rows[k].band); rows[k].band -= t; need -= t; } });
  return rows;
}
const bandColor = (j, i) => mix(j.a, j.b, j.rows.length > 1 ? .12 + .88 * i / (j.rows.length - 1) : .5);

const ACCOUNT_LOOK = { 'PTSB': ['#0b4aa2', '#74c7ff'], 'Monzo': ['#c8361f', '#ffb08c'], 'Credit Union': ['#2a6f2e', '#cdeb74'], 'bunq': ['#0f7d86', '#8bf0df'], 'Nigeria': ['#8a6500', '#ffe05a'], 'PTSB savings': ['#0a645b', '#7fe6c6'], 'N26': ['#155e75', '#93ece6'], 'Kai savings': ['#b43a08', '#ffc970'], 'Kai An Post': ['#a01c4a', '#ffa3b5'] };
const ACCOUNT_SHORT = { 'PTSB savings': 'Savings', 'Kai savings': 'Kai', 'Kai An Post': 'An Post' };
function payState() {
  const s = S(), net = sorterNet ?? s.sorter.net, share = sorterShare ?? s.sorter.share, r = sortPay(net, { ...s, sorter: { ...s.sorter, share } });
  const names = [...Object.keys(ACCOUNT_LOOK), ...Object.keys(r.acc).filter(a => !ACCOUNT_LOOK[a])];
  const cols = names.map(id => {
    const items = s.sorter.items.filter(i => i.account === id).map(i => [i.name, i.amt]);
    for (const [k, to] of [['leftA', r.toA], ['leftB', r.toB]]) if (s.sorter[k].account === id) items.push(['Share of what is left', to]);
    const [a, b] = ACCOUNT_LOOK[id] || pair('#495057'); return { id, a, b, items, sum: r.acc[id] || 0 };
  }).filter(c => c.items.length);
  return { s, net, share, r, cols, acc: cols.find(c => c.id === accSel) || cols[0] };
}

function treatState() {
  const s = S(), cm = ymOf(today()), now = txIn(cm).filter(t => t.type === 'out'), list = now.filter(t => cat(t.cat).treat);
  return { s, cm, now, list, cats: s.cats.filter(c => c.treat) };
}
const subPick = list => { const on = list.filter(s => !s.paused); return list.find(s => s.id === subSel) || on[0] || list[0] || null; };
const subsShown = () => subMode === 'hustles' ? subs().filter(hustleOf) : personalSubs();

function show3d() {
  if (!window.Pots3D) return;
  if ((SYNC && !user) || !SCENES.includes(tab)) return Pots3D.show({ tab: '', jars: [] });
  const js = jarList(), m = { tab, jars: js.map(j => ({ id: j.id, name: j.name, a: j.a, b: j.b, goal: j.goal, cap: j.cap, bands: j.rows.map(r => r.band) })), sel: jarSel(js).id };
  if (tab === 'pay') { const p = payState(); m.acc = p.acc?.id; m.cols = p.cols.map(c => ({ id: c.id, short: ACCOUNT_SHORT[c.id] || c.id, a: c.a, b: c.b, text: fmt0(c.sum), items: c.items.map(i => Math.max(0, i[1])) })); }
  if (tab === 'treats') { const t = treatState(); m.treats = t.cats.map(c => { const l = t.list.filter(x => x.cat === c.id), [a, b] = pair(c.color); return { id: c.id, name: c.name.replace(/ & treats$/, ''), kind: c.id, a, b, text: fmt(sumOut(l)), items: l.map(x => x.id).reverse() }; }); }
  if (tab === 'subs') {
    const on = subsShown().filter(s => !s.paused), cur = subPick(subsShown());
    m.sub = cur?.id; m.hub = on.length ? `<b>${esc(fmt(on.reduce((a, s) => a + monthlyCost(s), 0)))}</b>a month` : 'Nothing added yet';
    m.subs = on.map(s => { const [a, b] = pair(s.color); return { id: s.id, name: s.name, amt: s.amt, text: fmt(s.amt), d: Math.max(0, daysUntil(nextDue(s))), logo: s.logo, a, b }; });
  }
  Pots3D.show(m);
}
addEventListener('scene-ready', () => {
  if (!window.Pots3D) return;
  Pots3D.onpick(k => {
    if (k.jar) openJar(k.jar);
    else if (k.acc) { accSel = k.acc; render(); }
    else if (k.sub) { subSel = k.sub; subEditing = null; render(); }
    else if (k.treat) { treatSel = treatSel === k.treat ? '' : k.treat; render(); }
  });
  show3d();
});
const jarSel = list => list.find(j => j.id === potSel) || list[0];
function openJar(id) { if (id !== potSel) editing = null; potSel = id; const moved = tab !== 'pots'; tab = 'pots'; render(); if (moved) window.scrollTo(0, 0); }

// Screens without a 3D view only need a title.
function header(title, sub) { head(title, '', sub); return ''; }
function monthSwitch() {
  return `<div class="months"><button class="alt" data-a="month" data-id="-1" aria-label="Previous month">Previous</button><h2>${esc(monthName(ym))}</h2><button class="alt" data-a="month" data-id="1" aria-label="Next month">Next</button></div>`;
}

/* ---------- Home ---------- */
function homeView() {
  ground(['#06465c', '#12857f 46%', '#9fdcc0 80%', PAGE]);
  const s = S(), cm = ymOf(today()), list = txIn(cm), by = spentBy(list), spent = sumOut(list);
  const budgeted = s.cats.filter(c => c.budget > 0);
  const budget = budgeted.reduce((a, c) => a + c.budget, 0);
  const usedBudget = budgeted.reduce((a, c) => a + (by[c.id] || 0), 0);
  const left = budget - usedBudget;
  const pay = live('payslip').filter(p => p.month === cm)[0];
  const paidIn = (pay ? pay.net : 0) + list.filter(t => t.type === 'in').reduce((a, t) => a + t.amt, 0);
  const [y, m] = cm.split('-').map(Number), daysLeft = new Date(y, m, 0).getDate() - new Date().getDate() + 1;
  const tot = savingsTotals(), month = new Date().toLocaleDateString('en-IE', { month: 'long' });
  const ch = tot.ch, due = ch.weeks.filter(w => w.due && !w.done), subsSoon = subsDueSoon();
  const lastPay = live('payslip').sort((a, b) => b.month.localeCompare(a.month))[0];
  const treatNow = sumOut(list.filter(t => cat(t.cat).treat)), treatPrev = sumOut(txIn(addMonths(cm, -1)).filter(t => cat(t.cat).treat));
  head(!budget ? `Spent in ${month}` : left < 0 ? `Over your limits in ${month}` : `Left to spend in ${month}`, fmt(budget ? Math.abs(left) : spent), `${fmt(tot.total)} saved in your jars. Tap one to open it.`);
  const wait = [
    ...subsSoon.map(({ s, d, n }) => `<button class="alert ${n <= 1 ? 'warn' : ''}" data-a="tab" data-id="subs" data-mode="${hustleOf(s) ? 'hustles' : 'personal'}" data-sub="${esc(s.id)}">${logoFor(s.name, s.logo, s.color)}<div><b>${hustleOf(s) ? esc(hustleOf(s).name) + ': ' : ''}${esc(s.name)} ${fmt(s.amt)} ${whenText(n)}</b><div class="mute">${esc(shortDate(d))}${s.account ? ', from ' + esc(s.account) : ''}</div></div></button>`),
    due.length ? `<button class="alert" data-a="jar" data-id="${CHALLENGE}"><span class="dot"></span><div><b>52-week challenge: ${due.length} week${due.length > 1 ? 's' : ''} to tick</b><div class="mute">${fmt(due.reduce((a, w) => a + w.amt, 0))} to put aside</div></div></button>` : '',
    !lastPay || lastPay.month < cm && new Date().getDate() >= s.payday ? `<button class="alert" data-a="tab" data-id="pay"><span class="dot"></span><div><b>Log this month's payslip</b><div class="mute">So your pots get their share</div></div></button>` : '',
    (() => { const lb = localStorage.getItem('pots-last-backup'); return (!lb || (Date.now() - new Date(lb + 'T12:00:00')) / 864e5 > 30) && txs().length ? `<button class="alert" data-a="tab" data-id="settings"><span class="dot"></span><div><b>Time for a backup</b><div class="mute">${lb ? 'Last one ' + esc(shortDate(lb)) : 'None yet'}. Download one in Settings once a month.</div></div></button>` : ''; })()
  ].filter(Boolean);
  const six = Array.from({ length: 6 }, (_, i) => { const k = addMonths(cm, i - 5); return { k, v: sumOut(txIn(k)) }; }), mx = Math.max(...six.map(x => x.v), 1);
  return `${wait.length ? `<section><h2>Needs a look</h2><div class="rows" style="gap:10px">${wait.join('')}</div></section>` : ''}
  <section><div class="top"><h2>Monthly limits</h2><span class="quiet">${budget ? `${fmt(usedBudget)} of ${fmt(budget)}` : ''}</span></div>
    <div class="rows">${budgeted.map(c => ({ c, v: by[c.id] || 0 })).sort((a, b) => pct(b.v, b.c.budget) - pct(a.v, a.c.budget)).map(({ c, v }) => { const p = pct(v, c.budget); return `<div class="limit" style="${ab(c.color)}"><div class="row"><strong>${esc(c.name)}</strong><span>${p > 1 ? `<b class="out">${fmt(v - c.budget)} over</b>` : p === 1 ? 'All used' : p >= .8 ? `<b>${fmt(c.budget - v)} left</b>` : `${fmt(c.budget - v)} left`}</span></div><div class="meter"><i style="width:${Math.min(100, p * 100)}%"></i></div></div>`; }).join('') || '<p class="quiet">Set monthly limits in Settings to see what is left.</p>'}</div></section>
  <section><h2>This month</h2><div class="pair"><div><span>Paid in</span><span class="fig">${fmt(paidIn)}</span></div><div><span>Spent</span><span class="fig">${fmt(spent)}</span></div><div><span>Each day left</span><span class="fig">${fmt(Math.max(0, left) / Math.max(1, daysLeft))}</span></div><div><span>Days to payday</span><span class="fig">${daysToPayday()}</span></div><div><span>Saved this month</span><span class="fig">${tot.thisMonth ? signed(tot.thisMonth) : fmt(0)}</span></div><div><span>Treats</span><span class="fig">${fmt(treatNow)}</span></div></div>
    ${treatPrev ? `<p class="quiet">Treats are ${treatNow > treatPrev ? fmt(treatNow - treatPrev) + ' more than' : fmt(treatPrev - treatNow) + ' less than'} all of last month so far.</p>` : ''}</section>
  <section><div class="top"><h2>Latest spending</h2><button class="link" data-a="tab" data-id="list">History</button></div>
    <div class="rows">${txs().slice(0, 6).map(t => txLine(t)).join('') || '<p class="quiet">Nothing added yet. Tap Add to log spending, upload a bank CSV or snap a receipt.</p>'}</div></section>
  <section><div class="top"><h2>Spending by month</h2><button class="link" data-a="tab" data-id="charts">Charts</button></div>
    <div class="cols" role="img" aria-label="${esc(six.map(x => monthName(x.k) + ' ' + fmt0(x.v)).join(', '))}">${six.map((x, i) => `<div><span>${x.v ? Math.round(x.v / 100).toLocaleString('en-IE') : ''}</span><i style="height:${Math.max(3, x.v / mx * 116)}px;background:linear-gradient(0deg,#06465c,${i === 5 ? '#ffcf3f' : '#6fd3b8'})"></i>${esc(monthShort(x.k).split(' ')[0])}</div>`).join('')}</div><p class="quiet">Euro a month, with ${esc(month)} so far.</p></section>`;
}
const txLine = t => { const c = cat(t.cat), [a, b] = t.type === 'in' ? ['#0a6b45', '#9be07a'] : pair(c.color); return line(a, b, t.desc, `${t.type === 'in' ? 'Money in' : c.name}, ${shortDate(t.date)}`, (t.type === 'in' ? '+' : '') + fmt(t.amt)); };
function txRow(t, edit) {
  if (!edit) return txLine(t);
  return `<div class="item">${txLine(t)}<div class="row">${t.type === 'out' ? `<select data-recat="${esc(t.id)}" aria-label="Category for ${esc(t.desc)}" style="width:auto;min-height:44px">${catOpts(t.cat)}</select>` : '<span></span>'}<button class="link bad" data-a="deltx" data-id="${esc(t.id)}">Delete</button></div></div>`;
}
const catOpts = sel => cats().map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('');

/* ---------- Payslip sorter ---------- */
// Blocks marked data-r are refreshed while the net pay is typed or dragged; the rest is left alone.
function payView() {
  ground(['#0a3f86', '#2b86cf 44%', '#a7dcec 78%', PAGE]);
  const { s, net, share, r, cols, acc } = payState(), A = s.sorter.leftA.account, B = s.sorter.leftB.account;
  const log = live('payslip').sort((a, b) => b.month.localeCompare(a.month)), cm = ymOf(today()), all = cols.reduce((t, c) => t + c.sum, 0);
  const lo = Math.min(Math.floor(r.total * .9 / 10000) * 10000, net), hi = Math.max(Math.ceil(r.total * 1.45 / 10000) * 10000, net, lo + 10000);
  head(r.left < 0 ? 'Short this month' : 'Left after everything is paid', fmt(Math.abs(r.left)), r.left < 0 ? 'Your commitments are more than this pay.' : `${fmt(r.toA)} goes to ${A} and ${fmt(r.toB)} to ${B}.`);
  return `<section><label for="net" style="margin:0"><h2>This month's net pay</h2></label><div class="money">€<input id="net" inputmode="decimal" autocomplete="off" value="${esc((net / 100).toFixed(2))}" data-live="net"></div>
    <input type="range" id="netr" min="${lo}" max="${hi}" step="100" value="${net}" aria-label="Net pay" data-live="netr" style="--a:#0a3f86;--b:#74c7ff;--p:${(net - lo) / (hi - lo) * 100}%">
    <p class="quiet">Drag to try a month with overtime. ${fmt(r.total)} is already committed.</p>
    <label style="margin:0">Share of what is left for ${esc(A)}</label>
    <div class="pills">${[0.5, 0.6, 0.7].map(v => `<button data-a="share" data-id="${v}" class="${Math.abs(share - v) < .001 ? 'on' : ''}">${v * 100}%</button>`).join('')}<input aria-label="Your own share, in percent" style="width:84px;min-height:44px" inputmode="numeric" value="${Math.round(share * 100)}" data-live="share"></div></section>
  ${acc ? `<section data-r="acc"><div class="top"><h2>${esc(acc.id)}</h2><span class="fig">${fmt(acc.sum)}</span></div><div class="rows">${acc.items.map((it, k) => line(mix(acc.a, acc.b, k / Math.max(2, acc.items.length) * .9), mix(acc.a, acc.b, (k + 1) / Math.max(2, acc.items.length) * .9), it[0], '', fmt(it[1]))).join('')}</div></section>` : ''}
  <section data-r="all"><h2>Payday transfers</h2><div class="rows">${cols.map(c => line(c.a, c.b, c.id, '', fmt(c.sum), net ? Math.round(c.sum / net * 100) + '%' : '', `data-a="acc" data-id="${esc(c.id)}" aria-pressed="${c === acc}"`)).join('')}</div><p class="quiet">${fmt(all)} in total${all === net ? ', which is all of your pay.' : '.'}</p></section>
  <form class="card" data-f="logpay">
    <h2>Log a payslip</h2>
    <p class="mute" style="margin-top:6px">Saves the month and adds each savings share to its pot.</p>
    <div class="two"><div><label for="pm">Month</label><input id="pm" type="month" name="month" value="${esc(cm)}" required></div><div><label for="pd">Pay date</label><input id="pd" type="date" name="payDate" value="${esc(cm + '-' + pad(Math.min(s.payday, 28)))}"></div></div>
    <div class="two"><div><label for="pg">Gross pay (€)</label><input id="pg" name="gross" inputmode="decimal"></div><div><label for="po">Overtime (€)</label><input id="po" name="overtime" inputmode="decimal"></div></div>
    <label for="pn">Notes</label><input id="pn" name="notes">
    <div class="gap"></div><button class="pri wide" id="logbtn">Log ${esc(fmt(net))} net pay</button>
  </form>
  <section>
    <h2>Payslips logged</h2>
    <div class="list">${log.map(p => `<div class="item"><div class="row"><b>${esc(monthName(p.month))}</b><span class="amt">${fmt(p.net)}</span></div><div class="row"><span class="mute">${p.gross ? 'Gross ' + fmt(p.gross) + ', ' : ''}${p.overtime ? 'overtime ' + fmt(p.overtime) + ', ' : ''}left over ${fmt(p.left)}</span><button class="link bad" data-a="delpay" data-id="${esc(p.id)}">Delete</button></div>${p.notes ? `<div class="mute">${esc(p.notes)}</div>` : ''}</div>`).join('') || '<div class="empty">None yet.</div>'}</div>
  </section>
  <form data-f="sorter">
    <details><summary>Edit monthly commitments</summary>
    <p class="mute">Change an amount or which account it is paid into. Leave the name empty to remove a line.</p>
    ${s.sorter.items.map((i, n) => `<div class="commit"><input name="n${n}" value="${esc(i.name)}" aria-label="Item"><input name="a${n}" inputmode="decimal" value="${(i.amt / 100).toFixed(2)}" aria-label="Amount"><select name="c${n}" aria-label="Account">${ACCOUNTS.map(a => `<option${a === i.account ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div>`).join('')}
    <div class="commit"><input name="newn" placeholder="New item" aria-label="New item"><input name="newa" inputmode="decimal" placeholder="€" aria-label="New amount"><select name="newc" aria-label="New account">${ACCOUNTS.map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
    <div class="gap"></div><button class="pri wide">Save commitments</button></details>
  </form>`;
}

/* ---------- Pots ---------- */
const longDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
function potsView() {
  const js = jarList(), j = jarSel(js), i = js.indexOf(j), p = j.p, tot = savingsTotals(), ch = tot.ch, bx = tot.bx, isBoxes = j.id === BOXES_ID;
  potSel = j.id; $('prev').hidden = i === 0; $('next').hidden = i === js.length - 1;
  ground([j.a, mix(j.a, j.b, .5) + ' 46%', mix(j.b, PAGE, .45) + ' 80%', PAGE]);
  const left = Math.max(0, (p?.target || 0) - j.bal), ml = p ? monthsLeft(p.by) : 0, isGoal = !!(p && j.goal && p.target);
  head(p ? `${p.name}${p.bank ? ', ' + p.bank : ''}` : isBoxes ? '2027 savings challenge' : '52-week savings challenge', fmt(j.bal), isBoxes ? `${bx.ticked.length} of ${bx.boxes.length} boxes, ${fmt(bx.left)} to go` : !p ? `of ${fmt(ch.total)}, one week at a time` : isGoal ? `${Math.round(pct(j.bal, p.target) * 100)}% of ${fmt(p.target)}` : `The jar fills up at ${fmt0(j.cap)}`);
  const undoable = undo && undo.pot === j.id && get(undo.id);
  const main = p ? `<section><h2>Pour money in</h2>
      <div class="btns">${[2, 10, 20, 50].map((v, k) => `<button class="${k === 2 ? 'go' : 'alt'}" data-a="pour" data-id="${esc(p.id)}" data-v="${v}">€${v}</button>`).join('')}<button class="alt" data-a="undomove" ${undoable ? '' : 'disabled'}>Undo</button></div>
      <form data-f="move" data-id="${esc(p.id)}"><div class="movegrid"><input name="amt" inputmode="decimal" placeholder="Any amount, €" aria-label="Amount" required autocomplete="off"><button class="alt" name="dir" value="in">Add</button><button class="alt" name="dir" value="out">Take out</button></div></form>
      ${isGoal ? `<p class="quiet">${!left ? 'This goal is reached.' : p.by ? `${fmt(Math.ceil(left / ml))} a month reaches ${fmt(p.target)} by ${esc(longDate(p.by))}.` : `${fmt(left)} to go.`}</p>` : ''}</section>`
    : isBoxes ? `<section><div class="top"><h2>${bx.left ? `${Math.floor(pct(bx.saved, bx.total) * 100)}% of ${fmt0(bx.total)}` : 'All 40 boxes done'}</h2><span class="quiet">${bx.ticked.length} of ${bx.boxes.length} boxes</span></div>
      <div class="meter" style="--a:${j.a};--b:${j.b}"><i style="width:${pct(bx.saved, bx.total) * 100}%"></i></div>
      <div class="pair"><div><span>Saved so far</span><span class="fig">${fmt(bx.saved)}</span></div><div><span>Remaining</span><span class="fig">${fmt(bx.left)}</span></div></div>
      <p class="quiet">Tap a box each time you save that amount, in any order. Tap it again to undo.${bx.left && bx.months ? ` About ${fmt0(Math.ceil(bx.left / bx.months / 100) * 100)} a month finishes it by the end of ${BOXES_YEAR}.` : ''}</p>
      <div class="weeks boxes">${bx.boxes.map(b => `<button data-a="box" data-id="${b.n}" class="${b.done ? 'done' : ''}" aria-pressed="${b.done}" aria-label="Box ${b.n}, ${fmt0(b.amt)}${b.done ? ', saved ' + esc(shortDate(b.date)) : ''}"><b>${fmt0(b.amt)}</b>${b.done ? esc(shortDate(b.date)) : ''}</button>`).join('')}</div></section>`
    : `<section><div class="top"><h2>${!ch.started ? 'Starts ' + esc(longDate(S().challenge.start)) : ch.saved >= ch.dueSoFar ? 'On track' : fmt(ch.dueSoFar - ch.saved) + ' behind'}</h2><span class="quiet">${fmt(ch.total - ch.saved)} to go</span></div>
      <p class="quiet">Week 1 is ${fmt(S().challenge.step)}, then ${fmt(S().challenge.step)} more each week. Tap a week when you've put it aside.${ch.next ? ` Next is week ${ch.next.n}, ${fmt(ch.next.amt)} on ${esc(shortDate(ch.next.date))}.` : ''}</p>
      <div class="weeks">${ch.weeks.map(w => `<button data-a="week" data-id="${w.n}" class="${w.done ? 'done' : w.due ? 'due' : ''}" aria-pressed="${w.done}" aria-label="Week ${w.n}, ${fmt(w.amt)}, ${shortDate(w.date)}"><b>${w.n}</b>${fmt0(w.amt)}</button>`).join('')}</div></section>`;
  return `${main}
  ${p && !pots().some(x => x.opening) ? '<div class="alert">First time here? Open each pot, tap Edit this pot and type its current balance. From then on the app keeps the running total for you.</div>' : ''}
  ${j.rows.length ? `<section><h2>Each band is a month</h2><div class="rows">${j.rows.map((r, k) => { const c = bandColor(j, k); return line(c, c, r.name, '', r.amt < 0 ? signed(r.amt) : fmt(r.amt), r.amt < 0 ? 'taken out' : ''); }).reverse().join('')}</div></section>` : p ? '<section><h2>Nothing in yet</h2><p class="quiet">Pour some in, or type the balance it already has.</p></section>' : ''}
  ${p ? editing === p.id ? potEditor(p, moves(p.id)) : `<div class="btns"><button class="alt" data-a="editpot" data-id="${esc(p.id)}">Edit this pot</button></div>` : ''}
  <section><div class="top"><h2>All jars</h2><span class="fig">${fmt(tot.total)}</span></div><p class="quiet">${fmt(tot.savTotal)} in savings accounts, ${fmt(tot.goalTotal)} of ${fmt(tot.goals.reduce((a, x) => a + (x.target || 0), 0))} for goals${ch.saved + bx.saved ? `, ${fmt(ch.saved + bx.saved)} from challenges` : ''}.</p>
    <div class="rows">${js.map(x => line(x.a, x.b, x.name, x.p ? x.p.bank || (x.goal ? 'Goal' : 'Savings account') : x.kind, fmt(x.bal), x.goal && x.cap ? 'of ' + fmt(x.p ? x.p.target : x.cap) : '', `data-a="jar" data-id="${esc(x.id)}" aria-pressed="${x === j}"`)).join('')}</div></section>
  <form data-f="newpot"><details><summary>Add a pot</summary>
    <label for="np">Name</label><input id="np" name="name" required>
    <div class="two"><div><label for="ng">Type</label><select id="ng" name="group"><option value="savings">Savings account</option><option value="goal">Goal with a target</option></select></div><div><label for="nb">Bank</label><input id="nb" name="bank"></div></div>
    <div class="two"><div><label for="nt">Target (€, goals)</label><input id="nt" name="target" inputmode="decimal"></div><div><label for="nd">Target date</label><input id="nd" type="date" name="by"></div></div>
    <label for="no">Current balance (€)</label><input id="no" name="opening" inputmode="decimal">
    <div class="gap"></div><button class="pri wide">Add pot</button></details></form>`;
}
function potEditor(p, ms) {
  return `<form class="card" data-f="pot" data-id="${esc(p.id)}">
    <div class="row"><h2>Edit ${esc(p.name)}</h2><button type="button" class="link" data-a="editpot" data-id="${esc(p.id)}">Close</button></div>
    <label for="en">Name</label><input id="en" name="name" value="${esc(p.name)}" required>
    <div class="two"><div><label for="ed">Balance on this date</label><input id="ed" type="date" name="openingDate" value="${esc(p.openingDate || today())}"></div><div><label for="eo">was (€)</label><input id="eo" name="opening" inputmode="decimal" value="${((p.opening || 0) / 100).toFixed(2)}"></div></div>
    <p class="mute" style="margin-top:6px">Moves dated before that day are not counted twice: type the balance after them.</p>
    ${p.group === 'goal' ? `<div class="two"><div><label for="et">Target (€)</label><input id="et" name="target" inputmode="decimal" value="${((p.target || 0) / 100).toFixed(2)}"></div><div><label for="eb">Target date</label><input id="eb" type="date" name="by" value="${esc(p.by || '')}"></div></div>` : ''}
    <label>Colour</label><div class="swatches">${PALETTE.map(([c], i) => `<label style="${ab(c)}"><input type="radio" name="color" value="${c}" aria-label="Colour ${i + 1}"${c === p.color ? ' checked' : ''}><span></span></label>`).join('')}</div>
    <div class="gap"></div><div class="row"><button class="pri">Save</button><button type="button" class="link bad" data-a="delpot" data-id="${esc(p.id)}">Delete pot</button></div>
    <h3 style="margin-top:20px">Every move</h3>
    <div class="list">${ms.map(m => `<div class="item row"><span class="mute">${esc(shortDate(m.date))}, ${esc(m.note || (m.amt > 0 ? 'Added' : 'Taken out'))}</span><span class="row"><b class="amt">${signed(m.amt)}</b>${m.payslip ? '' : `<button type="button" class="link bad" data-a="delmove" data-id="${esc(m.id)}">Delete</button>`}</span></div>`).join('') || '<div class="empty">No moves yet.</div>'}</div>
  </form>`;
}

/* ---------- Treats ---------- */
function treatsView() {
  ground(['#a3271a', '#ee6a45 44%', '#ffc9a0 78%', PAGE]);
  const { s, cm, now, list: tNow, cats: treatCats } = treatState(), pm = addMonths(cm, -1), prev = txIn(pm).filter(t => t.type === 'out');
  const tPrev = prev.filter(t => cat(t.cat).treat);
  const dayOfMonth = new Date().getDate();
  const prevSameDay = tPrev.filter(t => +t.date.slice(8) <= dayOfMonth);
  const wk = weekStart(today());
  const wSum = sumOut(txs().filter(t => t.type === 'out' && t.date >= wk && cat(t.cat).spend)), allowance = s.weeklyAllowance;
  const daysInWeekLeft = 7 - ((new Date().getDay() + 6) % 7);
  const small = now.filter(t => t.amt < s.smallSpend), smallPrev = prev.filter(t => t.amt < s.smallSpend);
  const coffee = tNow.filter(t => t.cat === 'coffee');
  if (treatSel && !treatCats.some(c => c.id === treatSel)) treatSel = '';
  const shown = treatSel ? tNow.filter(t => t.cat === treatSel) : tNow;
  // One tap logs the same thing again; a category with nothing to repeat opens the Add screen.
  const again = treatCats.map(c => ({ c, t: txs().find(t => t.type === 'out' && t.cat === c.id) })), undoable = undo && undo.tx && get(undo.id);
  head('Treats in ' + new Date().toLocaleDateString('en-IE', { month: 'long' }), fmt(sumOut(tNow)), tNow.length ? `${tNow.length} of them, one object for each. Tap a pile to list it.` : 'Coffee, takeaways and the little things pile up here.');
  return `<section><h2>Had another?</h2><div class="btns">${again.map(({ c, t }, i) => t ? `<button class="${i ? 'alt' : 'go'}" data-a="again" data-id="${esc(t.id)}" aria-label="Log ${esc(t.desc)} ${fmt(t.amt)} again">${esc(t.desc.length > 18 ? c.name : t.desc)} ${fmt(t.amt)}</button>` : `<button class="alt" data-a="addcat" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')}<button class="alt" data-a="undotx" ${undoable ? '' : 'disabled'}>Undo</button></div></section>
  <section style="--a:#a3271a;--b:#ffb14a"><div class="top"><h2>This week's allowance</h2><span class="fig">${wSum > allowance ? fmt(wSum - allowance) + ' over' : fmt(allowance - wSum) + ' left'}</span></div><div class="meter"><i style="width:${Math.min(100, pct(wSum, allowance) * 100)}%"></i></div><p class="quiet">${fmt(wSum)} of ${fmt(allowance)}, with ${daysInWeekLeft} day${daysInWeekLeft > 1 ? 's' : ''} left.</p></section>
  <section><div class="top"><h2>${treatSel ? esc(cat(treatSel).name) : 'Where they went'}</h2>${treatSel ? '<button class="link" data-a="treatall">Show all</button>' : ''}</div><div class="rows">${shown.slice(0, treatSel ? 60 : 15).map(t => txLine(t)).join('') || '<p class="quiet">None logged this month.</p>'}</div></section>
  <section><h2>Against last month</h2>
    <table><thead><tr><th>Treat</th><th class="r">Times</th><th class="r">Now</th><th class="r">Last month</th></tr></thead><tbody>
    ${treatCats.map(c => { const a = tNow.filter(t => t.cat === c.id), b = tPrev.filter(t => t.cat === c.id), sa = sumOut(a), sb2 = sumOut(b); return `<tr><td><span class="swatch" style="background:linear-gradient(0deg,${pair(c.color)})"></span>${esc(c.name)}</td><td class="r">${a.length}</td><td class="r amt ${sb2 && sa > sb2 ? 'out' : ''}">${fmt(sa)}</td><td class="r mute">${fmt(sb2)}</td></tr>`; }).join('')}
    </tbody></table>
    <p class="quiet">By this day last month you had spent ${fmt(sumOut(prevSameDay))}, and ${fmt(sumOut(tPrev))} by the end of it.</p>
    ${coffee.length ? `<p class="quiet">${coffee.length} coffee${coffee.length > 1 ? 's' : ''} at ${fmt(Math.round(sumOut(coffee) / coffee.length))} each on average. Halving them would keep about ${fmt(Math.round(sumOut(coffee) / dayOfMonth * 30 / 2))} a month for your goals.</p>` : ''}</section>
  <section><div class="top"><h2>Small spends under ${fmt(s.smallSpend)}</h2><span class="fig">${fmt(sumOut(small))}</span></div>
    <p class="quiet">${small.length} small payment${small.length === 1 ? '' : 's'} this month in every category. Last month it was ${fmt(sumOut(smallPrev))} from ${smallPrev.length}.</p></section>`;
}

/* ---------- Add ---------- */
function addView() {
  const d = draft || { type: 'out', amt: '', desc: '', date: today(), cat: '' };
  return `${header('Add spending', 'Type it, upload a bank CSV or snap a receipt')}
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
  ${addMode === 'csv' ? `<section class="span">
    <h2>Upload a bank CSV</h2>
    <div class="mute">Export a statement as CSV from Monzo, PTSB, Revolut, N26 or bunq, then pick the file. Rows that are already in the app are skipped.</div>
    <label for="file">CSV file</label><input type="file" id="file" accept=".csv,text/csv">
    ${csv ? csvView() : ''}
  </section>` : ''}
  ${addMode === 'receipt' ? `<section>
    <h2>Snap a receipt</h2>
    <div class="mute">Read on this phone, free; the photo is not uploaded anywhere. It works best with a flat receipt in good light. Check the numbers before saving.</div>
    <label for="photo">Receipt photo</label><input type="file" id="photo" accept="image/*" capture="environment">
    <div class="mute" id="rmsg" style="margin-top:8px" role="status">${esc(receiptMsg)}</div>
  </section>` : ''}
  </div>`;
}
function csvView() {
  const n = csv.rows.filter(r => r.on).length;
  return `<div class="note info" style="margin-top:12px">${esc(csv.msg)}</div>
  <div class="list">${csv.rows.map((r, i) => `<div class="item"><label class="check" style="margin:0"><input type="checkbox" data-row="${i}"${r.on ? ' checked' : ''}><span class="ellip" style="flex:1">${esc(shortDate(r.date))}, ${esc(r.desc)}${r.dup ? ' <span class="warn">(already in)</span>' : ''}</span><b class="amt ${r.type === 'in' ? 'in' : 'out'}">${r.type === 'in' ? '+' : '−'}${fmt(r.amt)}</b></label>${r.type === 'out' ? `<select data-rowcat="${i}" aria-label="Category" style="margin-top:6px">${catOpts(r.cat)}</select>` : ''}</div>`).join('')}</div>
  <div class="gap"></div><div class="two"><button class="pri" data-a="import">Import ${n}</button><button data-a="cancelcsv">Cancel</button></div>`;
}

/* ---------- History ---------- */
function listView() {
  const l = txIn(ym), by = spentBy(l);
  return `${header('History', 'Every transaction, month by month')}${monthSwitch()}
  <div class="grid">
  <section><div class="pair"><div><span>Spent</span><span class="fig">${fmt(sumOut(l))}</span></div><div><span>Money in</span><span class="fig">${fmt(l.filter(t => t.type === 'in').reduce((a, t) => a + t.amt, 0))}</span></div></div>
    <div class="rows">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const c = cat(id); return `<div class="limit" style="${ab(c.color)}"><div class="row"><strong>${esc(c.name)}</strong><span class="amt">${fmt(v)}${c.budget ? ` <span class="mute">of ${fmt(c.budget)}</span>` : ''}</span></div>${c.budget ? `<div class="meter"><i style="width:${Math.min(100, pct(v, c.budget) * 100)}%"></i></div>` : ''}</div>`; }).join('') || '<div class="empty">Nothing spent this month.</div>'}</div>
  </section>
  <section><div class="top"><h2>Transactions</h2>${l.length ? '<button class="link" data-a="export">Export CSV</button>' : ''}</div>
    <p class="mute">Change a category and the app remembers it for that shop next time.</p>
    <div class="list">${l.map(t => txRow(t, true)).join('') || '<div class="empty">No transactions this month.</div>'}</div></section>
  </div>`;
}

/* ---------- Settings ---------- */
function settingsView() {
  const s = S();
  return `${header('Settings', 'Budgets, allowances and your account')}
  <form class="grid settings" data-f="settings">
  <section class="card">
    <h2>Account and sync</h2>
    ${SYNC ? `<div>Signed in as <b>${esc(user?.email)}</b></div><div class="mute">Your data syncs between your iPhone and iPad through your own Supabase database.</div><div class="gap"></div><div class="two"><button type="button" data-a="syncnow">Sync now</button><button type="button" data-a="signout">Sign out</button></div>` : '<p class="mute">Sync is not set up yet, so data stays on this device only.</p>'}
    <h2 style="margin-top:16px">Allowances</h2>
    <div class="two"><div><label for="wa">Weekly Spending allowance (€)</label><input id="wa" name="weeklyAllowance" inputmode="decimal" value="${(s.weeklyAllowance / 100).toFixed(2)}"></div><div><label for="ss">Small spend is under (€)</label><input id="ss" name="smallSpend" inputmode="decimal" value="${(s.smallSpend / 100).toFixed(2)}"></div></div>
    <div class="two"><div><label for="pdy">Payday (day of month)</label><input id="pdy" name="payday" inputmode="numeric" value="${s.payday}"></div><div><label for="cs">52-week challenge starts</label><input id="cs" type="date" name="chStart" value="${esc(s.challenge.start)}"></div></div>
    <h2 style="margin-top:16px">Backup</h2>
    <div class="two"><button type="button" data-a="backup">Download backup</button><label class="filebtn">Restore backup<input type="file" id="restore" accept=".json,application/json"></label></div>
  </section>
  <section class="card">
    <h2>Categories and monthly limits</h2>
    <div class="mute">Treat = unplanned spending (shows on Treats). Weekly = counts toward the weekly allowance. Alerts appear at 80% of a limit.</div>
    <table><thead><tr><th>Category</th><th>Limit €</th><th>Treat</th><th>Weekly</th></tr></thead><tbody>
    ${s.cats.map((c, i) => `<tr><td><input name="cn${i}" value="${esc(c.name)}" aria-label="Category name"></td><td><input name="cb${i}" inputmode="decimal" placeholder="None" value="${c.budget ? (c.budget / 100).toFixed(2) : ''}" aria-label="${esc(c.name)} monthly limit" style="min-width:74px;max-width:110px"></td><td><input type="checkbox" name="ct${i}"${c.treat ? ' checked' : ''} aria-label="${esc(c.name)} is a treat"></td><td><input type="checkbox" name="cw${i}"${c.spend ? ' checked' : ''} aria-label="${esc(c.name)} counts toward weekly allowance"></td></tr>`).join('')}
    </tbody></table>
    <label for="newcat">Add a category</label><input id="newcat" name="newcat" placeholder="e.g. Haircuts">
  </section>
  <div class="span"><button class="pri wide">Save settings</button></div>
  </form>`;
}

/* ---------- Login ---------- */
let loginMsg = '', loginMode = 'in';
function loginView() {
  return `<form class="card login" data-f="login">
    <h1>${loginMode === 'in' ? 'Sign in to Pots' : 'Create your login'}</h1>
    <div class="mute" style="margin-top:6px">${loginMode === 'in' ? 'Use the same email and password on your iPhone and iPad.' : 'Do this once. Then use the same login on your other device.'}</div>
    <label for="em">Email</label><input id="em" type="email" name="email" autocomplete="username" required>
    <label for="pw">Password</label><input id="pw" type="password" name="password" autocomplete="${loginMode === 'in' ? 'current-password' : 'new-password'}" minlength="8" required>
    <div class="gap"></div><button class="pri wide">${loginMode === 'in' ? 'Sign in' : 'Create login'}</button>
    <button type="button" class="link wide" data-a="loginmode">${loginMode === 'in' ? 'First time? Create your login' : 'Already have a login? Sign in'}</button>
    ${loginMsg ? `<div class="alert warn" style="margin-top:10px" role="alert">${esc(loginMsg)}</div>` : ''}
  </form>`;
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
  return `<span class="logo" style="background:linear-gradient(0deg,${pair(color || '#5b3df5')[0]},${mix(...pair(color || '#5b3df5'), .5)})"><b>${letter}</b>${logo ? `<img src="${esc(logo)}" alt="" referrerpolicy="no-referrer" onload="this.className='ok'" onerror="this.remove()">` : ''}</span>`;
}
const acctLogo = a => (S().acctLogos || {})[a] || (ACCOUNT_SITES[a] ? siteIcon(ACCOUNT_SITES[a]) : '');
const acctChip = a => a ? `<span class="acct">${logoFor(a, acctLogo(a), '#495057')}${esc(a)}</span>` : '';

const subSwitch = () => `<div class="pick" role="group" aria-label="Whose subscriptions">${[['personal', 'Personal'], ['hustles', 'Side hustles']].map(([k, n]) => `<button data-a="submode" data-id="${k}" aria-pressed="${subMode === k}">${n}</button>`).join('')}</div>`;
function subsView() {
  ground(['#0a5570', '#1fa3b5 44%', '#a9e8dd 78%', PAGE]);
  const all = subsShown(), on = all.filter(s => !s.paused), nx = on[0], cur = subPick(all), n = nx ? daysUntil(nextDue(nx)) : 0;
  if (nx) head(`${nx.name} renews ${whenText(n)}`, fmt(nx.amt), `${nx.account ? `From ${nx.account} on ` : 'On '}${shortDate(nextDue(nx))}. Turn the ring to look 30 days ahead.`);
  else head(subMode === 'hustles' ? 'Side hustle subscriptions' : 'Your subscriptions', fmt(0), 'Add one and it takes its place on the ring, on the day it renews.');
  const top = subEditing === 'new' ? subEditor(null) : subEditing && cur && all.some(s => s.id === subEditing) ? subEditor(all.find(s => s.id === subEditing)) : cur ? subCard(cur) : '';
  return `<section>${subSwitch()}${top}${subEditing ? '' : `<div class="btns"><button class="alt" data-a="subedit" data-id="new" data-h="">Add a subscription</button></div>`}</section>${subMode === 'hustles' ? hustlesView() : personalSubsView()}`;
}
const next30Of = on => { const end = isoOf(new Date(Date.now() + 30 * 864e5)); return on.reduce((a, s) => a + paymentsBetween(s, today(), end).length * s.amt, 0); };
function subLine(s) {
  const d = nextDue(s), n = daysUntil(d), cur = subPick(subsShown());
  return `<button class="line${s.paused ? ' paused' : ''}" data-a="subpick" data-id="${esc(s.id)}" aria-pressed="${cur?.id === s.id}">${logoFor(s.name, s.logo, s.color)}<span><strong>${esc(s.name)}</strong><small>${s.paused ? 'Paused' : `${esc(shortDate(d))}, ${whenText(n)}`}</small></span><span class="r"><span class="fig">${fmt(s.amt)}</span><small>${esc(CYCLES[s.cycle]?.[1] || '')}</small></span></button>`;
}
const dueRows = soon => soon.map(({ s, d, n }) => `<div class="alert ${n <= 1 ? 'warn' : ''}"><span class="dot"></span><div style="flex:1;min-width:0"><b>${esc(s.name)} ${fmt(s.amt)} ${whenText(n)}</b><div class="mute">${esc(shortDate(d))}${s.account ? ', from ' + esc(s.account) : ''}</div></div><button class="small pri" data-a="subpaid" data-id="${esc(s.id)}" aria-label="Mark ${esc(s.name)} as paid">Paid</button></div>`).join('');
function personalSubsView() {
  const all = personalSubs(), on = all.filter(s => !s.paused);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0);
  const soon = subsDueSoon(all);
  const byAcct = {}; for (const s of on) byAcct[s.account || 'Not set'] = (byAcct[s.account || 'Not set'] || 0) + monthlyCost(s);
  const shown = subFilter === 'all' ? all : all.filter(s => (s.account || 'Not set') === subFilter);
  return `<section><div class="pair"><div><span>A month</span><span class="fig">${fmt(month)}</span></div><div><span>A year</span><span class="fig">${fmt(month * 12)}</span></div><div><span>Next 30 days</span><span class="fig">${fmt(next30Of(on))}</span></div></div></section>
  <section><div class="top"><h2>${subFilter === 'all' ? 'Every subscription' : 'Paid from ' + esc(subFilter)}</h2>${subFilter !== 'all' ? '<button class="link" data-a="subfilter" data-id="all">Show all</button>' : `<span class="quiet">${on.length} active${all.length > on.length ? ', ' + (all.length - on.length) + ' paused' : ''}</span>`}</div>
    <div class="rows">${shown.map(subLine).join('')}</div>
    ${!all.length && subEditing !== 'new' ? `<p class="quiet">None yet. Pick one to start with:</p><div class="pills">${SUB_PRESETS.slice(0, 8).map(([n]) => `<button data-a="subpreset" data-id="${esc(n)}" data-h="">${esc(n)}</button>`).join('')}</div>` : ''}</section>
  <section><h2>Reminders</h2>
    ${dueRows(soon) || '<p class="quiet">Nothing due right now. Each subscription warns you here as many days ahead as you choose.</p>'}
    <p class="quiet">For a notification on your phone, add the reminders to your Calendar. Each payment gets an alert at your chosen lead time and repeats with the subscription.</p>
    <div class="two"><div><label for="rt" style="margin-top:0">Alert time</label><input id="rt" type="time" value="${esc(S().remindTime || '09:00')}" data-live="remindtime"></div><div><button class="alt" data-a="subcal" data-id="" ${on.length ? '' : 'disabled'}>Add all to Calendar</button></div></div>
  </section>
  <section><h2>Paid from</h2>
    <div class="list">${Object.entries(byAcct).sort((a, b) => b[1] - a[1]).map(([a, v]) => `<div class="row"><button class="acctbtn" data-a="subfilter" data-id="${esc(subFilter === a ? 'all' : a)}" aria-pressed="${subFilter === a}">${acctChip(a)}</button><span class="amt">${fmt(v)} <span class="mute">a month</span></span></div>`).join('') || '<div class="empty">Add a subscription to see which account pays for what.</div>'}</div>
    <details><summary>Account logos</summary>
      <p class="mute">Upload a logo for an account, or leave it to use the bank's own website icon.</p>
      ${subAccounts().map(a => `<div class="item row">${acctChip(a)}<span class="row"><label class="filebtn">Upload<input type="file" accept="image/*" data-acctlogo="${esc(a)}" aria-label="Upload a logo for ${esc(a)}"></label>${(S().acctLogos || {})[a] ? `<button class="link bad" data-a="acctlogodel" data-id="${esc(a)}">Reset</button>` : ''}</span></div>`).join('')}
      <form data-f="newacct" class="two" style="margin-top:8px"><input name="name" placeholder="Another card or account" aria-label="New account" required><button class="alt">Add account</button></form>
    </details>
  </section>`;
}
function hustlesView() {
  const all = subs().filter(hustleOf), on = all.filter(s => !s.paused);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0);
  return `<section><div class="pair"><div><span>A month</span><span class="fig">${fmt(month)}</span></div><div><span>A year</span><span class="fig">${fmt(month * 12)}</span></div><div><span>Next 30 days</span><span class="fig">${fmt(next30Of(on))}</span></div></div></section>
  ${HUSTLES.map(hustleSection).join('')}
  <section><h2>Where the money goes</h2>${month ? '<p class="quiet">Each hustle\'s share of the monthly cost.</p><div class="chartbox"><div id="ch-hustle-share"></div></div>' : '<div class="empty">Add a side hustle subscription to see this.</div>'}</section>
  <section><h2>Next 12 months</h2>${on.length ? '<p class="quiet">What each hustle will pay out each month, so yearly renewals don\'t catch you out.</p><div class="chartbox tall"><div id="ch-hustle-year"></div></div>' : '<div class="empty">Add a side hustle subscription to see this.</div>'}</section>`;
}
function drawHustleCharts() {
  const on = subs().filter(s => hustleOf(s) && !s.paused);
  const per = h => on.filter(s => s.hustle === h.id).reduce((a, s) => a + monthlyCost(s), 0);
  const total = HUSTLES.reduce((a, h) => a + per(h), 0);
  add3d('ch-hustle-share', 'donut', { label: 'Monthly cost per side hustle', center: ['A month', fmt0(total)], items: HUSTLES.map(h => ({ label: h.name, value: per(h), color: chartColor(h.color) })), tip: it => `${fmt(it.value * 12)} a year` });
  const start = ymOf(today()), months = Array.from({ length: 12 }, (_, i) => addMonths(start, i));
  const paid = (h, m) => on.filter(s => s.hustle === h.id).reduce((a, s) => a + paymentsBetween(s, m === start ? today() : m + '-01', monthEnd(m)).length * s.amt, 0);
  add3d('ch-hustle-year', 'bars', {
    label: 'Side hustle payments due in each of the next 12 months',
    labels: months.map(monthShort),
    series: HUSTLES.map(h => ({ name: h.name, color: chartColor(h.color), values: months.map(m => paid(h, m)) })), hideZero: true,
    tip: i => { const m = months[i], names = on.filter(s => paymentsBetween(s, m === start ? today() : m + '-01', monthEnd(m)).length).map(s => s.name); return names.length ? 'Due: ' + names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : '') : 'Nothing due'; }
  });
  chartsFresh = false;
}
function hustleSection(h) {
  const list = hustleSubs(h.id), on = list.filter(s => !s.paused), soon = subsDueSoon(list), acct = hustleAcct(h), set = hustleSet(h.id);
  const month = on.reduce((a, s) => a + monthlyCost(s), 0);
  return `<section id="hustle-${h.id}">
    <div class="hustlehead">${logoFor(h.name, hustleLogo(h), h.color)}<div style="flex:1;min-width:0"><h2>${esc(h.name)}</h2><p class="quiet">${fmt(month)} a month${on.length ? `, ${fmt(next30Of(on))} in the next 30 days` : ''}</p></div><button class="small" data-a="subedit" data-id="new" data-h="${h.id}" aria-label="Add a ${esc(h.name)} subscription">Add</button></div>
    ${list.length ? `<div class="rows">${list.map(subLine).join('')}</div>` : `<p class="quiet">No subscriptions yet. Pick one to start with:</p><div class="pills">${HUSTLE_PRESETS.slice(0, 6).map(([n]) => `<button data-a="subpreset" data-id="${esc(n)}" data-h="${h.id}">${esc(n)}</button>`).join('')}</div>`}
    ${dueRows(soon)}
    ${on.length ? `<div class="btns"><button class="alt" data-a="subcal" data-id="${h.id}">Add reminders to Calendar</button></div>` : ''}
    <details><summary>Logo and account for ${esc(h.name)}</summary>
      <label for="ha-${h.id}">Paid from</label>
      <select id="ha-${h.id}" data-hustleacct="${h.id}"><option value="">Not set</option>${subAccounts().map(a => `<option${a === acct ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
      <div class="mute" style="margin-top:4px">New ${esc(h.name)} subscriptions use this account. Changing it also moves the ones paid from the old account.</div>
      <label>Logo</label>
      <div class="row" style="justify-content:flex-start">${logoFor(h.name, hustleLogo(h), h.color)}<label class="filebtn">Upload picture<input type="file" accept="image/*" data-hustlelogo="${h.id}"></label>${set.logo || set.site ? `<button type="button" class="link bad" data-a="hustlelogodel" data-id="${h.id}">Remove</button>` : ''}</div>
      <form data-f="hustlesite" data-id="${h.id}" class="two" style="margin-top:6px"><input name="site" placeholder="or its website, e.g. ${esc(h.id)}.com" aria-label="${esc(h.name)} website for the logo" value="${esc(set.site || '')}" autocomplete="off"><button class="alt">Use website logo</button></form>
      <form data-f="newacct" class="two" style="margin-top:8px"><input name="name" placeholder="Another card or account" aria-label="New account" required><button class="alt">Add account</button></form>
    </details>
  </section>`;
}
function subCard(s) {
  const d = nextDue(s), n = daysUntil(d), paid = !!get(subPaidId(s, d));
  return `<div class="sheet${s.paused ? ' paused' : ''}" style="display:grid;gap:14px">
    <div class="row">${logoFor(s.name, s.logo, s.color)}<div style="flex:1"><h2>${esc(s.name)}</h2><p class="quiet">${hustleOf(s) ? esc(hustleOf(s).name) : s.cycle !== 'month' ? fmt(monthlyCost(s)) + ' a month on average' : fmt(monthlyCost(s) * 12) + ' a year'}</p></div><div style="text-align:right"><span class="fig" style="font-size:23px">${fmt(s.amt)}</span><p class="quiet">${esc(CYCLES[s.cycle]?.[1] || '')}</p></div></div>
    <p>${s.paused ? 'Paused, so no reminders.' : `Renews ${esc(new Date(d + 'T12:00:00').toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' }))}, ${whenText(n)}.`} ${s.account ? `Paid from ${esc(s.account)}.` : ''} ${s.paused ? '' : s.remind === 0 ? 'Reminder on the day.' : `Reminder ${esc(remindLabel(s.remind ?? 3))}.`}${s.notes ? ` <span class="mute">${esc(s.notes)}</span>` : ''}</p>
    <div class="btns">${s.paused ? '' : paid ? '<button class="alt" disabled>Logged as paid</button>' : `<button class="go" data-a="subpaid" data-id="${esc(s.id)}">Mark paid</button>`}<button class="alt" data-a="subedit" data-id="${esc(s.id)}">Edit</button></div>
  </div>`;
}
function subEditor(s) {
  const nh = HUSTLES.find(h => h.id === subNewHustle);
  const x = s || { name: '', amt: 0, cycle: 'month', first: today(), account: (nh && hustleAcct(nh)) || 'Monzo', remind: 3, cat: 'bills', site: '', hustle: subNewHustle, ...(subPreset || {}) };
  const presets = x.hustle ? HUSTLE_PRESETS : SUB_PRESETS;
  const logo = subDraftLogo ?? x.logo ?? '';
  const r = x.remind ?? 3;
  return `<form class="card" data-f="sub" data-id="${esc(s ? s.id : '')}">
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
    <div class="row" style="justify-content:flex-start">${logoFor(x.name || '?', logo, x.color)}<label class="filebtn">Upload picture<input type="file" accept="image/*" id="sublogo"></label>${logo ? '<button type="button" class="link bad" data-a="sublogodel">Remove</button>' : ''}</div>
    <div class="two" style="margin-top:6px"><input name="site" placeholder="or its website, e.g. netflix.com" aria-label="Website for the logo" value="${esc(x.site || '')}" autocomplete="off"><button type="button" class="alt" data-a="sublogosite">Use website logo</button></div>
    <input type="hidden" name="logo" value="${esc(logo)}">
    <label class="check" style="margin-top:12px"><input type="checkbox" name="paused"${x.paused ? ' checked' : ''}>Paused or cancelled (keeps it here, stops reminders)</label>
    <label for="snote">Notes</label><input id="snote" name="notes" value="${esc(x.notes || '')}" placeholder="e.g. Family plan, cancel before trial ends">
    <div class="gap"></div>
    <div class="two"><button class="pri">Save</button><button type="button" class="alt" data-a="subcancel">Cancel</button></div>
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
const boxesAt = end => boxInfo().ticked.filter(b => b.date <= end).reduce((a, b) => a + b.amt, 0);

function chartsView() {
  const s = S(), list = txIn(ym), by = spentBy(list), spent = sumOut(list);
  const catRows = Object.entries(by).map(([id, v]) => ({ c: cat(id), v })).sort((a, b) => b.v - a.v);
  const budgeted = s.cats.filter(c => c.budget > 0);
  const months = monthsTo(ym, chartRange);
  const seg = (items, cur, act) => `<div class="pick" role="group">${items.map(([k, n]) => `<button aria-pressed="${cur == k}" data-a="${act}" data-id="${k}">${n}</button>`).join('')}</div>`;
  const overs = budgeted.filter(c => (by[c.id] || 0) > c.budget).length;
  return `${header('Charts', 'Where your money goes')}
  ${monthSwitch()}
  <div class="grid">
  <section>
    <h2>Spending by category</h2><div class="mute">${esc(monthName(ym))}, ${fmt(spent)} spent</div>
    ${catRows.length ? `<div class="chartbox donut"><div id="ch-cat" role="img" aria-label="Spending by category for ${esc(monthName(ym))}: ${esc(catRows.slice(0, 5).map(x => x.c.name + ' ' + fmt(x.v)).join(', '))}"></div></div>
    <div class="list legend">${catRows.map(x => `<div class="item row"><span class="ellip"><span class="swatch" style="background:linear-gradient(0deg,${pair(x.c.color)})"></span>${esc(x.c.name)}</span><span class="amt">${fmt(x.v)} <span class="mute">${Math.round(pct(x.v, spent) * 100)}%</span></span></div>`).join('')}</div>`
      : '<div class="empty">No spending logged in this month yet.</div>'}
  </section>
  <section>
    <h2>Budget vs actual</h2><div class="mute">${esc(monthName(ym))}, ${budgeted.length ? (overs ? overs + ' over the limit' : 'all within the limit') : ''}</div>
    ${budgeted.length ? `<div class="chartbox tall"><div id="ch-budget" role="img" aria-label="Monthly limit against amount spent for each category"></div></div>
    <div class="mute">The pale columns at the back are your limits. Green is under 80% of the limit, amber 80% or more, red over.</div>`
      : '<div class="empty">No monthly limits set. Add them in Settings.</div>'}
  </section>
  <section class="span">
    <div class="top"><div><h2>Monthly spending</h2><div class="mute">${esc(monthName(months[0]))} to ${esc(monthName(ym))}</div></div>${seg([[6, '6 months'], [12, '12 months']], chartRange, 'chrange')}</div>
    <div class="chartbox tall"><div id="ch-trend" role="img" aria-label="Money spent, money paid in and treats per month"></div></div>
  </section>
  <section class="span">
    <div class="top"><div><h2>Pot balances over time</h2><div class="mute">Balance at the end of each month, from the day you typed each pot's balance</div></div>${seg([['savings', 'Savings'], ['goal', 'Goals'], ['total', 'Total']], potsMode, 'potsmode')}</div>
    <div class="chartbox tall"><div id="ch-pots" role="img" aria-label="Pot balances at the end of each month"></div></div>
  </section>
  </div>`;
}

// 3D charts (chart3d.js, our own small library): drag sideways to turn, tap for values.
const C3D_THEME = { font: '"Reddit Sans", system-ui, sans-serif', text: '#416370', strong: '#0a2f3d', tipBg: '#0a2f3d', grid: 'rgba(10,47,61,.14)', wall: 'rgba(18,133,127,.06)', floor: 'rgba(18,133,127,.1)' };
const chartColor = c => mix(...pair(c), .3);
function add3d(id, kind, cfg) { const el = $(id); if (el && window.Chart3D) charts.push(Chart3D[kind](el, { theme: C3D_THEME, fmt, fmtAxis: fmt0, minSpan: 10000, animate: chartsFresh, ...cfg })); }

function drawCharts() {
  const s = S();
  // 1. Spending by category (3D doughnut)
  const by = spentBy(txIn(ym)), rows = Object.entries(by).map(([id, v]) => ({ c: cat(id), v })).sort((a, b) => b.v - a.v);
  const spent = rows.reduce((a, x) => a + x.v, 0);
  add3d('ch-cat', 'donut', { label: `Spending by category for ${monthName(ym)}`, legend: false, center: ['Spent', fmt0(spent)], items: rows.map(x => ({ label: x.c.name, value: x.v, color: chartColor(x.c.color) })) });

  // 2. Budget vs actual (3D columns: limits at the back, spending in front)
  const bud = s.cats.filter(c => c.budget > 0);
  const spentCol = c => { const v = by[c.id] || 0; return v > c.budget ? '#c8361f' : v >= c.budget * .8 ? '#e39a00' : '#12857f'; };
  add3d('ch-budget', 'bars', {
    label: 'Monthly limit against amount spent for each category',
    labels: bud.map(c => c.name),
    series: [
      { name: 'Limit', color: '#b9ded2', values: bud.map(c => c.budget) },
      { name: 'Spent', color: '#12857f', colors: bud.map(spentCol), values: bud.map(c => by[c.id] || 0) }
    ],
    tip: i => { const c = bud[i], v = by[c.id] || 0; return v > c.budget ? `Over by ${fmt(v - c.budget)}` : `${fmt(c.budget - v)} left`; }
  });

  // 3. Monthly spending trend (3D ribbons)
  const months = monthsTo(ym, chartRange), labels = months.map(monthShort);
  const budgetTotal = bud.reduce((a, c) => a + c.budget, 0);
  add3d('ch-trend', 'ribbons', {
    label: 'Money spent, money paid in and treats per month', labels,
    series: [
      { name: 'Paid in', color: '#5cae3c', values: months.map(paidInFor) },
      ...(budgetTotal ? [{ name: 'Monthly limits', color: '#e39a00', values: months.map(() => budgetTotal) }] : []),
      { name: 'Spent', color: '#0b4aa2', values: months.map(m => sumOut(txIn(m))) },
      { name: 'Treats', color: '#d9532f', values: months.map(m => sumOut(txIn(m).filter(t => cat(t.cat).treat))) }
    ]
  });

  // 4. Pot balances over time (3D ribbons, one row per pot)
  const tot = savingsTotals(), ends = months.map(monthEnd);
  let sets;
  if (potsMode === 'total') {
    const sum = list => ends.map(e => { const v = list.map(p => potBalanceAt(p, e)).filter(v => v !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; });
    const sav = sum(tot.sav), goal = sum(tot.goals), ch = ends.map(challengeAt), bx = ends.map(boxesAt);
    sets = [
      { name: 'Saved in total', color: '#12857f', values: ends.map((e, i) => sav[i] === null && goal[i] === null && !ch[i] && !bx[i] ? null : (sav[i] || 0) + (goal[i] || 0) + ch[i] + bx[i]) },
      { name: 'Savings pots', color: '#0b4aa2', values: sav },
      { name: '2027 goals', color: '#0c7cbf', values: goal },
      { name: '52-week challenge', color: '#e08a00', values: ch },
      { name: '2027 challenge', color: '#b3244f', values: bx }
    ];
  } else {
    const list = potsMode === 'goal' ? tot.goals : tot.sav;
    sets = list.map(p => ({ name: p.name, color: chartColor(p.color), values: ends.map(e => potBalanceAt(p, e)) }));
    if (potsMode === 'goal') for (const p of list) if (p.target) sets.push({ name: p.name + ' target', row: p.name, flat: true, color: chartColor(p.color), values: ends.map(() => p.target) });
  }
  add3d('ch-pots', 'ribbons', { label: 'Pot balances at the end of each month', labels, series: sets, emptyText: 'Type a pot balance under Pots to see this' });
  chartsFresh = false;
}

/* ---------- actions ---------- */
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'tab') { tab = id; editing = null; treatSel = ''; if (draft && !draft.amt && !draft.desc) draft = null; if (b.dataset.mode) { subMode = b.dataset.mode; subEditing = null; } if (b.dataset.sub) subSel = b.dataset.sub; if (id === 'list' || id === 'charts') ym = ymOf(today()); chartsFresh = true; render(); window.scrollTo(0, 0); }
  else if (a === 'jar') { openJar(id); up(); }
  else if (a === 'jarstep') { const l = jarList(), i = l.indexOf(jarSel(l)); openJar(l[Math.max(0, Math.min(l.length - 1, i + +id))].id); }
  else if (a === 'pour') { const amt = +b.dataset.v * 100, mid = 'mv-' + uid(); put('move', mid, { pot: id, amt, date: today(), note: 'Added' }); undo = { id: mid, pot: id }; render(); toast(fmt(amt) + ' in ' + get(id).name + '. ' + fmt(potBalance({ id, ...get(id) })) + ' now.'); }
  else if (a === 'undomove') { const m = undo && get(undo.id); if (m) { del(undo.id); undo = null; render(); toast(fmt(Math.abs(m.amt)) + (m.amt > 0 ? ' taken back out' : ' put back')); } }
  else if (a === 'acc') { accSel = id; render(); up(); }
  else if (a === 'treatall') { treatSel = ''; render(); }
  else if (a === 'again') { const t = get(id); if (!t) return; const tid = 't-' + uid(); put('tx', tid, { type: 'out', desc: t.desc, amt: t.amt, cat: t.cat, date: today(), at: Date.now() }); undo = { id: tid, tx: true }; render(); limitToast(t.cat, t.desc + ' ' + fmt(t.amt) + ' logged'); }
  else if (a === 'undotx') { const t = undo && get(undo.id); if (t) { del(undo.id); undo = null; render(); toast(t.desc + ' ' + fmt(t.amt) + ' removed'); } }
  else if (a === 'addcat') { draft = { type: 'out', amt: '', desc: '', date: today(), cat: id }; addMode = 'type'; tab = 'add'; render(); window.scrollTo(0, 0); }
  else if (a === 'subpick') { subSel = id; subEditing = null; render(); up(); }
  else if (a === 'chrange') { chartRange = +id; render(); }
  else if (a === 'potsmode') { potsMode = id; render(); }
  else if (a === 'month') { ym = addMonths(ym, +id); render(); }
  else if (a === 'share') { sorterShare = +id; render(); }
  else if (a === 'addmode') { addMode = id; render(); }
  else if (a === 'txtype') { const f = b.closest('form'); draft = { ...(draft || {}), ...Object.fromEntries(new FormData(f)), type: id }; render(); }
  else if (a === 'editpot') { editing = editing === id ? null : id; render(); }
  else if (a === 'week') { const ch = get('challenge') || { done: {} }; const done = { ...ch.done }; if (done[id]) delete done[id]; else done[id] = true; put('challenge', 'challenge', { done }); render(); }
  else if (a === 'box') {
    const done = { ...(get(BOXES_ID) || { done: {} }).done }, amt = BOXES[id - 1];
    if (done[id]) delete done[id]; else done[id] = today();
    put('challenge', BOXES_ID, { done }); render();
    const bx = boxInfo(); toast(!done[id] ? fmt0(amt) + ' box cleared' : bx.left ? fmt0(amt) + ' saved. ' + fmt0(bx.left) + ' to go.' : 'All 40 boxes done. ' + fmt0(bx.total) + ' saved!');
  }
  else if (a === 'deltx' || a === 'delpay' || a === 'delpot' || a === 'delmove') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = a === 'delpot' ? 'Delete pot' : 'Delete'; } }, 3000); return; }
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
  else if (a === 'submode') { subMode = id; chartsFresh = true; subEditing = null; subDraftLogo = null; subPreset = null; subFilter = 'all'; render(); }
  else if (a === 'subedit') { subEditing = id; subDraftLogo = null; subPreset = null; if (id === 'new') subNewHustle = b.dataset.h || (subMode === 'hustles' ? HUSTLES[0].id : ''); else subSel = id; render(); document.querySelector('[data-f=sub]')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'subcancel') { subEditing = null; subDraftLogo = null; subPreset = null; render(); }
  else if (a === 'subpreset') {
    const [name, site, c] = [...SUB_PRESETS, ...HUSTLE_PRESETS].find(x => x[0] === id) || [id, '', 'bills'];
    const f = document.querySelector('[data-f=sub]'), d = f ? Object.fromEntries(new FormData(f)) : {};
    if (!f) subNewHustle = b.dataset.h || '';
    subPreset = { ...(f ? { amt: Math.abs(cents(d.amt)), cycle: d.cycle, first: d.first, account: d.account, remind: Math.max(0, parseInt(d.remind) || 0), notes: d.notes, hustle: d.hustle || '' } : {}), name, site, cat: c };
    subDraftLogo = siteIcon(site); subEditing = 'new'; render(); document.querySelector('[data-f=sub]')?.scrollIntoView({ block: 'start' }); $('sa')?.focus({ preventScroll: true });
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
    del(id); subEditing = null; subSel = ''; render(); toast('Subscription deleted');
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
  else if (t.dataset.live === 'netr') { sorterNet = +t.value; $('net').value = (sorterNet / 100).toFixed(2); updatePay(); }
  else if (t.dataset.live === 'share') { const v = Math.max(0, Math.min(100, Number(t.value) || 0)); sorterShare = v / 100; updatePay(); }
  else if (t.dataset.live === 'desc') { const sel = $('tc'); if (sel && sel.options[0]) sel.options[0].textContent = 'Sort it for me' + (t.value ? ' (' + cat(guessCat(t.value)).name + ')' : ''); }
});
// Redraw the sorter's figures but leave the control being used, and any half-filled form, alone.
function updatePay() {
  const tmp = document.createElement('div'); tmp.innerHTML = payView();
  document.querySelectorAll('#panel [data-r]').forEach(o => { const n = tmp.querySelector(`[data-r="${o.dataset.r}"]`); if (n) o.replaceWith(n); });
  const r = $('netr'), n = tmp.querySelector('#netr'); r.min = n.min; r.max = n.max; r.value = n.value; r.style.setProperty('--p', n.style.getPropertyValue('--p'));
  $('logbtn').textContent = tmp.querySelector('#logbtn').textContent;
  tmp.querySelectorAll('[data-a=share]').forEach(b => { document.querySelector(`#panel [data-a=share][data-id="${b.dataset.id}"]`).className = b.className; });
  show3d();
}
// Say what was saved, then how the category stands if it is close to its limit.
function limitToast(c, msg, month = ymOf(today())) {
  toast(msg); const cc = cat(c), v = spentBy(txIn(month))[c] || 0;
  if (cc.budget && v >= cc.budget * .8) setTimeout(() => toast(v > cc.budget ? cc.name + ' is over its limit by ' + fmt(v - cc.budget) : cc.name + ': ' + Math.round(v / cc.budget * 100) + '% of the limit used'), 2700);
}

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
    draft = null; const msg = (type === 'in' ? 'Money in' : cat(c).name) + ': ' + fmt(amt) + ' saved';
    if (type === 'out') limitToast(c, msg, ymOf(d.date)); else toast(msg);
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
    const mid = 'mv-' + uid(); put('move', mid, { pot: f.dataset.id, amt: out ? -amt : amt, date: today(), note: out ? 'Taken out' : 'Added' });
    undo = { id: mid, pot: f.dataset.id }; f.reset(); document.activeElement.blur(); render(); toast((out ? 'Took ' : 'Added ') + fmt(amt));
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
    const pid = 'pot-' + uid(); put('pot', pid, { name: d.name.trim(), group: d.group, bank: d.bank.trim(), target: Math.abs(cents(d.target)), by: d.by, opening: cents(d.opening), openingDate: today(), color: pal[0], tint: pal[1], order: 50 + pots().length });
    potSel = pid; f.querySelector('details').open = false; toast('Pot added'); render(); up();
  }
  else if (k === 'sub') {
    const amt = Math.abs(cents(d.amt)); if (!amt) return toast('Type the amount');
    const old = f.dataset.id ? get(f.dataset.id) : null, sid = f.dataset.id || 'sub-' + uid();
    const pal = PALETTE[(live('sub').length) % PALETTE.length];
    put('sub', sid, { ...(old || { color: pal[0] }), name: d.name.trim().slice(0, 40), amt, cycle: CYCLES[d.cycle] ? d.cycle : 'month', first: d.first || today(), account: d.account, cat: d.cat, remind: Math.min(365, Math.max(0, parseInt(d.remind) || 0)), logo: d.logo || '', site: cleanSite(d.site), paused: !!d.paused, notes: (d.notes || '').trim().slice(0, 120), hustle: HUSTLES.some(h => h.id === d.hustle) ? d.hustle : '' });
    subMode = HUSTLES.some(h => h.id === d.hustle) ? 'hustles' : 'personal'; subNewHustle = '';
    subSel = sid; subEditing = null; subDraftLogo = null; subPreset = null; toast(old ? 'Saved' : 'Subscription added'); render();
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
