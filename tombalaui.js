// Tombala masası: kesesi, ahşap taşları, kartları ve pullarıyla. Taşı sunucu çeker (tombala_act), burası gösterir ve okur.
import { esc, svg, avatar, toast, errText, rpc, openSheet, closeSheet, sheetHead, me, nameOf, activeMembers, isAdmin, S } from './app.js';
import * as Voice from './voice.js';
import * as Radio from './radio.js';
import * as Ses from './ses.js';
import { drawVoice } from './kingui.js';
import { isBot } from './supabase/functions/_shared/botai.js';

const T = { g: null, H: null, id: null, key: '', off: 0, busy: false, n: -1, seen: new Set(), timer: null, bannerT: null, marks: new Set(), mkey: '', cl: 0, joined: null };
const STAGE = ['1. ÇİNKO', '2. ÇİNKO', 'TOMBALA'], PTS = [1, 2, 5];
const first = (u) => { const w = String(nameOf(u) || '').split(' ')[0] || 'Oyuncu'; return w.length > 2 && w === w.toLocaleUpperCase('tr-TR') ? w[0] + w.slice(1).toLocaleLowerCase('tr-TR') : w; };
const now = () => Date.now() + T.off;
const seatOf = (g) => g.players.indexOf(me());
const boss = (g) => g.created_by === me() || isAdmin();
const fest = () => { const d = new Date(), m = d.getMonth(), k = d.getDate(); return (m === 11 && k >= 15) || (m === 0 && k <= 5); };

// ------------------------------------------------------------------ sayılar: okunuş ve lakap (1–81 plaka illeri, bazıları tombala lakabı)
const IL = 'Adana Adıyaman Afyon Ağrı Amasya Ankara Antalya Artvin Aydın Balıkesir Bilecik Bingöl Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum Denizli Diyarbakır Edirne Elazığ Erzincan Erzurum Eskişehir Gaziantep Giresun Gümüşhane Hakkari Hatay Isparta Mersin İstanbul İzmir Kars Kastamonu Kayseri Kırklareli Kırşehir Kocaeli Konya Kütahya Malatya Manisa Maraş Mardin Muğla Muş Nevşehir Niğde Ordu Rize Sakarya Samsun Siirt Sinop Sivas Tekirdağ Tokat Trabzon Tunceli Urfa Uşak Van Yozgat Zonguldak Aksaray Bayburt Karaman Kırıkkale Batman Şırnak Bartın Ardahan Iğdır Yalova Karabük Kilis Osmaniye Düzce'.split(' ');
const LAK = { 1: 'tek tabanca', 2: 'bir çift', 3: 'üçü bir arada', 7: 'uğurlu', 11: 'çöp gibi', 12: 'bir düzine', 13: 'uğursuz', 22: 'çift ördek', 33: 'doktor ne derse', 44: 'çift sandalye', 50: 'yarım asır', 66: 'altmış altıya bağladık', 69: 'tepetaklak', 77: 'yedi yedi doymadı', 82: 'plakası yok', 83: 'nine', 84: 'çay koyun', 85: 'eski toprak', 86: 'az kaldı', 87: 'dişler bardakta', 88: 'tombul ikizler', 89: 'kapıda dede', 90: 'dede' };
export const lakap = (n) => LAK[n] || IL[n - 1] || '';
const BIR = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], ON = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
export const words = (n) => `${ON[Math.floor(n / 10)]} ${BIR[n % 10]}`.trim();
const talkOn = () => { try { return localStorage.getItem('tayfa-tombala-oku') !== '0'; } catch (_) { return true; } };
let voice = null, unlocked = false;
function pickVoice() { try { const l = speechSynthesis.getVoices(); voice = l.find((v) => /^tr/i.test(v.lang)) || (l.length ? false : null); } catch (_) { voice = false; } }
if ('speechSynthesis' in window) { pickVoice(); try { speechSynthesis.addEventListener?.('voiceschanged', pickVoice); } catch (_) { /* */ } }
function unlock() { if (unlocked || !('speechSynthesis' in window)) return; unlocked = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'tr-TR'; speechSynthesis.speak(u); } catch (_) { /* */ } }
function say(t) { if (!Ses.isOn() || !talkOn() || !('speechSynthesis' in window)) return; if (!voice) pickVoice(); if (voice === false) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'tr-TR'; if (voice) u.voice = voice; u.rate = 1.02; speechSynthesis.speak(u); } catch (_) { /* */ } }

