// Kafa topu: gruptakilerin kafasını taşıyan küçük adamlarla teke tek maç. Robotla ya da arkadaşla oynanır.
//  - Ekran yan durur. Telefon dikse (ya da ekran dönmesi kapalıysa) oyun yan çizilir, telefonu çevirmek yeter.
//  - Arkadaş maçında iki telefon doğrudan bağlanır (WebRTC veri kanalı; tanışma Supabase'in canlı kanalından). Daveti gönderenin
//    telefonu hakemdir: maçı o hesaplar, sonucu saniyede 30 kez yollar. Misafir kendi tuşlarını yollar ve aynı motoru
//    önden çalıştırarak gecikmeyi gizler; hakemden gelen gerçek duruma yumuşakça oturur.
import { S, sb, esc, avatar, toast, rpc, me, nameOf, activeMembers, faceUrl, faceHidden, openSheet, closeSheet, sheetHead, applyOrient, isOnline, errText } from './app.js';
import * as Hizli from './hizli.js';
import * as Ses from './ses.js';
import * as M from './kafamotor.js';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const COL = [['#E8704A', '#A94526'], ['#3E93D6', '#1F5C93']];
let G = null;      // açık maç
let inv = null;    // gönderdiğim davet {id, uid, t}
let ask = null;    // bana gelen davet {id, el, t}
export const isOpen = () => !!G;
export const debug = () => G; // deneme için
const first = (u) => (u ? String(nameOf(u) || '').split(' ')[0] || 'Oyuncu' : 'Robot');

// ------------------------------------------------------------------ menü
let tab = 'bot';
export function menu(t) {
  if (t) tab = t;
  openSheet(`<div id="kt-menu"></div>`, drawMenu);
  if (tab === 'dost') freshOnline();
}
const freshOnline = () => rpc('who_online').then((on) => { if (on) { S.online = on; if (document.getElementById('kt-menu')) drawMenu(); } }).catch(() => {});
function drawMenu() {
  const el = document.getElementById('kt-menu'); if (!el) return;
  const others = activeMembers().filter((m) => m.user_id !== me());
  const cell = (m, o) => `<button class="kt-p ${o.off ? 'off' : ''}" data-u="${m.user_id}" ${o.off ? 'disabled' : ''}>${avatar(m.display_name, m.user_id, o.on ? 'online' : '')}<span>${esc(m.display_name.split(' ')[0])}</span></button>`;
  let body;
  if (tab === 'bot') {
    body = `<p class="kt-d">Karşına kimin kafası çıksın? Robot oynatır, o kişiye haber gitmez. Kazandıkça zorlaşır.</p>
      <div class="kt-g"><button class="kt-p" data-u="?"><span class="av kt-q">🎲</span><span>Rastgele</span></button>${others.map((m) => cell(m, {})).join('')}</div>`;
  } else {
    const l = others.slice().sort((a, b) => isOnline(b.user_id) - isOnline(a.user_id));
    body = `<p class="kt-d">Çevrimiçi birini seç, davet gitsin. Herkes kendi telefonundan oynar.</p>
      <div class="kt-g">${l.map((m) => cell(m, { on: isOnline(m.user_id), off: !isOnline(m.user_id) })).join('')}</div>${l.some((m) => isOnline(m.user_id)) ? '' : '<p class="kt-d b">Şu an çevrimiçi kimse yok.</p>'}`;
  }
  el.innerHTML = `${sheetHead('Kafa topu')}<div class="kt-tabs"><button class="${tab === 'bot' ? 'on' : ''}" data-t="bot">🤖 Robotla</button><button class="${tab === 'dost' ? 'on' : ''}" data-t="dost">👥 Arkadaşla</button></div>${body}`;
  el.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; drawMenu(); if (tab === 'dost') freshOnline(); });
  el.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => (tab === 'bot' ? startBot(b.dataset.u) : invite(b.dataset.u)));
}

