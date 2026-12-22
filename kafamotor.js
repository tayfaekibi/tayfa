// Kafa topu motoru: ekran ve bağlantıdan bağımsız, saf hesap. Saniyede 60 adım. Aynı girdiyle hep aynı sonucu verir
// (içinde rastgelelik yoktur); arkadaş maçında misafir telefon da bu motoru çalıştırıp gecikmeyi gizler.
export const W = 900, GY = 340, GW = 66, GH = 158, BR = 17, HR = 35, HY = 74, TICK = 1 / 60;
export const L = 1, R = 2, J = 4, K = 8; // sol, sağ, zıpla, vur
const RUN = 285, JUMP = 730, GP = 2050, GB = 1080, VMAX = 980, KT = 0.24;
export const MATCH = 60;

const kick0 = (last) => ({ x: W / 2, y: GY - 210, vx: last < 0 ? 0 : last === 0 ? 70 : -70, vy: -120, a: 0 });
const pl = (i) => ({ x: i ? W - 210 : 210, y: GY, vx: 0, vy: 0, k: 0, kh: 0, pi: 0 });
export const fresh = () => ({ b: kick0(-1), p: [pl(0), pl(1)], s: [0, 0], t: MATCH, ph: 0, pt: 3, g: 0, w: -1, last: -1, st: 0 });
const kickoff = (s) => { s.b = kick0(s.last); s.p = [pl(0), pl(1)]; s.ph = 0; s.pt = s.g ? 1.5 : 1; s.st = 0; };

// Topun hareket eden bir daireye çarpması; e: sekme, min: en az çıkış hızı
function bump(b, cx, cy, r, vx, vy, e, min) {
  const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), m = r + BR;
  if (d >= m) return 0;
  const nx = d > .01 ? dx / d : 0, ny = d > .01 ? dy / d : -1;
  b.x = cx + nx * m; b.y = cy + ny * m;
  const vn = (b.vx - vx) * nx + (b.vy - vy) * ny;
  if (vn >= 0) return 0;
  let j = -(1 + e) * vn; if (vn + j < min) j = min - vn;
  b.vx += j * nx; b.vy += j * ny;
  return -vn;
}