// ------------------------------------------------------------------ hesap
const rowsOf = (c) => [0, 1, 2].map((r) => c.slice(r * 9, r * 9 + 9).filter(Boolean));
const level = (cards, has) => Math.max(0, ...cards.map((c) => rowsOf(c).filter((r) => r.every((x) => has.has(x))).length));
// k. ödüle en az kaç sayı kaldı
const need = (cards, has, k) => Math.min(...cards.map((c) => rowsOf(c).map((r) => r.filter((x) => !has.has(x)).length).sort((a, b) => a - b).slice(0, k + 1).reduce((a, b) => a + b, 0)));
const openStage = (st) => { const i = st.pz.findIndex((z) => !z); return i < 0 ? 3 : i; };
// Benim bağırabileceğim ödül: henüz alınmamış ilk ödül ya da bu taşta alınıp ortak olunabilecek olan
function myStage(st, s) { for (let k = 0; k < 3; k++) { const z = st.pz[k]; if (!z || (z.n === st.drawn.length && !z.w.includes(s))) return k; } return 3; }
const markKey = (g) => `tayfa-tombala-${g.id}-${g.state.hand}`;
function loadMarks(g) {
  const k = markKey(g); if (T.mkey === k) return; T.mkey = k; let l = []; try { l = JSON.parse(localStorage.getItem(k) || '[]'); } catch (_) { /* */ } T.marks = new Set(Array.isArray(l) ? l : []);
  try { for (const x of Object.keys(localStorage)) if (x.startsWith('tayfa-tombala-') && x !== k && /-\d+$/.test(x)) localStorage.removeItem(x); } catch (_) { /* */ }
}
const saveMarks = () => { try { localStorage.setItem(T.mkey, JSON.stringify([...T.marks])); } catch (_) { /* */ } };

// ------------------------------------------------------------------ sunucu
async function act(a, n = 0, quiet = false) {
  const id = T.id; if (!id) return false; const t0 = Date.now();
  try {
    const r = await rpc('tombala_act', { p_game: id, p_act: a, p_n: n }); if (T.id !== id || !r?.game) return false;
    T.off = r.now - (t0 + Date.now()) / 2; T.H.apply(r.game); return true;
  } catch (e) { if (!quiet) toast(errText(e)); return false; }
}
async function tick() { if (T.busy) return; T.busy = true; const ok = await act('tick', 0, true); T.retry = ok ? 0 : Date.now() + 1500; T.busy = false; }
function every() {
  const g = T.g; if (!g || document.visibilityState !== 'visible') return; const st = g.state, el = document.getElementById('tb'); if (!el) return;
  const run = g.status === 'active' && !st.paused && ['play', 'last', 'break'].includes(st.phase), left = run ? st.nextAt - now() : 1e9;
  if (run && left <= -T.jit && Date.now() > (T.retry || 0)) { T.jit = Math.random() * 180; tick(); }
  const ring = el.querySelector('.tb-ring circle.p'); if (ring) ring.style.strokeDashoffset = String(st.phase === 'play' && run ? 100 * Math.max(0, Math.min(1, left / (st.sp * 1000))) - 100 : 0);
  el.querySelector('.tb-bag')?.classList.toggle('shake', st.phase === 'play' && run && left < 1100);
  const cd = el.querySelector('#tb-cd'); if (cd) cd.textContent = Math.max(0, Math.ceil(left / 1000));
}
export function leave() { clearInterval(T.timer); clearTimeout(T.bannerT); T.timer = null; T.g = null; T.id = null; T.key = ''; T.n = -1; T.joined = null; document.body.classList.remove('tb-mode'); try { speechSynthesis?.cancel(); } catch (_) { /* */ } }

