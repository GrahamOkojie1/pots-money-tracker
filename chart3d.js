/* Chart3D: small 3D charts drawn on a <canvas>, no other libraries.
   Three kinds: Chart3D.bars (3D columns, one row per series),
   Chart3D.donut (a tilted, solid doughnut or pie) and Chart3D.ribbons
   (3D lines with a filled wall underneath, one row per series).
   Drag sideways to turn a chart, tap a bar, slice or point for its value,
   tap the legend to hide a series (or lift a slice).
   Each returns { update(cfg), destroy() }. Shared by Pots and Naira. */
(function () {
  'use strict';
  const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CSS = `.c3d{display:flex;flex-direction:column;gap:8px;min-width:0}
.c3d-stage{flex:1;min-height:0;position:relative}
.c3d canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;-webkit-tap-highlight-color:transparent}
.c3d canvas:active{cursor:grabbing}
.c3d-leg{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;font-size:12px;line-height:1.3}
.c3d-leg button{all:unset;display:inline-flex;align-items:center;gap:6px;cursor:pointer;padding:3px 0;color:inherit}
.c3d-leg button:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:4px}
.c3d-leg button[aria-pressed=false]{opacity:.4;text-decoration:line-through}
.c3d-leg i{width:10px;height:10px;border-radius:3px;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
.c3d-leg .c3d-hint{opacity:.6;margin-left:auto}`;
  function injectCss() {
    if (document.getElementById('c3d-css')) return;
    const s = document.createElement('style'); s.id = 'c3d-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* ---------- colour ---------- */
  function rgba(c) {
    c = String(c || '#888').trim();
    if (c[0] === '#') {
      let h = c.slice(1); if (h.length <= 4) h = h.split('').map(x => x + x).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return [n >> 16 & 255, n >> 8 & 255, n & 255, h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p[3] ?? 1]; }
    return [136, 136, 136, 1];
  }
  function tone(c, k, a) {
    const [r, g, b, al] = rgba(c); let R = r, G = g, B = b;
    if (k <= 1) { R *= k; G *= k; B *= k; } else { const t = Math.min(1, k - 1); R += (255 - R) * t; G += (255 - G) * t; B += (255 - B) * t; }
    return `rgba(${R | 0},${G | 0},${B | 0},${a ?? al})`;
  }
  const lum = c => { const [r, g, b] = rgba(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

  function niceTicks(lo, hi, count) {
    if (hi === lo) hi = lo + 1;
    const raw = (hi - lo) / count, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const out = []; for (let v = Math.floor(lo / step + 1e-9) * step; v <= hi + step * .5 + 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    while (out.length > 1 && out[out.length - 2] >= hi) out.pop();
    return out;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const L = (() => { const v = [-0.45, 0.78, -0.55], n = Math.hypot(...v); return v.map(x => x / n); })();

  const THEME = { font: 'Inter, system-ui, sans-serif', text: '#3d3a5c', strong: '#1b1840', grid: 'rgba(40,30,110,.13)', wall: 'rgba(91,61,245,.045)', floor: 'rgba(91,61,245,.07)', tipBg: '#1b1840', tipText: '#fff', edge: 'rgba(255,255,255,.35)' };

  /* ---------- shared base ---------- */
  class Base {
    constructor(el, cfg) {
      injectCss();
      this.el = el; el.classList.add('c3d'); el.innerHTML = '';
      this.cv = document.createElement('canvas'); this.cv.setAttribute('role', 'img');
      this.leg = document.createElement('div'); this.leg.className = 'c3d-leg';
      this.stage = document.createElement('div'); this.stage.className = 'c3d-stage'; this.stage.appendChild(this.cv);
      el.append(this.stage, this.leg);
      this.ctx = this.cv.getContext('2d');
      this.hidden = new Set(); this.sel = null; this.tip = null; this.t = 1; this.W = 0; this.H = 0;
      this.set(cfg, true);
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.stage);
      this.bindPointer();
      this.resize();
      if (!RM && cfg.animate !== false) this.intro();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.draw());
    }
    set(cfg, first) {
      this.cfg = cfg; this.th = { ...THEME, ...(cfg.theme || {}) };
      if (first) { this.yaw = cfg.yaw ?? this.defYaw; this.pitch = cfg.pitch ?? this.defPitch; }
      this.fmt = cfg.fmt || (v => Number(v).toLocaleString());
      this.fmtAxis = cfg.fmtAxis || this.fmt;
      this.prepare(); this.legend();
      this.cv.setAttribute('aria-label', cfg.label || 'Chart');
    }
    update(cfg) { this.tip = null; this.set(cfg, false); this.draw(); }
    destroy() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.el.innerHTML = ''; this.el.classList.remove('c3d'); }
    resize() {
      const w = this.stage.clientWidth, h = this.stage.clientHeight; if (!w || !h) return;
      const d = Math.min(window.devicePixelRatio || 1, 3);
      this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.W = w; this.H = h; this.dpr = d; this.draw();
    }
    intro() {
      const t0 = performance.now(), dur = 950, end = this.yaw, from = end + (this.spin ?? 0.55);
      this.t = 0;
      const step = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        this.t = e; this.yaw = from + (end - from) * e; this.draw();
        this.raf = p < 1 ? requestAnimationFrame(step) : 0;
      };
      this.raf = requestAnimationFrame(step);
    }
    stopIntro() { if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; this.t = 1; } }
    bindPointer() {
      const cv = this.cv; let down = null;
      cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: this.yaw, drag: false, id: e.pointerId }; });
      cv.addEventListener('pointermove', e => {
        if (!down || e.pointerId !== down.id) return;
        const dx = e.clientX - down.x;
        if (!down.drag && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - down.y)) { down.drag = true; this.stopIntro(); this.tip = null; try { cv.setPointerCapture(e.pointerId); } catch (_) {} }
        if (down.drag) { this.yaw = this.limitYaw(down.yaw - dx * 0.011); this.queue(); }
      });
      const up = e => {
        if (!down || e.pointerId !== down.id) return;
        const d = down; down = null;
        if (!d.drag && e.type === 'pointerup') { const r = cv.getBoundingClientRect(); this.tap(e.clientX - r.left, e.clientY - r.top); }
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('dblclick', () => { this.yaw = this.cfg.yaw ?? this.defYaw; this.tip = null; this.draw(); });
    }
    limitYaw(y) { return clamp(y, -1.25, 1.25); }
    queue() { if (this.qr) return; this.qr = requestAnimationFrame(() => { this.qr = 0; this.draw(); }); }

    /* camera: rotate about y (yaw), then tilt down (pitch), then perspective */
    rot(p, t) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const x0 = p[0] - (t ? this.c[0] : 0), y0 = p[1] - (t ? this.c[1] : 0), z0 = p[2] - (t ? this.c[2] : 0);
      const x = x0 * cy - z0 * sy, z = x0 * sy + z0 * cy;
      return [x, y0 * cp + z * sp, z * cp - y0 * sp];
    }
    proj(r) { const s = this.D / (this.D + r[2]); return [r[0] * s, -r[1] * s]; }
    scr(p) { const q = this.proj(this.rot(p, true)); return [this.ox + q[0] * this.sc, this.oy + q[1] * this.sc]; }
    fit(points, pad) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of points) { const q = this.proj(this.rot(p, true)); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const aw = Math.max(10, this.W - pad.l - pad.r), ah = Math.max(10, this.H - pad.t - pad.b);
      this.sc = Math.min(aw / (x1 - x0 || 1), ah / (y1 - y0 || 1));
      this.ox = pad.l + (aw - (x1 - x0) * this.sc) / 2 - x0 * this.sc;
      this.oy = pad.t + (ah - (y1 - y0) * this.sc) / 2 - y0 * this.sc;
    }
    begin() {
      const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.W, this.H);
      this.hits = []; return c;
    }
    font(px, w) { return `${w || 500} ${px}px ${this.th.font}`; }
    /* polys: {pts, fill, n?(normal), two?, alpha?, stroke?, meta?}; drawn in the order given after optional depth sort */
    paint(polys, sort) {
      const c = this.ctx, cam = [0, 0, -this.D];
      const out = [];
      for (const g of polys) {
        const r = g.pts.map(p => this.rot(p, true));
        let k = 1;
        if (g.n) {
          let n = this.rot(g.n, false);
          const m = r.reduce((a, q) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length, a[2] + q[2] / r.length], [0, 0, 0]);
          const facing = n[0] * (m[0] - cam[0]) + n[1] * (m[1] - cam[1]) + n[2] * (m[2] - cam[2]);
          if (facing > 0) { if (!g.two) continue; n = n.map(x => -x); }
          k = 0.6 + 0.52 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
          g._z = m[2];
        }
        out.push({ g, r, k });
      }
      if (sort) out.sort((a, b) => (b.g._z ?? 0) - (a.g._z ?? 0));
      for (const { g, r, k } of out) {
        const s = r.map(q => { const p = this.proj(q); return [this.ox + p[0] * this.sc, this.oy + p[1] * this.sc]; });
        c.beginPath(); s.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
        c.fillStyle = tone(g.fill, g.flat ? 1 : k, g.alpha); c.fill();
        if (g.seam) { c.strokeStyle = c.fillStyle; c.lineWidth = .8; c.stroke(); }
        if (g.stroke) { c.strokeStyle = g.stroke; c.lineWidth = g.lw || .6; c.stroke(); }
        if (g.meta) this.hits.push({ s, meta: g.meta });
      }
    }
    hitAt(x, y) {
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const s = this.hits[i].s; let inside = false;
        for (let a = 0, b = s.length - 1; a < s.length; b = a++) {
          if ((s[a][1] > y) !== (s[b][1] > y) && x < (s[b][0] - s[a][0]) * (y - s[a][1]) / (s[b][1] - s[a][1]) + s[a][0]) inside = !inside;
        }
        if (inside) return this.hits[i].meta;
      }
      return null;
    }
    drawTip() {
      if (!this.tip) return;
      const c = this.ctx, { x, y, lines } = this.tip;
      c.font = this.font(12, 600);
      const w = Math.max(...lines.map((l, i) => { c.font = this.font(12, i ? 500 : 700); return c.measureText(l.text || l).width + (l.color ? 14 : 0); })) + 20;
      const h = lines.length * 17 + 12;
      let bx = clamp(x - w / 2, 4, this.W - w - 4), by = y - h - 14; if (by < 4) by = Math.min(this.H - h - 4, y + 14);
      c.fillStyle = this.th.tipBg; c.beginPath(); (c.roundRect ? c.roundRect(bx, by, w, h, 9) : c.rect(bx, by, w, h)); c.fill();
      c.textBaseline = 'middle'; c.textAlign = 'left';
      lines.forEach((l, i) => {
        const ty = by + 14 + i * 17; let tx = bx + 10;
        if (l.color) { c.fillStyle = l.color; c.fillRect(tx, ty - 4, 8, 8); tx += 14; }
        c.font = this.font(12, i ? 500 : 700); c.fillStyle = this.th.tipText; c.fillText(l.text || l, tx, ty);
      });
    }
    empty(c) {
      c.fillStyle = this.th.text; c.font = this.font(13); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(this.cfg.emptyText || 'Nothing to show yet', this.W / 2, this.H / 2);
    }
    legendItems(items, pressed, onClick) {
      this.leg.innerHTML = '';
      this.leg.style.color = this.th.text; this.leg.style.fontFamily = this.th.font;
      if (this.cfg.legend === false) { this.leg.style.display = 'none'; return; }
      items.forEach((it, i) => {
        const b = document.createElement('button'); b.type = 'button';
        b.setAttribute('aria-pressed', String(pressed(it, i)));
        const sw = document.createElement('i'); sw.style.background = it.color;
        b.append(sw, document.createTextNode(it.text));
        b.addEventListener('click', () => onClick(it, i));
        this.leg.appendChild(b);
      });
      const h = document.createElement('span'); h.className = 'c3d-hint'; h.textContent = '↔ drag to turn'; this.leg.appendChild(h);
    }
  }

  /* ---------- shared axis box for bars and ribbons ---------- */
  function axisBox(self, c, X0, X1, Z0, Z1, Hgt, ticks, y, catPos, labels) {
    const zb = self.rot([(X0 + X1) / 2, 0, Z0], true)[2] > self.rot([(X0 + X1) / 2, 0, Z1], true)[2] ? Z0 : Z1, zf = zb === Z0 ? Z1 : Z0;
    const xb = self.rot([X0, 0, (Z0 + Z1) / 2], true)[2] > self.rot([X1, 0, (Z0 + Z1) / 2], true)[2] ? X0 : X1, xo = xb === X0 ? X1 : X0;
    const th = self.th;
    self.paint([
      { pts: [[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1]], fill: th.floor, flat: 1 },
      { pts: [[X0, 0, zb], [X1, 0, zb], [X1, Hgt, zb], [X0, Hgt, zb]], fill: th.wall, flat: 1 },
      { pts: [[xb, 0, Z0], [xb, 0, Z1], [xb, Hgt, Z1], [xb, Hgt, Z0]], fill: th.wall, flat: 1 }
    ]);
    c.lineWidth = 1; c.strokeStyle = th.grid;
    const line = pts => { c.beginPath(); pts.forEach((p, i) => { const s = self.scr(p); i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); }); c.stroke(); };
    const mid = self.scr([(X0 + X1) / 2, Hgt / 2, (Z0 + Z1) / 2])[0];
    c.font = self.font(11); c.textBaseline = 'middle'; c.fillStyle = th.text;
    for (const v of ticks) {
      const yy = y(v);
      line([[xo, yy, zb], [xb, yy, zb], [xb, yy, zf]]);
      const s = self.scr([xb, yy, zf]), left = s[0] <= mid;
      c.textAlign = left ? 'right' : 'left';
      c.fillText(self.fmtAxis(v), s[0] + (left ? -6 : 6), s[1]);
    }
    // category labels along the front edge, thinned out when they'd overlap
    c.textAlign = 'center'; c.textBaseline = 'top'; c.font = self.font(11);
    const pts = catPos.map(x => self.scr([x, 0, zf + (zf === Z0 ? -0.05 : 0.05)]));
    let step = 1;
    if (pts.length > 1) {
      const gap = Math.abs(pts[pts.length - 1][0] - pts[0][0]) / (pts.length - 1) || 1;
      const w = Math.max(...labels.map(l => c.measureText(l).width)) + 8;
      step = Math.max(1, Math.ceil(w / gap));
    }
    if (step > 1 && pts.length <= 8) {
      const gap = Math.abs(pts[pts.length - 1][0] - pts[0][0]) / (pts.length - 1) - 6;
      const cut = l => { if (c.measureText(l).width <= gap) return l; while (l.length > 2 && c.measureText(l + '…').width > gap) l = l.slice(0, -1); return l + '…'; };
      pts.forEach((s, i) => c.fillText(cut(labels[i]), s[0], s[1] + 6));
    } else pts.forEach((s, i) => { if (i % step === 0) c.fillText(labels[i], s[0], s[1] + 6); });
    return { zb, zf, xb };
  }
  function axisPad(self, ticks, bounds, xb_guess, extraTop) {
    const c = self.ctx; c.font = self.font(11);
    const tw = Math.max(...ticks.map(v => c.measureText(self.fmtAxis(v)).width)) + 10;
    self.fit(bounds, { l: 6, r: 6, t: 8, b: 8 });
    const left = self.scr(xb_guess)[0] <= self.W / 2;
    self.fit(bounds, { l: left ? tw : 8, r: left ? 8 : tw, t: 10 + (extraTop || 0), b: 22 });
  }

  /* ---------- 3D columns ---------- */
  class Bars extends Base {
    get defYaw() { return -0.42; } get defPitch() { return 0.42; }
    prepare() {
      const cfg = this.cfg;
      this.series = (cfg.series || []).filter(s => !this.hidden.has(s.name));
      this.labels = cfg.labels || [];
      const vals = this.series.flatMap(s => s.values.filter(v => v != null && isFinite(v)));
      this.none = !vals.length || !this.labels.length;
      let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); if (hi - lo < (cfg.minSpan || 1)) hi = lo + (cfg.minSpan || 1);
      this.ticks = niceTicks(lo, hi, cfg.ticks || 4);
      this.lo = this.ticks[0]; this.hi = this.ticks[this.ticks.length - 1];
      const n = this.labels.length, m = Math.max(1, this.series.length);
      this.n = n; this.m = m;
      this.Hg = cfg.height || clamp(n * 0.42 + 1.4, 2.4, 5.2);
      this.rowGap = cfg.rowGap || 1;
      this.Z = m * this.rowGap;
      this.c = [n / 2, this.Hg / 2, this.Z / 2];
      this.D = 2.6 * Math.hypot(n, this.Hg, this.Z);
    }
    y(v) { return (v - this.lo) / (this.hi - this.lo) * this.Hg; }
    legend() {
      const all = this.cfg.series || [];
      if (all.length < 2 && !this.cfg.legendItems) { this.legendItems([], () => true, () => {}); return; }
      if (this.cfg.legendItems) { this.legendItems(this.cfg.legendItems, () => true, () => {}); return; }
      this.legendItems(all.map(s => ({ text: s.name, color: s.color || (s.colors && s.colors[0]) })), it => !this.hidden.has(it.text), it => {
        if (this.hidden.has(it.text)) this.hidden.delete(it.text); else if (this.hidden.size < all.length - 1) this.hidden.add(it.text);
        this.tip = null; this.prepare(); this.legend(); this.draw();
      });
    }
    draw() {
      if (!this.W) return; const c = this.begin();
      if (this.none) { this.empty(c); return; }
      const { n, m, Hg, Z, rowGap } = this, cfg = this.cfg;
      const bounds = [];
      for (const x of [0, n]) for (const yy of [0, Hg]) for (const z of [0, Z]) bounds.push([x, yy, z]);
      const vl = cfg.valueLabels && n * m <= 16;
      axisPad(this, this.ticks, bounds, [0, Hg, Z], vl ? 14 : 0);
      const y = v => this.y(v);
      axisBox(this, c, 0, n, 0, Z, Hg, this.ticks, y, this.labels.map((_, i) => i + .5), this.labels);
      // rows from back to front; inside a row, boxes from far to near
      const zr = j => (m - 1 - j + .5) * rowGap;
      const rows = this.series.map((s, j) => ({ s, j, d: this.rot([n / 2, 0, zr(j)], true)[2] })).sort((a, b) => b.d - a.d);
      const bw = cfg.barWidth || 0.62, bd = Math.min(0.7, rowGap * 0.66), y0 = y(Math.max(this.lo, Math.min(0, this.hi)));
      const tops = [];
      for (const { s, j } of rows) {
        const boxes = [];
        s.values.forEach((v, i) => {
          if (v == null || !isFinite(v) || (cfg.hideZero && !v)) return;
          const x0 = i + .5 - bw / 2, x1 = i + .5 + bw / 2, z0 = zr(j) - bd / 2, z1 = z0 + bd;
          let yt = y0 + (y(v) - y0) * this.t; if (Math.abs(yt - y0) < 0.004) yt = y0 + (v < 0 ? -0.004 : 0.004);
          const fill = (s.colors && s.colors[i]) || s.color, meta = { i, j };
          const ya = Math.min(y0, yt), yb = Math.max(y0, yt);
          const al = s.ghost ? 0.32 : undefined, st = s.ghost ? tone(fill, .8, .55) : this.th.edge;
          boxes.push({ d: this.rot([i + .5, 0, zr(j)], true)[2], polys: [
            { pts: [[x0, yb, z0], [x1, yb, z0], [x1, yb, z1], [x0, yb, z1]], n: [0, 1, 0], fill, meta, alpha: al, stroke: st },
            { pts: [[x0, ya, z0], [x1, ya, z0], [x1, ya, z1], [x0, ya, z1]], n: [0, -1, 0], fill, meta, alpha: al, stroke: st },
            { pts: [[x0, ya, z0], [x1, ya, z0], [x1, yb, z0], [x0, yb, z0]], n: [0, 0, -1], fill, meta, alpha: al, stroke: st },
            { pts: [[x0, ya, z1], [x1, ya, z1], [x1, yb, z1], [x0, yb, z1]], n: [0, 0, 1], fill, meta, alpha: al, stroke: st },
            { pts: [[x0, ya, z0], [x0, ya, z1], [x0, yb, z1], [x0, yb, z0]], n: [-1, 0, 0], fill, meta, alpha: al, stroke: st },
            { pts: [[x1, ya, z0], [x1, ya, z1], [x1, yb, z1], [x1, yb, z0]], n: [1, 0, 0], fill, meta, alpha: al, stroke: st }
          ] });
          if (vl && j === m - 1) tops.push({ p: [i + .5, v >= 0 ? yb : ya, zr(j)], v, neg: v < 0 });
        });
        boxes.sort((a, b) => b.d - a.d).forEach(b => this.paint(b.polys));
      }
      if (vl && this.t > .98) {
        c.font = this.font(11, 700); c.fillStyle = this.th.strong; c.textAlign = 'center'; c.textBaseline = 'bottom';
        for (const t of tops) { const s = this.scr(t.p); c.fillText((cfg.fmtShort || this.fmtAxis)(t.v), s[0], s[1] - 5); }
      }
      this.drawTip();
    }
    tap(x, y) {
      const h = this.hitAt(x, y);
      if (!h) { this.tip = null; this.draw(); return; }
      const s = this.series[h.j], v = s.values[h.i];
      const lines = [this.labels[h.i], { text: `${s.name}: ${this.fmt(v)}`, color: (s.colors && s.colors[h.i]) || s.color }];
      const extra = this.cfg.tip && this.cfg.tip(h.i, (this.cfg.series || []).indexOf(s));
      if (extra) lines.push(...[].concat(extra));
      this.tip = { x, y, lines }; this.draw();
    }
  }

  /* ---------- 3D ribbons (lines) ---------- */
  class Ribbons extends Base {
    get defYaw() { return -0.38; } get defPitch() { return 0.38; }
    prepare() {
      const cfg = this.cfg;
      this.series = (cfg.series || []).filter(s => !this.hidden.has(s.name));
      this.labels = cfg.labels || [];
      const vals = this.series.flatMap(s => s.values.filter(v => v != null && isFinite(v)));
      this.none = !vals.length || !this.labels.length;
      let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); if (hi - lo < (cfg.minSpan || 1)) hi = lo + (cfg.minSpan || 1);
      this.ticks = niceTicks(lo, hi, cfg.ticks || 4); this.lo = this.ticks[0]; this.hi = this.ticks[this.ticks.length - 1];
      const n = this.labels.length; this.n = n;
      this.X = Math.max(1, n - 1);
      this.rows = []; const rowOf = {};
      this.series.forEach(s => { const key = s.row ?? s.name; if (!(key in rowOf)) { rowOf[key] = this.rows.length; this.rows.push(key); } s._r = rowOf[key]; });
      this.gap = cfg.rowGap || 1.05;
      this.Z = Math.max(1, this.rows.length) * this.gap;
      this.Hg = cfg.height || clamp(n * 0.3 + 1.6, 2.4, 4.6);
      this.c = [this.X / 2, this.Hg / 2, this.Z / 2];
      this.D = 2.6 * Math.hypot(this.X, this.Hg, this.Z);
    }
    y(v) { return (v - this.lo) / (this.hi - this.lo) * this.Hg; }
    legend() {
      const all = (this.cfg.series || []).filter(s => !s.flat);
      if (all.length < 2) { this.legendItems([], () => true, () => {}); return; }
      this.legendItems(all.map(s => ({ text: s.name, color: s.color })), it => !this.hidden.has(it.text), it => {
        if (this.hidden.has(it.text)) this.hidden.delete(it.text); else if (this.hidden.size < all.length - 1) this.hidden.add(it.text);
        for (const f of (this.cfg.series || []).filter(s => s.flat && s.row === it.text)) { if (this.hidden.has(it.text)) this.hidden.add(f.name); else this.hidden.delete(f.name); }
        this.tip = null; this.prepare(); this.legend(); this.draw();
      });
    }
    draw() {
      if (!this.W) return; const c = this.begin();
      if (this.none) { this.empty(c); return; }
      const { X, Z, Hg, gap } = this, xs = i => this.n === 1 ? X / 2 : i;
      const bounds = []; for (const x of [0, X]) for (const yy of [0, Hg]) for (const z of [0, Z]) bounds.push([x, yy, z]);
      axisPad(this, this.ticks, bounds, [0, Hg, Z]);
      const y0 = this.y(Math.max(this.lo, Math.min(0, this.hi))), y = v => y0 + (this.y(v) - y0) * this.t;
      axisBox(this, c, 0, X, 0, Z, Hg, this.ticks, v => this.y(v), this.labels.map((_, i) => xs(i)), this.labels);
      const zk = k => (this.rows.length - 1 - k + .5) * gap;
      const order = this.rows.map((r, k) => ({ k, d: this.rot([X / 2, 0, zk(k)], true)[2] })).sort((a, b) => b.d - a.d);
      this.pts = [];
      for (const { k } of order) {
        const z = zk(k);
        for (const s of this.series.filter(s => s._r === k).sort((a, b) => (a.flat ? 1 : 0) - (b.flat ? 1 : 0))) {
          const d = s.flat ? 0.05 : Math.min(0.24, gap * 0.22), segs = [];
          for (let i = 0; i < s.values.length - 1; i++) {
            const a = s.values[i], b = s.values[i + 1];
            if (a == null || b == null) continue;
            const xa = xs(i), xb = xs(i + 1), ya = y(a), yb = y(b), polys = [];
            if (!s.flat) polys.push({ pts: [[xa, y0, z], [xb, y0, z], [xb, yb, z], [xa, ya, z]], n: [0, 0, -1], two: 1, fill: s.color, alpha: 0.3 });
            const dx = xb - xa, dy = yb - ya, len = Math.hypot(dx, dy) || 1;
            polys.push({ pts: [[xa, ya, z - d], [xb, yb, z - d], [xb, yb, z + d], [xa, ya, z + d]], n: [-dy / len, dx / len, 0], two: 1, fill: s.color, alpha: s.flat ? 0.55 : 1, stroke: s.flat ? null : this.th.edge });
            segs.push({ d: this.rot([(xa + xb) / 2, 0, z], true)[2], polys });
          }
          if (s.values.length === 1 && s.values[0] != null) {
            const xa = xs(0), ya = y(s.values[0]);
            segs.push({ d: 0, polys: [{ pts: [[xa - .15, y0, z], [xa + .15, y0, z], [xa + .15, ya, z], [xa - .15, ya, z]], n: [0, 0, -1], two: 1, fill: s.color }] });
          }
          segs.sort((a, b) => b.d - a.d).forEach(g => this.paint(g.polys));
          if (!s.flat) s.values.forEach((v, i) => { if (v != null) this.pts.push({ i, s, p: [xs(i), y(v), z] }); });
        }
      }
      // little dots on each point so the values are easy to tap
      for (const q of this.pts) { const sp = this.scr(q.p); c.beginPath(); c.arc(sp[0], sp[1], 2.6, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = tone(q.s.color, .8); c.stroke(); q.sp = sp; }
      if (this.tipIdx != null && this.tip) {
        const pts = this.pts.filter(q => q.i === this.tipIdx);
        c.strokeStyle = 'rgba(0,0,0,.25)'; c.setLineDash([3, 3]);
        for (const q of pts) { const b = this.scr([q.p[0], 0, q.p[2]]); c.beginPath(); c.moveTo(q.sp[0], q.sp[1]); c.lineTo(b[0], b[1]); c.stroke(); }
        c.setLineDash([]);
      }
      this.drawTip();
    }
    tap(x, y) {
      let best = null, bd = 44;
      for (const q of this.pts || []) { const d = Math.hypot(q.sp[0] - x, q.sp[1] - y); if (d < bd) { bd = d; best = q; } }
      if (!best) { const h = 1e9; for (const q of this.pts || []) { const d = Math.abs(q.sp[0] - x); if (d < bd) { bd = d; best = q; } } }
      if (!best) { this.tip = null; this.tipIdx = null; this.draw(); return; }
      const i = best.i, lines = [this.labels[i]];
      for (const s of this.series) { const v = s.values[i]; if (v != null) lines.push({ text: `${s.name}: ${this.fmt(v)}`, color: s.color }); }
      this.tip = { x: best.sp[0], y: best.sp[1], lines }; this.tipIdx = i; this.draw();
    }
  }

  /* ---------- 3D doughnut / pie ---------- */
  class Donut extends Base {
    get defYaw() { return 0; } get defPitch() { return 0.95; }
    limitYaw(y) { return y; }
    prepare() {
      const cfg = this.cfg;
      this.items = (cfg.items || []).filter(it => it.value > 0);
      this.total = this.items.reduce((a, it) => a + it.value, 0);
      this.none = !this.total;
      this.hole = cfg.hole ?? 0.55; this.h = cfg.depth ?? 0.26;
      this.c = [0, this.h / 2, 0]; this.D = 6;
      this.spin = 0.9;
      if (this.sel != null && this.sel >= this.items.length) this.sel = null;
    }
    legend() {
      const tot = this.total || 1;
      this.legendItems(this.items.map(it => ({ text: `${it.label} ${Math.round(it.value / tot * 100)}%`, color: it.color })), (it, i) => this.sel == null || this.sel === i, (it, i) => this.pick(i, true));
    }
    pick(i, fromLegend) {
      this.sel = this.sel === i ? null : i;
      if (this.sel == null) { this.tip = null; } else {
        const it = this.items[i], extra = this.cfg.tip && this.cfg.tip(it);
        const lines = [it.label, { text: `${this.fmt(it.value)} · ${Math.round(it.value / this.total * 100)}%`, color: it.color }];
        if (extra) lines.push(...[].concat(extra));
        const a = this.mid[i], r = (1 + this.hole) / 2, s = this.scr([Math.cos(a) * r, this.h, Math.sin(a) * r]);
        this.tip = { x: s[0], y: s[1], lines };
      }
      if (fromLegend) this.legend();
      this.draw();
    }
    draw() {
      if (!this.W) return; const c = this.begin();
      if (this.none) { this.empty(c); return; }
      const R = 1, r = this.hole * R, h = this.h, pts = [];
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; pts.push([Math.cos(a) * 1.14, 0, Math.sin(a) * 1.14], [Math.cos(a) * 1.14, h, Math.sin(a) * 1.14]); }
      this.fit(pts, { l: 6, r: 6, t: 8, b: 8 });
      const sides = [], tops = []; this.mid = [];
      let a0 = -Math.PI / 2;
      const sweep = Math.PI * 2 * this.t;
      this.items.forEach((it, i) => {
        const span = it.value / this.total * sweep, a1 = a0 + span, am = (a0 + a1) / 2; this.mid[i] = am;
        const off = this.sel === i ? 0.13 : 0, ox = Math.cos(am) * off, oz = Math.sin(am) * off;
        const seg = Math.max(2, Math.ceil(span / (Math.PI / 40)));
        const P = (a, rad, yy) => [ox + Math.cos(a) * rad, yy, oz + Math.sin(a) * rad];
        const outer = [], inner = [];
        for (let k = 0; k <= seg; k++) { const a = a0 + span * k / seg; outer.push(a); }
        const fill = it.color, meta = { i };
        for (let k = 0; k < seg; k++) {
          const aa = outer[k], ab = outer[k + 1], an = (aa + ab) / 2;
          sides.push({ pts: [P(aa, R, 0), P(ab, R, 0), P(ab, R, h), P(aa, R, h)], n: [Math.cos(an), 0, Math.sin(an)], fill, meta, seam: 1 });
          if (r > 0) sides.push({ pts: [P(ab, r, 0), P(aa, r, 0), P(aa, r, h), P(ab, r, h)], n: [-Math.cos(an), 0, -Math.sin(an)], fill, meta, seam: 1 });
        }
        if (this.items.length > 1) {
          sides.push({ pts: [P(a0, r, 0), P(a0, R, 0), P(a0, R, h), P(a0, r, h)], n: [Math.sin(a0), 0, -Math.cos(a0)], fill, meta });
          sides.push({ pts: [P(a1, r, 0), P(a1, R, 0), P(a1, R, h), P(a1, r, h)], n: [-Math.sin(a1), 0, Math.cos(a1)], fill, meta });
        }
        const top = outer.map(a => P(a, R, h)).concat(r > 0 ? outer.slice().reverse().map(a => P(a, r, h)) : [[ox, h, oz]]);
        tops.push({ pts: top, n: [0, 1, 0], fill, meta, stroke: 'rgba(255,255,255,.7)', lw: 1 });
        it._lab = { p: P(am, r > 0 ? (R + r) / 2 : R * .62, h), share: it.value / this.total };
        a0 = a1;
      });
      this.paint(sides, true);
      this.paint(tops, false);
      if (this.t > .98) {
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = this.font(11, 700);
        for (const it of this.items) {
          if (it._lab.share < 0.06) continue;
          const s = this.scr(it._lab.p);
          c.fillStyle = lum(it.color) > .6 ? '#1b1840' : '#fff';
          c.fillText(Math.round(it._lab.share * 100) + '%', s[0], s[1]);
        }
      }
      const ctr = this.cfg.center;
      if (ctr && r > 0) {
        const s = this.scr([0, h, 0]);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = this.th.text; c.font = this.font(11, 500); c.fillText(ctr[0], s[0], s[1] - 10);
        c.fillStyle = this.th.strong; c.font = this.font(clamp(this.sc * .2, 13, 20), 800); c.fillText(ctr[1], s[0], s[1] + 8);
      }
      if (this.sel != null && this.tip) {
        const a = this.mid[this.sel], rr = (1 + this.hole) / 2, s = this.scr([Math.cos(a) * (rr + .13), h, Math.sin(a) * (rr + .13)]);
        this.tip.x = s[0]; this.tip.y = s[1];
      }
      this.drawTip();
    }
    tap(x, y) { const h = this.hitAt(x, y); if (!h) { this.sel = null; this.tip = null; this.legend(); this.draw(); return; } this.pick(h.i, true); }
  }

  window.Chart3D = {
    bars: (el, cfg) => new Bars(el, cfg),
    ribbons: (el, cfg) => new Ribbons(el, cfg),
    donut: (el, cfg) => new Donut(el, cfg)
  };
})();
