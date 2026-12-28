// Poligon: lunapark atış standı. Ekran yan durur; sol başparmak nişanı gezdirir, sağ başparmak ateş eder. Parmaklar hep alttaki
// tezgâhın üstündedir, hedefler onun yukarısında kalır. Nişan parmağın altında değildir: parmak ne kadar kayarsa o da o kadar kayar.
// 75 saniye. Arka arkaya vurdukça puan katlanır. Toplanan puanla (sunucuda durur) yeni silahlar açılır.
import { esc, toast, rpc, me, nameOf, activeMembers, faceUrl, faceHidden, applyOrient } from './app.js';
import * as Hizli from './hizli.js';
import * as Ses from './ses.js';

const W = 900, TIME = 75, FINAL = 15, WKEY = 'tayfa-poligon-silah';
// need: açılması için toplam puan; cd: iki atış arası; n: saçma sayısı, sp: dağılma, blast: patlama yarıçapı
export const GUNS = [
  { k: 'tufek', ad: 'Tüfek', need: 0, cd: .24, n: 1, sp: 0, kick: 9 },
  { k: 'cifte', ad: 'Çifte', need: 8000, cd: .5, n: 6, sp: 46, kick: 18 },
  { k: 'makineli', ad: 'Makineli', need: 30000, cd: .085, n: 1, sp: 15, kick: 5 },
  { k: 'roket', ad: 'Roketatar', need: 80000, cd: .8, n: 1, sp: 0, blast: 98, kick: 24 },
];
let G = null;
export const isOpen = () => !!G;
export const debug = () => G; // deneme için
const total = () => Hizli.recValue('tot_poligon');
const rnd = (a = 1, b = null) => (b == null ? Math.random() * a : a + Math.random() * (b - a));
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');

const SV = (d) => `<svg viewBox="0 0 64 26" aria-hidden="true">${d}</svg>`;
const ICON = [
  SV('<path d="M2 17l13-6h12v5H17l-9 6H3z" fill="#B9743C"/><rect x="24" y="9.5" width="36" height="4" rx="1.5" fill="#C9D3DC"/><rect x="57" y="8.8" width="5" height="5.4" rx="1.5" fill="#F08A3C"/><path d="M25 16q0 5 4 5t4-5" fill="none" stroke="#C9D3DC" stroke-width="2"/>'),
  SV('<path d="M2 18l13-7h12v6H17l-9 6H3z" fill="#8E5429"/><rect x="24" y="7" width="37" height="4" rx="1.5" fill="#D9E1E8"/><rect x="24" y="11.6" width="37" height="4" rx="1.5" fill="#9FB0BF"/><path d="M25 17q0 5 4 5t4-5" fill="none" stroke="#C9D3DC" stroke-width="2"/>'),
  SV('<path d="M2 9h12v8H2z" fill="#4C6A86"/><rect x="12" y="6" width="26" height="11" rx="2.5" fill="#6E8FAE"/><rect x="37" y="9" width="24" height="5" rx="1.5" fill="#C9D3DC"/><path d="M22 17h7l-2 8h-6z" fill="#F0B83C"/><path d="M42 9v5M47 9v5M52 9v5" stroke="#6E8FAE" stroke-width="1.6"/>'),
  SV('<rect x="6" y="7" width="44" height="10" rx="3" fill="#5E8A54"/><rect x="2" y="5.5" width="6" height="13" rx="2" fill="#44683C"/><path d="M50 6l12 6-12 6z" fill="#E2503A"/><path d="M24 17h6v7h-6z" fill="#44683C"/><rect x="28" y="3" width="8" height="4" rx="1.5" fill="#44683C"/>'),
];