// ------------------------------------------------------------------ çizim
const BAG = `<svg viewBox="0 0 90 96" aria-hidden="true"><defs><linearGradient id="tbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C5392F"/><stop offset="1" stop-color="#7E1A1C"/></linearGradient></defs><path d="M30 22C8 40 2 62 8 80c3 10 14 14 37 14s34-4 37-14c6-18 0-40-22-58z" fill="url(#tbg)"/><path d="M24 44c-7 9-10 20-8 30" stroke="#FFF" stroke-opacity=".25" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M28 22C22 12 20 6 24 4c5-2 8 3 12 1s5-4 9-4 5 2 9 4 7-3 12-1 2 8-4 18z" fill="#A82A27"/><path d="M26 23c12 5 26 5 38 0" stroke="#FFD27A" stroke-width="4.500" stroke-linecap="round" fill="none"/><path d="M60 25c6 4 8 11 6 17M60 25c10 1 14 6 15 12" stroke="#FFD27A" stroke-width="2.600" stroke-linecap="round" fill="none"/><text x="45" y="72" text-anchor="middle" font-size="27" font-weight="800" fill="#FFD27A" font-family="'Plus Jakarta Sans',system-ui,sans-serif">T</text></svg>`;
const stone = (n, cls = '') => `<span class="tb-st ${cls}"><b>${n}</b></span>`;
const seg = (id, opts, v) => `<div class="tb-seg" data-seg="${id}">${opts.map(([k, l]) => `<button data-v="${k}" class="${k === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const LIGHTS = () => (fest() ? `<div class="tb-lights" aria-hidden="true">${Array.from({ length: 15 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div><div class="tb-snow" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--s:${2 + (i * 7) % 4}px;animation-duration:${9 + (i * 5) % 9}s;animation-delay:-${(i * 13) % 17}s"></i>`).join('')}</div>` : '');

export function draw(g, box, H) {
  T.H = H; if (T.id !== g.id) { leave(); T.id = g.id; T.jit = Math.random() * 180; } T.g = g; document.body.classList.add('tb-mode');
  if (!T.timer) T.timer = setInterval(every, 100);
  const st = g.state, s = seatOf(g), on = g.status === 'active';
  // Davetli kişi masayı açınca kendiliğinden katılır (2 kart); davetsiz bakan "Ben de varım" der
  if (on && s < 0 && st.phase === 'lobby' && (st.inv || []).includes(me()) && T.joined !== g.id) { T.joined = g.id; act('join', T.cl || 2, true); }
  const key = [g.id, st.phase === 'last' ? 'play' : st.phase, st.hand, g.players.join(), s, on, st.phase === 'lobby' || st.phase === 'break' ? JSON.stringify([st.cnt, st.sp]) : ''].join('|');
  if (key !== T.key || !document.getElementById('tb')) { const yeni = T.key.split('|')[0] !== g.id; T.key = key; shell(g, box); if (yeni) { T.n = st.drawn.length; note(st, true); } }
  if (st.phase === 'play' || st.phase === 'last') play(g); note(st, false);
}
// Kaçırılmaması gereken anlar: ödül ve yalancı çinko. Masaya sonradan bakan eskileri görmez.
function note(st, silent) {
  const g = T.g, s = seatOf(g);
  (st.pz || []).forEach((z, k) => { if (!z) return; const id = `${g.id}|${st.hand}|${k}|${z.w.join()}`; if (T.seen.has(id)) return; T.seen.add(id); if (silent || now() - z.at > 9000) return;
    const benim = z.w.includes(s), ad = z.w.map((i) => (i === s ? 'Sen' : esc(first(g.players[i])))); banner(`<span class="tb-bf">${z.w.slice(0, 4).map((i) => avatar(nameOf(g.players[i]), g.players[i])).join('')}</span><b>${STAGE[k]}!</b><em>${ad.length > 1 ? `${ad.slice(0, -1).join(', ')} ve ${ad.at(-1)}` : ad[0]} · +${PTS[k]} puan</em>`, `k${k}`, k === 2 ? 5600 : 3400);
    if (benim) { T.H.confetti(); navigator.vibrate?.([30, 40, 60]); } else if (k === 2) Ses.tbFanfar(); else Ses.pgStar(); setTimeout(() => say(k === 2 ? 'Tombala!' : `${k ? 'İkinci' : 'Birinci'} çinko!`), 350); });
  if (st.lie) { const id = `${g.id}|y|${st.lie.at}`; if (!T.seen.has(id)) { T.seen.add(id); if (!silent && now() - st.lie.at < 8000) { const u = g.players[st.lie.s]; banner(`<span class="tb-bf">${avatar(nameOf(u), u)}</span><b>${st.lie.k === 2 ? 'Yalancı tombala!' : 'Yalancı çinko!'} 🤥</b><em>${st.lie.s === s ? 'Kartına bir daha bak' : `${esc(first(u))} boşuna bağırdı`}</em>`, 'lie', 2800); Ses.emHa(); } } }
}
function banner(html, cls, ms) { const o = document.getElementById('tb-ban'); if (!o) return; clearTimeout(T.bannerT); o.className = `tb-ban ${cls}`; o.innerHTML = html; void o.offsetWidth; o.classList.add('on'); T.bannerT = setTimeout(() => o.classList.remove('on'), ms); }

