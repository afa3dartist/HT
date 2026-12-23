// v11-52 · Munta la fitxa animada d'un jugador que no té cards/<id>.js, amb les dades del seu avatar de Hattrick.
// av = {L:[[peça,x,y]…], body:1-12, skin:'#rrggbb', neck, hoff:[x,y], tr:caràcter 0-5}. És la versió per al navegador de puppet.py (recolor + head).
(function () {
  const DIR = 'auto/', V = '?v=52b', PADC = 30, HEAD_MULT = (240 / 220) / (240 / 256);
  // els paquets es diuen .jpg perquè GitHub Pages no els comprimeixi (amb gzip els trossos HTTP Range surten malament); dins hi ha webp i JSON
  const FULL = {}, good = (b, n) => { if (b.byteLength !== n) return false; const h = new Uint8Array(b, 0, 4); return h[0] === 0x7b || (h[0] === 0x52 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x46); };
  async function range(f, off, len) {
    const r = await fetch(DIR + f + V, { headers: { Range: 'bytes=' + off + '-' + (off + len - 1) } });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    const b = await r.arrayBuffer(), p = r.status === 206 ? b : b.slice(off, off + len);
    if (good(p, len)) return p;
    // si algun servidor o navegador talla malament el tros, es baixa el fitxer sencer (un sol cop)
    const all = await (FULL[f] = FULL[f] || fetch(DIR + f + V + 'f').then(q => q.arrayBuffer())), z = all.slice(off, off + len);
    if (!good(z, len)) throw new Error(f + ' tros'); return z;
  }
  const img = blobUrl => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('imatge')); i.src = blobUrl; });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const clip = (v, a, b) => v < a ? a : v > b ? b : v;

  function recolor(im, s, t) {                       // to de pell del dibuix -> to de pell del jugador
    const [c, x] = canvas(im.naturalWidth, im.naturalHeight); x.drawImage(im, 0, 0);
    const D = x.getImageData(0, 0, c.width, c.height), d = D.data, ss = s[0] * s[0] + s[1] * s[1] + s[2] * s[2], ns = Math.sqrt(ss);
    const g = t.map((v, i) => v / Math.max(s[i], 1e-3)), lim = t.map(v => Math.min(1, v * 1.05));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i] / 255, e = d[i + 1] / 255, b = d[i + 2] / 255, k = (r * s[0] + e * s[1] + b * s[2]) / ss;
      const res = Math.hypot(r - k * s[0], e - k * s[1], b - k * s[2]) / (k * ns + 1e-3);
      const w = clip((0.20 - res) / 0.10, 0, 1) * clip((k - 0.30) / 0.15, 0, 1) * clip((1.55 - k) / 0.15, 0, 1);
      if (w <= 0) continue;
      const q = k > 1.05 ? 1.05 / k : 1, o = [r, e, b];
      for (let j = 0; j < 3; j++) d[i + j] = 255 * (o[j] * (1 - w) + Math.min(clip(o[j] * q * g[j], 0, 1), lim[j]) * w) + 0.5;
    }
    x.putImageData(D, 0, 0); return c;
  }

  window.HT_AUTO = async function (av) {
    const X = await (await fetch(DIR + 'lib.json' + V)).json(), nb = +av.body, tr = +av.tr || 0;
    const B = X.b[nb + '_' + tr]; if (!B) throw new Error('cos');
    const L = av.L.filter(l => !/hair_f_behind|^backgrounds/.test(l[0]));
    const variant = (u, m) => { const q = /^(.*?\d+)([abc])(g?)$/.exec(u); if (!q) return u; const v = q[1] + m + q[3]; return X.p[v] ? v : u; };
    const isem = u => /^(eyes|mouths)\//.test(u), need = {};
    L.forEach(l => { (isem(l[0]) ? ['a', 'b', 'c'].map(m => variant(l[0], m)) : []).concat(l[0]).forEach(u => { if (X.p[u]) need[u] = 1; }); });
    const face = L.find(l => /^faces\//.test(l[0])); if (!face || !X.p[face[0]] || !L.some(l => isem(l[0]))) throw new Error('cara');
    const pc = {}, pack = range(X.g[B[0]], B[1], B[2]);
    await Promise.all(Object.keys(need).map(async u => { const q = X.p[u]; if (!q[2]) return; const url = URL.createObjectURL(new Blob([await range(X.g[q[0]], q[1], q[2])], { type: 'image/webp' })); pc[u] = await img(url); URL.revokeObjectURL(url); }));
    const P = JSON.parse(new TextDecoder().decode(await pack));
    // --- pell
    const t = rgb(av.skin);
    for (const r of ['A', 'B'].concat(P.solid || [])) {
      const ck = r === 'A' ? 'cols' : r === 'B' ? 'colsB' : 'cols_' + r, s = rgb(P[ck].skin);
      await Promise.all(Object.values(P[r].parts).map(async p => { p.cv = recolor(await img('data:image/webp;base64,' + p.webp), s, t); delete p.webp; }));
      P[ck].skin = av.skin;
    }
    // --- cap per capes
    const k = P.morph.k, S = HEAD_MULT * k, S1 = S * 4, JA = P.A.J, cx = JA.root[0];
    const oy = JA.neck[1] + (5 / 0.9375) * 4 * k - (av.neck + 5 + PADC) * S1, ox = cx - (46 + 5 + PADC) * S1;
    const W = (92 + 10 + 2 * PADC) * 4, H = (123 + 10 + 2 * PADC) * 4, parts = P.A.parts;
    const put = (name, mood, only) => {
      const [c, x] = canvas(W, H); let n = 0;
      L.forEach((l, i) => { if (!only(l[0], i)) return; const u = mood ? variant(l[0], mood) : l[0], q = X.p[u]; if (!pc[u]) return; const h = /hair/.test(u.split('/')[0]);
        x.drawImage(pc[u], (l[1] + (h ? av.hoff[0] : 0) + PADC) * 4 + q[3], (l[2] + (h ? av.hoff[1] : 0) + PADC) * 4 + q[4]); n++; });
      if (!n) return null;
      const w2 = Math.round(W * S), h2 = Math.round(H * S), [o, y] = canvas(w2, h2); y.drawImage(c, 0, 0, w2, h2);
      const d = y.getImageData(0, 0, w2, h2).data, xs = []; let x0 = w2, x1 = -1, y0 = h2, y1 = -1; const mx = [], my = [];
      for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) { const a = d[(j * w2 + i) * 4 + 3]; if (a > 1) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } if (a > 76 && name === 'mouth0') { mx.push(i); my.push(j); } }
      if (x1 < 0) return null;
      if (name === 'mouth0') return { mx, my };
      const [z, zc] = canvas(x1 - x0 + 1, y1 - y0 + 1); zc.drawImage(o, -x0, -y0);
      return parts[name] = { x: Math.round(ox + x0), y: Math.round(oy + y0), cv: z };
    };
    const first = L.findIndex(l => isem(l[0]));
    put('head', null, (u, i) => !isem(u) && i < first); put('headtop', null, (u, i) => !isem(u) && i > first);
    for (const m of 'abc') { put('eyes_' + m, m, u => /^eyes\//.test(u)); put('mouth_' + m, m, u => /^mouths\//.test(u)); }
    const letter = kind => { const l = L.find(l => l[0].startsWith(kind + '/')), q = l && /\d([abc])g?$/.exec(l[0]); return q ? q[1] : 'b'; };
    P.face = { e: letter('eyes'), m: letter('mouths') };
    const mm = put('mouth0', null, u => /^mouths\//.test(u)), med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    if (mm && mm.mx.length) { const w = med(mm.mx), h = med(mm.my), a = mm.mx[0], b = mm.mx[mm.mx.length - 1]; P.mouth = [ox + w, oy + h, Math.min(b - a + 1, 26 * S1)]; } else delete P.mouth;
    const ey = L.find(l => /^eyes\//.test(l[0]));
    P.eyes = ((ey && X.eyes[ey[0]]) || []).map(e => [ox + (ey[1] + e[0] + PADC) * S1, oy + (ey[2] + e[1] + PADC) * S1, e[2] * S1 + 7]);
    JA.headTop = [JA.neck[0], parts.head.y + 30];
    const F = X.faces[face[0]], rows = F[1], r = rows[Math.min(rows.length - 1, av.neck - 3 - 60)];
    P.cols.face = F[0]; P.cols.skinHT = av.skin; P.headS = S1;
    P.neck = { w: (r ? r[1] - r[0] + 1 : 30) * S1 - 6, dx: (r ? ox + (face[1] + PADC + (r[0] + r[1]) / 2) * S1 : cx) - JA.neck[0], col: F[0] };
    P.pers = [tr, 2, 2];
    return P;
  };
})();