// ------------------------------------------------------------------ açılış, kapanış
export function open() {
  end();
  const el = document.createElement('div'); el.className = 'kt pg'; el.id = 'pg';
  let gun = 0; try { gun = +(localStorage.getItem(WKEY) || 0) || 0; } catch (_) { /* */ }
  G = { el, raf: 0, last: 0, time: 0, run: false, over: false, paused: false, fire: false, keys: 0, gun, cx: W / 2, cy: 170, sx: 0, sy: 0, L: [], fx: [], pop: [], tr: [], rk: [], faces: new Map() };
  if (!GUNS[G.gun] || total() < GUNS[G.gun].need) G.gun = 0;
  el.innerHTML = `<canvas id="pg-cv"></canvas>
    <div class="kt-hud pg-hud"><span class="pg-cb" id="pg-cb"></span><span class="kt-sc"><b id="pg-sc">0</b><i id="pg-tm">1:15</i></span><span class="pg-rc" id="pg-rc"></span></div>
    <div class="kt-tl">${Ses.btnHtml('kt-ib')}</div><button class="kt-ib kt-x" id="pg-x" aria-label="Oyunu kapat">✕</button>
    <div class="kt-msg" id="pg-msg"></div>
    <div class="pg-aim" id="pg-aim" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="7"/><path d="M24 4v7M24 37v7M4 24h7M37 24h7"/></svg><span>NİŞAN</span></div>
    <div class="pg-fire" id="pg-fire" aria-hidden="true"><span>ATEŞ</span></div>
    <div class="kt-ov" id="pg-ov"></div>`;
  document.documentElement.appendChild(el); document.body.classList.add('kt-on');
  el.querySelector('#pg-x').onclick = askClose;
  bind(el);
  G.onR = () => { layout(); setTimeout(layout, 350); }; window.addEventListener('resize', G.onR); window.addEventListener('orientationchange', G.onR);
  G.onV = () => { if (document.hidden) pause(); else if (G) { G.last = 0; awake(); } }; document.addEventListener('visibilitychange', G.onV);
  applyOrient(); layout(); awake(); beat(); G.beat = setInterval(beat, 20000);
  loop(0);
  if (GUNS.filter((g) => total() >= g.need).length > 1) chooser(); else begin();
}
const beat = () => { if (G && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); };
const awake = () => { try { navigator.wakeLock?.request('screen').then((w) => { if (G) G.wake = w; else w.release(); }, () => {}); } catch (_) { /* */ } };
export const close = () => end();
function end() {
  const g = G; if (!g) return; G = null;
  cancelAnimationFrame(g.raf); clearInterval(g.beat);
  window.removeEventListener('resize', g.onR); window.removeEventListener('orientationchange', g.onR); document.removeEventListener('visibilitychange', g.onV);
  window.removeEventListener('keydown', g.kd); window.removeEventListener('keyup', g.ku);
  try { g.wake?.release(); } catch (_) { /* */ }
  g.el.remove(); document.body.classList.remove('kt-on');
  rpc('set_presence_place', { p_place: null }).catch(() => {});
  applyOrient(); setTimeout(applyOrient, 400);
}
const $ = (s) => G?.el.querySelector(s);
function ov(html) { const o = $('#pg-ov'); if (!o) return null; o.innerHTML = html ? `<div class="kt-box">${html}</div>` : ''; o.classList.toggle('on', !!html); if (html) setFire(false); return o; }
function msg(html, ms) { const m = $('#pg-msg'); if (!m) return; m.innerHTML = html ? `<span>${html}</span>` : ''; clearTimeout(m._t); if (ms) m._t = setTimeout(() => { m.innerHTML = ''; }, ms); }
const gunRow = () => `<div class="pg-guns">${GUNS.map((w, i) => { const ok = total() >= w.need; return `<button class="pg-gun ${i === G.gun ? 'on' : ''}" data-g="${i}" ${ok ? '' : 'disabled'}>${ICON[i]}<b>${w.ad}</b><small>${ok ? (i === G.gun ? 'Seçili' : 'Seç') : `🔒 ${fmt(w.need - total())} puan`}</small></button>`; }).join('')}</div>`;
function bindGuns(o) {
  o.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { if (!G) return; G.gun = +b.dataset.g; try { localStorage.setItem(WKEY, String(G.gun)); } catch (_) { /* */ } const r = o.querySelector('.pg-guns'); r.outerHTML = gunRow(); bindGuns(o); Ses.pgLoad(); });
}
function chooser() {
  const o = ov(`<h3>Silahını seç</h3>${gunRow()}<div><button class="p" id="a">Başla</button></div>`);
  bindGuns(o); o.querySelector('#a').onclick = () => { ov(''); begin(); };
}
function begin() {
  const g = G, rec = Hizli.recordOf('poligon'), ru = Hizli.recordUser('poligon');
  Object.assign(g, { run: true, over: false, paused: false, t: TIME, el0: 0, cnt: 3, L: [], fx: [], pop: [], tr: [], rk: [], score: 0, combo: 0, best: 0, shots: 0, hits: 0, missRow: 0, cd: 0, rec: 0, flash: 0, shake: 0, last: 0, cAt: 0, fin: false,
    nx: { a: 0, b: 0, duck: .4, bal: 6, no: rnd(9, 13), yes: rnd(6, 10), star: rnd(16, 26), tnt: rnd(14, 20), clk: rnd(24, 34) }, dir: 1, ui: {} });
  g.fr = activeMembers().map((m) => m.user_id).filter((u) => u !== me());
  $('#pg-rc').textContent = rec ? `🏆 ${fmt(rec)}${ru ? ` ${String(nameOf(ru)).split(' ')[0]}` : ''}` : '';
  rpc('quick_start', { p_game: 'poligon' }).catch(() => {});
}
function askClose() { if (!G) return; if (G.over || !G.run) { close(); return; } pause(); }
function pause() {
  const g = G; if (!g || !g.run || g.over || g.paused) return; g.paused = true;
  const o = ov('<h3>Duraklatıldı</h3><div><button class="p" id="a">Devam et</button><button class="s" id="b">Çık</button></div>');
  o.querySelector('#a').onclick = () => { ov(''); if (G) { G.paused = false; G.last = 0; } }; o.querySelector('#b').onclick = close;
}
function finish() {
  const g = G; g.over = true; setFire(false); Ses.pgBell(3);
  const sc = g.score, t0 = total(), rec0 = Hizli.recordOf('poligon');
  const save = sc > 0 ? rpc('quick_score', { p_game: 'poligon', p_score: sc }).then((r) => { if (r) Hizli.setRecords(r); return !!r; }).catch(() => false) : Promise.resolve(true);
  msg('<b class="g">SÜRE DOLDU</b>', 1300);
  Promise.all([Promise.race([save, new Promise((r) => setTimeout(() => r(false), 4000))]), new Promise((r) => setTimeout(r, 1300))]).then(([ok]) => {
    if (G !== g) return;
    const nw = GUNS.findIndex((w) => w.need > t0 && w.need <= total()), nx = GUNS.find((w) => w.need > total());
    if (sc > rec0) Ses.win();
    const o = ov(`<p class="big">${fmt(sc)}</p><p>İsabet %${g.shots ? Math.round(100 * g.hits / g.shots) : 0} · En uzun seri ${g.best}</p>
      <p class="nr">${sc > rec0 && ok ? 'Bu haftanın rekoru! 🏆' : nw > 0 ? `Yeni silah açıldı: ${GUNS[nw].ad}!` : !ok ? 'İnternet yok, puan kaydedilemedi' : nx ? '' : ''}</p>${sc > rec0 && ok && nw > 0 ? `<p class="nr">Yeni silah açıldı: ${GUNS[nw].ad}!</p>` : ''}
      ${gunRow()}<div><button class="p" id="a">Tekrar</button><button class="s" id="b">Kapat</button></div>`);
    bindGuns(o); o.querySelector('#a').onclick = () => { ov(''); begin(); }; o.querySelector('#b').onclick = close;
  });
}

// ------------------------------------------------------------------ dokunma
function setFire(v) { if (!G || G.fire === v) return; G.fire = v; if (v) G.tap = true; $('#pg-fire')?.classList.toggle('on', v); }
function bind(el) {
  const T = new Map(); // parmak → {rol, x, y}
  const toGame = (x, y) => (el.classList.contains('rot') ? [y, window.innerWidth - x] : [x, y]);
  const isFire = (x, y) => { const v = G.v; return x > v.w * .6 && y > v.h * .3; };
  const aim = (dx, dy) => {
    const g = G, v = Math.hypot(dx, dy), on = target(g.cx, g.cy, 4);
    const s = (1.75 + Math.min(1.5, v * .085)) * (on ? .72 : 1) / g.v.sc; // hızlı kaydırınca uzağa gider; hedefin üstünde yavaşlar
    g.cx = Math.max(12, Math.min(W - 12, g.cx + dx * s)); g.cy = Math.max(30, Math.min(g.v.H - 4, g.cy + dy * s));
  };
  const S = (e) => {
    if (e.target.closest?.('button')) return; if (e.cancelable) e.preventDefault(); if (!G || !G.v) return;
    for (const t of e.changedTouches) { const [x, y] = toGame(t.clientX, t.clientY), r = isFire(x, y) ? 'f' : 'a'; T.set(t.identifier, { r, x, y }); if (r === 'f') setFire(true); else $('#pg-aim').classList.add('on'); }
  };
  const Mv = (e) => {
    if (e.target.closest?.('button')) return; if (e.cancelable) e.preventDefault(); if (!G) return;
    for (const t of e.changedTouches) { const o = T.get(t.identifier); if (!o) continue; const [x, y] = toGame(t.clientX, t.clientY); if (o.r === 'a' && G.run && !G.paused) aim(x - o.x, y - o.y); o.x = x; o.y = y; }
  };
  const E = (e) => {
    if (!e.target.closest?.('button') && e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) T.delete(t.identifier); if (!e.touches.length) T.clear();
    if (!G) return; const l = [...T.values()]; setFire(l.some((o) => o.r === 'f')); $('#pg-aim')?.classList.toggle('on', l.some((o) => o.r === 'a'));
  };
  el.addEventListener('touchstart', S, { passive: false }); el.addEventListener('touchmove', Mv, { passive: false }); el.addEventListener('touchend', E, { passive: false }); el.addEventListener('touchcancel', E, { passive: false });
  // bilgisayarda: fare gösterir, tık ateş eder
  el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !G?.v) return; const [x, y] = toGame(e.clientX, e.clientY); G.cx = Math.max(12, Math.min(W - 12, (x - G.v.ox) / G.v.sc)); G.cy = Math.max(30, Math.min(G.v.H - 4, y / G.v.sc)); });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.target.closest('button')) setFire(true); }); el.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') setFire(false); });
  G.kd = (e) => { if (e.key === ' ') { setFire(true); e.preventDefault(); } }; G.ku = (e) => { if (e.key === ' ') setFire(false); };
  window.addEventListener('keydown', G.kd); window.addEventListener('keyup', G.ku);
}

