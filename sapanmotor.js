// Sapan'ın motoru: ekrandan ve ağdan bağımsız, saf hesap. Tahta 560×1000 birim; 0. oyuncu altta, 1. oyuncu üstte.
// Oyuncu kendi yarısındaki pulu parmağıyla kaldırır, lastiğin arkasına çeker, bırakınca pul fırlar. Ortadaki dar geçitten
// bütün pullarını karşıya ilk geçiren kazanır. Girdi: [pul no ya da -1, x, y] (dünya ölçüsünde parmağın istediği yer).
export const W = 560, H = 1000, M = 500, R = 41, T = 24, TICK = 1 / 60, N5 = 5;
export const B = 836, C = B - R;            // lastiğin yeri; pul lastiğe yaslanınca merkezi
export const PMAX = 158, VMAX = 1900, DEAD = 16;
const GAP = 134;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const gapOf = (t) => GAP + clamp((t - 60) * 1.4, 0, 70); // maç uzarsa geçit ağır ağır genişler

export function fresh() {
  const b = []; for (let i = 0; i < 10; i++) { const k = i % 5, x = W / 2 + (k - 2) * 104; b.push({ x: i < 5 ? x : W - x, y: i < 5 ? C - 14 : H - C + 14, vx: 0, vy: 0, f: 0 }); }
  return { ph: 0, pt: 3, t: 0, w: -1, z: [0, 0], b, h: [{ id: -1, on: 0, ax: 0 }, { id: -1, on: 0, ax: 0 }] };
}
export const side = (q) => (q.y > M ? 0 : 1);
export const count = (s, p) => s.b.reduce((n, q) => n + (side(q) === p), 0);
const lx = (p, x) => (p ? W - x : x), ly = (p, y) => (p ? H - y : y);

