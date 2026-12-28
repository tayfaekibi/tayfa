// Sapan: tavla tahtası gibi bir masada kafaları lastikle fırlatıp ortadaki dar geçitten karşıya geçirme oyunu. Dik oynanır, sıra
// yoktur: iki taraf aynı anda atar, kendi yarısını ilk boşaltan kazanır. Robotla ya da arkadaşla. Fizik ve robot sapanmotor.js'te.
// Arkadaş maçı Kafa topundaki yapıyla aynıdır: iki telefon doğrudan bağlanır, daveti gönderenin telefonu hakemdir; misafir aynı motoru
// önden çalıştırıp gecikmeyi gizler. Misafir tahtayı ters görür: herkes kendini altta görür.
import { S, sb, esc, avatar, toast, rpc, me, nameOf, activeMembers, faceUrl, faceHidden, openSheet, closeSheet, sheetHead, isOnline, errText } from './app.js';
import * as Hizli from './hizli.js';
import * as Ses from './ses.js';
import * as M from './sapanmotor.js';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const COL = ['#F08A5D', '#4BA3E3'], NONE = [-1, 0, 0];
let G = null, inv = null, ask = null;
export const isOpen = () => !!G;
export const debug = () => G; // deneme için
const first = (u) => (u ? String(nameOf(u) || '').split(' ')[0] || 'Oyuncu' : 'Robot');

// ------------------------------------------------------------------ menü
let tab = 'bot';
export function menu(t) {
  if (t) tab = t;
  openSheet(`<div id="sp-menu"></div>`, drawMenu);
  if (tab === 'dost') freshOnline();
}
const freshOnline = () => rpc('who_online').then((on) => { if (on) { S.online = on; if (document.getElementById('sp-menu')) drawMenu(); } }).catch(() => {});
function drawMenu() {
  const el = document.getElementById('sp-menu'); if (!el) return;
  const others = activeMembers().filter((m) => m.user_id !== me());
  const cell = (m, o) => `<button class="kt-p ${o.off ? 'off' : ''}" data-u="${m.user_id}" ${o.off ? 'disabled' : ''}>${avatar(m.display_name, m.user_id, o.on ? 'online' : '')}<span>${esc(m.display_name.split(' ')[0])}</span></button>`;
  let body;
  if (tab === 'bot') {
    body = `<p class="kt-d">Karşına kim çıksın? Robot oynatır, o kişiye haber gitmez. Kazandıkça zorlaşır.</p>
      <div class="kt-g"><button class="kt-p" data-u="?"><span class="av kt-q">🎲</span><span>Rastgele</span></button>${others.map((m) => cell(m, {})).join('')}</div>`;
  } else {
    const l = others.slice().sort((a, b) => isOnline(b.user_id) - isOnline(a.user_id));
    body = `<p class="kt-d">Çevrimiçi birini seç, davet gitsin. Sıra yok, ikiniz aynı anda atarsınız.</p>
      <div class="kt-g">${l.map((m) => cell(m, { on: isOnline(m.user_id), off: !isOnline(m.user_id) })).join('')}</div>${l.some((m) => isOnline(m.user_id)) ? '' : '<p class="kt-d b">Şu an çevrimiçi kimse yok.</p>'}`;
  }
  el.innerHTML = `${sheetHead('Sapan')}<div class="kt-tabs"><button class="${tab === 'bot' ? 'on' : ''}" data-t="bot">🤖 Robotla</button><button class="${tab === 'dost' ? 'on' : ''}" data-t="dost">👥 Arkadaşla</button></div>${body}`;
  el.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; drawMenu(); if (tab === 'dost') freshOnline(); });
  el.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => (tab === 'bot' ? startBot(b.dataset.u) : invite(b.dataset.u)));
}

// ------------------------------------------------------------------ davet (gönderen)
async function invite(uid) {
  if (inv) return;
  const my = inv = { id: null, uid, end: Date.now() + 30000, t: 0 };
  openSheet(`<div class="kt-w" id="sp-wait"><div class="kt-wf">${avatar(nameOf(uid), uid)}</div><h2>${esc(first(uid))} bekleniyor…</h2><p class="kt-d">Davet gitti. <b id="kt-left">30</b> saniye içinde kabul ederse maç başlar.</p><button class="btn block" id="kt-no">Vazgeç</button></div>`);
  document.getElementById('kt-no').onclick = () => { stopInvite(true); closeSheet(); };
  try { my.id = await rpc('sapan_invite', { p_to: uid }); } catch (e) { if (inv === my) { stopInvite(false); closeSheet(); toast(errText(e)); } return; }
  if (inv !== my) { rpc('sapan_cancel', { p_id: my.id }).catch(() => {}); return; }
  let n = 0;
  my.t = setInterval(async () => {
    if (inv !== my) return;
    if (!document.getElementById('sp-wait')) { stopInvite(true); return; } // pencere kapatıldı
    const left = Math.max(0, Math.ceil((my.end - Date.now()) / 1000)); const e = document.getElementById('kt-left'); if (e) e.textContent = left;
    if (Date.now() > my.end + 2500) { answered('x'); return; }
    if (++n % 4 === 0) { const d = await rpc('sapan_get', { p_id: my.id }).catch(() => null); if (inv === my && d && d.status !== 'wait') answered(d.status); }
  }, 500);
}
function stopInvite(cancel) { const i = inv; inv = null; if (!i) return; clearInterval(i.t); if (cancel && i.id) rpc('sapan_cancel', { p_id: i.id }).catch(() => {}); }
function answered(st) {
  const i = inv; if (!i) return;
  stopInvite(st === 'x');
  if (st === 'on') { closeSheet(); openMatch({ net: true, host: true, id: i.id, uid: i.uid }); return; }
  const el = document.getElementById('sp-wait'); if (!el) return;
  const ad = esc(first(i.uid));
  el.innerHTML = `<div class="kt-wf">${avatar(nameOf(i.uid), i.uid)}</div><h2>${st === 'no' ? `${ad} şimdi oynayamıyor` : st === 'busy' ? `${ad} şu an başka bir oyunda` : `${ad} cevap vermedi`}</h2>
    <p class="kt-d">İstersen onun yerine robotla oyna.</p><button class="btn primary block" id="kt-b">Robotla oyna</button><button class="btn block" id="kt-c">Kapat</button>`;
  el.querySelector('#kt-b').onclick = () => startBot(i.uid); el.querySelector('#kt-c').onclick = closeSheet;
}