// ------------------------------------------------------------------ hedefler
// lane 0: üst raf, 1: alt raf, 2: su, 3: hava. x,y hedefin ortası; r vurulma yarıçapı; pt puan
const R0 = { can: 22, bottle: 20, disc: 31, duck: 27, bal: 25, gbal: 18, star: 23, tnt: 27, no: 31, yes: 31, clk: 25 };
const PT = { can: 10, bottle: 20, disc: 20, duck: 20, bal: 20, gbal: 60, star: 100, tnt: 30, no: -50, yes: 60, clk: 20 };
const shelfY = (i) => G.v.H * (i ? .665 : .405);
const hw = (k) => ({ can: 24, bottle: 34, disc: 36, tnt: 28, no: 40, yes: 40, star: 27, clk: 29 }[k] || 26); // rafa oturma yüksekliği
const SLOTS = 8, slotX = (i) => 78 + i * (W - 156) / (SLOTS - 1);
const live = (o) => !o.dead && !o.out;
function put(k, lane, o = {}) {
  const g = G; let x = o.x, slot = null;
  if (x == null) { const busy = new Set(g.L.filter((q) => live(q) && q.lane === lane && q.slot != null).map((q) => q.slot)); const free = [...Array(SLOTS).keys()].filter((i) => !busy.has(i)); if (!free.length) return null; slot = pick(free); x = slotX(slot); }
  const t = { k, lane, slot, x, y: lane < 2 ? shelfY(lane) - hw(k) * (o.s || 1) - (o.up || 0) : o.y, s: o.s || 1, r: R0[k] * (o.s || 1), pt: PT[k], vx: o.vx || 0, vy: o.vy || 0, a: 0, va: 0, born: g.time, life: o.life || 0, col: o.col ?? Math.floor(rnd(6)), u: o.u, dead: false, out: false, ph: rnd(7), base: 0 };
  t.base = t.x; if (o.sw) { t.sw = o.sw; t.w = rnd(1.4, 2.2); } g.L.push(t); return t;
}
function cans(lane) { // alt rafta küçük tenekelerden üçlü kule; üst rafta yan yana (kule tenteye girerdi)
  const tower = lane === 1 && rnd() < .6, s = put('can', lane, { life: rnd(5, 8), s: tower ? .8 : 1 }); if (!s) return; const life = s.life;
  if (tower) { s.x -= 18; put('can', lane, { x: s.x + 36, life, s: .8 }).slot = s.slot; put('can', lane, { x: s.x + 18, up: 37, life, s: .8 }).slot = s.slot; } else if (rnd() < .5) { s.x -= 21; put('can', lane, { x: s.x + 42, life }).slot = s.slot; }
}
function director(dt) {
  const g = G, e = g.el0, k = Math.min(1, e / 60), n = g.nx, fin = g.fin; for (const q in n) n[q] -= dt;
  const cnt = (l) => g.L.filter((o) => live(o) && o.lane === l).length;
  for (const [q, l] of [['a', 0], ['b', 1]]) if (n[q] <= 0) {
    n[q] = fin ? .22 : 1 - .5 * k; if (cnt(l) >= (fin ? 9 : 5 + 3 * k)) continue;
    const z = rnd();
    if (z < .42) cans(l); else if (z < .68) put('bottle', l, { life: rnd(4, 7) }); else put('disc', l, { life: 3.4 - 1.3 * k, sw: rnd() < k * .7 ? rnd(22, 44) : 0 });
  }
  if (n.duck <= 0) { n.duck = (fin ? .62 : 1.35 - .5 * k) * rnd(.85, 1.2); if (rnd() < .12) g.dir *= -1; const v = (72 + 78 * k) * (fin ? 1.2 : 1); put('duck', 2, { x: g.dir > 0 ? -34 : W + 34, y: g.v.H * .905 - 24, vx: g.dir * v }); }
  if (n.bal <= 0) { n.bal = (fin ? .8 : 2.7 - 1.2 * k) * rnd(.7, 1.3); const gold = rnd() < .16; put(gold ? 'gbal' : 'bal', 3, { x: rnd(70, W - 70), y: g.v.H * .9, vy: -(gold ? 120 : 62 + 40 * k), sw: rnd(8, 22) }); }
  if (g.fr.length) {
    if (n.no <= 0) { n.no = rnd(6.5, 10); put('no', Math.floor(rnd(2)), { u: pick(g.fr), life: 3 }); }
    if (n.yes <= 0) { n.yes = rnd(7, 11); put('yes', Math.floor(rnd(2)), { u: pick(g.fr), life: 2.7, sw: rnd() < .5 ? 26 : 0 }); }
  }
  if (n.star <= 0) { n.star = rnd(17, 25); put('star', 3, { x: g.dir > 0 ? -30 : W + 30, y: g.v.H * .27, vx: g.dir * 230 }); }
  if (n.tnt <= 0) { n.tnt = rnd(13, 19); put('tnt', Math.floor(rnd(2)), { life: 5 }); }
  if (n.clk <= 0) { n.clk = rnd(22, 32); if (!fin) put('clk', Math.floor(rnd(2)), { life: 2.6 }); }
}
function step(dt) {
  const g = G;
  for (const o of g.L) {
    if (o.dead) { o.vy += 1500 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt; if (o.y > g.v.H + 120) o.out = true; continue; }
    o.x += o.vx * dt; o.y += o.vy * dt; if (o.vx) o.base = o.x;
    if (o.sw) o.x = o.base + Math.sin((g.time - o.born) * o.w * (o.lane === 3 ? 1.2 : 1.6)) * o.sw;
    if (o.life && g.time - o.born > o.life) o.out = true;
    if (o.x < -60 || o.x > W + 60 || o.y < -50) o.out = true;
  }
  // üstteki teneke altındaki gidince düşer
  for (const o of g.L) if (o.k === 'can' && live(o) && o.y < shelfY(o.lane) - 36 && !g.L.some((q) => q !== o && q.k === 'can' && live(q) && q.slot === o.slot && q.lane === o.lane && q.y > o.y + 16)) hit(o, 0, -40, true);
  g.L = g.L.filter((o) => !o.out);
}
// Nişandaki hedef: öndeki önce (su, alt raf, üst raf, hava)
function target(x, y, ex = 0) {
  let b = null, bs = 1e9; const ord = [2, 1, 3, 0];
  for (const o of G.L) { if (!live(o) || G.time - o.born < .08) continue; const d = Math.hypot(o.x - x, (o.y - y) * (o.k === 'bottle' ? .68 : 1)); if (d < o.r + ex) { const s = ord[o.lane] * 40 + d; if (s < bs) { bs = s; b = o; } } }
  return b;
}
const mult = () => Math.min(5, 1 + Math.floor(G.combo / 8));
function pop(x, y, t, col = '#FFF', big = 0) { G.pop.push({ x, y, t, col, l: .85, big }); if (G.pop.length > 26) G.pop.shift(); }
function bits(x, y, n, cols, v = 260, o = {}) { for (let i = 0; i < n && G.fx.length < 260; i++) { const a = rnd(7), s = v * rnd(.3, 1); G.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 0), l: rnd(.35, o.l || .8), col: pick(cols), r: rnd(2, o.r || 5), gr: o.gr ?? 900, a: rnd(7), va: rnd(-14, 14), t: o.t || 0 }); } }
const BC = ['#E8573C', '#3E9BDD', '#F5B731', '#58B368', '#B56BD6', '#F07AA5'];
function hit(o, dx, dy, chain) {
  const g = G; if (o.dead) return; o.dead = true; const bad = o.k === 'no';
  let pt = o.pt; if (o.k === 'disc' && dy < 900) { const d = o.hd ?? 99; pt = d < 9 ? 50 : d < 20 ? 30 : 20; }
  if (bad) { g.combo = 0; g.score = Math.max(0, g.score + pt); pop(o.x, o.y - 30, `${pt}`, '#FF7B6B', 1); g.shake = .3; Ses.pgBad(); navigator.vibrate?.([40, 40, 40]); } else {
    g.combo++; g.cAt = g.time; g.best = Math.max(g.best, g.combo); const m = mult() * (g.fin ? 2 : 1), got = pt * m; g.score += got;
    pop(o.x, o.y - 26, `+${got}`, pt >= 50 ? '#FFD27A' : '#FFF', pt >= 50 ? 1 : 0); if (!chain) navigator.vibrate?.(12);
    if (g.combo % 8 === 0 && g.combo <= 32) { pop(W / 2, g.v.H * .3, `${mult()} KAT!`, '#FFD27A', 2); Ses.pgUp(mult()); }
  }
  o.vx = dx + rnd(-60, 60); o.vy = -rnd(240, 380) + dy * .2; o.va = rnd(-13, 13);
  if (o.k === 'can') { Ses.pgCan(); bits(o.x, o.y, 5, ['#FFF3C4', '#D9E1E8'], 220); } else if (o.k === 'bottle') { Ses.pgGlass(); bits(o.x, o.y, 20, [['#7FD1A8', '#BFF0D8'], ['#8CC7F0', '#D6EEFF'], ['#E0A15C', '#FFE0B8']][o.col % 3], 330, { t: 1, r: 9 }); o.out = true; } else if (o.k === 'bal' || o.k === 'gbal') { Ses.pgPop(); const c = o.k === 'gbal' ? '#FFC93C' : BC[o.col]; bits(o.x, o.y, 18, [c, c, '#FFF'], 340, { gr: 420 }); o.out = true; } else if (o.k === 'duck') { Ses.pgDuck(); bits(o.x, o.y + 10, 9, ['#BFE6FF', '#FFF'], 240, { up: 120 }); } else if (o.k === 'star') { Ses.pgStar(); bits(o.x, o.y, 34, ['#FFD23C', '#FFF3B0', '#FF9A3C'], 420, { gr: 300, l: 1.1 }); o.out = true; } else if (o.k === 'yes') { Ses.pgStar(); bits(o.x, o.y, 22, ['#7BE08A', '#FFF', '#FFD27A'], 340, { gr: 400, l: 1 }); } else if (o.k === 'clk') { g.t += 5; Ses.pgStar(); pop(o.x, o.y - 52, '+5 SN', '#8FE3FF', 1); bits(o.x, o.y, 16, ['#8FE3FF', '#FFF'], 300, { gr: 300 }); } else if (o.k === 'tnt') { o.out = true; boom(o.x, o.y, 165, true); } else if (o.k === 'disc') { Ses.pgDing(pt >= 50); bits(o.x, o.y, pt >= 50 ? 16 : 6, pt >= 50 ? ['#FFD27A', '#FFF'] : ['#E8D2B0', '#C9A578'], 280); }
}
function boom(x, y, r, tnt) {
  const g = G; g.shake = Math.max(g.shake, tnt ? .5 : .3); Ses.pgBoom(tnt); navigator.vibrate?.(tnt ? 60 : 30);
  g.fx.push({ ring: 1, x, y, r, l: .38, l0: .38 }); bits(x, y, tnt ? 42 : 24, ['#FFD27A', '#FF9A3C', '#E8573C', '#FFF3C4', '#6B5B52'], 480, { r: 8, l: .9 });
  let n = 0; for (const o of g.L) if (live(o)) { const d = Math.hypot(o.x - x, o.y - y); if (d < r + o.r * .5) { o.hd = 99; n++; const s = 460 * (1 - d / (r + 60)); hit(o, (o.x - x) / (d || 1) * s, (o.y - y) / (d || 1) * s, true); } }
  return n;
}
function miss() { const g = G; if (++g.missRow >= (g.gun === 2 ? 5 : 1)) { g.combo = 0; g.missRow = 0; } }
function shoot() {
  const g = G, w = GUNS[g.gun]; g.cd = w.cd; g.rec = 1; g.flash = .06; g.shots++; Ses.pgShot(g.gun); if (g.gun !== 2) navigator.vibrate?.(8);
  const m = muzzle(g);
  if (w.blast) { g.rk.push({ x0: m[0], y0: m[1], x: g.cx, y: g.cy, t: 0 }); return; }
  let n = 0;
  for (let i = 0; i < w.n; i++) {
    const a = rnd(7), q = i === 0 && w.n > 1 ? 0 : Math.sqrt(rnd()) * w.sp, x = g.cx + Math.cos(a) * q, y = g.cy + Math.sin(a) * q * .8;
    g.tr.push({ x0: m[0], y0: m[1], x, y, l: .07 }); const o = target(x, y, w.n > 1 ? 3 : 7);
    if (o) { o.hd = Math.hypot(o.x - x, o.y - y); n++; hit(o, (x - m[0]) * .35, -60); } else { bits(x, y, 3, ['#FFE7B8', '#8A5A3A'], 120, { l: .4, r: 4 }); g.fx.push({ hole: 1, x, y, l: 1.6 }); }
  }
  if (n) { g.hits++; g.missRow = 0; } else miss();
}

