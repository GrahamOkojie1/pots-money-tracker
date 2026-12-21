// ngx-prices: copies the latest NGX share prices from ngnmarket.com into
// public.ng_prices for the Naira app.
//
// Called every 20 minutes in trading hours by pg_cron (see the migration
// 20261221_ngx_prices_schedule.sql), and by the app's "Refresh" button.
// It needs the secret NGNMARKET_API_KEY (Supabase > Edge Functions > Secrets).
// The key never leaves the server.
//
// Anyone can call it, so it protects the free quota (3,000 calls a month)
// itself: at most one ngnmarket fetch every 15 minutes in trading hours and
// every 6 hours outside them. Extra calls just return the last result.

import { createClient } from 'npm:@supabase/supabase-js@2';

const API = 'https://api.ngnmarket.com/v1';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// NGX trades Mon-Fri 09:00-16:00 Lagos time (UTC+1, no daylight saving).
function trading(d: Date) {
  const day = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return day >= 1 && day <= 5 && m >= 8 * 60 && m <= 15 * 60 + 40;
}

type Company = {
  symbol: string; name?: string; price?: number | string; prev_close?: number | string;
  price_change_percent?: number | string; last_updated?: string;
};
const n = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : (v as number); return Number.isFinite(x) ? x : null; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: st } = await db.from('ng_price_status').select('*').eq('id', 1).maybeSingle();
  const now = new Date();
  const setStatus = (s: Record<string, unknown>) => db.from('ng_price_status').upsert({ id: 1, ran_at: now.toISOString(), ...s });

  const key = Deno.env.get('NGNMARKET_API_KEY');
  if (!key) {
    await setStatus({ ok: false, count: 0, note: 'No ngnmarket key yet' });
    return json({ ok: false, note: 'No ngnmarket key yet' });
  }

  // Throttle, to protect the free monthly quota.
  if (st?.ran_at) {
    const ago = now.getTime() - new Date(st.ran_at).getTime();
    const gap = trading(now) ? 15 * 60e3 : 6 * 3600e3;
    if (ago < gap && st.ok) return json({ ok: true, skipped: true, ran_at: st.ran_at, count: st.count });
    if (ago < 2 * 60e3) return json({ ok: st.ok, skipped: true, ran_at: st.ran_at, note: st.note });
  }

  try {
    const rows: Record<string, unknown>[] = [];
    let page = 1, pages = 1, left: number | null = null;
    do {
      const r = await fetch(`${API}/companies?limit=200&page=${page}&sort=symbol&order=asc`, {
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      });
      const body = await r.json().catch(() => null);
      if (!r.ok || !body?.success) {
        const msg = body?.error?.message || body?.error?.code || body?.message || `HTTP ${r.status}`;
        throw new Error(`ngnmarket: ${msg}`);
      }
      const list: Company[] = body.data?.data ?? [];
      pages = body.data?.pagination?.total_pages ?? 1;
      left = body.meta?.calls_remaining ?? left;
      for (const c of list) {
        const price = n(c.price);
        if (!c.symbol || price === null || price <= 0) continue;
        rows.push({
          symbol: String(c.symbol).toUpperCase().trim(),
          name: c.name ?? null,
          price,
          prev_close: n(c.prev_close),
          change_pct: n(c.price_change_percent),
          last_updated: c.last_updated ?? null,
          fetched_at: now.toISOString(),
        });
      }
      page++;
    } while (page <= pages && page <= 5);

    if (rows.length) {
      const { error } = await db.from('ng_prices').upsert(rows, { onConflict: 'symbol' });
      if (error) throw error;
    }
    await setStatus({ ok: true, count: rows.length, note: null, calls_remaining: left });
    return json({ ok: true, count: rows.length, calls_remaining: left });
  } catch (e) {
    const note = String((e as Error)?.message || e).slice(0, 200);
    await setStatus({ ok: false, count: 0, note, calls_remaining: st?.calls_remaining ?? null });
    return json({ ok: false, note }, 502);
  }
});