// ------------------------------------------------------------------ davet (alan)
// Canlı kanaldan gelen davet kaydı: bana gelen yeni davet ya da gönderdiğim davetin cevabı
export function onDuel(d) {
  if (!d || !d.id) return;
  if (inv && d.id === inv.id && d.a === me() && d.status !== 'wait') { answered(d.status); return; }
  if (d.b !== me()) return;
  if (d.status === 'wait') { if (Date.now() - new Date(d.created_at).getTime() < 60000) openInvite(d.id); }
  else if (ask && ask.id === d.id && d.status === 'x') closeAsk('Davet geri alındı');
}
const seen = new Set();
export async function openInvite(id) {
  if (ask?.id === id || seen.has(id)) return;
  seen.add(id);
  const d = await rpc('sapan_get', { p_id: id }).catch(() => null);
  if (!d || d.b !== me()) { seen.delete(id); return; }
  if (d.status !== 'wait' || d.left <= 0) { toast('Sapan davetinin süresi dolmuş'); return; }
  if (Hizli.isPlaying()) { rpc('sapan_answer', { p_id: id, p_status: 'busy' }).catch(() => {}); return; }
  closeAsk();
  const el = document.createElement('div'); el.className = 'kt-ask'; el.setAttribute('role', 'dialog');
  const ad = String(d.a_name || nameOf(d.a) || '').split(' ')[0];
  el.innerHTML = `<div class="kt-ar">${avatar(d.a_name || nameOf(d.a), d.a)}<span class="grow"><b>${esc(ad)}</b><span>seni sapana çağırıyor 🏹</span></span></div>
    <div class="kt-ab"><button class="s" data-k="no">Şimdi değil</button><button class="p" data-k="on">Kabul et</button></div><i class="kt-bar" style="animation-duration:${d.left}s"></i>`;
  document.body.appendChild(el);
  ask = { id, el, t: setTimeout(() => closeAsk(), d.left * 1000) };
  Ses.turn(); navigator.vibrate?.([40, 60, 40]);
  el.querySelectorAll('[data-k]').forEach((b) => b.onclick = async () => {
    el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    const st = await rpc('sapan_answer', { p_id: id, p_status: b.dataset.k }).catch(() => null);
    closeAsk();
    if (b.dataset.k !== 'on') return;
    if (st === 'on') { closeSheet(); openMatch({ net: true, host: false, id, uid: d.a, name: ad }); } else toast('Davetin süresi dolmuş');
  });
}
function closeAsk(msg) { if (!ask) return; clearTimeout(ask.t); ask.el.remove(); ask = null; if (msg) toast(msg); }

// ------------------------------------------------------------------ maç
let botRandom = false;
function startBot(u) {
  botRandom = u === '?';
  if (botRandom) { const l = activeMembers().filter((m) => m.user_id !== me()); u = l.length ? l[Math.floor(Math.random() * l.length)].user_id : ''; }
  closeSheet(); openMatch({ net: false, uid: u });
}
// Tahtadaki 5 kafa: iki oyuncu + gruptan rastgele 3 kişi (grup küçükse aynı kafalar tekrar eder)
function pickSet(uid) {
  const o = activeMembers().map((m) => m.user_id).filter((u) => u !== me() && u !== uid); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  const l = [me(), uid || '', ...o].slice(0, 5), n = l.length; while (l.length < 5) l.push(l[l.length % n]);
  return [l[2], l[0], l[3], l[1], l[4]];
}
function openMatch(o) {
  end();
  const el = document.createElement('div'); el.className = 'em sp'; el.id = 'sp'; const mine = o.net && !o.host ? 1 : 0;
  G = { ...o, el, mine, st: M.fresh(), in: NONE, raf: 0, last: 0, acc: 0, time: 0, fx: [], streak: 0, lv: 0, wins: [0, 0], ui: {}, run: false, over: false, paused: false, bm: {}, off: null, tw: [{ a: 0, t: 0 }, { a: 0, t: 0 }], sh: 0, finger: null, spr: new Map() };
  const uids = mine ? [o.uid, me()] : [me(), o.uid]; G.uids = uids; G.names = uids.map((u, i) => (i === mine ? 'Sen' : (o.name || first(u)))); G.set = pickSet(o.uid);
  const bar = (i, c) => `<div class="sp-b ${c}"><span class="kt-s s${i}">${avatar(uids[i] ? nameOf(uids[i]) : 'Robot', uids[i] || '')}<b>${esc(G.names[i])}${!o.net && i !== mine ? ' 🤖' : ''}</b></span><span class="sp-n" id="sp-n${i}">${'<i></i>'.repeat(5)}</span>${c === 'u' ? `<span class="sp-r">${Ses.btnHtml('kt-ib')}<button class="kt-ib" id="kt-x" aria-label="Oyunu kapat">✕</button></span>` : `<span class="sp-r sp-se" id="sp-se"></span>`}</div>`;
  el.innerHTML = `<canvas id="sp-cv"></canvas>${bar(1 - mine, 'u')}${bar(mine, 'd')}<div class="kt-msg" id="kt-msg"></div><div class="kt-ov" id="kt-ov"></div>`;
  document.body.appendChild(el); document.body.classList.add('kt-on'); heads(G);
  el.querySelector('#kt-x').onclick = askClose; bind(el);
  G.onR = () => { layout(); setTimeout(layout, 350); }; window.addEventListener('resize', G.onR);
  G.onV = () => { if (document.hidden) { drop(); if (G && !G.net) pause(); } else if (G) { G.last = 0; keepAwake(); } }; document.addEventListener('visibilitychange', G.onV);
  layout(); keepAwake(); beat(); G.beat = setInterval(beat, 20000); loop(0);
  if (o.net) { msg(`${esc(G.names[1 - mine])} ile bağlanılıyor…`); connect(); } else botKick();
}
const beat = () => { if (G && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); };
const keepAwake = () => { try { navigator.wakeLock?.request('screen').then((w) => { if (G) G.wake = w; else w.release(); }, () => {}); } catch (_) { /* */ } };
async function botKick() {
  const g = G; const n = await Promise.race([rpc('sapan_start').catch(() => null), new Promise((r) => setTimeout(() => r(null), 2500))]);
  if (G !== g) return; g.streak = g.lv = n ?? g.streak ?? 0; g.st = M.fresh(); g.bm = {}; g.ui = {}; g.run = true; g.over = false; g.acc = 0; g.last = 0;
  const e = g.el.querySelector('#sp-se'); if (e) e.textContent = g.streak ? `Seri ${g.streak}` : '';
}
export function close() { end(); }
function end() {
  const g = G; if (!g) return; G = null; cancelAnimationFrame(g.raf); clearInterval(g.beat);
  window.removeEventListener('resize', g.onR); document.removeEventListener('visibilitychange', g.onV);
  if (g.n) netClose(g); try { g.wake?.release(); } catch (_) { /* */ }
  if (!g.net && g.run && !g.over) rpc('sapan_result', { p_win: false }).catch(() => {}); // yarıda bırakılan robot maçı: seri biter
  g.el.remove(); document.body.classList.remove('kt-on'); rpc('set_presence_place', { p_place: null }).catch(() => {});
}