// ------------------------------------------------------------------ döngü
function loop(now) {
  const g = G; if (!g) return; g.raf = requestAnimationFrame(loop);
  let dt = g.last ? (now - g.last) / 1000 : 0; g.last = now; dt = Math.min(.05, Math.max(0, dt));
  if (g.run && !g.paused) tick(g, dt);
  if (G === g) draw(g, dt);
}
function tick(g, dt) {
  g.time += dt;
  if (g.cnt > 0) { const c = Math.ceil(g.cnt); if (g.ui.c !== c) { g.ui.c = c; msg(`<b class="n">${c}</b>`); Ses.pgTick(); } g.cnt -= dt; if (g.cnt <= 0) { msg('BAŞLA!', 700); Ses.pgBell(1); } return; }
  step(dt);
  for (const r of g.rk) { r.t += dt / .17; if (r.t >= 1) { r.done = 1; const n = boom(r.x, r.y, GUNS[3].blast); if (n) { g.hits++; g.missRow = 0; } else miss(); } } g.rk = g.rk.filter((r) => !r.done);
  if (!g.over) {
    g.el0 += dt; g.t -= dt; director(dt); g.cd -= dt;
    if (g.combo && g.time - g.cAt > 3) g.combo = 0;
    if ((g.fire || g.tap) && g.cd <= 0) { g.tap = false; shoot(); }
    if (!g.fin && g.t <= FINAL) { g.fin = true; msg('<b class="g">SON 15 SANİYE</b> Puanlar iki kat!', 1700); Ses.pgBell(2); }
    if (g.fin && g.t > FINAL + 1) g.fin = false;
    if (g.t <= 0) { g.t = 0; finish(); }
  }
  hud(g);
}
function hud(g) {
  const u = g.ui, s = Math.ceil(g.t), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (u.t !== t) { u.t = t; const e = $('#pg-tm'); e.textContent = t; e.classList.toggle('hot', g.t <= FINAL); if (g.t <= 5 && g.t > 0) Ses.pgTick(); }
  if (u.s !== g.score) { u.s = g.score; $('#pg-sc').textContent = fmt(g.score); }
  const m = g.combo >= 8 ? mult() : 0, c = `${m}|${g.combo}`; if (u.c2 !== c) { u.c2 = c; const e = $('#pg-cb'); e.textContent = g.combo > 1 ? `${g.combo} seri${m ? ` · ${m} kat` : ''}` : ''; e.classList.toggle('on', m > 1); }
}