function launch(s, p, sfx) {
  const h = s.h[p], q = s.b[h.id]; if (!q) { h.id = -1; return; }
  const x = lx(p, q.x), y = ly(p, q.y), dx = h.ax - x, dy = C - y, L = Math.hypot(dx, dy); q.vx = q.vy = 0; q.f = 0;
  if (h.on) {
    if (L < DEAD) q.y = ly(p, C); else { const k = Math.min(1, L / PMAX) * VMAX / L, g = p ? -1 : 1; q.vx = dx * k * g; q.vy = dy * k * g; q.f = p + 1; sfx?.('go', L / PMAX, p); }
  }
  h.id = -1; h.on = 0;
}
// Parmaklar: tutma, taşıma, lastiği germe, bırakma
export function hands(s, p, a, sfx, dt = TICK) {
  const h = s.h[p], id = a ? a[0] | 0 : -1;
  if (s.ph !== 1) { if (h.id >= 0) { h.id = -1; h.on = 0; } return; }
  if (id !== h.id && h.id >= 0) launch(s, p, sfx);
  if (id < 0 || id > 9) return;
  if (h.id < 0) { const q = s.b[id]; if (side(q) !== p || q.f || Math.abs(q.y - M) < T / 2 + 6) return; h.id = id; h.on = 0; q.vx = q.vy = 0; }
  const q = s.b[id], x0 = lx(p, q.x), y0 = ly(p, q.y), tx = clamp(lx(p, a[1]), R, W - R), ty = clamp(ly(p, a[2]), M + T / 2 + R, H - R);
  let dx = tx - x0, dy = ty - y0; const d = Math.hypot(dx, dy), mx = 3600 * dt; if (d > mx) { dx *= mx / d; dy *= mx / d; }
  const x1 = x0 + dx, y1 = y0 + dy;
  if (y1 > C && !h.on) { h.on = 1; h.ax = y0 >= C || dy === 0 ? x0 : x0 + dx * (C - y0) / dy; sfx?.('hook', 0, p); } else if (y1 <= C) h.on = 0;
  q.x = lx(p, x1); q.y = ly(p, y1);
}
function rect(q, x0, x1, sfx) { // ortadaki duvar parçası
  const cx = clamp(q.x, x0, x1), cy = clamp(q.y, M - T / 2, M + T / 2); let nx = q.x - cx, ny = q.y - cy, d = Math.hypot(nx, ny); if (d >= R) return;
  if (d < .001) { nx = 0; ny = q.y > M ? 1 : -1; d = 1; q.y = M + ny * (T / 2 + R); } else { nx /= d; ny /= d; q.x = cx + nx * R; q.y = cy + ny * R; }
  const v = q.vx * nx + q.vy * ny; if (v < 0) { q.vx -= 1.72 * v * nx; q.vy -= 1.72 * v * ny; if (v < -90) sfx?.('wall', -v); }
}
export function step(s, a0, a1, sfx) {
  if (s.ph === 0) { s.pt -= TICK; if (s.pt <= 0) { s.ph = 1; s.pt = 0; } return; }
  if (s.ph !== 1) return; s.t += TICK;
  hands(s, 0, a0, sfx); hands(s, 1, a1, sfx);
  const held = (i) => i === s.h[0].id || i === s.h[1].id, g = gapOf(s.t), gx = (W - g) / 2, K = 3, dt = TICK / K, dr = Math.exp(-.75 * dt), b = s.b, was = b.map(side);
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < 10; i++) {
      const q = b[i]; if (held(i)) continue; q.x += q.vx * dt; q.y += q.vy * dt; const v = Math.hypot(q.vx, q.vy);
      if (v > 0) { const m = Math.max(0, v * dr - 150 * dt) / v; q.vx *= m; q.vy *= m; }
      if (q.f && (q.f === 1 ? q.y <= C : q.y >= H - C)) q.f = 0; else if (q.f && v < 1) q.f = 0;
      if (q.x < R) { if (q.vx < -90) sfx?.('wall', -q.vx); q.x = R; q.vx = Math.abs(q.vx) * .8; } else if (q.x > W - R) { if (q.vx > 90) sfx?.('wall', q.vx); q.x = W - R; q.vx = -Math.abs(q.vx) * .8; }
      if (!q.f) { if (q.y > C) { if (q.vy > 90) sfx?.('band', q.vy); q.y = C; q.vy = -Math.abs(q.vy) * .55; } else if (q.y < H - C) { if (q.vy < -90) sfx?.('band', -q.vy); q.y = H - C; q.vy = Math.abs(q.vy) * .55; } } else q.y = clamp(q.y, R, H - R);
      rect(q, -50, gx, sfx); rect(q, W - gx, W + 50, sfx);
      if (Math.abs(q.y - M) < T / 2 + R * .8 && v < 60) q.vy += (Math.abs(q.y - M) > 1 ? Math.sign(q.y - M) : i % 2 ? 1 : -1) * 420 * dt; // geçitte kalan pul yakın olduğu yana kayar
    }
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      if (held(i) || held(j)) continue; const p = b[i], q = b[j]; let nx = q.x - p.x, ny = q.y - p.y, d = Math.hypot(nx, ny); if (d >= 2 * R) continue;
      if (d < .001) { nx = 1; ny = 0; d = 1; } nx /= d; ny /= d; const o = (2 * R - d) / 2; p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o; p.x = clamp(p.x, R, W - R); q.x = clamp(q.x, R, W - R); p.y = clamp(p.y, R, H - R); q.y = clamp(q.y, R, H - R);
      const v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny; if (v < 0) { const m = v * .95; p.vx += m * nx; p.vy += m * ny; q.vx -= m * nx; q.vy -= m * ny; if (v < -70) sfx?.('hit', -v); }
    }
  }
  for (let i = 0; i < 10; i++) if (side(b[i]) !== was[i]) sfx?.('pass', 0, was[i]);
  const c0 = count(s, 0);
  for (const p of [0, 1]) { const n = p ? 10 - c0 : c0; s.z[p] = n ? 0 : s.z[p] + TICK; if (s.z[p] > .3 && s.ph === 1) { s.ph = 3; s.w = p; } }
  if (s.t > 240 && c0 !== 5 && s.ph === 1) { s.ph = 3; s.w = c0 < 5 ? 0 : 1; }
}