function shell(g, box) {
  const st = g.state, s = seatOf(g), on = g.status === 'active', B = boss(g), P = g.players, W = (i) => avatar(nameOf(P[i]), P[i]);
  const sub = st.phase === 'lobby' ? 'Kartlar alınıyor' : st.phase === 'end' ? 'Bitti' : `${st.hands > 1 ? `${st.hand}. el / ${st.hands}${st.phase === 'break' ? '' : ' · '}` : ''}<span id="tb-cnt"></span>`;
  let body = '';
  if (st.phase === 'lobby') {
    const wait = (st.inv || []).filter((u) => !P.includes(u)), bots = P.filter(isBot).length;
    body = `<div class="tb-mid"><div class="tb-hero">${BAG}<div><h2>${s >= 0 ? 'Kartın hazır' : 'Tombala başlıyor'}</h2><p>${s >= 0 ? (B ? 'Herkes gelince başlat' : `${esc(first(g.created_by))} başlatınca taşlar çıkacak`) : 'Kartını al, masaya otur'}</p></div></div>
      <div class="tb-box"><h4>Kaç kart alacaksın?</h4>${seg('cards', [[1, '1 kart'], [2, '2 kart'], [3, '3 kart']], s >= 0 ? st.cnt[s] : 0)}${s < 0 ? '<p class="tb-hint">Seçince masaya oturursun</p>' : ''}</div>
      <div class="tb-box"><h4>Masada ${P.length} kişi</h4><div class="tb-in">${P.map((u, i) => `<span class="tb-pp">${W(i)}<b>${u === me() ? 'Sen' : esc(first(u))}</b><small>${st.cnt[i]} kart</small></span>`).join('')}${wait.map((u) => `<span class="tb-pp w">${avatar(nameOf(u), u)}<b>${esc(first(u))}</b><small>bekleniyor</small></span>`).join('')}</div></div>
      ${B ? `<div class="tb-box two"><div><h4>Robot</h4>${seg('bots', [[0, 'Yok'], [1, '1'], [2, '2'], [3, '3']], bots)}</div><div><h4>Taş arası</h4>${seg('speed', [[3, '3 sn'], [5, '5 sn'], [8, '8 sn']], st.sp)}</div></div>` : ''}</div>
      <div class="tb-act">${B ? `<button class="tb-go" id="tb-start" ${P.length < 2 ? 'disabled' : ''}>${P.length < 2 ? 'En az 2 kişi olmalı' : 'Başlat'}</button>` : s >= 0 ? '<button class="tb-go sec" id="tb-leave">Masadan kalk</button>' : ''}</div>`;
  } else if (st.phase === 'break' || st.phase === 'end') {
    const ord = P.map((_, i) => i).sort((a, b) => st.score[b] - st.score[a] || st.tom[b] - st.tom[a] || a - b), h = st.history.at(-1), end = st.phase === 'end', nm = (l) => (l || []).map((i) => (i === s ? 'Sen' : esc(first(P[i])))).join(', ') || '—';
    const top = ord.filter((i) => st.score[i] === st.score[ord[0]] && st.tom[i] === st.tom[ord[0]]);
    body = `<div class="tb-mid"><div class="tb-win ${end ? 'end' : ''}">${end ? `<span class="tb-bf big">${top.slice(0, 4).map(W).join('')}</span><h2>${top.length > 1 ? `${nm(top)} berabere` : top[0] === s ? 'Kazandın! 🎉' : `${esc(first(P[top[0]]))} kazandı`}</h2>` : `<h2>${h.hand}. el bitti</h2><p>Sonraki el <b id="tb-cd"></b> sn sonra</p>`}
      <div class="tb-pz">${h ? [0, 1, 2].map((k) => `<span><small>${['1. çinko', '2. çinko', 'Tombala'][k]}</small><b>${nm(h.w[k])}</b></span>`).join('') : ''}</div></div>
      <div class="tb-box"><h4>Puan</h4>${ord.map((i, r) => `<div class="tb-sr ${i === s ? 'me' : ''}"><i>${r + 1}</i>${W(i)}<b>${P[i] === me() ? 'Sen' : esc(first(P[i]))}</b>${st.tom[i] ? `<small>${st.tom[i]} tombala</small>` : ''}<em>${st.score[i]}</em></div>`).join('')}</div>
      ${end ? '' : `<div class="tb-box"><h4>Sonraki el kaç kart?</h4>${seg('cards', [[1, '1 kart'], [2, '2 kart'], [3, '3 kart']], s >= 0 ? st.cnt[s] : 0)}</div>`}</div>
      <div class="tb-act">${end ? `<button class="tb-go" id="tb-again">Yeni masa aç</button><button class="tb-go sec" id="tb-home">Kapat</button>` : B ? '<button class="tb-go" id="tb-start">Hemen başlat</button>' : ''}</div>`;
  } else {
    loadMarks(g); const mine = s >= 0 ? st.cards[s] : [];
    body = `<div class="tb-stage"><div class="tb-bag">${BAG}</div><div class="tb-now"><svg class="tb-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915"/><circle class="p" cx="18" cy="18" r="15.915"/></svg><span id="tb-big"></span></div><div class="tb-side"><b id="tb-lak"></b><div id="tb-last"></div></div><div class="tb-ban" id="tb-ban"></div></div>
      <div class="tb-ppl ${P.length > 6 ? 'many' : ''}" style="--n:${P.length}">${P.map((u, i) => `<span class="tb-p" data-s="${i}" data-vu="${u}">${W(i)}<i></i>${P.length > 6 ? '' : `<small>${u === me() ? 'Sen' : esc(first(u))}</small>`}</span>`).join('')}</div>
      <div class="tb-cards c${mine.length}" id="tb-cards">${mine.map((c, ci) => `<div class="tb-card t${ci}">${c.map((x) => (x ? `<button data-x="${x}">${x}</button>` : '<span></span>')).join('')}</div>`).join('') || '<p class="tb-watch">Bu eli izliyorsun. Sonraki elde kart alabilirsin.</p>'}</div>
      <div class="tb-act"><button class="tb-go sm" id="tb-all">Çıkanlar</button>${s >= 0 ? '<button class="tb-go cl" id="tb-claim"></button>' : ''}</div>`;
  }
  box.innerHTML = `<div class="tb ph-${st.phase}" id="tb">${LIGHTS()}<div class="tb-top"><button class="tb-ib" id="tb-back" aria-label="Oyunlara dön">${svg('back')}</button><div class="grow"><h1>Tombala</h1><small>${sub}</small></div>${st.phase === 'play' && B ? `<button class="tb-ib" id="tb-pause" aria-label="Duraklat ya da devam et"></button>` : ''}${Ses.btnHtml('tb-ib')}<button class="tb-ib" id="tb-menu" aria-label="Oyun seçenekleri">${svg('dots')}</button></div>
    ${body}<div class="tb-foot">${s >= 0 && on ? '<div id="k-voice" class="tv-voice"></div>' : ''}${s >= 0 || isAdmin() ? '<div id="g-chatbar"></div>' : ''}</div></div>`;
  bind(g); T.H.chat(); if (s >= 0 && on) Voice.watch(g.id, g.players, drawVoice); drawVoice(); Radio.paintTags(); requestAnimationFrame(fitCards);
}
function fitCards() { // kartlar kalan yere tam sığar, kaydırma gerekmez
  const el = document.getElementById('tb-cards'); if (!el) return; const n = el.children.length || 1, h = el.clientHeight, gap = n === 3 ? 7 : 10; el.style.setProperty('--ch', `${Math.max(21, Math.min(46, Math.floor(((h - gap * (n - 1)) / n - 12 - 4) / 3)))}px`);
}
window.addEventListener('resize', () => setTimeout(fitCards, 60));