// ---- pencereler
const ov = (html) => { const o = G?.el.querySelector('#kt-ov'); if (!o) return null; o.innerHTML = html ? `<div class="kt-box">${html}</div>` : ''; o.classList.toggle('on', !!html); if (html && G) drop(); return o; };
const on = (o, id, fn) => { const b = o?.querySelector(id); if (b) b.onclick = fn; };
function msg(html, ms) { const m = G?.el.querySelector('#kt-msg'); if (!m || m._h === html) return; m._h = html; m.innerHTML = html ? `<span>${html}</span>` : ''; clearTimeout(m._t); if (ms) m._t = setTimeout(() => { if (m._h === html) { m._h = ''; m.innerHTML = ''; } }, ms); }
function askClose() {
  if (!G) return;
  if (G.over || (!G.net && !G.run)) { close(); return; }
  if (!G.net) { pause(); return; }
  const o = ov(`<h3>Maçtan çıkılsın mı?</h3><p>Maç biter, kimseye yenilgi yazılmaz.</p><div><button class="p" id="a">Devam et</button><button class="s" id="b">Çık</button></div>`);
  on(o, '#a', () => ov('')); on(o, '#b', close);
}
function pause() {
  if (!G || G.paused || G.over || !G.run) return; G.paused = true;
  const o = ov(`<h3>Duraklatıldı</h3>${G.streak ? `<p>Şimdi çıkarsan ${G.streak} maçlık serin biter.</p>` : ''}<div><button class="p" id="a">Devam et</button><button class="s" id="b">Çık</button></div>`);
  on(o, '#a', () => { ov(''); if (G) { G.paused = false; G.last = 0; } }); on(o, '#b', close);
}
function finish() {
  const g = G, s = g.st; if (g.over) return; g.over = true; drop();
  const won = s.w === g.mine, ad = esc(g.names[1 - g.mine]), old = g.streak, sn = Math.round(s.t); g.wins[s.w]++;
  if (won) { Ses.win(); for (let q = 0; q < 90; q++) g.fx.push({ x: M.W / 2, y: M.M, vx: (Math.random() - .5) * 900, vy: (Math.random() - .5) * 1100, l: .8 + Math.random() * .8, col: ['#FFD27A', '#FFF', COL[0], COL[1]][q % 4], r: 5 + Math.random() * 6 }); } else Ses.ktWhistle(1);
  navigator.vibrate?.(won ? [30, 50, 30] : 40);
  const line = won ? `Bütün kafaları ${sn} saniyede geçirdin` : `${ad} ${sn} saniyede bitirdi`;
  setTimeout(() => {
    if (G !== g || !g.over) return;
    if (g.net) {
      const o = ov(`<h3>${won ? 'Kazandın! 🎉' : 'Kaybettin'}</h3><p>${line}</p><p>Aranızda: Sen ${g.wins[g.mine]} – ${g.wins[1 - g.mine]} ${ad}</p><p class="nt" id="kt-rn">${g.reHe ? `${ad} rövanş istiyor` : ''}</p><div><button class="p" id="a">Rövanş</button><button class="s" id="b">Kapat</button></div>`);
      on(o, '#a', () => { if (g.lost) return; g.reMe = true; rel(g, { k: 're' }); const b = o.querySelector('#a'); b.disabled = true; b.textContent = `${g.names[1 - g.mine]} bekleniyor…`; rematch(g); }); on(o, '#b', close); if (g.lost) lostUi(g); return;
    }
    const o = ov(`<h3>${won ? 'Kazandın! 🎉' : 'Kaybettin'}</h3><p>${line}</p><p>${won ? `Üst üste <b>${old + 1}</b> galibiyet` : old ? `Serin ${old} maçta bitti` : 'Serin yok, bir daha dene'}</p><p class="nr" id="kt-nr"></p><div><button class="p" id="a">${won ? 'Sıradaki maç' : 'Tekrar'}</button><button class="s" id="b">Kapat</button></div>`);
    on(o, '#a', async () => { if (g.busy) return; g.busy = true; await Promise.race([g.saved, new Promise((r) => setTimeout(r, 2500))]); g.busy = false; if (G !== g) return; if (botRandom) { startBot('?'); return; } ov(''); g.run = false; botKick(); }); on(o, '#b', close);
  }, 1100);
  if (!g.net) {
    const rec0 = Hizli.recordOf('sapan');
    g.saved = rpc('sapan_result', { p_win: won }).then((r) => { if (!r) return; Hizli.setRecords(r.rec); if (G !== g) return; const put = () => { const n = g.el.querySelector('#kt-nr'); if (n && won && r.streak > rec0) n.textContent = 'Bu haftanın rekoru! 🏆'; }; put(); setTimeout(put, 1200); g.streak = r.streak; }).catch(() => { g.streak = won ? g.streak + 1 : 0; });
  }
}