// ------------------------------------------------------------------ davet (gönderen)
async function invite(uid) {
  if (inv) return;
  const my = inv = { id: null, uid, end: Date.now() + 30000, t: 0 };
  openSheet(`<div class="kt-w" id="kt-wait"><div class="kt-wf">${avatar(nameOf(uid), uid)}</div><h2>${esc(first(uid))} bekleniyor…</h2><p class="kt-d">Davet gitti. <b id="kt-left">30</b> saniye içinde kabul ederse maç başlar.</p><button class="btn block" id="kt-no">Vazgeç</button></div>`);
  document.getElementById('kt-no').onclick = () => { stopInvite(true); closeSheet(); };
  try { my.id = await rpc('kafa_invite', { p_to: uid }); } catch (e) { if (inv === my) { stopInvite(false); closeSheet(); toast(errText(e)); } return; }
  if (inv !== my) { rpc('kafa_cancel', { p_id: my.id }).catch(() => {}); return; }
  let n = 0;
  my.t = setInterval(async () => {
    if (inv !== my) return;
    if (!document.getElementById('kt-wait')) { stopInvite(true); return; } // pencere kapatıldı
    const left = Math.max(0, Math.ceil((my.end - Date.now()) / 1000)); const e = document.getElementById('kt-left'); if (e) e.textContent = left;
    if (Date.now() > my.end + 2500) { answered('x'); return; }
    if (++n % 4 === 0) { const d = await rpc('kafa_get', { p_id: my.id }).catch(() => null); if (inv === my && d && d.status !== 'wait') answered(d.status); }
  }, 500);
}
function stopInvite(cancel) { const i = inv; inv = null; if (!i) return; clearInterval(i.t); if (cancel && i.id) rpc('kafa_cancel', { p_id: i.id }).catch(() => {}); }
function answered(st) {
  const i = inv; if (!i) return;
  stopInvite(st === 'x');
  if (st === 'on') { closeSheet(); openMatch({ net: true, host: true, id: i.id, uid: i.uid }); return; }
  const el = document.getElementById('kt-wait'); if (!el) return;
  const ad = esc(first(i.uid));
  el.innerHTML = `<div class="kt-wf">${avatar(nameOf(i.uid), i.uid)}</div><h2>${st === 'no' ? `${ad} şimdi oynayamıyor` : st === 'busy' ? `${ad} şu an başka bir oyunda` : `${ad} cevap vermedi`}</h2>
    <p class="kt-d">İstersen aynı kafaya karşı robotla oyna.</p><button class="btn primary block" id="kt-b">Robotla oyna</button><button class="btn block" id="kt-c">Kapat</button>`;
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
  const d = await rpc('kafa_get', { p_id: id }).catch(() => null);
  if (!d || d.b !== me()) { seen.delete(id); return; }
  if (d.status !== 'wait' || d.left <= 0) { toast('Kafa topu davetinin süresi dolmuş'); return; }
  if (Hizli.isPlaying()) { rpc('kafa_answer', { p_id: id, p_status: 'busy' }).catch(() => {}); return; }
  closeAsk();
  const el = document.createElement('div'); el.className = 'kt-ask'; el.setAttribute('role', 'dialog');
  const ad = String(d.a_name || nameOf(d.a) || '').split(' ')[0];
  el.innerHTML = `<div class="kt-ar">${avatar(d.a_name || nameOf(d.a), d.a)}<span class="grow"><b>${esc(ad)}</b><span>seni kafa topuna çağırıyor ⚽</span></span></div>
    <div class="kt-ab"><button class="s" data-k="no">Şimdi değil</button><button class="p" data-k="on">Kabul et</button></div><i class="kt-bar" style="animation-duration:${d.left}s"></i>`;
  document.body.appendChild(el);
  ask = { id, el, t: setTimeout(() => closeAsk(), d.left * 1000) };
  Ses.turn(); navigator.vibrate?.([40, 60, 40]);
  el.querySelectorAll('[data-k]').forEach((b) => b.onclick = async () => {
    el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    const st = await rpc('kafa_answer', { p_id: id, p_status: b.dataset.k }).catch(() => null);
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
  closeSheet();
  openMatch({ net: false, uid: u });
}

function openMatch(o) {
  end();
  const el = document.createElement('div'); el.className = 'kt'; el.id = 'kt';
  const mine = o.net && !o.host ? 1 : 0;
  G = { ...o, el, mine, st: M.fresh(), keys: 0, raf: 0, last: 0, acc: 0, fx: [], pops: [], lv: 0, streak: 0, wins: [0, 0], ui: {}, run: false, over: false, paused: false, bm: {}, hop: [0, 0], shake: 0, off: null, touch: 0 };
  const uids = mine ? [o.uid, me()] : [me(), o.uid];
  G.uids = uids; G.names = uids.map((u, i) => (i === mine ? 'Sen' : (o.name || first(u))));
  const hud = (i) => `<span class="kt-s s${i}">${avatar(uids[i] ? nameOf(uids[i]) : 'Robot', uids[i] || '')}<b>${esc(G.names[i])}${!o.net && i !== mine ? ' 🤖' : ''}</b></span>`;
  const ar = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  el.innerHTML = `<canvas id="kt-cv"></canvas>
    <div class="kt-hud">${hud(0)}<span class="kt-sc"><b id="kt-s0">0</b><i id="kt-tm">1:00</i><b id="kt-s1">0</b></span>${hud(1)}</div>
    <div class="kt-tl">${Ses.btnHtml('kt-ib')}</div><button class="kt-ib kt-x" id="kt-x" aria-label="Oyunu kapat">✕</button>
    <div class="kt-msg" id="kt-msg"></div>
    <div class="kt-zone zl"><span class="kt-z" data-k="${M.L}"><span class="kt-pad">${ar('M15 5l-7 7 7 7')}</span></span><span class="kt-z" data-k="${M.R}"><span class="kt-pad">${ar('M9 5l7 7-7 7')}</span></span></div>
    <div class="kt-zone zr"><span class="kt-z" data-k="${M.K}"><span class="kt-pad k">VUR</span></span><span class="kt-z" data-k="${M.J}"><span class="kt-pad j">ZIPLA</span></span></div>
    <div class="kt-ov" id="kt-ov"></div>`;
  document.documentElement.appendChild(el); // sayfanın gövdesi döndürülebildiği için onun dışına konur
  document.body.classList.add('kt-on');
  G.heads = uids.map((u, i) => headSprite(u, i));
  el.querySelector('#kt-x').onclick = askClose;
  bindKeys(el);
  G.onR = () => { layout(); setTimeout(layout, 350); }; window.addEventListener('resize', G.onR); window.addEventListener('orientationchange', G.onR);
  G.onV = () => { if (document.hidden) { setKeys(0); if (G && !G.net) pause(); } else if (G) { G.last = 0; keepAwake(); } }; document.addEventListener('visibilitychange', G.onV);
  applyOrient(); layout(); keepAwake();
  beat(); G.beat = setInterval(beat, 20000);
  loop(0);
  if (o.net) { msg(`${esc(G.names[1 - mine])} ile bağlanılıyor…`); connect(); } else botKick();
}
const beat = () => { if (G && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); };
const keepAwake = () => { try { navigator.wakeLock?.request('screen').then((w) => { if (G) G.wake = w; else w.release(); }, () => {}); } catch (_) { /* */ } };
async function botKick() {
  const g = G; const n = await Promise.race([rpc('kafa_start').catch(() => null), new Promise((r) => setTimeout(() => r(null), 2500))]);
  if (G !== g) return;
  g.streak = g.lv = n ?? g.streak ?? 0; g.sp = [1, M.botSpeed(g.lv)]; g.st = M.fresh(); g.bm = {}; g.run = true; g.over = false; g.acc = 0;
}
export function close() { end(); }
function end() {
  const g = G; if (!g) return; G = null;
  cancelAnimationFrame(g.raf); clearInterval(g.beat);
  window.removeEventListener('resize', g.onR); window.removeEventListener('orientationchange', g.onR); document.removeEventListener('visibilitychange', g.onV);
  window.removeEventListener('keydown', g.kd); window.removeEventListener('keyup', g.ku);
  if (g.n) netClose(g);
  try { g.wake?.release(); } catch (_) { /* */ }
  if (!g.net && g.run && !g.over) rpc('kafa_result', { p_win: false }).catch(() => {}); // yarıda bırakılan robot maçı: seri biter
  g.el.remove(); document.body.classList.remove('kt-on');
  rpc('set_presence_place', { p_place: null }).catch(() => {});
  applyOrient(); setTimeout(applyOrient, 400);
}

// ---- pencereler
const ov = (html) => { const o = G?.el.querySelector('#kt-ov'); if (!o) return null; o.innerHTML = html ? `<div class="kt-box">${html}</div>` : ''; o.classList.toggle('on', !!html); if (html) setKeys(0); return o; };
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
  const g = G, s = g.st; if (g.over) return; g.over = true;
  const won = s.w === g.mine, sc = `${s.s[g.mine]} – ${s.s[1 - g.mine]}`, ad = esc(g.names[1 - g.mine]);
  g.wins[s.w]++; const old = g.streak;
  Ses.ktWhistle(3); if (won) setTimeout(() => Ses.win(), 900);
  navigator.vibrate?.(won ? [30, 50, 30] : 40);
  setTimeout(() => {
    if (G !== g || !g.over) return;
    if (g.net) {
      const o = ov(`<h3>${won ? 'Kazandın! 🎉' : `${ad} kazandı`}</h3><p class="big">${sc}</p><p>Aranızda: Sen ${g.wins[g.mine]} – ${g.wins[1 - g.mine]} ${ad}</p><p class="nt" id="kt-rn">${g.reHe ? `${ad} rövanş istiyor` : ''}</p><div><button class="p" id="a">Rövanş</button><button class="s" id="b">Kapat</button></div>`);
      on(o, '#a', () => { if (g.lost) return; g.reMe = true; rel(g, { k: 're' }); const b = o.querySelector('#a'); b.disabled = true; b.textContent = `${g.names[1 - g.mine]} bekleniyor…`; rematch(g); }); on(o, '#b', close);
      if (g.lost) lostUi(g);
      return;
    }
    const o = ov(`<h3>${won ? 'Kazandın! 🎉' : 'Kaybettin'}</h3><p class="big">${sc}</p><p id="kt-st">${won ? `Üst üste <b>${old + 1}</b> galibiyet` : old ? `Serin ${old} maçta bitti` : 'Serin yok, bir daha dene'}</p><p class="nr" id="kt-nr"></p><div><button class="p" id="a">${won ? 'Sıradaki maç' : 'Tekrar'}</button><button class="s" id="b">Kapat</button></div>`);
    on(o, '#a', async () => {
      if (g.busy) return; g.busy = true; await Promise.race([g.saved, new Promise((r) => setTimeout(r, 2500))]); g.busy = false; if (G !== g) return;
      if (botRandom) { startBot('?'); return; }
      ov(''); g.run = false; botKick();
    }); on(o, '#b', close);
  }, 1300);
  if (!g.net) {
    const rec0 = Hizli.recordOf('kafa');
    g.saved = rpc('kafa_result', { p_win: won }).then((r) => {
      if (!r) return; Hizli.setRecords(r.rec); if (G !== g) return;
      const put = () => { const n = g.el.querySelector('#kt-nr'); if (n && won && r.streak > rec0) n.textContent = 'Bu haftanın rekoru! 🏆'; }; put(); setTimeout(put, 1400);
      g.streak = r.streak;
    }).catch(() => { g.streak = won ? g.streak + 1 : 0; });
  }
}

// ------------------------------------------------------------------ tuşlar
function setKeys(m) { if (!G) return; if (m === G.keys) return; G.keys = m; G.el.querySelectorAll('.kt-z').forEach((z) => z.classList.toggle('on', !!(m & +z.dataset.k))); }
function bindKeys(el) {
  // Parmakların hepsi her dokunuşta yeniden okunur: parmağı kaldırmadan ◀ ile ▶ arasında kaydırmak da çalışır
  let tm = 0, mm = 0, km = 0;
  const apply = () => setKeys(tm | mm | km);
  const at = (x, y) => { const z = document.elementFromPoint(x, y)?.closest?.('.kt-z'); return z && el.contains(z) ? +z.dataset.k : 0; };
  const T = (e) => {
    if (e.target.closest?.('button')) return;
    if (e.cancelable) e.preventDefault();
    tm = 0; for (let i = 0; i < e.touches.length; i++) tm |= at(e.touches[i].clientX, e.touches[i].clientY);
    apply();
  };
  for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(n, T, { passive: false });
  const P = (e) => { if (e.pointerType === 'touch') return; mm = e.buttons & 1 && e.type !== 'pointerup' ? at(e.clientX, e.clientY) : 0; apply(); };
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) el.addEventListener(n, P);
  const KM = { ArrowLeft: M.L, a: M.L, ArrowRight: M.R, d: M.R, ArrowUp: M.J, w: M.J, ' ': M.K, x: M.K };
  G.kd = (e) => { const k = KM[e.key]; if (k) { km |= k; apply(); e.preventDefault(); } }; G.ku = (e) => { const k = KM[e.key]; if (k) { km &= ~k; apply(); } };
  window.addEventListener('keydown', G.kd); window.addEventListener('keyup', G.ku);
}