function play(g) {
  const st = g.state, s = seatOf(g), D = st.drawn, n = D.length, has = new Set(D), $ = (q) => document.getElementById(q); if (!$('tb-big')) return;
  const c = $('tb-cnt'); if (c) c.textContent = st.paused ? 'Duraklatıldı' : n ? `${n} taş çıktı, ${90 - n} kaldı` : 'Taşlar karışıyor…';
  if (T.n > n) T.n = -1; // yeni el
  const fresh = n > 0 && n !== T.n && !(T.n < 0 && n > 1); if (n !== T.n || !$('tb-big').innerHTML) {
    $('tb-big').innerHTML = n ? stone(D[n - 1], `big ${fresh ? 'pop' : ''}`) : '<span class="tb-st big empty"><b>?</b></span>'; $('tb-lak').textContent = n ? lakap(D[n - 1]) : 'Hazır mısın?'; $('tb-last').innerHTML = D.slice(-6, -1).reverse().map((x) => stone(x)).join('');
    if (fresh) { Ses.tbTas(); const l = lakap(D[n - 1]); say(`${words(D[n - 1])}${l ? `, ${l}` : ''}`); } T.n = n;
  }
  const pb = $('tb-pause'); if (pb && pb.dataset.p !== String(!!st.paused)) { pb.dataset.p = String(!!st.paused); pb.innerHTML = st.paused ? '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"/></svg>'; }
  const k = Math.min(2, openStage(st)); document.querySelectorAll('#tb .tb-p').forEach((e) => { const i = +e.dataset.s, m = st.cards[i] ? need(st.cards[i], has, k) : 9, w = st.pz.some((z) => z?.w.includes(i)); const b = e.querySelector(':scope > i'), t = m ? String(m) : '!'; if (b.textContent !== t) b.textContent = t; e.classList.toggle('one', m <= 1 && st.phase === 'play'); e.classList.toggle('won', w); });
  paintMarks(st, has); paintClaim(st, s);
}
function paintMarks(st) { document.querySelectorAll('#tb-cards [data-x]').forEach((b) => b.classList.toggle('on', T.marks.has(+b.dataset.x))); document.querySelectorAll('#tb-cards .tb-card').forEach((c) => { const l = [...c.children]; for (let r = 0; r < 3; r++) { const q = l.slice(r * 9, r * 9 + 9), f = q.filter((e) => e.dataset.x).every((e) => e.classList.contains('on')); q.forEach((e) => e.classList.toggle('full', f)); } }); }
function paintClaim(st, s) {
  const b = document.getElementById('tb-claim'); if (!b) return; const k = myStage(st, s), hot = k < 3 && level(st.cards[s], T.marks) > k; b.disabled = k > 2; b.textContent = k > 2 ? (st.pz[2]?.w.includes(s) ? 'Tombala senin!' : 'El bitiyor') : `${STAGE[k]}!`; b.classList.toggle('hot', hot); b.dataset.k = k;
}