// ------------------------------------------------------------------ parmak
function local(cx, cy) { const h = document.documentElement.classList, b = document.body; return h.contains('rot-l') ? [b.offsetWidth - cy, cx] : h.contains('rot-r') ? [cy, b.offsetHeight - cx] : [cx, cy]; }
function world(cx, cy) { const g = G, v = g.v, [a, b] = local(cx, cy), x = (a - v.ox) / v.sc, y = (b - v.oy) / v.sc; return g.mine ? [M.W - x, M.H - y] : [x, y]; }
const drop = () => { if (G) { G.in = NONE; G.finger = null; } };
function grab(x, y, far) { // parmağa en yakın kendi kafam
  const g = G; let b = -1, bd = far; g.st.b.forEach((q, i) => { if (M.side(q) !== g.mine || q.f || Math.abs(q.y - M.M) < M.T / 2 + 6) return; const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = i; } });
  if (b < 0) return; const q = g.st.b[b]; g.dx = q.x - x; g.dy = q.y - y; g.in = [b, q.x, q.y]; Ses.spTut();
}
function pdown(id, cx, cy) { const g = G; if (!g || g.finger != null || g.paused || g.over || !g.v) return; g.finger = id; const [x, y] = world(cx, cy); if (g.st.ph === 1) grab(x, y, M.R * 1.75); }
function pmove(id, cx, cy) { const g = G; if (!g || id !== g.finger) return; const [x, y] = world(cx, cy); if (g.in[0] < 0) { if (g.st.ph === 1) grab(x, y, M.R * .95); return; } g.in = [g.in[0], x + g.dx, y + g.dy]; }
function bind(el) {
  const isB = (e) => e.target.closest?.('button'), T = (e) => { if (isB(e)) return; if (e.cancelable) e.preventDefault(); const f = e.type === 'touchstart' ? pdown : e.type === 'touchmove' ? pmove : (i) => { if (G && i === G.finger) drop(); }; for (const t of e.changedTouches) f(t.identifier, t.clientX, t.clientY); if (e.type !== 'touchstart' && !e.touches.length) drop(); };
  for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(n, T, { passive: false });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !isB(e)) pdown('m', e.clientX, e.clientY); }); el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') pmove('m', e.clientX, e.clientY); });
  for (const n of ['pointerup', 'pointerleave']) el.addEventListener(n, (e) => { if (e.pointerType === 'mouse' && G?.finger === 'm') drop(); });
}

// ------------------------------------------------------------------ döngü
const wait = () => !!(G.n && (!G.n.open || G.n.quiet || (!G.host && G.n.tick - G.n.akd > 45)));
function sfx(e, v, p) {
  const g = G; if (!g) return; const n = performance.now(), l = g.sf || (g.sf = {});
  if (e === 'go') { g.tw[p] = { a: 26 * v + 6, t: 0 }; Ses.spFirlat(v); if (p === g.mine) navigator.vibrate?.(12); return; }
  if (e === 'hook') { if (p === g.mine) Ses.spGer(); return; }
  if (e === 'pass') { Ses.spGec(v, p === g.mine); return; }
  if (n - (l[e] || 0) < 45) return; l[e] = n; const k = Math.min(1, v / 1100); if (e === 'hit') Ses.spTak(k); else if (e === 'wall') Ses.spDuvar(k); else if (e === 'band') Ses.spLastik(k);
}
function loop(now) {
  const g = G; if (!g) return; g.raf = requestAnimationFrame(loop); let dt = g.last ? (now - g.last) / 1000 : 0; g.last = now; dt = Math.min(.1, Math.max(0, dt));
  if (g.n && !g.host && g.run) guestSync(g);
  if (g.run && !g.paused && !wait()) { g.acc += dt; let k = 0; while (g.acc >= M.TICK && k++ < 7) { g.acc -= M.TICK; tick(g); } if (k >= 7) g.acc = 0; watch(g); }
  g.time += dt; draw(g, dt);
}
function tick(g) { if (!g.n) M.step(g.st, g.in, M.bot(g.st, 1, g.lv, g.bm), sfx); else if (g.host) hostTick(g); else guestTick(g); }
function watch(g) {
  const s = g.st, u = g.ui;
  if (u.ph !== s.ph) { if (s.ph === 1) { let ilk = false; try { ilk = !localStorage.getItem('tayfa-sapan-ilk'); localStorage.setItem('tayfa-sapan-ilk', '1'); } catch (_) { /* */ } if (u.ph === 0) Ses.ktWhistle(); msg(ilk ? 'Lastiğe çek, bırak' : 'AT!', ilk ? 3200 : 700); } if (s.ph === 3) { msg(''); finish(); } u.ph = s.ph; }
  if (s.ph === 0) { const c = Math.ceil(s.pt); if (c !== u.c) { u.c = c; if (s.pt > .01) msg(`<b class="n">${c}</b>`); } }
  if (s.ph === 1 && s.t > 60 && !u.w) { u.w = 1; if (s.t < 63) msg('Geçit genişliyor!', 1500); }
  for (const i of [0, 1]) { const n = M.count(s, i); if (u['n' + i] !== n) { u['n' + i] = n; const e = g.el.querySelector('#sp-n' + i); if (e) { e.innerHTML = '<i></i>'.repeat(n); e.classList.toggle('az', n <= 2); } } }
  if (g.in[0] >= 0 && (s.ph !== 1 || M.side(s.b[g.in[0]]) !== g.mine)) g.in = NONE;
}

