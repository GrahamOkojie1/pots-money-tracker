/* Look: the colours shared by Pots and Naira. Each colour saved in the data has a pair,
   dark at the foot and light at the top, used by the 3D pieces, the bars and the backgrounds. */
'use strict';
const Look = (() => {
  const PAIRS = {
    '#5b3df5': ['#0b4aa2', '#6fd0ff'], '#0b6b62': ['#0a645b', '#7fe6c6'], '#1a5bbf': ['#155e75', '#93ece6'], '#2b8a3e': ['#2a6f2e', '#cdeb74'], '#b35c00': ['#b43a08', '#ffc970'],
    '#a8235a': ['#a01c4a', '#ffa3b5'], '#0c7cbf': ['#04608f', '#ffe08a'], '#c42b20': ['#99131d', '#ffb59b'], '#ae3ec9': ['#86226f', '#ffb8dc'], '#9a5b00': ['#7d4a00', '#ffd75e'],
    '#1f9d55': ['#1a7a3f', '#9be07a'], '#2f6fe0': ['#1c55b8', '#7fc4ff'], '#0b8a8a': ['#0a6f78', '#6fe3d3'], '#8a5a2b': ['#6d3f1c', '#e0a566'], '#e8590c': ['#c23c0c', '#ffb14a'],
    '#d6336c': ['#b01f4e', '#ff9aa8'], '#f08c00': ['#a35c00', '#ffd257'], '#7048e8': ['#8a2a86', '#f7a1d6'], '#1971c2': ['#0b5c74', '#62d8ea'], '#c2255c': ['#8f1840', '#ff9fb6'],
    '#f59f00': ['#8a6500', '#ffe05a'], '#495057': ['#2c4450', '#a9c3cc'], '#868e96': ['#4a626d', '#c3d6dc']
  };
  const rgb = h => { h = String(h).replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => Math.sqrt(v * v + (q[i] * q[i] - v * v) * t))); };
  const pair = c => { const k = String(c || '#868e96').toLowerCase(); return PAIRS[k] || (PAIRS[k] = [mix(k, '#06202c', .5), mix(k, '#fff3c4', .55)]); };
  // The backdrop cross-fades between places; the phone's status bar follows its top colour.
  let on = 0, now = '';
  function ground(colors, ink) {
    const css = `linear-gradient(180deg,${colors.join(',')})`; if (now === css) return; now = css;
    const next = document.getElementById('g' + (on ^= 1)), prev = document.getElementById('g' + (on ^ 1)); next.style.background = css; next.style.opacity = 1; prev.style.opacity = 0;
    document.documentElement.style.setProperty('--on', ink || '#fff');
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = colors[0].split(' ')[0];
  }
  return { mix, pair, ground };
})();