// s: durum, in0/in1: tuşlar, ev(ad, güç): ses/efekt, o: {sp: [hız0, hız1], guest: gol ve süre kararını verme}
export function step(s, in0, in1, ev, o = {}) {
  const dt = TICK, b = s.b;
  if (s.ph === 3) { s.pt += dt; return; }
  if (s.ph === 0) { s.pt -= dt; s.p[0].pi = in0; s.p[1].pi = in1; if (s.pt <= 0) { s.ph = 1; s.pt = 0; ev?.('start', 1); } return; }
  if (s.ph === 2) { s.pt -= dt; if (s.pt <= 0 && !o.guest) { if (s.g || s.t <= 0) { s.ph = 3; s.pt = 0; s.w = s.s[0] > s.s[1] ? 0 : 1; return; } kickoff(s); return; } }
  // oyuncular
  for (let i = 0; i < 2; i++) {
    const p = s.p[i], n = i ? in1 : in0, sp = o.sp ? o.sp[i] : 1, g = p.y >= GY;
    const want = ((n & R ? 1 : 0) - (n & L ? 1 : 0)) * RUN * sp, acc = (g ? 2600 : 1700) * dt;
    p.vx += Math.max(-acc, Math.min(acc, want - p.vx));
    if ((n & J) && g) { p.vy = -JUMP; ev?.('jump', 1); }
    if (!(n & J) && p.vy < -260) p.vy += 1500 * dt; // kısa basınca alçak zıplar
    if ((n & K) && !(p.pi & K) && p.k <= 0) { p.k = KT; p.kh = 0; ev?.('swing', 1); }
    p.pi = n; if (p.k > 0) p.k = Math.max(0, p.k - dt);
    p.vy += GP * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y >= GY) { p.y = GY; p.vy = 0; }
    if (p.x < 34) { p.x = 34; p.vx = 0; } if (p.x > W - 34) { p.x = W - 34; p.vx = 0; }
  }
  const A = s.p[0], B = s.p[1], gap = 70 - Math.abs(A.x - B.x);
  if (gap > 0 && Math.abs(A.y - B.y) < 96) { const d = A.x <= B.x ? 1 : -1; A.x = Math.max(34, Math.min(W - 34, A.x - d * gap / 2)); B.x = Math.max(34, Math.min(W - 34, B.x + d * gap / 2)); }
  // top (iki alt adım: hızlı top hiçbir şeyin içinden geçmesin)
  for (let q = 0; q < 2; q++) {
    const h = dt / 2; b.vy += GB * h; b.vx *= 1 - .12 * h; b.x += b.vx * h; b.y += b.vy * h; b.a += b.vx * h / BR;
    if (b.y > GY - BR) { if (b.vy > 90) ev?.('bounce', b.vy); b.y = GY - BR; b.vy = b.vy > 60 ? -b.vy * .7 : 0; b.vx *= b.vy ? .97 : 1 - 1.1 * h; }
    if (b.y < -150) { b.y = -150; b.vy = Math.abs(b.vy) * .5; }
    if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx) * .7; } if (b.x > W - BR) { b.x = W - BR; b.vx = -Math.abs(b.vx) * .7; }
    // üst direkler
    for (const [x0, x1, dir] of [[0, GW, 1], [W - GW, W, -1]]) {
      const cx = Math.max(x0, Math.min(x1, b.x)), hit = bump(b, cx, GY - GH, 5, 0, 0, .6, 40);
      if (hit > 60) ev?.('post', hit);
      if (b.y < GY - GH && b.y > GY - GH - 40 && b.x > x0 - 4 && b.x < x1 + 4) b.vx += dir * 520 * h; // direğin üstünde kalmasın
    }
    for (let z = 0; z < 2; z++) { // sıra her alt adımda değişir: iki tarafa da eşit davranır
      const i = z ^ q, p = s.p[i], dir = i ? -1 : 1;
      let f = bump(b, p.x, p.y - HY, HR, p.vx, p.vy, p.vy < -50 ? .55 : .5, p.vy < -50 ? 330 : 120);
      if (f > 40) { if (p.vy < -50) b.vx += dir * 150; ev?.('head', f); } // zıplarken kafa: ileri doğru güçlü
      f = bump(b, p.x, p.y - 22, 20, p.vx, p.vy, .3, 60); if (f > 140) ev?.('body', f);
      if (p.k > 0 && !p.kh) { // ayak: öne doğru savrulur
        const a = 1 - p.k / KT, fx = p.x + dir * (14 + 34 * Math.sin(Math.min(1, a * 1.3) * Math.PI / 2)), fy = p.y - 14 - 16 * a;
        if (Math.hypot(b.x - fx, b.y - fy) < BR + 25 && (b.x - p.x) * dir > -12) {
          p.kh = 1; const up = Math.max(0, Math.min(1, (GY - b.y - BR) / 60)), q2 = s.p[1 - i], near = (q2.x - p.x) * dir > 0 && Math.abs(q2.x - p.x) < 130 && q2.y > GY - 60;
          // yerdeki top havalanır, yüksekteki top düz gider; rakip burnunun dibindeyse top üstünden aşar
          b.vx = dir * (near ? 430 : 600 + 90 * up) + p.vx * .4; b.vy = (near ? -690 : -430 + 260 * up) + p.vy * .25; ev?.('kick', 700);
        }
      }
    }
    b.x = Math.max(BR, Math.min(W - BR, b.x)); b.y = Math.min(b.y, GY - BR);
    const v = Math.hypot(b.vx, b.vy); if (v > VMAX) { b.vx *= VMAX / v; b.vy *= VMAX / v; }
  }
  // top iki oyuncunun arasında sıkışırsa havaya fırlar
  if (b.y > GY - 165 && Math.abs(b.x - A.x) < 80 && Math.abs(b.x - B.x) < 80 && (b.x - A.x) * (b.x - B.x) < 0) { s.st += dt; if (s.st > .3) { b.vy = -780; b.vx = b.x < W / 2 ? 90 : -90; b.y = Math.min(b.y, GY - 125); s.st = 0; } } else s.st = Math.max(0, s.st - dt * 2);
  if (o.guest || s.ph !== 1) return;
  if (b.y > GY - GH && (b.x < GW - 12 || b.x > W - GW + 12)) {
    const w = b.x < W / 2 ? 1 : 0; s.s[w]++; s.last = 1 - w; s.ph = 2; s.pt = 1.8; ev?.('goal', w); return;
  }
  if (!s.g) { s.t -= dt; if (s.t <= 0) { s.t = 0; if (s.s[0] === s.s[1]) { s.g = 1; s.last = -1; ev?.('gold', 1); kickoff(s); s.pt = 2; } else { s.ph = 3; s.pt = 0; s.w = s.s[0] > s.s[1] ? 0 : 1; } } }
}