// ---- ağ için düz dizi
export const N = 6 + 50 + 6;
export function pack(s, a, o = 0) { a[o++] = s.ph; a[o++] = s.pt; a[o++] = s.t; a[o++] = s.w; a[o++] = s.z[0]; a[o++] = s.z[1]; for (const q of s.b) { a[o++] = q.x; a[o++] = q.y; a[o++] = q.vx; a[o++] = q.vy; a[o++] = q.f; } for (const h of s.h) { a[o++] = h.id; a[o++] = h.on; a[o++] = h.ax; } }
export function unpack(a, o = 0) { const s = { ph: a[o++], pt: a[o++], t: a[o++], w: a[o++], z: [a[o++], a[o++]], b: [], h: [] }; for (let i = 0; i < 10; i++) s.b.push({ x: a[o++], y: a[o++], vx: a[o++], vy: a[o++], f: a[o++] }); for (let i = 0; i < 2; i++) s.h.push({ id: a[o++], on: a[o++], ax: a[o++] }); return s; }

// ---- robot. lv: üst üste galibiyet (0 = kolay). m: robotun hafızası
export const botSkill = (lv) => { const k = 1 - Math.exp(-lv / 5); return { err: .155 - .115 * k, wait: 1.95 - 1.4 * k, sp: 560 + 800 * k, smart: .35 + .65 * k }; };
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
export function bot(s, p, lv, m) {
  const K = botSkill(lv); if (s.ph !== 1) { m.st = 0; m.w = .35 + Math.random() * K.wait; return null; }
  const out = () => [m.id, lx(p, m.x), ly(p, m.y)];
  if (!m.st) {
    m.w -= TICK; if (m.w > 0) return null;
    const c = []; s.b.forEach((q, i) => { if (side(q) === p && !q.f && Math.hypot(q.vx, q.vy) < 260 && Math.abs(q.y - M) > T / 2 + 10) c.push(i); }); if (!c.length) return null;
    // yolu açık bir atış yeri ara
    const own = s.b.map((q, i) => ({ i, x: lx(p, q.x), y: ly(p, q.y) })).filter((q) => q.y > M); let best = null;
    for (let t = 0; t < 14; t++) { const i = c[Math.floor(Math.random() * c.length)], q = own.find((z) => z.i === i), x = t < 4 ? q.x : clamp(q.x + (Math.random() - .5) * 300, R + 6, W - R - 6), dx = W / 2 - x, dy = M - C, L = Math.hypot(dx, dy); let cl = 0;
      for (const z of own) { if (z.i === i) continue; const u = ((z.x - x) * dx + (z.y - C) * dy) / L, v = Math.abs((z.x - x) * dy - (z.y - C) * dx) / L; if (u > -10 && u < L + 40 && v < 2 * R) cl++; }
      const sc = -cl * 300 * K.smart - Math.abs(x - q.x) * .4 - Math.abs(q.y - C) * .3 - Math.abs(dx) * .5 + Math.random() * 90; if (!best || sc > best.sc) best = { sc, i, x, q, a: Math.atan2(dx, -dy) }; }
    m.id = best.i; m.x = best.q.x; m.y = best.q.y; m.tx = best.x; const a = best.a + gauss() * K.err, pw = PMAX * (.62 + .38 * Math.random()); m.px = clamp(best.x - Math.sin(a) * pw, R, W - R); m.py = Math.min(H - R, C + Math.cos(a) * pw); m.st = 1; return out();
  }
  const go = (x, y, sp) => { const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy), k = sp * TICK; if (d <= k) { m.x = x; m.y = y; return true; } m.x += dx / d * k; m.y += dy / d * k; return false; };
  if (m.st === 1 && go(m.tx, C - 1, K.sp)) m.st = 2; else if (m.st === 2 && go(m.px, m.py, K.sp * .6)) { m.st = 3; m.w = .1 + Math.random() * .25 * K.wait; } else if (m.st === 3 && (m.w -= TICK) <= 0) { m.st = 0; m.w = (.25 + Math.random() * .9) * K.wait; return null; }
  return out();
}