// ------------------------------------------------------------------ arkadaşla: bağlantı
const HIST = 40;
function connect() {
  const g = G, n = g.n = { open: false, quiet: false, rx: 0, t0: Date.now(), tick: 0, hist: [], q: new Map(), nx: 0, mx: -1, gin: 0, ack: -1, akd: 0, snap: null, lt: -1, pend: [] };
  n.ch = sb.channel('sapan-' + g.id, { config: { broadcast: { self: false } } });
  const sig = (type, data) => n.ch.send({ type: 'broadcast', event: 's', payload: { from: me(), type, data } }).catch?.(() => {});
  n.sig = sig;
  n.ch.on('broadcast', { event: 's' }, ({ payload: p }) => { if (G === g && p && p.from === g.uid) onSig(g, p); });
  n.ch.subscribe((st) => { if (st === 'SUBSCRIBED' && G === g) { n.sub = true; sig('hi'); } });
  // Karşı taraf kanala sonradan girebilir: bağlanana kadar seslenmeyi sürdür
  n.iv = setInterval(() => {
    if (G !== g) return;
    const now = Date.now();
    if (!n.open) {
      if (n.sub && ++n.hi % 4 === 0) sig('hi');
      if (now - n.t0 > 16000 && !g.lost) { sig('bye'); lost(g, 'Bağlantı kurulamadı', 'Mobil internette bazen iki telefon birbirini bulamıyor. Wi-Fi ile deneyebilirsiniz.'); }
      return;
    }
    const q = now - n.rx > 1200; // karşı taraf sustu
    if (q !== n.quiet) { n.quiet = q; if (q) { n.qAt = now; msg('Bağlantı bekleniyor…'); } else { msg(''); g.last = 0; g.acc = 0; } }
    if (q && now - n.rx > 9000 && !g.lost) { sig('bye'); lost(g, 'Bağlantı koptu', 'Maç bitti, kimseye yenilgi yazılmadı.'); }
    if (document.visibilityState === 'visible') netSend(g); // döngü dursa bile "buradayım" de
  }, 250);
  n.hi = 0;
}
function peer(g) {
  const n = g.n; try { n.pc?.close(); } catch (_) { /* */ }
  const pc = n.pc = new RTCPeerConnection({ iceServers: ICE }); n.pend = []; n.ans = false; n.offAt = Date.now();
  pc.onicecandidate = (e) => { if (e.candidate && n.pc === pc) n.sig('ice', e.candidate.toJSON()); };
  pc.ondatachannel = (e) => chan(g, pc, e.channel);
  pc.oniceconnectionstatechange = async () => {
    if (n.pc !== pc || G !== g) return;
    if (pc.iceConnectionState === 'failed' && g.host && n.rs !== pc) { n.rs = pc; try { const o = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(o); n.sig('offer', { type: 'offer', sdp: pc.localDescription.sdp, re: true }); } catch (_) { /* */ } }
  };
  return pc;
}
function chan(g, pc, c) {
  const n = g.n; c.binaryType = 'arraybuffer';
  if (c.label === 'r') { n.rel = c; c.onmessage = (e) => { if (G === g && n.pc === pc) onRel(g, e.data); }; } else { n.fast = c; c.onmessage = (e) => { if (G === g && n.pc === pc && e.data instanceof ArrayBuffer) onFast(g, e.data); }; }
  c.onopen = () => {
    if (G !== g || n.pc !== pc || n.open || n.rel?.readyState !== 'open' || n.fast?.readyState !== 'open') return;
    n.open = true; n.rx = Date.now(); msg(''); g.run = true; g.last = 0; g.acc = 0; if (g.host) { g.st = M.fresh(); rel(g, { k: 'kafa', l: g.set }); }
  };
}
async function onSig(g, p) {
  const n = g.n;
  try {
    if (p.type === 'bye') { if (!g.lost) lost(g, g.over ? '' : `${g.names[1 - g.mine]} maçtan çıktı`, g.over ? '' : 'Maç bitti, kimseye yenilgi yazılmadı.'); return; }
    if (g.lost) return;
    if (p.type === 'hi') {
      if (!g.host) { if (!n.pc) n.sig('hi2'); return; }
      p.type = 'hi2';
    }
    if (p.type === 'hi2' && g.host && !n.open && (!n.pc || (!n.ans && Date.now() - n.offAt > 3000))) {
      const pc = peer(g);
      chan(g, pc, pc.createDataChannel('r')); chan(g, pc, pc.createDataChannel('f', { ordered: false, maxRetransmits: 0 }));
      const o = await pc.createOffer(); await pc.setLocalDescription(o); n.sig('offer', { type: 'offer', sdp: pc.localDescription.sdp });
    } else if (p.type === 'offer' && !g.host) {
      const early = n.pc ? [] : n.pend, pc = p.data.re && n.pc ? n.pc : peer(g);
      n.pend = early; await pc.setRemoteDescription({ type: 'offer', sdp: p.data.sdp }); n.ans = true;
      const a = await pc.createAnswer(); await pc.setLocalDescription(a); n.sig('answer', { type: 'answer', sdp: pc.localDescription.sdp }); flush(n);
    } else if (p.type === 'answer' && g.host && n.pc?.signalingState === 'have-local-offer') { await n.pc.setRemoteDescription(p.data); n.ans = true; flush(n); } else if (p.type === 'ice') { n.pend.push(p.data); if (n.ans) flush(n); }
  } catch (e) { console.warn('sapan', e); }
}
const flush = (n) => { const l = n.pend; n.pend = []; l.forEach((c) => n.pc.addIceCandidate(c).catch(() => {})); };
function netClose(g) { const n = g.n; clearInterval(n.iv); rel(g, { k: 'bye' }); if (!g.lost) try { n.sig('bye'); } catch (_) { /* */ } setTimeout(() => { try { n.pc?.close(); } catch (_) { /* */ } try { sb.removeChannel(n.ch); } catch (_) { /* */ } }, 300); }
function lost(g, title, txt) {
  g.lost = true; clearInterval(g.n.iv); msg('');
  if (g.over) { lostUi(g); return; }
  g.over = true; g.run = false;
  const o = ov(`<h3>${esc(title)}</h3><p>${esc(txt)}</p><div><button class="p" id="a">Robotla oyna</button><button class="s" id="b">Kapat</button></div>`), u = g.uid;
  on(o, '#a', () => startBot(u)); on(o, '#b', close);
}
function lostUi(g) { const t = g.el.querySelector('#kt-rn'), b = g.el.querySelector('#kt-ov #a'); if (t) t.textContent = `${g.names[1 - g.mine]} ayrıldı`; if (b) { b.disabled = true; b.textContent = 'Rövanş'; } }
const rel = (g, o) => { try { if (g.n.rel?.readyState === 'open') g.n.rel.send(JSON.stringify(o)); } catch (_) { /* */ } };
function onRel(g, d) {
  let o; try { o = JSON.parse(d); } catch (_) { return; }
  g.n.rx = Date.now();
  if (o.k === 'bye') { if (!g.lost) lost(g, `${g.names[1 - g.mine]} maçtan çıktı`, 'Maç bitti, kimseye yenilgi yazılmadı.'); }
  if (o.k === 'kafa' && !g.host && Array.isArray(o.l)) { g.set = o.l.slice(0, 5).map((u) => (typeof u === 'string' ? u : '')); heads(g); }
  if (o.k === 're') { g.reHe = true; const t = g.el.querySelector('#kt-rn'); if (t && !g.reMe) t.textContent = `${g.names[1 - g.mine]} rövanş istiyor`; rematch(g); }
}
function rematch(g) {
  if (!g.reMe || !g.reHe || g.lost) return;
  g.reMe = g.reHe = false;
  if (g.host) { g.no = (g.no || 0) + 1; g.st = M.fresh(); g.over = false; g.ui = {}; ov(''); } else g.waitNew = true; // misafir yeni maçı hakemden gelen durumla açar
}