// ------------------------------------------------------------------ çizim
function layout() {
  const g = G; if (!g) return;
  const vw = window.innerWidth, vh = window.innerHeight, rot = vh > vw, w = rot ? vh : vw, h = rot ? vw : vh, el = g.el;
  el.classList.toggle('rot', rot); el.style.width = `${w}px`; el.style.height = `${h}px`;
  const cs = getComputedStyle(el), sl = parseFloat(cs.paddingLeft) || 0, sr = parseFloat(cs.paddingRight) || 0, sb = parseFloat(cs.paddingBottom) || 0;
  if (g.lk === [w, h, sl, sr, sb].join()) return; g.lk = [w, h, sl, sr, sb].join();
  const cv = $('#pg-cv'), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const iw = w - sl - sr, sc = iw / W, fh = h - Math.max(94, h * .25) - Math.min(sb, 14), H0 = g.v?.H; // fh: tezgâhın başladığı yer
  g.v = { w, h, dpr, sc, ox: sl, fh, H: fh / sc }; el.style.setProperty('--fh', `${fh}px`);
  if (H0) for (const o of g.L) o.y *= g.v.H / H0; g.cy = Math.min(g.cy, g.v.H - 4);
  g.bg = scene(g.v); g.ct = counter(g.v);
}
const grad = (x, y0, y1, ...c) => { const q = x.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
// Standın arkası: tahta duvar, tente, ampuller, iki raf (bir kez çizilir)
function scene(v) {
  const c = canvas(v.w * v.dpr, (v.fh + 4) * v.dpr), x = c.getContext('2d'); x.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); const { w, fh, sc } = v, H = fh;
  x.fillStyle = grad(x, 0, H, '#2A5A74', '#1E4259', '#183548'); x.fillRect(0, 0, w, H);
  const pw = 62 * sc; for (let i = 0, q = 0; q < w; q += pw, i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; x.fillRect(q, 0, pw, H); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(q, 0, 1.4, H); }
  const lg = x.createRadialGradient(w / 2, H * .35, 20, w / 2, H * .4, w * .6); lg.addColorStop(0, 'rgba(255,226,160,.3)'); lg.addColorStop(1, 'rgba(255,226,160,0)'); x.fillStyle = lg; x.fillRect(0, 0, w, H);
  for (const f of [.405, .665]) { // raflar
    const y = H * f, t = 11 * sc; x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, y + t, w, 9 * sc); x.fillStyle = grad(x, y, y + t, '#E0A566', '#A86C36'); x.fillRect(0, y, w, t); x.fillStyle = 'rgba(255,240,210,.55)'; x.fillRect(0, y, w, 1.5);
    x.fillStyle = '#8A5529'; for (let q = v.ox + 60 * sc; q < w; q += 195 * sc) { x.beginPath(); x.moveTo(q, y + t); x.lineTo(q + 13 * sc, y + t); x.lineTo(q + 13 * sc, y + t + 17 * sc); x.quadraticCurveTo(q + 2 * sc, y + t + 14 * sc, q, y + t); x.fill(); }
  }
  const th = 40 * sc, n = Math.ceil(w / (45 * sc)), sw = w / n; // tente
  x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, th, w, 14 * sc);
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? '#FFF4E2' : '#D9472F'; x.fillRect(i * sw, 0, sw + .6, th - 8 * sc); x.beginPath(); x.arc((i + .5) * sw, th - 8 * sc, sw / 2, 0, Math.PI); x.fill(); }
  x.fillStyle = grad(x, 0, th, 'rgba(0,0,0,.32)', 'rgba(0,0,0,0)'); x.fillRect(0, 0, w, th);
  for (let i = 0, q = v.ox + 24 * sc; q < w; q += 74 * sc, i++) { const y = th + (13 + 5 * Math.sin(i * 1.7)) * sc, col = ['#FFE08A', '#FF9E7A', '#9ADBFF', '#A8F0B0'][i % 4]; const s = x.createRadialGradient(q, y, 1, q, y, 17 * sc); s.addColorStop(0, col); s.addColorStop(.25, `${col}77`); s.addColorStop(1, `${col}00`); x.fillStyle = s; x.fillRect(q - 18 * sc, y - 18 * sc, 36 * sc, 36 * sc); x.fillStyle = '#FFF'; x.beginPath(); x.arc(q, y, 3 * sc, 0, 7); x.fill(); }
  x.fillStyle = grad(x, H * .8, H, 'rgba(20,70,104,0)', '#17567F', '#0F4569'); x.fillRect(0, H * .8, w, H * .2 + 4); // su
  return c;
}
function counter(v) { // önde duran tezgâh: parmakların yeri
  const h = v.h - v.fh, c = canvas(v.w * v.dpr, h * v.dpr), x = c.getContext('2d'); x.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  x.fillStyle = grad(x, 0, h, '#9C5E30', '#7A4622', '#55301A'); x.fillRect(0, 0, v.w, h); x.fillStyle = grad(x, 0, 13, '#EDB878', '#BD7C42'); x.fillRect(0, 0, v.w, 12); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 12, v.w, 4);
  x.strokeStyle = 'rgba(40,18,6,.28)'; x.lineWidth = 1.2; for (let q = 30; q < h; q += 26) { x.beginPath(); x.moveTo(0, q); for (let i = 0; i <= v.w; i += 40) x.lineTo(i, q + Math.sin(i * .013 + q) * 2.5); x.stroke(); }
  return c;
}
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
const SK = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function face(u) {
  let c = G.faces.get(u); if (c) return c; c = canvas(140, 140); G.faces.set(u, c); const x = c.getContext('2d'); let h = 0; for (const ch of String(u)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  x.fillStyle = SK[h % SK.length]; x.beginPath(); x.arc(70, 70, 70, 0, 7); x.fill(); x.fillStyle = '#FFF'; x.font = '700 68px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(nameOf(u) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR'), 70, 75);
  const s = faceHidden(u) ? '' : faceUrl(u); if (s) { const im = new Image(); im.onload = () => { x.save(); x.beginPath(); x.arc(70, 70, 70, 0, 7); x.clip(); x.drawImage(im, 0, 0, 140, 140); x.restore(); }; im.src = s; }
  return c;
}
const disc = (x, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); };
const ART = {
  can(x, o) { const c = BC[o.col]; const q = x.createLinearGradient(-18, 0, 18, 0); q.addColorStop(0, '#0004'); q.addColorStop(.3, '#FFF5'); q.addColorStop(.6, '#0000'); q.addColorStop(1, '#0006'); x.fillStyle = c; rr(x, -18, -23, 36, 46, 4); x.fillStyle = '#FFF'; x.fillRect(-18, -8, 36, 15); x.fillStyle = c; x.beginPath(); x.moveTo(0, -6); for (let i = 1; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.8 : 6.4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); x.fillStyle = q; rr(x, -18, -23, 36, 46, 4); x.fillStyle = '#D9E1E8'; rr(x, -18, -24, 36, 4.5, 2); rr(x, -18, 19.5, 36, 4.5, 2); },
  bottle(x, o) { const [a, b] = [['#3FA878', '#8FE0BB'], ['#3F8FC9', '#A8DBFA'], ['#B8702E', '#F0B878']][o.col % 3]; x.fillStyle = a; x.beginPath(); x.moveTo(-5.5, -33); x.lineTo(5.5, -33); x.lineTo(5.5, -17); x.quadraticCurveTo(14, -10, 14, 0); x.lineTo(14, 30); x.quadraticCurveTo(14, 34, 10, 34); x.lineTo(-10, 34); x.quadraticCurveTo(-14, 34, -14, 30); x.lineTo(-14, 0); x.quadraticCurveTo(-14, -10, -5.5, -17); x.fill(); x.fillStyle = '#FFF2D8'; x.fillRect(-14, 5, 28, 15); x.fillStyle = a; x.fillRect(-9, 11, 18, 3); x.fillStyle = b; rr(x, -10.5, -5, 4, 34, 2); x.fillStyle = '#7A4A24'; rr(x, -6, -36, 12, 6, 2); },
  disc(x) { x.fillStyle = '#8A5529'; x.fillRect(-3, 26, 6, 12); disc(x, 31, '#FFF7EA'); disc(x, 27, '#D9472F'); disc(x, 20, '#FFF7EA'); disc(x, 14, '#D9472F'); disc(x, 7.5, '#FFD23C'); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.ellipse(-9, -13, 13, 8, -.6, 0, 7); x.fill(); },
  duck(x, o) { x.scale(o.vx < 0 && !o.dead ? -1 : o.fl || 1, 1); x.fillStyle = '#F7C12E'; x.beginPath(); x.moveTo(-31, -4); x.quadraticCurveTo(-24, 3, -14, -3); x.quadraticCurveTo(4, -8, 10, -2); x.quadraticCurveTo(26, 4, 20, 14); x.quadraticCurveTo(12, 24, -6, 23); x.quadraticCurveTo(-27, 21, -31, -4); x.fill(); x.beginPath(); x.arc(13, -12, 14, 0, 7); x.fill(); x.fillStyle = '#E09A17'; x.beginPath(); x.ellipse(-6, 9, 13, 7.5, .2, 0, 7); x.fill(); x.fillStyle = '#F0702E'; x.beginPath(); x.moveTo(24, -15); x.quadraticCurveTo(38, -13, 37, -9); x.quadraticCurveTo(30, -5, 24, -7); x.fill(); x.fillStyle = '#1E1510'; x.beginPath(); x.arc(17, -16, 2.6, 0, 7); x.fill(); x.fillStyle = '#FFF'; x.beginPath(); x.arc(18, -17, 1, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.ellipse(8, -20, 6, 3, -.4, 0, 7); x.fill(); },
  bal(x, o) { const c = o.k === 'gbal' ? '#FFC42E' : BC[o.col], r = o.k === 'gbal' ? 17 : 24; x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, r * 1.2); x.quadraticCurveTo(6, r * 1.8, -2, r * 2.5); x.stroke(); x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, r * .92, r * 1.12, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-4, r * 1.24); x.lineTo(4, r * 1.24); x.lineTo(0, r); x.fill(); x.fillStyle = 'rgba(0,0,0,.13)'; x.beginPath(); x.ellipse(r * .2, r * .3, r * .66, r * .74, 0, 0, 7); x.fill(); x.fillStyle = c; x.beginPath(); x.ellipse(0, r * .12, r * .7, r * .8, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(-r * .36, -r * .46, r * .18, r * .3, .5, 0, 7); x.fill(); },
  star(x, o) { x.rotate(G.time * 3); x.fillStyle = '#FFD23C'; x.strokeStyle = '#FFF6CC'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 24; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); x.stroke(); },
  tnt(x) { x.fillStyle = '#C9382A'; rr(x, -22, -26, 44, 54, 6); x.fillStyle = '#7E1E16'; x.fillRect(-22, -17, 44, 4); x.fillRect(-22, 15, 44, 4); x.fillStyle = '#FFE9C9'; x.fillRect(-22, -9, 44, 20); x.fillStyle = '#7E1E16'; x.font = '800 15px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BOM', 0, 2); x.fillStyle = 'rgba(255,255,255,.22)'; rr(x, -18, -24, 7, 50, 3); x.strokeStyle = '#E8D2B0'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(6, -26); x.quadraticCurveTo(10, -36, 18, -34); x.stroke(); const s = 3 + 2 * Math.sin(G.time * 25); x.fillStyle = '#FFD23C'; x.beginPath(); x.arc(19, -34, s, 0, 7); x.fill(); },
  clk(x) { x.fillStyle = '#5B7C94'; x.fillRect(-14, 22, 6, 7); x.fillRect(8, 22, 6, 7); disc(x, 25, '#4FB6E0'); disc(x, 19, '#FFF'); x.strokeStyle = '#1D3A4E'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, -11); x.lineTo(0, 0); x.lineTo(8, 4); x.stroke(); x.fillStyle = '#4FB6E0'; x.beginPath(); x.arc(-15, -22, 7, 0, 7); x.arc(15, -22, 7, 0, 7); x.fill(); },
  no(x, o) { const bad = o.k === 'no', c = bad ? '#E2402E' : '#3DBE68'; x.fillStyle = '#8A5529'; x.fillRect(-4, 26, 8, 16); disc(x, 32, c); x.drawImage(face(o.u), -27, -27, 54, 54); x.fillStyle = c; rr(x, -33, 15, 66, 17, 5); x.fillStyle = '#FFF'; x.font = `800 ${bad ? 12 : 11.5}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(bad ? 'VURMA!' : 'BONUS', 0, 24); },
};
ART.gbal = ART.bal; ART.yes = ART.no;
function item(x, g, o) {
  const age = g.time - o.born, left = o.life ? o.life - age : 9; let k = 1; if (o.lane < 2 && !o.dead) k = Math.min(1, age / .16) * Math.min(1, left / .16); k = Math.max(.01, k); const over = age < .3 && o.lane < 2 ? 1 + .12 * Math.sin(Math.min(1, age / .3) * Math.PI) : 1;
  x.save(); let y = o.y; if (o.k === 'duck' && !o.dead) y += Math.sin(g.time * 3 + o.ph) * 3;
  if (o.lane < 2 && !o.dead) { const b = hw(o.k) * o.s; x.translate(o.x, o.y + b); x.scale(1, k * over); x.translate(0, -b); } else x.translate(o.x, y);
  x.rotate(o.a + (o.k === 'duck' && !o.dead ? Math.sin(g.time * 2.4 + o.ph) * .06 : 0)); if (o.s !== 1) x.scale(o.s, o.s); ART[o.k](x, o); x.restore();
}
const base = (g) => [W / 2 + (g.cx - W / 2) * .36, g.v.H + 74];
const gunA = (g) => { const [bx, by] = base(g); return Math.atan2(g.cx - bx, by - g.cy); };
const LEN = [92, 88, 88, 80];
const muzzle = (g) => { const [bx, by] = base(g), a = gunA(g), l = LEN[g.gun]; return [bx + Math.sin(a) * l, by - Math.cos(a) * l]; };
function gun(x, g) {
  const [bx, by] = base(g), i = g.gun, L = LEN[i], q = (a, b, c0, c1, c2) => { const s = x.createLinearGradient(a, 0, b, 0); s.addColorStop(0, c0); s.addColorStop(.4, c1); s.addColorStop(1, c2); return s; };
  x.save(); x.translate(bx, by); x.rotate(gunA(g)); x.translate(0, g.rec * GUNS[i].kick); x.fillStyle = 'rgba(0,0,0,.22)'; rr(x, -8, -L * .7, 34, L, 9);
  const bar = (cx, w0, w1, y0, y1, ...c) => { x.fillStyle = q(cx - w0, cx + w0, ...c); x.beginPath(); x.moveTo(cx - w0, y0); x.lineTo(cx - w1, y1); x.lineTo(cx + w1, y1); x.lineTo(cx + w0, y0); x.fill(); };
  if (i === 0) { bar(0, 9, 6.5, -20, -L + 6, '#6F8191', '#E3EAF0', '#7C8D9C'); x.fillStyle = '#F08A3C'; rr(x, -7.5, -L, 15, 11, 3); bar(0, 17, 12, 46, -36, '#7A431C', '#CC8748', '#8A4F24'); x.fillStyle = '#2A3A48'; rr(x, -2, -L - 6, 4, 9, 2); } else if (i === 1) { for (const s of [-7.5, 7.5]) { bar(s, 8, 6.5, -20, -L, '#5E707F', '#DCE5EC', '#6F8191'); x.fillStyle = '#17222C'; x.beginPath(); x.ellipse(s, -L, 5, 2.4, 0, 0, 7); x.fill(); } bar(0, 20, 16, 46, -34, '#5E3114', '#A8662F', '#6B3A18'); } else if (i === 2) { bar(0, 7, 6, -40, -L, '#46586A', '#B9C8D6', '#54687B'); x.fillStyle = '#3F566B'; for (let k = 0; k < 4; k++) rr(x, -10, -L + 8 + k * 9, 20, 4, 2); bar(0, 19, 17, 46, -42, '#3A5268', '#7F9FBC', '#43607A'); x.fillStyle = '#F0B83C'; rr(x, 17, -22, 17, 36, 4); x.fillStyle = '#C98E1E'; for (let k = 0; k < 4; k++) x.fillRect(19, -18 + k * 8, 13, 2.5); } else { bar(0, 20, 18, 46, -L + 12, '#33522C', '#83B377', '#3F6236'); x.fillStyle = '#2C4626'; rr(x, -21, -L + 8, 42, 9, 3); rr(x, -21, -14, 42, 7, 3); if (g.cd < .45) { x.fillStyle = '#E2503A'; x.beginPath(); x.moveTo(-11, -L + 9); x.quadraticCurveTo(-8, -L - 12, 0, -L - 17); x.quadraticCurveTo(8, -L - 12, 11, -L + 9); x.fill(); } }
  if (g.flash > 0) { x.translate(0, -L - 4); x.rotate(rnd(7)); const s = [20, 32, 18, 34][i]; x.fillStyle = '#FFB13C'; x.beginPath(); for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, r = k % 2 ? s * .42 : s * rnd(.8, 1.15); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); disc(x, s * .42, '#FFF6D0'); }
  x.restore();
}
function draw(g, dt) {
  const v = g.v; if (!v) return; const x = g.cxt || (g.cxt = $('#pg-cv').getContext('2d')), H = v.H;
  g.rec = Math.max(0, (g.rec || 0) - dt * 7); g.flash = Math.max(0, (g.flash || 0) - dt); g.shake = Math.max(0, (g.shake || 0) - dt); const sh = g.shake * 20, jx = rnd(-.5, .5) * sh, jy = rnd(-.5, .5) * sh;
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(g.bg, 0, 0);
  x.setTransform(v.dpr * v.sc, 0, 0, v.dpr * v.sc, v.dpr * (v.ox + jx), v.dpr * jy);
  g.fx = g.fx.filter((f) => (f.l -= dt) > 0);
  for (const f of g.fx) if (f.hole && !g.L.some((o) => live(o) && Math.hypot(o.x - f.x, o.y - f.y) < o.r)) { x.globalAlpha = Math.min(1, f.l); x.fillStyle = '#0E1F2B'; x.beginPath(); x.arc(f.x, f.y, 3.6, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,225,180,.35)'; x.lineWidth = 1.5; x.stroke(); } x.globalAlpha = 1;
  const wave = (y, c, sp, am) => { x.fillStyle = c; x.beginPath(); x.moveTo(-80, H + 10); for (let q = -80; q <= W + 80; q += 16) x.lineTo(q, y + Math.sin(q * .032 + g.time * sp) * am); x.lineTo(W + 80, H + 10); x.fill(); };
  for (const l of [3, 0, 1]) for (const o of g.L) if (o.lane === l && !o.dead) item(x, g, o);
  wave(H * .855, 'rgba(46,130,180,.8)', 1.5, 4); for (const o of g.L) if (o.lane === 2 && !o.dead) item(x, g, o); wave(H * .925, '#2C86BC', -2, 4.5); wave(H * .955, '#1F6C9C', 2.4, 4);
  for (const o of g.L) if (o.dead) item(x, g, o);
  for (const f of g.fx) { if (f.hole) continue; if (f.ring) { const k = 1 - f.l / f.l0; x.globalAlpha = 1 - k; const s = x.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r * (.4 + k * .7)); s.addColorStop(0, '#FFF6D0'); s.addColorStop(.45, '#FFB13CDD'); s.addColorStop(1, '#E8573C00'); x.fillStyle = s; x.beginPath(); x.arc(f.x, f.y, f.r * (.4 + k * .7), 0, 7); x.fill(); x.globalAlpha = 1; continue; }
    f.vy += f.gr * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; x.globalAlpha = Math.min(1, f.l * 3); x.fillStyle = f.col; x.save(); x.translate(f.x, f.y); x.rotate(f.a); if (f.t) { x.beginPath(); x.moveTo(-f.r, f.r * .5); x.lineTo(f.r, f.r * .7); x.lineTo(0, -f.r); x.fill(); } else x.fillRect(-f.r / 2, -f.r / 2, f.r, f.r); x.restore(); } x.globalAlpha = 1;
  g.tr = g.tr.filter((t) => (t.l -= dt) > 0); x.lineCap = 'round'; for (const t of g.tr) { x.globalAlpha = t.l / .07; x.strokeStyle = '#FFEBB0'; x.lineWidth = 3; x.beginPath(); x.moveTo(t.x0 + (t.x - t.x0) * .35, t.y0 + (t.y - t.y0) * .35); x.lineTo(t.x, t.y); x.stroke(); } x.globalAlpha = 1;
  for (const r of g.rk) { const k = Math.min(1, r.t), px = r.x0 + (r.x - r.x0) * k, py = r.y0 + (r.y - r.y0) * k; x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 9; x.beginPath(); x.moveTo(r.x0 + (r.x - r.x0) * k * .5, r.y0 + (r.y - r.y0) * k * .5); x.lineTo(px, py); x.stroke(); x.fillStyle = '#E2503A'; x.beginPath(); x.arc(px, py, 9 - 4 * k, 0, 7); x.fill(); }
  // tezgâh hep önde
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(g.ct, 0, Math.round(v.fh * v.dpr)); x.setTransform(v.dpr * v.sc, 0, 0, v.dpr * v.sc, v.dpr * (v.ox + jx), v.dpr * jy);
  gun(x, g);
  g.pop = g.pop.filter((p) => (p.l -= dt) > 0); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const p of g.pop) { p.y -= 46 * dt; const s = [21, 28, 44][p.big] * (1 + .5 * Math.max(0, p.l - .7) / .15); x.globalAlpha = Math.min(1, p.l * 3); x.font = `800 ${s}px system-ui, sans-serif`; x.strokeStyle = 'rgba(10,20,30,.75)'; x.lineWidth = s * .17; const y = Math.max(62, p.y); x.strokeText(p.t, p.x, y); x.fillStyle = p.col; x.fillText(p.t, p.x, y); } x.globalAlpha = 1;
  if (g.run && !g.over) { // nişan
    const w = GUNS[g.gun], o = target(g.cx, g.cy, 7), c = o ? (o.k === 'no' ? '#FF4B3A' : '#8CFF9A') : '#FFF', r = (w.blast ? 40 : w.n > 1 ? 34 : 17) + (g.rec || 0) * 7; x.save(); x.translate(g.cx, g.cy); x.lineCap = 'round';
    for (const [lw, col] of [[6.5, 'rgba(0,0,0,.5)'], [3, c]]) { x.lineWidth = lw; x.strokeStyle = col; x.beginPath(); x.arc(0, 0, r, 0, 7); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; x.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6)); x.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9)); } x.stroke(); }
    disc(x, 3.4, 'rgba(0,0,0,.5)'); disc(x, 2.4, c); x.restore();
  }
}