function bind(g) {
  const st = g.state, s = seatOf(g), $ = (q) => document.getElementById(q), on = (q, f) => $(q)?.addEventListener('click', f);
  $('tb').addEventListener('pointerdown', unlock, { once: true }); on('tb-back', () => T.H.home()); on('tb-home', () => T.H.home()); on('tb-menu', () => T.H.menu());
  const once = (q, f) => on(q, async (e) => { const b = e.currentTarget; if (b.dataset.b) return; b.dataset.b = '1'; await f(); delete b.dataset.b; });
  once('tb-start', () => act('start')); once('tb-leave', async () => { T.joined = g.id; if (await act('leave')) T.H.home(); }); once('tb-pause', () => act('pause', T.g.state.paused ? 0 : 1));
  once('tb-again', async () => { try { const P = [...new Set([...g.players, ...(st.inv || [])])]; const id = await rpc('create_tombala', { p_others: P.filter((u) => u !== me() && !isBot(u)), p_bots: P.filter(isBot).length, p_speed: st.sp, p_hands: st.hands, p_cards: s >= 0 ? st.cnt[s] : 2 }); T.H.open(id); } catch (e) { toast(errText(e)); } });
  document.querySelectorAll('#tb .tb-seg').forEach((q) => q.querySelectorAll('button').forEach((b) => b.onclick = async () => { const v = +b.dataset.v, w = q.dataset.seg; if (b.classList.contains('on')) return; const old = q.querySelector('.on'); old?.classList.remove('on'); b.classList.add('on'); if (w === 'cards') T.cl = v; if (!(await act(w === 'cards' ? 'join' : w, v))) { b.classList.remove('on'); old?.classList.add('on'); } }));
  on('tb-all', () => { const has = new Set(T.g.state.drawn), l = T.g.state.drawn.at(-1); openSheet(`${sheetHead(`Çıkan taşlar · ${has.size}`)}<div class="tb-90">${Array.from({ length: 90 }, (_, i) => `<span class="${has.has(i + 1) ? 'on' : ''} ${l === i + 1 ? 'l' : ''}">${i + 1}</span>`).join('')}</div>`); });
  once('tb-claim', async () => { const q = T.g.state, k = myStage(q, seatOf(T.g)); if (k < 3) await act('claim', k); });
  $('tb-cards')?.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const x = +b.dataset.x, q = T.g?.state; if (!q) return;
    if (T.marks.has(x)) T.marks.delete(x); else if (!q.drawn.includes(x)) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; } else { T.marks.add(x); Ses.tbPul(); navigator.vibrate?.(8); }
    saveMarks(); paintMarks(q); paintClaim(q, seatOf(T.g));
  }));
}