// ------------------------------------------------------------------ döngü
// (misafir, hakemden 0,75 sn'dir onay almadıysa kendi başına ilerlemez, bekler)
const wait = () => !!(G.n && (!G.n.open || G.n.quiet || (!G.host && G.n.tick - G.n.akd > 45)));
function sfx(e, v) {
  if (!G) return; const n = performance.now(), l = G.sf || (G.sf = {}); if (n - (l[e] || 0) < (e === 'head' || e === 'body' ? 90 : 60)) return; l[e] = n;
  if (e === 'kick') { Ses.ktKick(); G.shake = .12; puff(G.st.b.x, G.st.b.y, 7); } else if (e === 'head' || e === 'body') Ses.ktHead(Math.min(1, v / 500)); else if (e === 'bounce') Ses.ktBounce(Math.min(1, v / 600)); else if (e === 'post') Ses.ktPost();
}
const puff = (x, y, n, col = '#FFF') => { for (let i = 0; i < n && G.fx.length < 140; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 180; G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: .35, col, r: 2 + Math.random() * 3 }); } };
function loop(now) {
  const g = G; if (!g) return;
  g.raf = requestAnimationFrame(loop);
  let dt = g.last ? (now - g.last) / 1000 : 0; g.last = now; dt = Math.min(.1, Math.max(0, dt));
  if (g.n && !g.host && g.run) guestSync(g);
  if (g.run && !g.paused && !wait()) {
    g.acc += dt; let k = 0;
    while (g.acc >= M.TICK && k++ < 7) { g.acc -= M.TICK; tick(g); }
    if (k >= 7) g.acc = 0;
    watch(g);
  }
  g.time = (g.time || 0) + dt; draw(g, dt);
}
function tick(g) {
  if (!g.n) { const b = M.bot(g.st, 1, g.lv, g.bm); M.step(g.st, g.keys, b, sfx, { sp: g.sp }); return; }
  if (g.host) { hostTick(g); return; }
  guestTick(g);
}
// Durum değişince: düdük, gol, altın gol, bitiş
function watch(g) {
  const s = g.st, u = g.ui;
  if (u.ph !== s.ph) {
    if (s.ph === 1 && performance.now() - (g.wh || -9e9) > 1500) { g.wh = performance.now(); Ses.ktWhistle(); msg(s.g ? 'ALTIN GOL' : 'BAŞLA!', 900); }
    if (s.ph === 0 && s.g && !u.g) msg('Berabere! Altın gol: atan kazanır', 1900);
    if (s.ph === 3) finish();
    u.ph = s.ph; u.c = -1;
  }
  if (s.ph === 0) { const c = Math.ceil(s.pt); if (c !== u.c) { u.c = c; if (s.s[0] + s.s[1] === 0 && !s.g && s.pt > .01) msg(`<b class="n">${c}</b>`); } }
  u.g = s.g;
  for (let i = 0; i < 2; i++) if (u['s' + i] !== s.s[i]) {
    const e = g.el.querySelector('#kt-s' + i); if (e) e.textContent = s.s[i];
    if (s.s[i] > (u['s' + i] ?? 0)) {
      Ses.ktGoal(); g.shake = .4; navigator.vibrate?.(i === g.mine ? [40, 40, 60] : 30);
      msg(`<b class="g">GOL!</b> ${i === g.mine ? '' : esc(g.names[i])}`, 1700); e?.classList.remove('pop'); void e?.offsetWidth; e?.classList.add('pop');
      for (let q = 0; q < 60; q++) g.fx.push({ x: i ? 40 : M.W - 40, y: M.GY - 60, vx: (i ? 1 : -1) * Math.random() * 420, vy: -Math.random() * 620, l: 1.5, gr: 700, col: ['#FFD27A', '#FFF', COL[i][0]][q % 3], r: 3 + Math.random() * 3 });
    }
    u['s' + i] = s.s[i];
  }
  const t = s.g ? 'ALTIN' : `${Math.floor(Math.ceil(s.t) / 60)}:${String(Math.ceil(s.t) % 60).padStart(2, '0')}`;
  if (u.t !== t) { u.t = t; const e = g.el.querySelector('#kt-tm'); if (e) { e.textContent = t; e.classList.toggle('hot', s.g || s.t <= 10); } }
}