// ---- hızlı kanal. Misafir → hakem: [adım, son 12 parmak (no, x, y)]; hakem → misafir: [adım, işlenen misafir adımı, maç no, hakemin parmağı, durum]
const GL = 1 + 36, HL = 6 + M.N;
function netSend(g) {
  const n = g.n, c = n.fast; if (!n.open || c?.readyState !== 'open' || c.bufferedAmount > 6000) return;
  try {
    if (g.host) { const a = new Float32Array(HL); a[0] = n.tick; a[1] = n.ack; a[2] = g.no || 0; a.set(g.in, 3); M.pack(g.st, a, 6); c.send(a.buffer); } else { const a = new Float32Array(GL); a[0] = n.tick; for (let i = 0; i < 12; i++) a.set(n.hist[(n.tick - i + HIST * 9) % HIST] || NONE, 1 + i * 3); c.send(a.buffer); }
  } catch (_) { /* */ }
}
function onFast(g, buf) {
  const n = g.n; n.rx = Date.now(); if (buf.byteLength !== (g.host ? GL : HL) * 4) return; const a = new Float32Array(buf); if (a.some((x) => !Number.isFinite(x))) return;
  if (g.host) { for (let i = 0; i < 12; i++) { const t = a[0] - i; if (t >= n.nx && t > 0) n.q.set(t, [a[1 + i * 3], a[2 + i * 3], a[3 + i * 3]]); } if (a[0] > n.mx) n.mx = a[0]; } else { if (a[0] < n.lt) return; n.lt = a[0]; n.snap = a; }
}
function hostTick(g) {
  const n = g.n, take = () => { while (n.nx <= n.mx && !n.q.has(n.nx)) n.nx++; if (n.nx > n.mx) return null; const v = n.q.get(n.nx); n.q.delete(n.nx); n.ack = n.nx++; return v; };
  if (n.mx - n.nx > 30) { for (const k of n.q.keys()) if (k < n.mx - 4) n.q.delete(k); n.nx = n.mx - 4; }
  const v = take(); if (v) { n.gin = v; if (n.mx - n.nx > 4) { const w = take(); if (w) { M.hands(g.st, 1, v, sfx); n.gin = w; } } }
  M.step(g.st, g.in, n.gin || NONE, sfx); n.tick++; if (n.tick % 2 === 0) netSend(g);
}
function guestTick(g) { const n = g.n; n.tick++; n.hist[n.tick % HIST] = g.in; M.step(g.st, n.hin || NONE, g.in, sfx); if (g.st.ph === 3 && !n.endOk) { g.st.ph = 1; g.st.w = -1; } if (n.tick % 2 === 0) netSend(g); }
// Hakemden gelen gerçek durum + henüz işlenmemiş kendi parmak hareketlerim = şimdiki tahmin; fark ekranda yumuşakça kapanır
function guestSync(g) {
  const n = g.n, a = n.snap; if (!a) return; n.snap = null; n.akd = Math.max(a[1], 0);
  if (g.no !== a[2]) { if (g.no != null) { g.over = false; g.ui = {}; ov(''); g.reMe = g.reHe = false; } g.no = a[2]; g.off = null; }
  const o = g.st, s = M.unpack(a, 6); n.hin = [a[3], a[4], a[5]]; n.endOk = s.ph === 3; // bitişe yalnız hakem karar verir
  if (s.ph !== 3) for (let t = Math.max(a[1] + 1, n.tick - 30, 1); t <= n.tick; t++) { M.step(s, n.hin, n.hist[t % HIST] || NONE, null); if (s.ph === 3) { s.ph = 1; s.w = -1; } }
  const f = g.off || (g.off = s.b.map(() => [0, 0])); s.b.forEach((q, i) => { f[i][0] += o.b[i].x - q.x; f[i][1] += o.b[i].y - q.y; if (Math.hypot(f[i][0], f[i][1]) > 260) f[i][0] = f[i][1] = 0; });
  g.lag = n.tick - a[1]; g.st = s;
}