// ------------------------------------------------------------------ menü pencereleri
export function menuHtml(g) { const st = g.state; return `${boss(g) && g.status === 'active' && st.phase !== 'lobby' ? `<p class="section-title" style="margin-top:0">Taş arası</p><div class="seg3">${[3, 5, 8].map((v) => `<button data-tbs="${v}" class="${st.sp === v ? 'on' : ''}">${v} sn</button>`).join('')}</div>` : ''}<button class="btn block" id="tb-m-oku">Sayıları sesli oku: ${talkOn() ? 'Açık' : 'Kapalı'}</button>`; }
export function menuBind() {
  document.querySelectorAll('[data-tbs]').forEach((b) => b.onclick = async () => { if (await act('speed', +b.dataset.tbs)) closeSheet(); });
  document.getElementById('tb-m-oku').onclick = (e) => { const v = !talkOn(); try { localStorage.setItem('tayfa-tombala-oku', v ? '1' : '0'); } catch (_) { /* */ } if (!v) { try { speechSynthesis.cancel(); } catch (_) { /* */ } } e.currentTarget.textContent = `Sayıları sesli oku: ${v ? 'Açık' : 'Kapalı'}`; };
}
export const closeTable = () => act('close');
export function scoreSheet(g) {
  const st = g.state, P = g.players; openSheet(`${sheetHead('Puan tablosu')}<div class="k-score"><table><thead><tr><th>El</th>${P.map((u) => `<th>${esc(first(u))}</th>`).join('')}</tr></thead><tbody>${st.history.map((h) => `<tr><td>${h.hand}</td>${P.map((_, i) => { const p = h.w.reduce((a, w, k) => a + ((w || []).includes(i) ? PTS[k] : 0), 0); return `<td>${p || '·'}</td>`; }).join('')}</tr>`).join('')}</tbody><tfoot><tr><td>Toplam</td>${P.map((_, i) => `<td><b>${st.score[i]}</b></td>`).join('')}</tr></tfoot></table></div>`);
}
export const rulesSheet = () => openSheet(`${sheetHead('Tombala kuralları')}<div class="k-rules"><p>Keseden sırayla 1–90 arası taşlar çıkar. Çıkan sayı kartında varsa üstüne dokunup pul koy. Kaçırdığını sonradan da koyabilirsin.</p><p><b>1. çinko:</b> Bir kartta bir sıra dolunca. 1 puan.<br><b>2. çinko:</b> Aynı kartta iki sıra dolunca. 2 puan.<br><b>Tombala:</b> Kartın tamamı dolunca. 5 puan, el biter.</p><p>Dolunca düğmeye basıp bağırman gerekir. Bağırmazsan başkası alabilir. Aynı taşta dolduran herkes ödülü alır.</p><p>Boşuna bağırırsan herkes görür ve sonraki taşa kadar bağıramazsın.</p><p>Kişilerin yanındaki sayı, sıradaki ödüle kaç taşı kaldığını gösterir. Masaya bakmayan kişinin ve robotların yerine oyun bağırır.</p></div><button class="btn block" data-close>Kapat</button>`);