// Robot. lv: 0 (ilk maç) → 10+ (usta). Kendi köşesinden bakar (x: kendi kalesinden uzaklık).
const lerp = (a, b, k) => a + (b - a) * k;
const skill = (lv) => 1 - Math.exp(-(lv + .6) / 4.2);
export const botSpeed = (lv) => lerp(.66, 1.04, skill(lv));
export function bot(s, i, lv, m, rnd = Math.random) {
  const k = skill(lv);
  m.t = (m.t || 0) - TICK; if (m.t > 0 && m.o != null) return (m.o & ~K) | (m.kk-- > 0 ? K : 0) ;
  m.t = lerp(.2, .05, k) * (.7 + rnd() * .6);
  const f = i ? -1 : 1, X = (x) => (i ? W - x : x), p = s.p[i], b = s.b, px = X(p.x), bx = X(b.x), bv = b.vx * f, by = GY - b.y;
  // topun kafa hizasına ineceği yer
  const hy = GY - 100 - b.y, dis = b.vy * b.vy + 2 * GB * hy, tt = dis > 0 ? Math.max(0, (-b.vy + Math.sqrt(dis)) / GB) : 0;
  let land = bx + bv * Math.min(tt, 1.1); if (land > W - 17) land = 2 * (W - 17) - land; if (land < 17) land = 34 - land;
  if (rnd() < .3 || m.n == null) m.n = (rnd() - .5) * lerp(110, 14, k);
  let tx = land - 30 + m.n, o = 0;
  const far = bx > W * .62 && bv > -80;
  if (far) tx = Math.min(tx, lerp(220, 330, k));
  if (bx < px - 8) { tx = bx - 46; if (by < 70 && px - bx < 75) o |= J; } // top arkada: önce arkasına geç
  tx = Math.max(38, tx);
  if (tx > px + 12) o |= i ? L : R; else if (tx < px - 12) o |= i ? R : L;
  const dx = bx - px;
  if (dx > -30 && dx < 80 && by > 95 && by < 235 && b.vy > -200 && rnd() < lerp(.22, .55, k)) o |= J;
  if (px < 170 && dx > 0 && dx < 190 && bv < -260 && by > 70 && rnd() < lerp(.15, .8, k)) o |= J; // kaleye gelen şutu kes
  const ox = X(s.p[1 - i].x) - px; if (((o & (i ? L : R)) && ox > 0 && ox < 86 || (o & (i ? R : L)) && ox < 0 && ox > -86) && Math.abs(dx) > 90 && rnd() < .15) o |= J; // rakip yolu kapatıyorsa üstünden atla
  m.kk = 0;
  if (dx > -5 && dx < 66 && by < 88 && rnd() < lerp(.25, .95, k)) { o |= K; m.kk = 1; }
  m.o = o; return o;
}

// ---- telefondan telefona gönderim (sayı dizisi)
export const N = 27;
export function pack(s, a, off = 0) {
  let i = off; const b = s.b;
  a[i++] = b.x; a[i++] = b.y; a[i++] = b.vx; a[i++] = b.vy; a[i++] = b.a;
  for (const p of s.p) { a[i++] = p.x; a[i++] = p.y; a[i++] = p.vx; a[i++] = p.vy; a[i++] = p.k; a[i++] = p.kh; a[i++] = p.pi; }
  a[i++] = s.s[0]; a[i++] = s.s[1]; a[i++] = s.t; a[i++] = s.ph; a[i++] = s.pt; a[i++] = s.g; a[i++] = s.w; a[i++] = s.last;
  return a;
}
export function unpack(a, off = 0) {
  let i = off; const n = () => a[i++];
  const s = { b: { x: n(), y: n(), vx: n(), vy: n(), a: n() }, p: [], s: [], st: 0 };
  for (let q = 0; q < 2; q++) s.p.push({ x: n(), y: n(), vx: n(), vy: n(), k: n(), kh: n(), pi: n() });
  s.s = [n(), n()]; s.t = n(); s.ph = n(); s.pt = n(); s.g = n(); s.w = n(); s.last = n();
  return s;
}