// ------------------------------------------------------------------ arkadaşla: bağlantı
const HIST = 40;
function connect() {
  const g = G, n = g.n = { open: false, quiet: false, rx: 0, t0: Date.now(), tick: 0, hist: [], q: new Map(), nx: 0, mx: -1, gin: 0, ack: -1, akd: 0, snap: null, lt: -1, pend: [] };
  n.ch = sb.channel('kafa-' + g.id, { config: { broadcast: { self: false } } });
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
    n.open = true; n.rx = Date.now(); msg(''); g.run = true; g.last = 0; g.acc = 0; if (g.host) g.st = M.fresh();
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
  } catch (e) { console.warn('kafa', e); }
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
  if (o.k === 're') { g.reHe = true; const t = g.el.querySelector('#kt-rn'); if (t && !g.reMe) t.textContent = `${g.names[1 - g.mine]} rövanş istiyor`; rematch(g); }
}
function rematch(g) {
  if (!g.reMe || !g.reHe || g.lost) return;
  g.reMe = g.reHe = false;
  if (g.host) { g.no = (g.no || 0) + 1; g.st = M.fresh(); g.over = false; g.ui = {}; ov(''); } else g.waitNew = true; // misafir yeni maçı hakemden gelen durumla açar
}

// ---- hızlı kanal. Misafir → hakem: [adım, son 12 tuş]; hakem → misafir: [adım, işlenen misafir adımı, hakem tuşu, maç no, durum…]
function netSend(g) {
  const n = g.n, c = n.fast; if (!n.open || c?.readyState !== 'open' || c.bufferedAmount > 4000) return;
  try {
    if (g.host) { const a = new Float32Array(4 + M.N); a[0] = n.tick; a[1] = n.ack; a[2] = g.keys; a[3] = g.no || 0; M.pack(g.st, a, 4); c.send(a.buffer); } else {
      const a = new Int32Array(13); a[0] = n.tick; for (let i = 0; i < 12; i++) a[1 + i] = n.hist[(n.tick - i + HIST * 9) % HIST] ?? 0; c.send(a.buffer);
    }
  } catch (_) { /* */ }
}
function onFast(g, buf) {
  const n = g.n; n.rx = Date.now();
  if (g.host) {
    if (buf.byteLength !== 52) return; const a = new Int32Array(buf);
    for (let i = 0; i < 12; i++) { const t = a[0] - i; if (t >= n.nx && t > 0) n.q.set(t, a[1 + i] & 15); }
    if (a[0] > n.mx) n.mx = a[0];
  } else {
    if (buf.byteLength !== (4 + M.N) * 4) return; const a = new Float32Array(buf);
    if (a.some((x) => !Number.isFinite(x)) || a[0] < n.lt) return; n.lt = a[0]; n.snap = a;
  }
}
function hostTick(g) {
  const n = g.n;
  // Misafirin tuşları kendi adım sırasıyla işlenir; geride kalındıysa iki adım birden (kısa basışlar kaybolmasın diye birleştirilir)
  const take = () => { while (n.nx <= n.mx && !n.q.has(n.nx)) n.nx++; if (n.nx > n.mx) return null; const v = n.q.get(n.nx); n.q.delete(n.nx); n.ack = n.nx++; return v; };
  if (n.mx - n.nx > 30) { for (const k of n.q.keys()) if (k < n.mx - 4) n.q.delete(k); n.nx = n.mx - 4; }
  const v = take(); if (v != null) { n.gin = v; if (n.mx - n.nx > 4) { const w = take(); if (w != null) n.gin = (w & 3) | ((v | w) & 12); } }
  M.step(g.st, g.keys, n.gin, sfx);
  n.tick++; if (n.tick % 2 === 0) netSend(g);
}
function guestTick(g) {
  const n = g.n; n.tick++; n.hist[n.tick % HIST] = g.keys;
  M.step(g.st, n.hin || 0, g.keys, sfx, { guest: true });
  if (n.tick % 2 === 0) netSend(g);
}
// Hakemden gelen gerçek durum + henüz işlenmemiş kendi tuşlarım = şimdiki tahmin. Aradaki fark ekranda yumuşakça kapanır
function guestSync(g) {
  const n = g.n, a = n.snap; if (!a) return; n.snap = null; n.akd = Math.max(a[1], 0);
  if (g.no !== a[3]) { if (g.no != null) { g.over = false; g.ui = {}; g.waitNew = false; ov(''); g.reMe = g.reHe = false; } g.no = a[3]; g.off = null; }
  const o = g.st, s = M.unpack(a, 4); n.hin = a[2] | 0;
  const from = Math.max(a[1] + 1, n.tick - 30, 1);
  for (let t = from; t <= n.tick; t++) M.step(s, n.hin, n.hist[t % HIST] || 0, null, { guest: true });
  const f = g.off || (g.off = { b: [0, 0], p: [[0, 0], [0, 0]] });
  const fix = (v, was, now) => { v[0] += was.x - now.x; v[1] += was.y - now.y; if (Math.hypot(v[0], v[1]) > 170) v[0] = v[1] = 0; };
  fix(f.b, o.b, s.b); fix(f.p[0], o.p[0], s.p[0]); fix(f.p[1], o.p[1], s.p[1]);
  g.lag = n.tick - a[1]; g.st = s;
}