// ------------------------------------------------------------------ masa açma
export function pick(open) {
  const list = activeMembers().filter((m) => m.user_id !== me()), o = { sel: new Set(list.map((m) => m.user_id).slice(0, 11)), hands: 1, sp: 5, cards: 2 };
  const s3 = (k, opts) => `<div class="seg3">${opts.map(([v, l]) => `<button data-o="${k}" data-v="${v}" class="${o[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const draw0 = () => `${sheetHead('Tombala masası aç')}<p class="section-title" style="margin-top:0">Kaç el?</p>${s3('hands', [[1, '1 el'], [3, '3 el'], [5, '5 el']])}<p class="section-title">Kaç kart alacaksın?</p>${s3('cards', [[1, '1 kart'], [2, '2 kart'], [3, '3 kart']])}<p class="section-title">Kimleri çağıralım?</p>
    ${list.map((m) => `<button class="game-row ${o.sel.has(m.user_id) ? 'picked-row' : ''}" data-tu="${m.user_id}">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow name">${esc(m.display_name)}</div><span class="check ${o.sel.has(m.user_id) ? 'on' : ''}">${o.sel.has(m.user_id) ? svg('check') : ''}</span></button>`).join('')}
    <button class="btn primary block" id="tb-open">Masayı aç${o.sel.size ? ` · ${o.sel.size} kişiyi çağır` : ''}</button>`;
  const re = () => { const sh = document.querySelector('.sheet'), y = sh.scrollTop; sh.innerHTML = '<div class="grab"></div>' + draw0(); sh.scrollTop = y; bd(); };
  const bd = () => {
    document.querySelectorAll('.sheet [data-o]').forEach((b) => b.onclick = () => { o[b.dataset.o] = +b.dataset.v; re(); }); document.querySelectorAll('[data-tu]').forEach((b) => b.onclick = () => { const u = b.dataset.tu; if (o.sel.has(u)) o.sel.delete(u); else if (o.sel.size < 11) o.sel.add(u); else toast('Masaya en fazla 12 kişi sığar'); re(); });
    document.getElementById('tb-open').onclick = async (e) => { e.target.disabled = true; try { const id = await rpc('create_tombala', { p_others: [...o.sel], p_bots: 0, p_speed: o.sp, p_hands: o.hands, p_cards: o.cards }); closeSheet(); open(id); } catch (x) { toast(errText(x)); e.target.disabled = false; } };
    document.querySelectorAll('.sheet [data-close]').forEach((b) => b.onclick = closeSheet);
  };
  openSheet(draw0(), bd);
}