// ------------------------------------------------------------------ çizim
function layout() {
  const g = G; if (!g) return; const el = g.el, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; const cs = getComputedStyle(el), st = parseFloat(cs.paddingTop) || 0, sb0 = parseFloat(cs.paddingBottom) || 0, dpr = Math.min(2, window.devicePixelRatio || 1), cv = el.querySelector('#sp-cv');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const F = 11, top = st + 50, bot = h - sb0 - 46, sc = Math.min((w - 2 * F - 6) / M.W, (bot - top - 2 * F - 6) / M.H), bw = M.W * sc, bh = M.H * sc, oy = top + (bot - top - bh) / 2;
  g.v = { w, h, dpr, sc, F, ox: (w - bw) / 2, oy }; g.bg = board(g.v, bw, bh);
  el.querySelector('.sp-b.u').style.top = `${Math.max(st + 4, oy - F - 48)}px`; el.querySelector('.sp-b.d').style.top = `${Math.min(h - sb0 - 44, oy + bh + F + 4)}px`; el.querySelector('#kt-msg').style.top = `${oy + bh * .5 - 34}px`;
}
function board(v, bw, bh) {
  const F = v.F, c = document.createElement('canvas'); c.width = Math.round((bw + 2 * F) * v.dpr); c.height = Math.round((bh + 2 * F) * v.dpr); const x = c.getContext('2d'); x.scale(v.dpr, v.dpr);
  const W = bw + 2 * F, H = bh + 2 * F, g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#7A4524'); g.addColorStop(.5, '#5C3118'); g.addColorStop(1, '#6E3D1F'); x.fillStyle = g; x.beginPath(); x.roundRect(0, 0, W, H, 16); x.fill(); x.strokeStyle = 'rgba(255,220,170,.35)'; x.lineWidth = 1.2; x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, 14); x.stroke();
  x.save(); x.translate(F, F); x.beginPath(); x.roundRect(0, 0, bw, bh, 7); x.clip(); x.fillStyle = '#E2BE8A'; x.fillRect(0, 0, bw, bh);
  for (let i = 0; i < 46; i++) { const q = (i * 97) % 100 / 100, y0 = q * bw; x.strokeStyle = `rgba(120,70,30,${.05 + (i % 5) * .018})`; x.lineWidth = .7 + (i % 3) * .6; x.beginPath(); x.moveTo(y0, 0); x.bezierCurveTo(y0 + 12 * Math.sin(i), bh * .33, y0 - 12 * Math.cos(i * 2), bh * .66, y0 + 7 * Math.sin(i * 3), bh); x.stroke(); }
  // tavla üçgenleri: kısa kenarlardan içeri, silik
  const n = 8, tw = bw / n; for (let i = 0; i < n; i++) for (const s of [0, 1]) { x.fillStyle = i % 2 ^ s ? 'rgba(110,58,26,.5)' : 'rgba(246,228,194,.55)'; x.beginPath(); const y = s ? bh : 0, d = s ? -1 : 1; x.moveTo(i * tw + 1, y); x.lineTo((i + 1) * tw - 1, y); x.lineTo((i + .5) * tw, y + d * bh * .3); x.fill(); }
  x.shadowColor = 'rgba(50,24,8,.8)'; x.shadowBlur = 16; x.strokeStyle = 'rgba(50,24,8,.9)'; x.lineWidth = 6; x.beginPath(); x.roundRect(-3, -3, bw + 6, bh + 6, 9); x.stroke(); x.restore(); return c;
}
const SK = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function heads(g) { g.hd = Array.from({ length: 10 }, (_, i) => sprite(g, g.set[i < 5 ? i : 9 - i], i < 5 ? 0 : 1)); } // iki tarafta aynı 5 kişi, karşılıklı durur
function sprite(g, uid, k) {
  const key = uid + k; if (g.spr.has(key)) return g.spr.get(key); const px = 200, c = document.createElement('canvas'); c.width = c.height = px; g.spr.set(key, c); const x = c.getContext('2d'); let h = 0; for (const ch of String(uid || 'robot')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rim = () => { x.strokeStyle = COL[k]; x.lineWidth = 15; x.beginPath(); x.arc(100, 100, 91, 0, 7); x.stroke(); x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 3; x.beginPath(); x.arc(100, 100, 98, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 4; x.beginPath(); x.arc(100, 100, 94, 3.5, 5.3); x.stroke(); };
  x.fillStyle = SK[h % SK.length]; x.beginPath(); x.arc(100, 100, 97, 0, 7); x.fill(); x.fillStyle = '#FFF'; x.font = "700 92px 'Plus Jakarta Sans', system-ui, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(uid ? String(nameOf(uid) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR') : '🤖', 100, 107); rim();
  const u = uid && !faceHidden(uid) ? faceUrl(uid) : ''; if (u) { const im = new Image(); im.onload = () => { x.save(); x.beginPath(); x.arc(100, 100, 90, 0, 7); x.clip(); x.drawImage(im, 8, 8, 184, 184); x.restore(); rim(); }; im.src = u; } return c;
}
function draw(g, dt) {
  const v = g.v; if (!v) return; const x = g.cx || (g.cx = g.el.querySelector('#sp-cv').getContext('2d')), s = g.st, R = M.R, W = M.W, H = M.H, flip = g.mine === 1; x.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); x.clearRect(0, 0, v.w, v.h);
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 22; x.shadowOffsetY = 8; x.drawImage(g.bg, v.ox - v.F, v.oy - v.F, W * v.sc + 2 * v.F, H * v.sc + 2 * v.F); x.restore();
  x.translate(v.ox, v.oy); x.scale(v.sc, v.sc); const P = (px, py) => (flip ? [W - px, H - py] : [px, py]);
  if (g.off) { const k = Math.exp(-dt * 11); g.off.forEach((o, i) => { const m = i === s.h[g.mine].id ? 0 : k; o[0] *= m; o[1] *= m; }); }
  const pos = s.b.map((q, i) => P(q.x + (g.off?.[i][0] || 0), q.y + (g.off?.[i][1] || 0)));
  // orta duvar ve geçit
  const gw = M.gapOf(s.t), gx = (W - gw) / 2; for (const a of [0, 1]) { const x0 = a ? W - gx : -4, w = gx + 4, y0 = M.M - M.T / 2; x.fillStyle = 'rgba(60,28,8,.35)'; x.beginPath(); x.roundRect(x0, y0 + 7, w, M.T, 9); x.fill(); const q = x.createLinearGradient(0, y0, 0, y0 + M.T); q.addColorStop(0, '#8A5230'); q.addColorStop(1, '#4E2912'); x.fillStyle = q; x.beginPath(); x.roundRect(x0, y0, w, M.T, 9); x.fill(); x.fillStyle = 'rgba(255,220,170,.3)'; x.fillRect(x0 + 6, y0 + 3, w - 12, 2.5); }
  // lastikler: gerilen ya da fırlayan kafanın arkasından dolanır, bırakınca titreşir
  for (const p of [0, 1]) {
    const bot = p === g.mine, L = (q) => (bot ? q : [W - q[0], H - q[1]]), h = s.h[p], i = h.id >= 0 && h.on ? h.id : s.b.findIndex((q) => q.f === p + 1), tw = g.tw[p]; tw.t += dt; const amp = tw.a * Math.exp(-tw.t * 7) * Math.sin(tw.t * 62); let q = i >= 0 ? L(pos[i]) : null; if (q && q[1] < M.C + 3) q = null;
    x.save(); if (!bot) { x.translate(W, H); x.rotate(Math.PI); } const path = () => { x.beginPath(); x.moveTo(4, M.B); if (q) { const a = Math.atan2(q[1] - M.C, q[0]), b = Math.atan2(q[1] - M.C, W - q[0]), r = R + 4; x.lineTo(q[0] - Math.sin(a) * r, q[1] + Math.cos(a) * r); x.arc(q[0], q[1], r, Math.PI / 2 + a, Math.PI / 2 - b, true); x.lineTo(W - 4, M.B); } else x.quadraticCurveTo(W / 2, M.B - amp * 2, W - 4, M.B); };
    x.lineCap = 'round'; x.lineJoin = 'round'; x.save(); x.translate(0, 6); x.strokeStyle = 'rgba(60,28,8,.35)'; x.lineWidth = 7; path(); x.stroke(); x.restore(); x.strokeStyle = p ? '#2C6FA8' : '#C8372A'; x.lineWidth = q ? 6 : 8; path(); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 2; x.save(); x.translate(0, -1.5); path(); x.stroke(); x.restore();
    for (const a of [6, W - 6]) { x.fillStyle = '#3B1F0D'; x.beginPath(); x.arc(a, M.B, 12, 0, 7); x.fill(); x.fillStyle = '#D8B27A'; x.beginPath(); x.arc(a, M.B - 1, 6, 0, 7); x.fill(); } x.restore();
  }
  // nişan çizgisi (yalnız kendiminki)
  const h = s.h[g.mine]; if (h.id >= 0 && h.on) { const q = pos[h.id], ax = h.ax, dx = ax - q[0], dy = M.C - q[1], L = Math.hypot(dx, dy); if (L > M.DEAD) { const k = Math.min(1, L / M.PMAX), n = 4 + Math.round(k * 7); for (let i = 1; i <= n; i++) { const d = R + 6 + i * 27; x.fillStyle = `rgba(140,30,16,${.75 * (1 - i / (n + 2))})`; x.beginPath(); x.arc(q[0] + dx / L * d, q[1] + dy / L * d, 7 - i * .28, 0, 7); x.fill(); } } }
  // kafalar (elde tutulan en üstte ve biraz büyük)
  const ord = s.b.map((_, i) => i).sort((a, b) => (a === s.h[0].id || a === s.h[1].id) - (b === s.h[0].id || b === s.h[1].id));
  for (const i of ord) { const up = i === s.h[0].id || i === s.h[1].id, r = R * (up ? 1.1 : 1), [px, py] = pos[i]; x.fillStyle = `rgba(50,22,6,${up ? .28 : .4})`; x.beginPath(); x.ellipse(px + (up ? 6 : 2), py + (up ? 15 : 6), r, r, 0, 0, 7); x.fill(); x.fillStyle = i < 5 ? '#A9502C' : '#235F92'; x.beginPath(); x.arc(px, py + 3.5, r, 0, 7); x.fill(); x.drawImage(g.hd[i], px - r, py - r, r * 2, r * 2); }
  g.fx = g.fx.filter((f) => (f.l -= dt) > 0); for (const f of g.fx) { f.vy += 700 * dt; f.x += f.vx * dt; f.y += f.vy * dt; x.globalAlpha = Math.min(1, f.l * 2); x.fillStyle = f.col; x.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 1.3); } x.globalAlpha = 1;
}