// ------------------------------------------------------------------ çizim
function layout() {
  const g = G; if (!g) return;
  const vw = window.innerWidth, vh = window.innerHeight, rot = vh > vw, w = rot ? vh : vw, h = rot ? vw : vh, el = g.el;
  el.classList.toggle('rot', rot); el.style.width = `${w}px`; el.style.height = `${h}px`;
  const cs = getComputedStyle(el), sl = parseFloat(cs.paddingLeft) || 0, sr = parseFloat(cs.paddingRight) || 0, sb0 = parseFloat(cs.paddingBottom) || 0;
  const cv = el.querySelector('#kt-cv'), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (g.lw === w && g.lh === h && g.lsl === sl && g.lsr === sr) return;
  Object.assign(g, { lw: w, lh: h, lsl: sl, lsr: sr });
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const iw = w - sl - sr, sc = Math.min(iw / M.W, (h - 84 - sb0) / 352);
  g.v = { w, h, dpr, sc, ox: sl + (iw - M.W * sc) / 2, gy: h - Math.max(84 + sb0, Math.min(112 + sb0, h - 352 * sc)) };
  g.bg = background(g.v);
}
const shade = (x, c0, c1, y0, y1) => { const q = x.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, c0); q.addColorStop(1, c1); return q; };
// Gece stadı: bir kez çizilir, her karede hazır resim kullanılır
function background(v) {
  const c = document.createElement('canvas'); c.width = Math.round(v.w * v.dpr); c.height = Math.round(v.h * v.dpr);
  const x = c.getContext('2d'); x.scale(v.dpr, v.dpr); const { w, h, sc, ox, gy } = v;
  x.fillStyle = shade(x, '#0C1B2E', '#28507A', 0, gy); x.fillRect(0, 0, w, gy);
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 46; i++) { const r = .5 + rnd(); x.fillRect(rnd() * w, rnd() * gy * .4, r, r); }
  const top = gy - 176 * sc, rows = 7, rh = 21 * sc;
  x.fillStyle = shade(x, '#15293F', '#0F1E30', top - 14 * sc, gy); x.beginPath(); x.moveTo(0, top + 10 * sc); x.quadraticCurveTo(w / 2, top - 34 * sc, w, top + 10 * sc); x.lineTo(w, gy); x.lineTo(0, gy); x.fill();
  const cr = ['#C96A4C', '#4E86B4', '#D9B25F', '#7FA08A', '#8C7AA8', '#C9D3DC'];
  for (let r = 0; r < rows; r++) for (let q = 0; q < w; q += 15 * sc) {
    const px = q + (r % 2) * 7.5 * sc + rnd() * 3 * sc, bow = 1 - Math.pow((px / w - .5) * 2, 2), py = top + 20 * sc - bow * 20 * sc + r * rh + rnd() * 3 * sc;
    x.globalAlpha = .26 + r * .035; x.fillStyle = cr[Math.floor(rnd() * cr.length)]; x.beginPath(); x.ellipse(px, py + 9 * sc, 5.6 * sc, 6 * sc, 0, 0, 7); x.fill();
    x.fillStyle = '#E6C3A4'; x.beginPath(); x.arc(px, py, 3.7 * sc, 0, 7); x.fill();
  }
  x.globalAlpha = 1; x.fillStyle = 'rgba(12,24,40,.3)'; x.beginPath(); x.moveTo(0, top + 10 * sc); x.quadraticCurveTo(w / 2, top - 34 * sc, w, top + 10 * sc); x.lineTo(w, gy); x.lineTo(0, gy); x.fill();
  for (const s of [.13, .87]) { // projektörler
    const px = w * s, py = Math.max(18, top - 74 * sc); x.strokeStyle = '#33506C'; x.lineWidth = 4 * sc; x.beginPath(); x.moveTo(px, py); x.lineTo(px, top + 14 * sc); x.stroke();
    const q = x.createRadialGradient(px, py, 2, px, py, 130 * sc); q.addColorStop(0, 'rgba(255,246,214,.5)'); q.addColorStop(1, 'rgba(255,246,214,0)'); x.fillStyle = q; x.fillRect(px - 140 * sc, py - 140 * sc, 280 * sc, 280 * sc);
    x.fillStyle = '#FFF6D6'; for (let i = -2; i < 3; i++) { x.beginPath(); x.arc(px + i * 9 * sc, py, 3.6 * sc, 0, 7); x.fill(); }
  }
  const bh = 25 * sc; x.fillStyle = '#13324B'; x.fillRect(0, gy - bh, w, bh); x.fillStyle = '#E8704A'; x.fillRect(0, gy - bh, w, 2 * sc);
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = `800 ${13 * sc}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let q = ox + 150 * sc; q < ox + (M.W - 100) * sc; q += 200 * sc) x.fillText('⛵ TAYFA', q, gy - bh / 2 + 1.5 * sc);
  x.fillStyle = shade(x, '#4FA35A', '#2B6B3A', gy, h); x.fillRect(0, gy, w, h - gy);
  x.fillStyle = 'rgba(255,255,255,.07)'; const cx = ox + M.W * sc / 2, st = 75 * sc; for (let i = -9; i < 10; i += 2) { x.beginPath(); x.moveTo(cx + i * st, gy); x.lineTo(cx + (i + 1) * st, gy); x.lineTo(cx + (i + 1) * st * 1.5, h); x.lineTo(cx + i * st * 1.5, h); x.fill(); }
  x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(0, gy - 1, w, 2.5); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, gy); x.lineTo(cx, h); x.stroke();
  return c;
}
function goal(x, side) { // kale: yan duran çerçeve ve ağ
  x.save(); if (side) { x.translate(M.W, 0); x.scale(-1, 1); }
  const g = M.GY, t = g - M.GH, w = M.GW;
  x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = 1.2; x.beginPath();
  for (let i = 0; i <= 5; i++) { const q = i / 5 * w; x.moveTo(q, t); x.lineTo(q * .82, g); } for (let y = t + 14; y < g; y += 15) { x.moveTo(-8, y); x.lineTo(w - (y - t) / M.GH * w * .18, y); } x.stroke();
  x.lineCap = 'round'; x.strokeStyle = '#B9C6D2'; x.lineWidth = 6; x.beginPath(); x.moveTo(-8, t); x.lineTo(w, t); x.stroke();
  x.strokeStyle = '#FFF'; x.lineWidth = 8; x.beginPath(); x.moveTo(w, t); x.lineTo(w - 3, g); x.stroke(); x.beginPath(); x.moveTo(-8, t - 1); x.lineTo(w, t - 1); x.lineWidth = 5; x.stroke();
  x.restore();
}
const SK = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function headSprite(uid, i) {
  const px = 200, c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d');
  let h = 0; for (const ch of String(uid || 'robot')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  x.fillStyle = SK[h % SK.length]; x.beginPath(); x.arc(100, 100, 98, 0, 7); x.fill();
  x.fillStyle = '#FFF'; x.font = '700 96px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(uid ? String(nameOf(uid) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR') : '🤖', 100, 107);
  const u = uid && !faceHidden(uid) ? faceUrl(uid) : '';
  const ring = () => { x.strokeStyle = COL[i][0]; x.lineWidth = 9; x.beginPath(); x.arc(100, 100, 95, 0, 7); x.stroke(); };
  ring();
  if (u) { const im = new Image(); im.onload = () => { x.clearRect(0, 0, px, px); x.save(); x.beginPath(); x.arc(100, 100, 97, 0, 7); x.clip(); x.drawImage(im, 0, 0, px, px); x.restore(); ring(); }; im.src = u; }
  return c;
}
const limb = (x, pts, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.stroke(); };
function person(x, g, i, p, px, py) {
  const s = g.st, t = g.time, dir = i ? -1 : 1, [c0, c1] = COL[i], air = py < M.GY - 3, run = Math.abs(p.vx) > 40 && !air;
  const cele = s.ph === 2 || s.ph === 3, win = s.ph === 3 ? s.w === i : s.ph === 2 && s.last === 1 - i, sad = cele && !win;
  x.fillStyle = 'rgba(0,0,0,.25)'; const k = Math.max(.4, 1 - (M.GY - py) / 260); x.beginPath(); x.ellipse(px, M.GY + 5, 30 * k, 6 * k, 0, 0, 7); x.fill();
  x.save(); x.translate(px, py); x.scale(dir, 1);
  const hop = win && !air ? -Math.abs(Math.sin(t * 9)) * 15 : 0; x.translate(0, hop);
  const ph = px * .075, sw = run ? Math.sin(ph) * 12 : 0, kk = p.k > 0 ? Math.sin(Math.min(1, (1 - p.k / .24) * 1.3) * Math.PI / 2) : 0;
  const shoe = (fx, fy, a) => { x.save(); x.translate(fx, fy); x.rotate(a); x.fillStyle = '#FFF'; x.beginPath(); x.roundRect(-7, -7, 21, 10, 5); x.fill(); x.fillStyle = c1; x.fillRect(-6, 1, 19, 3); x.restore(); };
  // arka bacak, ön (vuran) bacak
  const b1 = air ? -7 : -7 - sw, b2 = air ? 8 : 7 + sw, l1 = air ? -8 : -4 - Math.max(0, -Math.cos(ph)) * (run ? 8 : 0), l2 = air ? -5 : -4 - Math.max(0, Math.cos(ph)) * (run ? 8 : 0);
  limb(x, [-6, -20, b1, l1], 8, '#E9B48F'); shoe(b1, l1 + 1, 0);
  const fx = b2 + kk * 34, fy = l2 - kk * 20; limb(x, [6, -20, fx, fy], 8, '#F2C3A0'); shoe(fx, fy + 1, -kk * .8);
  x.fillStyle = '#FFF'; x.beginPath(); x.roundRect(-14, -27, 28, 13, 5); x.fill();
  const arm = win ? [-1.25, -1.25] : sad ? [.2, .2] : air ? [-.5, -.5] : [Math.sin(ph) * .5 * run, -Math.sin(ph) * .5 * run];
  const hand = (sx, a) => { const ex = sx + Math.sign(sx) * 15 * Math.cos(a), ey = -40 + 13 * Math.sin(a) + (a > -1 ? 7 : 0); limb(x, [sx, -42, ex, ey], 7, c1); x.fillStyle = '#F2C3A0'; x.beginPath(); x.arc(ex, ey, 4.4, 0, 7); x.fill(); };
  hand(-12, arm[0]);
  x.fillStyle = shade(x, c0, c1, -50, -20); x.beginPath(); x.roundRect(-15, -50, 30, 30, 8); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(-15, -36, 30, 4);
  hand(12, arm[1]);
  // kafa
  const R = M.HR + 1.5, big = win ? 1.12 + .1 * Math.sin(t * 9) : sad ? .94 : 1, til = sad ? .2 : win ? Math.sin(t * 9) * .12 : Math.max(-.16, Math.min(.16, p.vx * dir / 1900)) + kk * -.12;
  x.translate(0, -M.HY + (sad ? 5 : 0)); x.rotate(til); x.scale(dir * big, big); // yüz aynalanmaz
  x.drawImage(g.heads[i], -R, -R, R * 2, R * 2);
  if (sad) { x.fillStyle = '#7CC7FF'; for (const q of [-12, 12]) { const y = (t * 1.4 + (q > 0 ? .5 : 0)) % 1; x.globalAlpha = 1 - y; x.beginPath(); x.ellipse(q, 2 + y * 26, 3, 4.6, 0, 0, 7); x.fill(); } x.globalAlpha = 1; }
  x.restore();
}
function ball(x, b, bx, by) {
  const r = M.BR; x.fillStyle = 'rgba(0,0,0,.22)'; const k = Math.max(.3, 1 - (M.GY - by) / 380); x.beginPath(); x.ellipse(bx, M.GY + 5, 15 * k, 4 * k, 0, 0, 7); x.fill();
  x.save(); x.translate(bx, by); x.save(); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#FFF'; x.fill(); x.clip(); x.rotate(b.a); x.fillStyle = '#1C2C3C';
  const pent = (cx, cy, s, a0) => { x.beginPath(); for (let i = 0; i < 5; i++) { const a = a0 + i * 1.2566; x.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); } x.fill(); };
  pent(0, 0, 6.2, -1.571); x.strokeStyle = '#1C2C3C'; x.lineWidth = 1.3; x.beginPath();
  for (let i = 0; i < 5; i++) { const a = -1.571 + i * 1.2566; x.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); x.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); } x.stroke();
  for (let i = 0; i < 5; i++) { const a = -1.571 + i * 1.2566; pent(Math.cos(a) * 16, Math.sin(a) * 16, 6, a + Math.PI); } x.restore();
  const q = x.createRadialGradient(-6, -7, 2, 0, 0, r); q.addColorStop(0, 'rgba(255,255,255,.35)'); q.addColorStop(.6, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(10,25,40,.35)'); x.fillStyle = q; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore();
}
function draw(g, dt) {
  const v = g.v; if (!v) return; const x = (g.cx || (g.cx = g.el.querySelector('#kt-cv').getContext('2d'))), s = g.st;
  if (g.off) { const d = Math.exp(-dt * 13); for (const o of [g.off.b, ...g.off.p]) { o[0] *= d; o[1] *= d; } }
  const O = g.off || { b: [0, 0], p: [[0, 0], [0, 0]] };
  // iki adım arasındaki ara konum: 120 Hz ekranda da akıcı
  const e = g.run && !g.paused && !wait() && s.ph !== 3 ? g.acc : 0, ip = (o, q) => [o.x + o.vx * e + q[0], o.y + (o.y >= M.GY ? 0 : o.vy * e) + q[1]];
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(g.bg, 0, 0);
  g.shake = Math.max(0, g.shake - dt); const sh = g.shake * 14;
  x.setTransform(v.dpr * v.sc, 0, 0, v.dpr * v.sc, v.dpr * (v.ox + (Math.random() - .5) * sh), v.dpr * (v.gy - M.GY * v.sc + (Math.random() - .5) * sh));
  const [bx, by0] = ip(s.b, O.b), by = Math.min(by0, M.GY - M.BR), b = s.ph === 0 ? { ...s.b } : s.b;
  s.p.forEach((p, i) => { const [px, py] = ip(p, O.p[i]); person(x, g, i, p, px, Math.min(py, M.GY)); if (i === g.mine && s.ph === 0) { const q = py - 128 + Math.sin(g.time * 6) * 4; x.fillStyle = '#FFD27A'; x.beginPath(); x.moveTo(px - 10, q); x.lineTo(px + 10, q); x.lineTo(px, q + 12); x.fill(); } });
  // hızlı topun izi
  const sp = Math.hypot(b.vx, b.vy); if (sp > 520 && s.ph === 1) for (let i = 1; i < 6; i++) { x.globalAlpha = .13 - i * .02; x.fillStyle = '#FFF'; x.beginPath(); x.arc(bx - b.vx * i * .011, by - b.vy * i * .011, M.BR * (1 - i * .11), 0, 7); x.fill(); } x.globalAlpha = 1;
  ball(x, b, bx, by); goal(x, 0); goal(x, 1);
  if (by < M.GY - v.gy / v.sc + 4) { const yy = M.GY - v.gy / v.sc + 50; x.fillStyle = '#FFD27A'; x.beginPath(); x.moveTo(bx - 9, yy + 12); x.lineTo(bx + 9, yy + 12); x.lineTo(bx, yy); x.fill(); } // ekranın üstüne çıkan top
  g.fx = g.fx.filter((f) => (f.l -= dt) > 0); for (const f of g.fx) { f.vy += (f.gr || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt; x.globalAlpha = Math.min(1, f.l * 3); x.fillStyle = f.col; x.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r); } x.globalAlpha = 1;
}
