// Hızlı oyun: ana sayfada, alt menünün sağ üstündeki hareketli düğme. Yılan, Tuğla kırma, Köstebek vur, Uçan yelken, Zıpla kaç;
// seçilince kelime kutusunun altından alt menünün üstüne kadar olan aralıkta hemen başlar.
// Oyun sırasında o aralıktaki kartlar ve düğme gizlenir, bildirim açılmaz. Grup rekoru sunucuda tutulur (044).
// Bütün etkin üyelerde görünür.
import { S, esc, avatar, toast, rpc, me, nameOf, activeMembers, faceUrl, faceHidden } from './app.js';
import * as Kafa from './kafatopu.js';
import * as Poligon from './poligon.js';
import * as Emir from './emir.js';
import * as Sapan from './sapan.js';

// Düğmede beş oyunun küçük hareketli çizimleri var; biri görünür. Uygulama her açıldığında rastgele biri seçilir (bu telefonda
// bir önceki açılıştakinden farklı), açık kaldıkça 10 saniyede bir sıradakine yumuşakça geçer.
const ICONS = [
  // yılan
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><path class="qg-sn" d="M4 22c5 0 5-8 10-8s5 8 10 8M4 22c5 0 5-8 10-8" fill="none" stroke="#7BE08A" stroke-width="4" stroke-linecap="round" stroke-dasharray="26 18"/><circle class="qg-fd" cx="23" cy="8" r="2.6" fill="#FF7A59"/></svg>`,
  // tuğla kırma
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><g fill="#FFD27A"><rect x="3" y="4" width="7" height="4" rx="1"/><rect class="qg-b1" x="11.5" y="4" width="7" height="4" rx="1"/><rect x="20" y="4" width="7" height="4" rx="1"/></g>
  <g fill="#E8855F"><rect class="qg-b2" x="3" y="9.5" width="7" height="4" rx="1"/><rect x="11.5" y="9.5" width="7" height="4" rx="1"/><rect x="20" y="9.5" width="7" height="4" rx="1"/></g>
  <circle class="qg-ball" cx="15" cy="22" r="2.2" fill="#fff"/><rect class="qg-pad" x="9" y="25.5" width="12" height="2.6" rx="1.3" fill="#fff"/></svg>`,
  // köstebek vur: delikten çıkan yüz ve inen çekiç
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><defs><clipPath id="qgMoC"><rect x="0" y="0" width="30" height="24.5"/></clipPath></defs>
  <ellipse cx="13" cy="24.5" rx="9" ry="2.8" fill="#0B1520" opacity=".75"/>
  <g clip-path="url(#qgMoC)"><g class="qg-mo"><circle cx="13" cy="19" r="5.6" fill="#F2C3A0"/><circle cx="11" cy="18.2" r=".95" fill="#2A1C14"/><circle cx="15" cy="18.2" r=".95" fill="#2A1C14"/><path d="M11 21.2q2 1.3 4 0" stroke="#2A1C14" stroke-width=".9" fill="none" stroke-linecap="round"/></g></g>
  <g class="qg-hm"><rect x="22.6" y="6" width="2.2" height="12" rx="1.1" fill="#C68A4E" transform="rotate(-28 23.7 18)"/><rect x="15.5" y="3" width="9" height="5" rx="1.6" fill="#E9EEF3" transform="rotate(-28 23.7 18)"/></g></svg>`,
  // uçan yelken: dalgada sallanan yelkenli
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><g class="qg-bt"><path d="M14 4L8 17h6z" fill="#FFFFFF"/><path d="M15.5 6.5l5.5 10.5h-5.5z" fill="#F08A5D"/><path d="M6.5 19h17l-2.4 3H8.9z" fill="#FFFFFF"/></g>
  <path class="qg-wv" d="M4 25q2.75-2.4 5.5 0t5.5 0 5.5 0 5.5 0" fill="none" stroke="#9CC3EA" stroke-width="2" stroke-linecap="round"/></svg>`,
  // zıpla kaç: engelin üstünden zıplayan top
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><path d="M2 25.5h26" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/>
  <circle class="qg-ob" cx="20" cy="22" r="3.4" fill="#E8855F"/><circle class="qg-rb" cx="10" cy="20.6" r="4.6" fill="#7BE08A"/></svg>`,
  // kule: üst üste bloklar, en üstteki kayarak oturur
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><rect x="7" y="22" width="16" height="4.4" rx="1" fill="#E8855F"/><rect x="8" y="17" width="14" height="4.4" rx="1" fill="#F2A65A"/>
  <rect x="9" y="12" width="12" height="4.4" rx="1" fill="#FFD27A"/><rect class="qg-tw" x="9" y="7" width="12" height="4.4" rx="1" fill="#7BE08A"/></svg>`,
  // paraşüt: süzülen renkli paraşüt ve altta dalga
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><g class="qg-pc"><path d="M5 11a10 7 0 0 1 20 0z" fill="#E0603F"/><path d="M11.7 11a3.3 7 0 0 1 6.6 0z" fill="#FFFFFF"/>
  <path d="M5.5 11l8 8M24.5 11l-8 8M15 11v7" stroke="rgba(255,255,255,.8)" stroke-width=".8"/><circle cx="15" cy="20.5" r="2.8" fill="#F2C3A0"/></g>
  <path d="M3 26.5q3-2.2 6 0t6 0 6 0 6 0" fill="none" stroke="#9CC3EA" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  // kafa topu: koca kafalı adam topu kafasıyla sektirir
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><rect x="11.4" y="20" width="7.2" height="5.4" rx="2" fill="#E8704A"/><path d="M13 25v3M17 25v3" stroke="#FFF" stroke-width="1.8" stroke-linecap="round"/>
  <g class="qg-kh"><circle cx="15" cy="15.4" r="5.8" fill="#F2C3A0"/><circle cx="13" cy="14.8" r=".9" fill="#2A1C14"/><circle cx="17" cy="14.8" r=".9" fill="#2A1C14"/><path d="M13 17.7q2 1.4 4 0" stroke="#2A1C14" stroke-width=".9" fill="none" stroke-linecap="round"/></g>
  <circle class="qg-kb" cx="15" cy="6.4" r="3" fill="#FFF" stroke="#16283A" stroke-width=".8"/></svg>`,
  // poligon: gezinen nişan ve hedef tahtası
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="10.5" fill="#FFF"/><circle cx="15" cy="15" r="7.6" fill="#E0503A"/><circle cx="15" cy="15" r="4.8" fill="#FFF"/><circle cx="15" cy="15" r="2.2" fill="#E0503A"/>
  <g class="qg-cr" fill="none" stroke="#FFD27A" stroke-width="1.7" stroke-linecap="round"><circle cx="15" cy="15" r="4.6"/><path d="M15 7.6v4M15 18.4v4M7.6 15h4M18.4 15h4"/></g></svg>`,
  // dediğimi yap: yüzlü düğme ve etrafında dolan halka
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2.6" stroke-dasharray="3.2 1.5"/><circle class="qg-er" cx="15" cy="15" r="12" fill="none" stroke="#7BE08A" stroke-width="2.6" stroke-dasharray="3.2 1.5"/>
  <g class="qg-eb"><circle cx="15" cy="15" r="8" fill="#F2694B"/><circle cx="12.2" cy="13.8" r="1.5" fill="#FFF"/><circle cx="17.8" cy="13.8" r="1.5" fill="#FFF"/><circle cx="12.4" cy="14" r=".75" fill="#2A1610"/><circle cx="18" cy="14" r=".75" fill="#2A1610"/><path d="M12.2 17.8q2.8 2.2 5.6 0" stroke="#2A1610" stroke-width="1.1" fill="none" stroke-linecap="round"/></g></svg>`,
  // sapan: lastik gerilir, pul geçitten karşıya fırlar
  `<svg class="qg-i" viewBox="0 0 30 30" aria-hidden="true"><rect x="5.5" y="2.5" width="19" height="25" rx="3" fill="#E2BE8A" stroke="#6E3D1F" stroke-width="2"/><path d="M6.5 13.5h5M18.500 13.5h5" stroke="#6E3D1F" stroke-width="2.4"/>
  <path class="qg-sl" d="M6.500 21.500L15 21.500L23.500 21.500" stroke="#C8372A" stroke-width="1.5" fill="none" stroke-linejoin="round"/><circle class="qg-sp" cx="15" cy="18.700" r="2.600" fill="#F08A5D" stroke="#FFF" stroke-width=".7"/></svg>`,
];
const IKON_KEY = 'tayfa-qg-ikon';
let ikon = (() => { let last = -1; try { last = +(localStorage.getItem(IKON_KEY) ?? -1); } catch (_) { /* */ }
  let k = Math.floor(Math.random() * ICONS.length); if (k === last) k = (k + 1 + Math.floor(Math.random() * (ICONS.length - 1))) % ICONS.length;
  try { localStorage.setItem(IKON_KEY, String(k)); } catch (_) { /* */ } return k; })();
const iconHtml = () => `<span class="qg-ic">${ICONS.map((x, i) => x.replace('class="qg-i"', `class="qg-i ${i === ikon ? 'on' : ''}"`)).join('')}</span>`;
setInterval(() => {
  ikon = (ikon + 1) % ICONS.length;
  document.querySelectorAll('#qg-fab .qg-i').forEach((e, i) => e.classList.toggle('on', i === ikon));
}, 10000);
const GAMES = {
  yilan: ['🐍', 'Yılan', 'Yön tuşlarıyla oyna'], tugla: ['🧱', 'Tuğla kırma', 'Raketi sürükle'],
  kostebek: ['🔨', 'Köstebek vur', 'Arkadaşların yüzüne dokun'], yelken: ['⛵', 'Uçan yelken', 'Dokun, yüksel'], kosu: ['🏃', 'Zıpla kaç', 'Dokun, zıpla'],
  kule: ['🏗️', 'Kule', 'Tam üstüne bırak'], parasut: ['🪂', 'Paraşüt', 'Tekneye indir'],
  kafa: ['⚽', 'Kafa topu', 'Üst üste galibiyet'], poligon: ['🎯', 'Poligon', 'Nişan al, vur'],
  emir: ['🔴', 'Dediğimi Yap', 'Tek düğme, bin emir'], sapan: ['🏹', 'Sapan', 'Lastiği ger, karşıya geçir'],
};
const FULL = new Set(['yilan', 'parasut', 'tugla']);
const Q = { rec: null, recAt: 0, mode: null, el: null, raf: 0, stop: null, score: 0, beat: 0, paused: false, over: false };

const allowed = () => S.ctx.status === 'active';
const onHome = () => S.view === 'main' && S.tab === 'home';
const rotated = () => /\brot-[lr]\b/.test(document.documentElement.className);
export const isPlaying = () => !!Q.mode || Kafa.isOpen() || Poligon.isOpen() || Emir.isOpen() || Sapan.isOpen();
export const recordOf = (g) => Q.rec?.[g]?.score || 0;
export const recordUser = (g) => Q.rec?.[g]?.user_id || null;
export const recValue = (k) => +(Q.rec?.[k] || 0);
export function setRecords(r) { if (r) { Q.rec = r; Q.recAt = Date.now(); } }

// ---- düğme ve seçim penceresi
export function mountFab() {
  if (!allowed() || !onHome()) return;
  const scr = document.querySelector('#app > .screen'); if (!scr || scr.querySelector('#qg-fab')) return;
  const b = document.createElement('button');
  b.id = 'qg-fab'; b.className = 'qg-fab'; b.setAttribute('aria-label', 'Hızlı oyun'); b.innerHTML = iconHtml();
  scr.appendChild(b);
  b.onclick = (e) => { e.stopPropagation(); togglePicker(); };
  loadRecords();
}
function loadRecords(force) {
  if (!force && Date.now() - Q.recAt < 60000) return Promise.resolve(Q.rec);
  Q.recAt = Date.now();
  return rpc('quick_records').then((r) => { Q.rec = r || {}; drawPicker(); drawHud(); return Q.rec; }).catch(() => Q.rec);
}
// Rekor sütunu her satırda aynı yerde: fotoğraflar alt alta, ad fotoğrafın sağında sola yaslı, puan en sağda sağa yaslı
const recHtml = (g) => {
  const r = Q.rec?.[g];
  if (!r || !r.user_id) return '<span class="qg-rec none">Rekor yok</span>';
  const ad = String(nameOf(r.user_id) || '').split(' ')[0];
  return `<span class="qg-rec">${avatar(nameOf(r.user_id), r.user_id)}<i>${esc(ad)}</i><b>${r.score}</b></span>`;
};
function drawPicker() {
  const p = document.getElementById('qg-pick'); if (!p) return;
  p.innerHTML = '<div class="qg-ph"><span></span><span>Bu haftanın rekoru</span></div>'
    + Object.entries(GAMES).map(([k, [e, t, d]]) => `<button data-qg="${k}"><em>${e}</em><span class="g"><b>${t}</b><span>${d}</span></span>${recHtml(k)}</button>`).join('');
  p.querySelectorAll('[data-qg]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); start(b.dataset.qg); });
}
function closePicker() { document.getElementById('qg-pick')?.remove(); document.removeEventListener('pointerdown', outside, true); }
function outside(e) { if (!e.target.closest?.('#qg-pick, #qg-fab')) closePicker(); }
function togglePicker() {
  if (document.getElementById('qg-pick')) { closePicker(); return; }
  const scr = document.querySelector('#app > .screen'); if (!scr) return;
  const p = document.createElement('div'); p.id = 'qg-pick'; p.className = 'qg-pick';
  scr.appendChild(p); drawPicker();
  document.addEventListener('pointerdown', outside, true);
  loadRecords(true);
}

// ---- oyun alanı
function start(mode) {
  closePicker();
  if (mode === 'kafa') { Kafa.menu(); return; }
  if (mode === 'poligon') { Poligon.open(); return; }
  if (mode === 'emir') { Emir.open(); return; }
  if (mode === 'sapan') { Sapan.menu(); return; }
  if (rotated()) { toast('Oynamak için telefonu dik tut'); return; }
  const card = document.getElementById('word-card') || document.querySelector('.home-top');
  const bar = document.querySelector('#app .tabbar');
  const app = document.getElementById('app');
  if (!card || !bar) return;
  if (app) app.scrollTop = 0;
  window.scrollTo(0, 0);
  const top = Math.round(card.getBoundingClientRect().bottom + 10), bottom = Math.round(window.innerHeight - bar.getBoundingClientRect().top + 8);
  if (window.innerHeight - top - bottom < 220) { toast('Bu ekranda oyun için yer yok'); return; }
  end(true);
  const sh = Q.shield = document.createElement('div'); sh.id = 'qg-shield'; sh.className = 'qg-shield';
  document.body.appendChild(sh);
  // Yılan tam ekran açılır; oyun alanı yine ana sayfadaki alan kadardır (aynı kare sayısı ve boyu), yön tuşlarının üstünde durur
  const full = FULL.has(mode);
  Q.norm = full ? { W: window.innerWidth - 20, H: window.innerHeight - top - bottom - 32 } : null;
  const el = Q.el = document.createElement('div');
  el.id = 'qg'; el.className = 'qg-play' + (full ? ' qg-full' : '');
  if (!full) { el.style.top = `${top}px`; el.style.bottom = `${bottom}px`; }
  el.innerHTML = `<div class="qg-hud"><span class="qg-sc">Puan <b id="qg-sc">0</b></span><span class="qg-hr" id="qg-hr"></span><span class="grow"></span><button id="qg-x" aria-label="Oyunu kapat">✕</button></div>
    <canvas id="qg-cv"></canvas><div class="qg-ov" id="qg-ov"></div>`;
  document.body.appendChild(el);
  document.body.classList.add('qg-on');
  el.querySelector('#qg-x').onclick = () => close();
  Q.mode = mode; Q.score = 0; Q.over = false; Q.paused = false;
  drawHud();
  rpc('quick_start', { p_game: mode }).catch(() => {});
  beat(); clearInterval(Q.beat); Q.beat = setInterval(beat, 20000);
  document.addEventListener('visibilitychange', onVis);
  Q.w0 = window.innerWidth; window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize);
  run();
}
// Oyun açıkken sunucu telefona bildirim göndermez (kaçanlar zil kutusunda birikir)
function beat() { if (Q.mode && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); }
// Telefon yan çevrilirse ya da ekran boyutu değişirse alan artık doğru yerde değildir: oyun kapanır
function onResize() { if (Q.mode) setTimeout(() => { if (Q.mode && (rotated() || Math.abs(window.innerWidth - Q.w0) > 40)) close(); }, 400); }
function onVis() { if (document.hidden && Q.mode && !Q.over) pause(); }
function drawHud() {
  const h = document.getElementById('qg-hr'); if (!h || !Q.mode) return;
  const r = Q.rec?.[Q.mode];
  h.innerHTML = r && r.user_id ? `<small>REKOR</small>${avatar(nameOf(r.user_id), r.user_id)}<b>${r.score}</b>` : '<small>BU HAFTA REKOR YOK</small>';
}
function setScore(v) { Q.score = v; const s = document.getElementById('qg-sc'); if (s) s.textContent = v; }
function overlay(html) { const o = document.getElementById('qg-ov'); if (!o) return null; o.innerHTML = html; o.classList.add('on'); return o; }
function pause() {
  if (Q.paused || Q.over) return; Q.paused = true;
  const o = overlay('<h3>Duraklatıldı</h3><div><button class="p" id="qg-go">Devam et</button><button class="s" id="qg-cl">Kapat</button></div>');
  if (o) { o.querySelector('#qg-go').onclick = () => { o.classList.remove('on'); Q.paused = false; Q.resume?.(); }; o.querySelector('#qg-cl').onclick = () => close(); }
}
function gameOver() {
  if (Q.over) return; Q.over = true;
  cancelAnimationFrame(Q.raf); Q.raf = 0;
  const mode = Q.mode, score = Q.score, old = Q.rec?.[mode]?.score || 0, mine = Q.rec?.['my_' + mode] || 0;
  const nr = score > old ? '<span class="nr">Yeni rekor! 🎉</span>' : score > mine && score > 0 ? '<span class="nr">Kendi en iyin</span>' : '';
  const o = overlay(`<h3>Oyun bitti</h3><p><b>${score}</b> puan</p>${nr}<div><button class="p" id="qg-again">Tekrar</button><button class="s" id="qg-cl">Kapat</button></div>`);
  if (o) { o.querySelector('#qg-again').onclick = () => start(mode); o.querySelector('#qg-cl').onclick = () => close(); }
  navigator.vibrate?.(score > old ? [30, 50, 30] : 25);
  if (score > 0) rpc('quick_score', { p_game: mode, p_score: score }).then((r) => { if (r) { Q.rec = r; Q.recAt = Date.now(); drawHud(); } }).catch(() => {});
}
function end(silent) {
  cancelAnimationFrame(Q.raf); Q.raf = 0;
  try { Q.stop?.(); } catch (_) { /* */ } Q.stop = null; Q.resume = null;
  clearInterval(Q.beat); Q.beat = 0;
  document.removeEventListener('visibilitychange', onVis);
  window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize);
  Q.el?.remove(); Q.el = null; Q.shield?.remove(); Q.shield = null;
  const was = Q.mode; Q.mode = null;
  document.body.classList.remove('qg-on');
  if (was && !silent) rpc('set_presence_place', { p_place: null }).catch(() => {});
}
export function close() { closePicker(); end(false); }
// Ana sayfadan çıkıldıysa (başka sekme, oyun ekranı…) ya da telefon yan çevrildiyse oyun kapanır
export function sync() {
  if (Q.mode && (!onHome() || rotated())) close();
  if (!onHome()) closePicker();
}

// Kişinin fotoğrafından küçük yuvarlak: bir kez hazırlanır, oyun her karede yalnız bu hazır kopyayı çizer (yavaşlatmaz).
// Fotoğrafı yoksa (ya da yüklenene kadar) renkli zeminde baş harfi görünür.
const SP_COL = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function sprite(uid, px) {
  const k = 2, c = document.createElement('canvas'); c.width = c.height = Math.round(px * k);
  const x = c.getContext('2d'); x.scale(k, k);
  let h = 0; for (const ch of String(uid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  x.fillStyle = SP_COL[h % SP_COL.length]; x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.fill();
  x.fillStyle = '#FFF'; x.font = `700 ${Math.round(px * .5)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(String(nameOf(uid) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR'), px / 2, px / 2 + px * .04);
  const u = faceHidden(uid) ? '' : faceUrl(uid);
  if (u) { const im = new Image(); im.onload = () => { try { x.clearRect(0, 0, px, px); x.save(); x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.clip(); x.drawImage(im, 0, 0, px, px); x.restore(); } catch (_) { /* */ } }; im.src = u; }
  return c;
}
// Yuvarlağı ince beyaz kenarıyla çizer
function face(cx, sp, x, y, d) { cx.drawImage(sp, x - d / 2, y - d / 2, d, d); cx.strokeStyle = 'rgba(255,255,255,.95)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(x, y, d / 2, 0, 7); cx.stroke(); }
export const debugState = () => Q.dbg || null; // deneme için: oyunun o anki durumu
function run() {
  const cv = document.getElementById('qg-cv'), el = Q.el; if (!cv || !el) return;
  const W = el.clientWidth, H = el.clientHeight - (el.querySelector('.qg-hud')?.offsetHeight || 32), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const guard = () => { if (!document.getElementById('word-card') && !document.querySelector('.home-top')) { close(); return false; } return !!Q.mode; };
  // Dokunma: iPhone yukarı-aşağı kaydırmayı "sayfa kaydırma" sanıp oyundan geri alıyordu. Bu yüzden dokunuşlar
  // doğrudan (pasif olmayan) dokunma olaylarıyla alınır ve tarayıcıya bırakılmaz. Fare için işaretçi olayları kullanılır.
  const In = { down: null, move: null, up: null };
  const at = (c) => { const r = cv.getBoundingClientRect(); return { x: c.clientX - r.left, y: c.clientY - r.top }; };
  let tid = null;
  // (dokunma listesi "for…of" ile gezilmez: iPhone'un tarayıcısı bunu desteklemeyebiliyor ve sürükleme hiç algılanmıyordu)
  const find = (list) => { for (let i = 0; i < list.length; i++) if (list[i].identifier === tid) return list[i]; return null; };
  const tStart = (e) => {
    if (e.target.closest && e.target.closest('button')) return; // ✕, Tekrar, Kapat normal dokunuşla çalışır
    if (e.cancelable) e.preventDefault();
    if (tid != null && e.touches.length > 1) return;
    const t = e.changedTouches[0]; tid = t.identifier; In.down?.(at(t));
  };
  const tMove = (e) => { if (e.cancelable) e.preventDefault(); const t = find(e.changedTouches); if (t) In.move?.(at(t)); };
  const tEnd = (e) => { const t = find(e.changedTouches); if (t || e.touches.length === 0) { tid = null; In.up?.(t ? at(t) : null); } };
  // oyun alanı ve onu çevreleyen kalkan: ekranın neresinde sürüklenirse sürüklensin oyuna gider
  for (const host of [el, Q.shield]) {
    if (!host) continue;
    host.addEventListener('touchstart', tStart, { passive: false });
    host.addEventListener('touchmove', tMove, { passive: false });
    host.addEventListener('touchend', tEnd); host.addEventListener('touchcancel', tEnd);
  }
  let mdown = false;
  const pDown = (e) => { if (e.pointerType === 'touch' || (e.target.closest && e.target.closest('button'))) return; mdown = true; In.down?.(at(e)); };
  const pMove = (e) => { if (e.pointerType === 'touch' || !mdown) return; In.move?.(at(e)); };
  const pUp = (e) => { if (e.pointerType === 'touch' || !mdown) return; mdown = false; In.up?.(at(e)); };
  for (const host of [el, Q.shield]) { if (!host) continue; host.addEventListener('pointerdown', pDown); host.addEventListener('pointermove', pMove); host.addEventListener('pointerup', pUp); host.addEventListener('pointercancel', pUp); }
  ({ yilan: snake, tugla: brick, kostebek: mole, yelken: sail, kosu: runner, kule: tower, parasut: chute }[Q.mode] || snake)(cv, cx, W, H, In, guard);
}

// Tam ekran oyunların (Yılan, Paraşüt) ortak yerleşimi: oyun alanı ana sayfadaki alanın ölçüsündedir (Yılan ızgarasıyla aynı
// kare sayısı ve boyu). Yön tuşlarının yeri sağ alttadır; tuşlar başparmağa rahat gelsin diye alttan 70 px kadar yukarı alınır,
// oyun alanı da tuşlarla arasındaki mesafeyi koruyarak aynı ölçüde yukarı kayar. Yer yetmezse daha az yukarı çıkar.
// Paraşüt'te tuş yoktur ama alan aynı yerdedir; alttaki boş yere dokunmak da oyuna gider.
function fullLayout(cv, NW, NH) {
  const C = Math.max(16, Math.min(22, Math.floor(NW / 18))), cols = Math.floor(NW / C);
  const cr = cv.getBoundingClientRect(), W = cr.width, H = cr.height;
  const rows = Math.min(Math.floor(NH / C), Math.floor(H / C)), fw = cols * C, fh = rows * C, ox = (W - fw) / 2;
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:var(--safe-bottom);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe); const sb = probe.offsetHeight || 0; probe.remove();
  const PAD = 134, ZONE = 14, GAP = 10, BASE = 22, RAISE = 70;
  const avail = H - sb - BASE - PAD - ZONE - GAP; // tuşlar en alttayken alanın bitebileceği en alt nokta
  if (fh > avail) return { C, cols, rows, ox, oy: Math.max(0, (H - fh) / 2), fw, fh, padIn: true, padBottom: null };
  const oyBase = Math.max(8, (avail - fh) / 2), Rz = Math.max(0, Math.min(RAISE, oyBase - 8));
  // Tuşlar ayrıca 2 tuş boyu (84 px) daha yukarı çıkar, oyun alanı yerinde kalır; tuşlar alana değmeyecek kadar çıkar
  const oy = oyBase - Rz, padTop0 = H - (sb + BASE + Rz) - PAD, extra = Math.max(0, Math.min(84, padTop0 - ZONE - GAP - (oy + fh)));
  return { C, cols, rows, ox, oy, fw, fh, padIn: false, padBottom: sb + BASE + Rz + extra };
}

// ---- Yılan: ızgarada adım adım ilerler, adımlar arası kaydırılarak çizilir (akıcı görünür)
function snake(cv, cx, W, H, In, guard) {
  // Izgara ana sayfadaki oyun alanının ölçüsüyle kurulur (tam ekranda da kare sayısı ve kare boyu aynı kalır)
  const NW = Q.norm?.W || W, NH = Q.norm?.H || H;
  const C = Math.max(16, Math.min(22, Math.floor(NW / 18))), cols = Math.floor(NW / C), rows = Math.min(Math.floor(NH / C), Math.floor(H / C));
  let ox = (W - cols * C) / 2, oy = (H - rows * C) / 2, padIn = true;
  const rnd = (n) => Math.floor(Math.random() * n);
  let s = [{ x: 6, y: Math.floor(rows / 2) }, { x: 5, y: Math.floor(rows / 2) }, { x: 4, y: Math.floor(rows / 2) }], prev = s.map((q) => ({ ...q }));
  let d = { x: 1, y: 0 }, queue = [], stepMs = 150, acc = 0, last = 0, eaten = 0;
  // Baş: oynayanın fotoğrafı. Yemler: sırayla gruptaki diğer kullanıcılar (bitince baştan)
  const HD = Math.round(C * 1.4), FD = Math.round(C * 1.2);
  const headSp = sprite(me(), HD);
  const others = activeMembers().filter((m) => m.user_id !== me()).sort((a, b) => a.display_name.localeCompare(b.display_name, 'tr')).map((m) => sprite(m.user_id, FD));
  let fi = -1;
  // Engeller: 15 saniyede bir, rastgele bir yerde diğer kullanıcılardan birinin büyük fotoğrafı (3 × 3 kare) belirir.
  // 2 saniyede yavaşça koyulaşır ve o sürede zararsızdır; tam belirince çarpan yanar. Aynı anda en çok 4 engel:
  // beşincisi gelirken en eskisi silinir. Yılanın üstüne, başının yakınına, yemin ve yön tuşlarının üstüne çıkmaz.
  const OB = 3, OB_EVERY = 15000, OB_IN = 2000, OB_OUT = 900, OB_MAX = 4;
  const otherIds = activeMembers().filter((m) => m.user_id !== me()).sort((a, b) => a.display_name.localeCompare(b.display_name, 'tr')).map((m) => m.user_id);
  const obSp = otherIds.map((u) => sprite(u, OB * C - 4));
  let obs = [], oi = 0, gt = 0, nextOb = OB_EVERY;
  const padCells = Math.ceil(166 / C); // sağ alt köşedeki yön tuşlarının (geniş dokunma alanıyla) kapladığı yer
  const inPad = (x, y) => padIn && x >= cols - padCells && y >= rows - padCells;
  const inOb = (x, y, solidOnly) => obs.some((o) => !o.out && (!solidOnly || gt - o.t >= OB_IN) && x >= o.x && x < o.x + OB && y >= o.y && y < o.y + OB);
  const spawnOb = () => {
    for (let k = 0; k < 80; k++) {
      const x = rnd(cols - OB + 1), y = rnd(rows - OB + 1), h = s[0];
      const near = (qx, qy, m) => qx >= x - m && qx < x + OB + m && qy >= y - m && qy < y + OB + m;
      if (near(h.x, h.y, 4) || near(f.x, f.y, 1) || s.some((q) => near(q.x, q.y, 0))) continue;
      if (inPad(x + OB - 1, y + OB - 1) || obs.some((o) => !o.out && Math.abs(o.x - x) < OB + 1 && Math.abs(o.y - y) < OB + 1)) continue;
      obs.push({ x, y, t: gt, sp: obSp.length ? obSp[oi++ % obSp.length] : null });
      const live = obs.filter((o) => !o.out);
      if (live.length > OB_MAX) { live[0].out = gt; }
      return;
    }
  };
  const food = () => { let p, n = 0; do { p = { x: rnd(cols), y: rnd(rows) }; } while (++n < 400 && (s.some((q) => q.x === p.x && q.y === p.y) || inOb(p.x, p.y) || inPad(p.x, p.y))); fi++; return p; };
  let f = food();
  const turn = (x, y) => { const l = queue.length ? queue[queue.length - 1] : d; if ((x === -l.x && y === -l.y) || (x === l.x && y === l.y) || queue.length > 2) return; queue.push({ x, y }); };
  const step = () => {
    if (queue.length) d = queue.shift();
    // Kenara çarpınca oyun bitmez: yılan karşı kenardan çıkar. Kendine ya da engele çarparsa biter.
    const h = { x: (s[0].x + d.x + cols) % cols, y: (s[0].y + d.y + rows) % rows };
    if (s.slice(0, -1).some((q) => q.x === h.x && q.y === h.y) || inOb(h.x, h.y, true)) return false;
    prev = s.map((q) => ({ ...q }));
    s.unshift(h);
    if (h.x === f.x && h.y === f.y) { eaten++; setScore(Q.score + 10); f = food(); prev.push({ ...prev[prev.length - 1] }); if (eaten % 5 === 0) stepMs = Math.max(90, stepMs - 8); navigator.vibrate?.(8); }
    else s.pop();
    return true;
  };
  // Kenardan geçiş: parça kısa yoldan (kenarın dışına doğru) kayar; taşan kısmı karşı kenarda da çizilir, alan dışı kırpılır
  const wrapD = (v, n) => (v > n / 2 ? v - n : v < -n / 2 ? v + n : v);
  const lerp = (a, b, t) => ({ x: a.x + wrapD(b.x - a.x, cols) * t, y: a.y + wrapD(b.y - a.y, rows) * t });
  const ghosts = (x, y) => { const xs = [x], ys = [y]; if (x < 0) xs.push(x + cols); else if (x > cols - 1) xs.push(x - cols); if (y < 0) ys.push(y + rows); else if (y > rows - 1) ys.push(y - rows); const o = []; for (const gx of xs) for (const gy of ys) o.push([gx, gy]); return o; };
  const draw = (t) => {
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = 'rgba(255,255,255,.035)';
    for (let i = 0; i < cols; i++) for (let j = (i % 2); j < rows; j += 2) cx.fillRect(ox + i * C, oy + j * C, C, C);
    cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = 1; cx.strokeRect(ox + .5, oy + .5, cols * C - 1, rows * C - 1);
    for (const o of obs) { // engel: belirirken soluk ve kesik çizgili (uyarı), tam belirince kırmızı kenarlı
      const age = gt - o.t, a = o.out ? Math.max(0, 1 - (gt - o.out) / OB_OUT) : Math.min(1, age / OB_IN), solid = !o.out && age >= OB_IN;
      const mx = ox + (o.x + OB / 2) * C, my = oy + (o.y + OB / 2) * C, d = OB * C - 4;
      cx.globalAlpha = solid ? 1 : .12 + a * .6;
      if (o.sp) cx.drawImage(o.sp, mx - d / 2, my - d / 2, d, d); else { cx.fillStyle = '#7A2E2E'; cx.beginPath(); cx.arc(mx, my, d / 2, 0, 7); cx.fill(); }
      cx.globalAlpha = solid ? 1 : .35 + a * .5;
      cx.strokeStyle = solid ? '#FF5A5F' : '#FFD27A'; cx.lineWidth = solid ? 3 : 2; cx.setLineDash(solid ? [] : [5, 5]);
      cx.beginPath(); cx.arc(mx, my, d / 2, 0, 7); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
    }
    const fx = ox + f.x * C + C / 2, fy = oy + f.y * C + C / 2;
    if (others.length) face(cx, others[fi % others.length], fx, fy, FD);
    else { cx.fillStyle = '#FF7A59'; cx.beginPath(); cx.arc(fx, fy, C * .34, 0, 7); cx.fill(); }
    cx.save(); cx.beginPath(); cx.rect(ox, oy, cols * C, rows * C); cx.clip();
    cx.fillStyle = '#7BE08A';
    for (let i = s.length - 1; i >= 1; i--) {
      const a = prev[i] || s[i], b = s[i], p = lerp(a, b, t);
      for (const [x, y] of ghosts(p.x, p.y)) { cx.beginPath(); cx.arc(ox + x * C + C / 2, oy + y * C + C / 2, C * .43, 0, 7); cx.fill(); }
    }
    { const a = prev[0] || s[0], b = s[0], p = lerp(a, b, t); for (const [x, y] of ghosts(p.x, p.y)) face(cx, headSp, ox + x * C + C / 2, oy + y * C + C / 2, HD); cx.restore(); Q.dbg = { hx: ox + b.x * C + C / 2, hy: oy + b.y * C + C / 2, fx, fy, n: s.length, foods: others.length, fi, gt, C, ox, oy, cols, rows, obs: obs.map((o) => ({ x: o.x, y: o.y, solid: !o.out && gt - o.t >= OB_IN, out: !!o.out, age: Math.round(gt - o.t) })) }; }
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const el = Math.min(100, now - last); acc += el; last = now; gt += el;
    if (gt >= nextOb) { nextOb += OB_EVERY; spawnOb(); }
    if (obs.length && obs[0].out && gt - obs[0].out > OB_OUT) obs.shift();
    while (acc >= stepMs) { acc -= stepMs; if (!step()) { draw(1); gameOver(); return; } }
    draw(acc / stepMs);
    Q.raf = requestAnimationFrame(loop);
  };
  // Yılan yalnız yön tuşlarıyla (ve klavyenin ok tuşlarıyla) döner; oyun alanına dokunmak ya da kaydırmak bir şey yapmaz
  In.down = In.move = In.up = null;
  const key = (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); turn(m[0], m[1]); } };
  window.addEventListener('keydown', key);
  // Yön tuşları (sağ alt köşe): yarı saydam, yılan altından geçerken görünür. Dokunma alanı tuşlardan geniştir: tuş grubunun
  // karesi (kenarlardan 14 px taşarak) köşegenlerle dört bölgeye ayrılır; neresine dokunulursa en yakın yön çalışır. Parmak
  // kaldırılmadan başka bölgeye kaydırılırsa yılan o yöne de döner.
  const pad = document.createElement('div'); pad.className = 'qg-dp';
  pad.innerHTML = [['u', 0, -1, 'Yukarı'], ['l', -1, 0, 'Sol'], ['r', 1, 0, 'Sağ'], ['d', 0, 1, 'Aşağı']].map(([k, x, y, t]) => `<button class="qg-k qg-k${k}" data-x="${x}" data-y="${y}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('');
  Q.el.appendChild(pad);
  if (Q.norm) {
    const L = fullLayout(cv, Q.norm.W, Q.norm.H);
    ox = L.ox; oy = L.oy; padIn = L.padIn;
    if (L.padBottom != null) pad.style.bottom = Math.round(L.padBottom) + 'px';
  } else { // Tuşlar oyun karesinin (çizgili ızgaranın) içinde kalır: ızgaranın sağ ve alt kenarından 10 px içeride
    const er = Q.el.getBoundingClientRect(), cr = cv.getBoundingClientRect(), IN = 10;
    pad.style.right = Math.round(er.right - cr.right + ox + IN) + 'px'; pad.style.bottom = Math.round(er.bottom - cr.bottom + oy + IN) + 'px';
  }
  if (padIn && Q.norm) { const er = Q.el.getBoundingClientRect(), cr = cv.getBoundingClientRect(); pad.style.right = Math.round(er.right - cr.right + ox + 10) + 'px'; pad.style.bottom = Math.round(er.bottom - cr.bottom + oy + 10) + 'px'; }
  pad.insertAdjacentHTML('beforeend', '<span class="qg-dpz" aria-hidden="true"></span>');
  const zone = pad.querySelector('.qg-dpz'), btn = { u: pad.querySelector('.qg-ku'), d: pad.querySelector('.qg-kd'), l: pad.querySelector('.qg-kl'), r: pad.querySelector('.qg-kr') };
  let padDir = null, padId = null;
  const dirAt = (x, y) => { const b = pad.getBoundingClientRect(), dx = x - (b.left + b.width / 2), dy = y - (b.top + b.height / 2); return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u'); };
  const press = (k) => {
    if (k === padDir) return; padDir = k;
    Object.values(btn).forEach((b) => b.classList.remove('on')); btn[k]?.classList.add('on');
    turn(...{ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[k]);
  };
  const release = () => { padDir = null; padId = null; Object.values(btn).forEach((b) => b.classList.remove('on')); };
  const pt = (list) => { for (let i = 0; i < list.length; i++) if (padId == null || list[i].identifier === padId) return list[i]; return null; };
  zone.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0]; padId = t.identifier; padDir = null; press(dirAt(t.clientX, t.clientY)); }, { passive: false });
  zone.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); const t = pt(e.changedTouches); if (t) press(dirAt(t.clientX, t.clientY)); }, { passive: false });
  zone.addEventListener('touchend', (e) => { e.stopPropagation(); release(); });
  zone.addEventListener('touchcancel', release);
  let mDown = false;
  zone.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.stopPropagation(); mDown = true; padDir = null; press(dirAt(e.clientX, e.clientY)); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || !mDown) return; press(dirAt(e.clientX, e.clientY)); });
  window.addEventListener('pointerup', release);
  const relUp = () => { mDown = false; }; window.addEventListener('pointerup', relUp);
  Q.stop = () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerup', release); window.removeEventListener('pointerup', relUp); pad.remove(); };
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  draw(1); Q.raf = requestAnimationFrame(loop);
}

// ---- Tuğla kırma: hareket saniyeye göre hesaplanır (60 ve 120 Hz ekranda aynı hız), top küçük adımlarla ilerler.
// Her 6 tuğlada bir kapsül düşer: yeşil (+) raketi %25 büyütür, kırmızı (−) %25 küçültür (kırmızı biraz daha sık); etki 12 sn sürer.
// Top zamanla hızlanır: her 10 saniyede %5,5, en fazla başlangıcın 1,6 katı. Topun içinde oynayanın fotoğrafı var.
function brick(cv, cx, W0, H0, In, guard) {
  // Tam ekran: alan Yılan'la aynı yerde ve boyda; altındaki boş yerde de sürükleme çalışır
  const L = Q.norm ? fullLayout(cv, Q.norm.W, Q.norm.H) : null;
  const W = L ? L.fw : W0, H = L ? L.fh : H0, OX = L ? L.ox : 0, OY = L ? L.oy : 0;
  const pw0 = Math.round(W * .1584), ph = 9, py = H - 26, r = 9, cols = 7, rowsN = 5, gap = 5, bw = (W - 20 - gap * (cols - 1)) / cols, bh = 14;
  const COL = ['#FFD27A', '#F2A65A', '#E8855F', '#7BE08A', '#9CC3EA'];
  const sp0 = Math.max(322, H * .768), spMax = sp0 * 1.6, FX_MS = 12000;
  const ballSp = sprite(me(), r * 2), PITCH = bh + gap;
  let pf = 1, pw = pw0, fxLeft = 0, fxKind = 0; // pf: raket katsayısı (0,5 … 1,5); pw: çizilen genişlik (yumuşak geçer)
  let px = W / 2, bx = W / 2, by = py - 40, sp = sp0, vx = sp * .45, vy = -sp * .89, bricks = [], caps = [], broken = 0, last = 0, held = true, tick = 0;
  // Tuğlalar sabit durmaz: yavaşça aşağı iner (bir sıra boyu yaklaşık 8 sn), üstten yeni sıra gelir. Raket hizasına inen olursa oyun biter.
  let topY = 16, rowNo = 0, fall = 0, lowY = 0;
  const row = (y) => { const c = COL[rowNo++ % COL.length]; for (let i = 0; i < cols; i++) bricks.push({ x: 10 + i * (bw + gap), y, c, a: 1 }); };
  const build = () => { bricks = []; topY = 16; for (let j = rowsN - 1; j >= 0; j--) row(16 + j * PITCH); };
  build();
  const setSpeed = (n) => { sp = Math.min(spMax, n); const k = Math.hypot(vx, vy) || 1; vx = vx / k * sp; vy = vy / k * sp; };
  const clampPx = () => { px = Math.max(pw / 2, Math.min(W - pw / 2, px)); };
  const rr = (x, y, w, h, q) => { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, q); else cx.rect(x, y, w, h); cx.fill(); };
  const drawIn = () => {
    for (const b of bricks) { if (!b.a) continue; cx.fillStyle = b.c; rr(b.x, b.y, bw, bh, 4); }
    for (const c of caps) { // kapsül: yeşil + (büyütür) / kırmızı − (küçültür)
      cx.fillStyle = c.k > 0 ? '#2FBF71' : '#E5484D'; rr(c.x - 13, c.y - 7, 26, 14, 7);
      cx.fillStyle = '#FFF'; cx.fillRect(c.x - 5, c.y - 1.2, 10, 2.4); if (c.k > 0) cx.fillRect(c.x - 1.2, c.y - 5, 2.4, 10);
    }
    cx.fillStyle = fxLeft > 0 ? (fxKind > 0 ? '#BFF5D0' : '#FFC9C9') : '#FFF'; rr(px - pw / 2, py, pw, ph, 4.5);
    if (fxLeft > 0) { cx.fillStyle = fxKind > 0 ? '#2FBF71' : '#E5484D'; rr(px - pw / 2, py + ph + 3, pw * (fxLeft / FX_MS), 2.5, 1.2); } // etkinin kalan süresi
    face(cx, ballSp, bx, by, r * 2);
    if (held) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.font = '600 13px system-ui, sans-serif'; cx.textAlign = 'center'; cx.fillText('Başlamak için dokun', W / 2, H * .6); }
  };
  const draw = () => {
    cx.clearRect(0, 0, W0, H0);
    if (L) {
      cx.fillStyle = 'rgba(255,255,255,.04)'; cx.fillRect(OX, OY, W, H);
      cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = 1; cx.strokeRect(OX + .5, OY + .5, W - 1, H - 1);
      label(cx, '↔  Raketi buradan da sürükleyebilirsin', W0 / 2, OY + H + (H0 - OY - H) / 2, 13, .32);
    }
    cx.save(); cx.translate(OX, OY); cx.beginPath(); cx.rect(0, 0, W, H); cx.clip();
    drawIn();
    cx.restore();
  };
  const sub = (dt) => {
    bx += vx * dt; by += vy * dt;
    if (bx < r) { bx = r; vx = Math.abs(vx); } if (bx > W - r) { bx = W - r; vx = -Math.abs(vx); } if (by < r) { by = r; vy = Math.abs(vy); }
    if (vy > 0 && by + r >= py && by + r <= py + ph + 8 && bx >= px - pw / 2 - r && bx <= px + pw / 2 + r) {
      const k = Math.max(-1, Math.min(1, (bx - px) / (pw / 2)));
      vx = k * sp * .86; vy = -Math.sqrt(Math.max(sp * sp * .2, sp * sp - vx * vx)); by = py - r;
    }
    for (const b of bricks) {
      if (!b.a || bx + r <= b.x || bx - r >= b.x + bw || by + r <= b.y || by - r >= b.y + bh) continue;
      b.a = 0; setScore(Q.score + 10); broken++;
      if (broken % 6 === 0) caps.push({ x: b.x + bw / 2, y: b.y + bh / 2, k: Math.random() < .4 ? 1 : -1 });
      // hangi yüzden çarptıysa o eksende seker
      const ovx = Math.min(bx + r - b.x, b.x + bw - (bx - r)), ovy = Math.min(by + r - b.y, b.y + bh - (by - r));
      if (ovx < ovy) vx = -vx; else vy = -vy;
      break;
    }
    if (!bricks.some((b) => b.a)) { build(); setSpeed(sp * 1.08); navigator.vibrate?.(20); }
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    pw += (pw0 * pf - pw) * Math.min(1, dt * 10); clampPx();
    if (held) { bx = px; by = py - r - 1; }
    else {
      const n = Math.max(1, Math.ceil(dt * sp / 4)); for (let i = 0; i < n; i++) sub(dt / n);
      tick += dt; if (tick >= 10) { tick -= 10; setSpeed(sp * 1.055); }
      // iniş: başta saniyede 2,4 piksel, oyun uzadıkça azıcık hızlanır (en çok 2 katı)
      fall += dt; const dv = 2.4 * Math.min(2, 1 + fall / 120) * dt;
      topY += dv; let low = 0;
      for (const b of bricks) { b.y += dv; if (b.a && b.y + bh > low) low = b.y + bh; }
      lowY = low;
      if (topY >= 16 + PITCH) { topY -= PITCH; bricks = bricks.filter((b) => b.a); row(topY); }
      if (low >= py - 2) { draw(); gameOver(); return; }
      if (fxLeft > 0) { fxLeft -= dt * 1000; if (fxLeft <= 0) { fxLeft = 0; pf = 1; } }
      for (let i = caps.length - 1; i >= 0; i--) {
        const c = caps[i]; c.y += 150 * dt;
        if (c.y + 7 >= py && c.y - 7 <= py + ph && Math.abs(c.x - px) <= pw / 2 + 13) { pf = Math.max(.5, Math.min(1.5, pf + .25 * c.k)); fxLeft = FX_MS; fxKind = pf === 1 ? 0 : (pf > 1 ? 1 : -1); if (!fxKind) fxLeft = 0; navigator.vibrate?.(c.k > 0 ? 12 : [20, 30, 20]); caps.splice(i, 1); }
        else if (c.y > H + 10) caps.splice(i, 1);
      }
    }
    Q.dbg = { topY, low: lowY, n: bricks.length, bx, by, px, pw, pf, sp, sp0, caps: caps.map((c) => ({ x: c.x, y: c.y, k: c.k })), held, W, H, py };
    draw();
    if (by > H + 14) { gameOver(); return; }
    Q.raf = requestAnimationFrame(loop);
  };
  // Raket parmağın altına atlamaz: parmak ne kadar kayarsa o kadar kayar (ekranın neresinden sürüklenirse sürüklensin)
  let lx = null;
  In.down = (p) => { lx = p.x; if (held) { held = false; vx = (Math.random() < .5 ? -1 : 1) * sp * .45; vy = -sp * .89; } };
  In.move = (p) => { if (lx == null) { lx = p.x; return; } px += (p.x - lx) * 1.15; lx = p.x; clampPx(); };
  In.up = () => { lx = null; };
  const key = (e) => { if (e.key === 'ArrowLeft') { px -= 26; clampPx(); e.preventDefault(); } if (e.key === 'ArrowRight') { px += 26; clampPx(); e.preventDefault(); } if (e.key === ' ' && held) { held = false; e.preventDefault(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => { window.removeEventListener('keydown', key); };
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}

// ---- ortak yardımcılar (yeni üç oyun)
const othersSp = (px) => {
  const ids = activeMembers().filter((m) => m.user_id !== me()).map((m) => m.user_id);
  return ids.map((u) => sprite(u, px));
};
const label = (cx, t, x, y, size = 13, a = .78) => { cx.fillStyle = `rgba(255,255,255,${a})`; cx.font = `600 ${size}px system-ui, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, x, y); };
function popText(list, x, y, t, col = '#FFD27A') { list.push({ x, y, t, col, a: 0 }); }
function drawPops(cx, list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; p.a += dt; p.y -= 40 * dt;
    const o = Math.max(0, 1 - p.a / .8); if (!o) { list.splice(i, 1); continue; }
    cx.globalAlpha = o; cx.fillStyle = p.col; cx.font = '800 16px system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(p.t, p.x, p.y); cx.globalAlpha = 1;
  }
}
// Kalpler çizilerek gösterilir (emoji değil): iPhone, tuvale çizilen emojinin genişliğini yanlış ölçüp kenardan kesiyordu
const heartPath = (cx, x, y, s) => { cx.beginPath(); cx.moveTo(x, y + s * .3); cx.bezierCurveTo(x, y - s * .05, x - s * .5, y - s * .05, x - s * .5, y + s * .28); cx.bezierCurveTo(x - s * .5, y + s * .55, x - s * .12, y + s * .72, x, y + s * .88); cx.bezierCurveTo(x + s * .12, y + s * .72, x + s * .5, y + s * .55, x + s * .5, y + s * .28); cx.bezierCurveTo(x + s * .5, y - s * .05, x, y - s * .05, x, y + s * .3); cx.closePath(); };
const hearts = (cx, n, max, W) => {
  const S = 16, gap = 4;
  for (let i = 0; i < max; i++) {
    const x = W - 10 - S / 2 - (max - 1 - i) * (S + gap), y = 7;
    heartPath(cx, x, y, S);
    if (i < n) { cx.fillStyle = '#FF5A5F'; cx.fill(); cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 1; cx.stroke(); }
    else { cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 1.4; cx.stroke(); }
  }
};

// ---- Köstebek vur: deliklerden arkadaşların yüzleri çıkar; kaçmadan dokun (+10). Kaçan yüz bir can götürür.
// 2 arkadaş yüzü kaçırırsan oyun biter. Arada senin yüzün (kırmızı çerçeveli) çıkar: ona 2 kez vurursan da biter; ilkinde uyarı çıkar.
// Oyun ilerledikçe yüzler daha sık çıkar, daha kısa kalır.
function mole(cv, cx, W, H, In, guard) {
  const rowsN = H > 330 ? 4 : 3, colsN = 3, cw = W / colsN, chh = H / rowsN;
  const D = Math.min(74, cw * .62, chh * .62);
  const holes = []; for (let j = 0; j < rowsN; j++) for (let i = 0; i < colsN; i++) holes.push({ x: cw * (i + .5), y: chh * (j + .5) + D * .38, f: null });
  const others = othersSp(Math.round(D)), mine = sprite(me(), Math.round(D));
  const pool = others.length ? others : [mine];
  const MAXL = 2, MAXS = 2, mini = sprite(me(), 18);
  let lives = MAXL, selfHits = 0, last = 0, t = 0, nextAt = .6, hits = 0, pops = [], started = false;
  const UP = .12;
  const spawn = () => {
    const free = holes.filter((h) => !h.f); if (!free.length) return;
    const h = free[Math.floor(Math.random() * free.length)];
    const self = others.length > 0 && Math.random() < .16;
    const life = Math.max(.55, 1.35 - hits * .012);
    h.f = { sp: self ? mine : pool[Math.floor(Math.random() * pool.length)], self, t: 0, life, hit: 0 };
  };
  const draw = () => {
    cx.clearRect(0, 0, W, H);
    for (const h of holes) {
      cx.fillStyle = 'rgba(0,0,0,.38)'; cx.beginPath(); cx.ellipse(h.x, h.y, D * .58, D * .18, 0, 0, 7); cx.fill();
      const f = h.f; if (!f) continue;
      const up = f.hit ? Math.max(0, 1 - f.hit / .18) : Math.min(1, f.t / UP, Math.max(0, (f.life - f.t) / UP));
      if (up <= 0) continue;
      cx.save(); cx.beginPath(); cx.rect(h.x - D, h.y - D * 1.6, D * 2, D * 1.6); cx.clip();
      const y = h.y + D * .55 - up * D * 1.05;
      face(cx, f.sp, h.x, y, D * (f.hit ? 1 - f.hit * .8 : 1));
      if (f.self) { cx.strokeStyle = '#E5484D'; cx.lineWidth = 3; cx.beginPath(); cx.arc(h.x, y, D / 2 + 2, 0, 7); cx.stroke(); }
      cx.restore();
      cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(h.x, h.y, D * .58, D * .18, 0, 0, Math.PI); cx.fill(); // deliğin ön kenarı
    }
    hearts(cx, lives, MAXL, W);
    if (others.length) { const x0 = W - 8 - MAXL * 20 - 34; face(cx, mini, x0, 15, 18); cx.fillStyle = selfHits ? '#FF8A8A' : 'rgba(255,255,255,.7)'; cx.font = '700 12px system-ui, sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillText(`${selfHits}/${MAXS}`, x0 + 12, 15); }
    if (!started) label(cx, 'Başlamak için dokun · kırmızı çerçeveli sensin, ona dokunma', W / 2, H - 14, 12);
  };
  const lose = () => { lives -= 1; navigator.vibrate?.(30); if (lives <= 0) return true; return false; };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (started) {
      t += dt;
      const busy = holes.filter((h) => h.f && !h.f.hit).length, maxN = 1 + Math.min(2, Math.floor(hits / 18));
      if (t >= nextAt && busy < maxN) { spawn(); nextAt = t + Math.max(.32, .95 - hits * .011) * (.7 + Math.random() * .6); }
      for (const h of holes) {
        const f = h.f; if (!f) continue;
        if (f.hit) { f.hit += dt; if (f.hit > .2) h.f = null; continue; }
        f.t += dt;
        if (f.t >= f.life) { h.f = null; if (!f.self && lose()) { draw(); gameOver(); return; } }
      }
    }
    Q.dbg = { holes: holes.map((h) => ({ x: h.x, y: h.y, on: !!(h.f && !h.f.hit && h.f.t > UP * .6), self: !!h.f?.self })), lives, selfHits, hits, D };
    draw(); drawPops(cx, pops, dt);
    Q.raf = requestAnimationFrame(loop);
  };
  In.down = (p) => {
    if (!started) { started = true; return; }
    let best = null, bd = 1e9;
    for (const h of holes) { const f = h.f; if (!f || f.hit || f.t < UP * .4) continue; const fy = h.y + D * .55 - D * 1.05, d = Math.hypot(p.x - h.x, p.y - fy); if (d < bd) { bd = d; best = h; } }
    if (!best || bd > D * .75) return;
    const f = best.f; f.hit = .001;
    if (f.self) {
      selfHits++; navigator.vibrate?.([30, 40, 30]);
      if (selfHits >= MAXS) { popText(pops, best.x, best.y - D, 'Yine kendine vurdun!', '#FF8A8A'); draw(); gameOver(); return; }
      popText(pops, W / 2, H * .45, 'Dikkat! Bir daha vurursan oyun biter', '#FF8A8A');
    }
    else { hits++; setScore(Q.score + 10); popText(pops, best.x, best.y - D * 1.1, '+10'); navigator.vibrate?.(8); }
  };
  In.move = In.up = null;
  Q.stop = null;
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}

// ---- Uçan yelken: dokununca yelkenli yükselir, bırakınca düşer; direklerin arasından geç (+10). Denize ya da direğe değersen biter.
// Yelkenin altında oynayanın fotoğrafı var; direkler sade.
function sail(cv, cx, W, H, In, guard) {
  const px = Math.round(W * .28), R = 15, sea = H - 22;
  const g = H * 2.3, flap = -H * .74;
  const mineSp = sprite(me(), R * 2);
  let y = H * .45, vy = 0, last = 0, started = false, pipes = [], t = 0, dist = 0, pops = [], wave = 0, tilt = 0;
  const gap0 = Math.max(118, H * .36), speed0 = Math.max(150, W * .44), spacing = Math.max(190, W * .62), pw = 46;
  const gapNow = () => Math.max(Math.max(96, H * .27), gap0 - Q.score * .35);
  const speedNow = () => Math.min(speed0 * 1.5, speed0 * (1 + Q.score / 900));
  const addPipe = (x) => { const gp = gapNow(), top = 24 + Math.random() * Math.max(10, sea - 24 - gp - 24); pipes.push({ x, top, gp, done: false }); };
  const rr = (x, y0, w, h, q) => { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y0, w, h, q); else cx.rect(x, y0, w, h); cx.fill(); };
  const boat = () => {
    cx.save(); cx.translate(px, y); cx.rotate(tilt);
    cx.fillStyle = '#FFFFFF'; cx.beginPath(); cx.moveTo(-2, -R - 18); cx.lineTo(-2, -R + 2); cx.lineTo(-16, -R + 2); cx.closePath(); cx.fill();
    cx.fillStyle = '#F08A5D'; cx.beginPath(); cx.moveTo(1, -R - 14); cx.lineTo(1, -R + 2); cx.lineTo(13, -R + 2); cx.closePath(); cx.fill();
    face(cx, mineSp, 0, 0, R * 2);
    cx.restore();
  };
  const draw = () => {
    cx.clearRect(0, 0, W, H);
    for (const p of pipes) {
      cx.fillStyle = '#8A5A2B'; rr(p.x, -6, pw, p.top + 6, 6); rr(p.x, p.top + p.gp, pw, sea - p.top - p.gp + 8, 6);
      cx.fillStyle = '#A8733F'; rr(p.x - 4, p.top - 12, pw + 8, 12, 4); rr(p.x - 4, p.top + p.gp, pw + 8, 12, 4);
    }
    // deniz
    cx.fillStyle = 'rgba(90,170,220,.35)'; cx.beginPath(); cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, sea + Math.sin((x + wave) / 22) * 3);
    cx.lineTo(W, H); cx.closePath(); cx.fill();
    boat();
    if (!started) label(cx, 'Başlamak için dokun · dokundukça yükselir', W / 2, H * .7, 13);
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    wave += dt * 60;
    if (started) {
      vy += g * dt; y += vy * dt; tilt = Math.max(-.45, Math.min(.6, vy / (H * 1.6)));
      if (y < R + 18) { y = R + 18; vy = Math.max(0, vy); }
      const sp = speedNow(); dist += sp * dt;
      for (const p of pipes) {
        p.x -= sp * dt;
        if (!p.done && p.x + pw < px - R) { p.done = true; setScore(Q.score + 10); popText(pops, px, y - 34, '+10'); navigator.vibrate?.(6); }
        // çarpışma: dairenin dikdörtgenlere en yakın noktası
        const hitRect = (x0, y0, x1, y1) => { const nx = Math.max(x0, Math.min(px, x1)), ny = Math.max(y0, Math.min(y, y1)); return Math.hypot(px - nx, y - ny) < R - 2; };
        if (hitRect(p.x, -10, p.x + pw, p.top) || hitRect(p.x, p.top + p.gp, p.x + pw, H)) { draw(); gameOver(); return; }
      }
      if (pipes.length && pipes[0].x + pw < -10) pipes.shift();
      if (!pipes.length || pipes[pipes.length - 1].x < W - spacing) addPipe(W + 10);
      if (y + R >= sea) { y = sea - R; draw(); gameOver(); return; }
    } else { y = H * .45 + Math.sin(now / 300) * 5; }
    Q.dbg = { y, vy, pipes: pipes.map((p) => ({ x: p.x, top: p.top, gp: p.gp })), px, R, sea, started };
    draw(); drawPops(cx, pops, dt);
    Q.raf = requestAnimationFrame(loop);
  };
  const up = () => { if (!started) { started = true; addPipe(W + 40); } vy = flap; navigator.vibrate?.(4); };
  In.down = up; In.move = In.up = null;
  const key = (e) => { if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); up(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => window.removeEventListener('keydown', key);
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}

// ---- Zıpla kaç: yuvarlanan sensin, karşından arkadaşların yüzleri gelir. Dokununca zıplarsın, havadayken bir kez daha
// dokunursan ikinci kez zıplarsın. Atlanan her yüz +10. Yüzler bazen ikişer gelir; hız zamanla artar.
function runner(cv, cx, W, H, In, guard) {
  const gy = Math.round(H * .8), R = 17, px = Math.round(W * .2);
  const g = H * 3.4, jump = -H * 1.12;
  const mineSp = sprite(me(), R * 2), others = othersSp(40), mine2 = sprite(me(), 40);
  const pool = others.length ? others : [mine2];
  let y = gy - R, vy = 0, jumps = 0, last = 0, started = false, obs = [], rot = 0, gap = 0, pops = [], dots = [];
  for (let i = 0; i < 14; i++) dots.push({ x: Math.random() * W, y: gy + 8 + Math.random() * (H - gy - 12), s: 1 + Math.random() * 2 });
  const sp0 = Math.max(190, W * .58);
  const speedNow = () => Math.min(sp0 * 2, sp0 * (1 + Q.score / 700));
  const add = () => {
    const n = Q.score >= 60 && Math.random() < .3 ? 2 : 1, r = 14 + Math.random() * 6;
    for (let i = 0; i < n; i++) obs.push({ x: W + 30 + i * r * 2.1, r, sp: pool[Math.floor(Math.random() * pool.length)], done: false, spin: 0 });
    gap = W * (.55 + Math.random() * .5) + (n - 1) * 40;
  };
  const draw = () => {
    cx.clearRect(0, 0, W, H);
    cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, gy); cx.lineTo(W, gy); cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.18)'; for (const d of dots) { cx.beginPath(); cx.arc(d.x, d.y, d.s, 0, 7); cx.fill(); }
    for (const o of obs) { cx.save(); cx.translate(o.x, gy - o.r); cx.rotate(o.spin); face(cx, o.sp, 0, 0, o.r * 2); cx.restore(); }
    cx.save(); cx.translate(px, y); cx.rotate(rot); face(cx, mineSp, 0, 0, R * 2); cx.restore();
    if (!started) label(cx, 'Başlamak için dokun · havadayken bir kez daha zıplayabilirsin', W / 2, H * .35, 12);
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    if (started) {
      const sp = speedNow();
      vy += g * dt; y += vy * dt; if (y >= gy - R) { y = gy - R; vy = 0; jumps = 0; }
      rot += sp * dt / R;
      for (const d of dots) { d.x -= sp * dt; if (d.x < -4) d.x += W + 8; }
      gap -= sp * dt; if (gap <= 0) add();
      for (const o of obs) {
        o.x -= sp * dt; o.spin -= sp * dt / o.r;
        if (Math.hypot(o.x - px, (gy - o.r) - y) < (o.r + R) * .8) { draw(); gameOver(); return; }
        if (!o.done && o.x + o.r < px - R) { o.done = true; setScore(Q.score + 10); popText(pops, px, y - 30, '+10'); }
      }
      while (obs.length && obs[0].x < -50) obs.shift();
    }
    Q.dbg = { y, vy, jumps, obs: obs.map((o) => ({ x: o.x, r: o.r })), px, R, gy, started };
    draw(); drawPops(cx, pops, dt);
    Q.raf = requestAnimationFrame(loop);
  };
  const hop = () => { if (!started) { started = true; gap = W * .4; } if (jumps < 2) { vy = jump * (jumps ? .85 : 1); jumps++; navigator.vibrate?.(4); } };
  In.down = hop; In.move = In.up = null;
  const key = (e) => { if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); hop(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => window.removeEventListener('keydown', key);
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}

// ---- Kule: üstte blok sağa sola kayar; dokununca bırakılır. Alttaki bloğun dışında kalan parça kesilip düşer, blok küçülür.
// Tam üstüne denk getirirsen ("Mükemmel!") kesilmez; art arda 3 mükemmelde blok biraz büyür. Her blok +10, mükemmel +10 daha.
// Her 6. blokta bir arkadaşının yüzü var: onu mükemmel oturtursan +20 daha. Kule yükseldikçe görüntü yukarı kayar,
// renkler gün batımından geceye döner. Blok tamamen dışarı düşerse oyun biter.
function tower(cv, cx, W, H, In, guard) {
  const BH = Math.max(22, Math.min(30, Math.round(H / 14))), W0 = Math.round(W * .56), PERF = Math.max(4.8, W * .0144); // "mükemmel" payı %20 geniş
  const faces = othersSp(Math.round(BH * 1.5));
  const stack = [{ x: (W - W0) / 2, w: W0, hue: 18, face: null }];
  let cur = null, last = 0, started = false, cam = 0, camT = 0, combo = 0, pops = [], bits = [], flash = 0, n = 0, fi = 0;
  const hueOf = (i) => (18 + i * 14) % 360;
  const speedNow = () => Math.min(W * 1.15, W * (.4 + n * .02)); // %20 daha yavaş başlar
  const next = () => {
    const top = stack[stack.length - 1], i = stack.length;
    const fromLeft = i % 2 === 0;
    // blok, alttakinin tamamen dışına çıkacak kadar gider gelir (kaçırmak mümkün olsun)
    cur = { x: fromLeft ? top.x - top.w - 14 : top.x + top.w + 14, w: top.w, dir: fromLeft ? 1 : -1, hue: hueOf(i), face: faces.length && i % 6 === 0 ? faces[fi++ % faces.length] : null };
  };
  const yOf = (i) => H - 26 - (i + 1) * BH + cam; // i. bloğun üst kenarı (ekranda); 0 = zemindeki ilk blok
  const block = (x, y, w, hue, sp, a = 1) => {
    cx.globalAlpha = a;
    const g = cx.createLinearGradient(0, y, 0, y + BH); g.addColorStop(0, `hsl(${hue},72%,64%)`); g.addColorStop(1, `hsl(${hue},64%,48%)`);
    cx.fillStyle = g; cx.fillRect(x, y, w, BH);
    cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fillRect(x, y, w, 3);
    cx.fillStyle = 'rgba(0,0,0,.16)'; cx.fillRect(x, y + BH - 3, w, 3);
    if (sp && w > BH * .9) face(cx, sp, x + w / 2, y + BH / 2, BH * .82);
    cx.globalAlpha = 1;
  };
  const draw = () => {
    // gökyüzü: kule yükseldikçe gün batımından geceye
    const k = Math.min(1, n / 40);
    const g = cx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `hsl(${230 - k * 10},${40 + k * 10}%,${34 - k * 22}%)`); g.addColorStop(1, `hsl(${(380 - k * 100) % 360},${55 - k * 20}%,${44 - k * 28}%)`);
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    if (k > .3) { cx.fillStyle = `rgba(255,255,255,${(k - .3) * .9})`; for (let i = 0; i < 26; i++) { const sx = (i * 97) % W, sy = ((i * 53 + cam * .15) % (H * .7)); cx.fillRect(sx, sy, 1.6, 1.6); } }
    for (let i = 0; i < stack.length; i++) { const b = stack[i], y = yOf(i); if (y > H) continue; block(b.x, y, b.w, b.hue, b.face); }
    // zemin
    const gy = yOf(0) + BH; if (gy < H + 30) { cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(0, gy, W, H - gy + 30); }
    for (const p of bits) { cx.save(); cx.translate(p.x + p.w / 2, p.y + BH / 2); cx.rotate(p.r); block(-p.w / 2, -BH / 2, p.w, p.hue, null, Math.max(0, 1 - p.t / 1.4)); cx.restore(); }
    if (cur) block(cur.x, yOf(stack.length), cur.w, cur.hue, cur.face);
    if (flash > 0) { const t = stack[stack.length - 1]; cx.strokeStyle = `rgba(255,255,255,${flash})`; cx.lineWidth = 3; cx.strokeRect(t.x - 2, yOf(stack.length - 1) - 2, t.w + 4, BH + 4); }
    cx.fillStyle = 'rgba(255,255,255,.92)'; cx.font = '800 30px system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'top'; cx.fillText(String(n), W / 2, 10);
    if (!started) label(cx, 'Başlamak için dokun · blok tam üstüne gelince dokun', W / 2, H * .3, 12.5);
  };
  const drop = () => {
    if (!cur) return;
    const top = stack[stack.length - 1];
    let x0 = Math.max(cur.x, top.x), x1 = Math.min(cur.x + cur.w, top.x + top.w);
    if (x1 - x0 <= 0) { bits.push({ x: cur.x, y: yOf(stack.length), w: cur.w, hue: cur.hue, vy: 0, vx: cur.dir * 60, r: 0, vr: cur.dir * 2, t: 0 }); cur = null; draw(); setTimeout(() => { if (Q.mode) gameOver(); }, 450); return false; }
    const yy = yOf(stack.length);
    let add = 10;
    if (Math.abs(cur.x - top.x) <= PERF) {
      x0 = top.x; x1 = top.x + top.w; combo++; add += 10; flash = 1;
      if (cur.face) { add += 20; popText(pops, W / 2, yy - 14, 'Mükemmel! +20 🎯', '#FFE08A'); } else popText(pops, W / 2, yy - 14, combo >= 2 ? `Mükemmel ×${combo}` : 'Mükemmel!', '#FFE08A');
      if (combo >= 3) { const grow = Math.min(W0 - (x1 - x0), 10); if (grow > 0) { x0 -= grow / 2; x1 += grow / 2; } }
      navigator.vibrate?.(14);
    } else {
      combo = 0;
      // kesilen parça düşer
      if (cur.x < x0) bits.push({ x: cur.x, y: yy, w: x0 - cur.x, hue: cur.hue, vy: 0, vx: -40, r: 0, vr: -1.6, t: 0 });
      if (cur.x + cur.w > x1) bits.push({ x: x1, y: yy, w: cur.x + cur.w - x1, hue: cur.hue, vy: 0, vx: 40, r: 0, vr: 1.6, t: 0 });
      navigator.vibrate?.(6);
    }
    stack.push({ x: x0, w: x1 - x0, hue: cur.hue, face: cur.face });
    n++; setScore(Q.score + add);
    camT = Math.max(0, (stack.length + 1) * BH + 26 - H * .62);
    next(); return true;
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    if (started && cur) {
      cur.x += cur.dir * speedNow() * dt;
      const top = stack[stack.length - 1], lo = top.x - cur.w - 14, hi = top.x + top.w + 14;
      if (cur.x > hi && cur.dir > 0) { cur.x = hi; cur.dir = -1; } if (cur.x < lo && cur.dir < 0) { cur.x = lo; cur.dir = 1; }
    }
    cam += (camT - cam) * Math.min(1, dt * 6);
    flash = Math.max(0, flash - dt * 2.5);
    for (let i = bits.length - 1; i >= 0; i--) { const p = bits[i]; p.t += dt; p.vy += 900 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.r += p.vr * dt; if (p.t > 1.4) bits.splice(i, 1); }
    Q.dbg = { n, cur: cur && { x: cur.x, w: cur.w }, top: { x: stack[stack.length - 1].x, w: stack[stack.length - 1].w }, started, PERF };
    draw(); drawPops(cx, pops, dt);
    Q.raf = requestAnimationFrame(loop);
  };
  const tap = () => { if (!started) { started = true; next(); return; } drop(); };
  In.down = tap; In.move = In.up = null;
  const key = (e) => { if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); tap(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => window.removeEventListener('keydown', key);
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}

// ---- Paraşüt: üstte bir martı arkadaşının yüzünü taşıyarak uçar; dokununca bırakır, yüz paraşütle süzülür.
// Aşağıda dalgaların üstünde tekne gider. Tekneye inerse +10, tam ortasına inerse +20. Denize düşerse bir can gider (3 can).
// Rüzgâr (üstte ok) paraşütü yana iter; oyun ilerledikçe tekne hızlanır, rüzgâr güçlenir, tekne küçülür.
// Ara sıra martı bomba taşır: tekneden uzakta bırakılmalı; tekneye düşerse 1 can gider, denize düşerse puan yok.
function chute(cv, cx, W0, H0, In, guard) {
  const L = Q.norm ? fullLayout(cv, Q.norm.W, Q.norm.H) : null;
  const W = L ? L.fw : W0, H = L ? L.fh : H0, OX = L ? L.ox : 0, OY = L ? L.oy : 0;
  const sea = H - 30, R = 15;
  const faces = othersSp(R * 2); const pool = faces.length ? faces : [sprite(me(), R * 2)];
  const MAXL = 3;
  let lives = MAXL, last = 0, started = false, t = 0, wave = 0, pops = [], splash = [], landed = 0, fi = 0;
  const bird = { x: -30, dir: 1, y: 46, sp: 0, carry: null };
  const boat = { x: W / 2, dir: 1, w: 0 };
  let drop = null; // { x, y, vx, vy, sp, open, sway }
  let wind = 0, windT = 0;
  const lvl = () => Math.min(1, landed / 30);
  const boatW = () => Math.max(W * .18, W * .306 - landed * 2); // %10 dar başlar
  // Ara sıra (5–6 inişte bir) martı bomba taşır: sen bırakana kadar gidip gelir; tekneye düşerse 1 can gider, denize düşerse bir şey olmaz
  let toBomb = 4 + Math.floor(Math.random() * 3), shake = 0, booms = [];
  const BOMB = { bomb: true };
  const load = () => {
    if (--toBomb <= 0) { bird.carry = BOMB; toBomb = 5 + Math.floor(Math.random() * 2); }
    else bird.carry = pool[fi++ % pool.length];
    bird.sp = W * (.32 + lvl() * .25);
  };
  const drawBomb = (x, y) => {
    const blink = Math.sin(t * 12) > 0;
    cx.fillStyle = '#2B2F36'; cx.beginPath(); cx.arc(x, y, R * .85, 0, 7); cx.fill();
    cx.strokeStyle = blink ? '#FF5A5F' : 'rgba(255,90,95,.45)'; cx.lineWidth = 2.4; cx.beginPath(); cx.arc(x, y, R * .85 + 2, 0, 7); cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.35)'; cx.beginPath(); cx.arc(x - R * .3, y - R * .3, R * .22, 0, 7); cx.fill();
    cx.strokeStyle = '#C9A46A'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x + R * .4, y - R * .65); cx.quadraticCurveTo(x + R * .8, y - R * 1.2, x + R * .5, y - R * 1.35); cx.stroke();
    cx.fillStyle = blink ? '#FFD27A' : '#FF7A59'; cx.beginPath(); cx.arc(x + R * .5, y - R * 1.38, 2.6, 0, 7); cx.fill();
  };
  const carried = (sp, x, y) => { if (sp === BOMB) drawBomb(x, y); else face(cx, sp, x, y, R * 2); };
  const termV = () => (sea - 60) / ((1.7 - lvl() * .35) / 1.1); // %10 hızlı iner
  const newWind = () => { const m = 10 + lvl() * 40; wind = (Math.random() * 2 - 1) * m; windT = 4 + Math.random() * 3; };
  const drawBoat = () => {
    const bw = boat.w, x = boat.x + (shake > 0 ? Math.sin(t * 60) * 5 * shake : 0), y = sea + Math.sin((x + wave) / 22) * 3 - 4;
    cx.save(); cx.translate(x, y); cx.rotate(Math.sin((x + wave) / 30) * .05 + (shake > 0 ? Math.sin(t * 45) * .12 * shake : 0));
    cx.fillStyle = '#F4EDE4'; cx.beginPath(); cx.moveTo(-bw / 2, -6); cx.lineTo(bw / 2, -6); cx.lineTo(bw / 2 - 12, 10); cx.lineTo(-bw / 2 + 12, 10); cx.closePath(); cx.fill();
    cx.fillStyle = '#E0603F'; cx.fillRect(-bw / 2 + 4, -6, bw - 8, 3);
    cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, -6); cx.lineTo(0, -40); cx.stroke();
    cx.fillStyle = '#FFFFFF'; cx.beginPath(); cx.moveTo(-2, -40); cx.lineTo(-2, -10); cx.lineTo(-bw * .28, -10); cx.closePath(); cx.fill();
    cx.fillStyle = '#F08A5D'; cx.beginPath(); cx.moveTo(2, -36); cx.lineTo(2, -10); cx.lineTo(bw * .24, -10); cx.closePath(); cx.fill();
    cx.fillStyle = 'rgba(255,224,138,.5)'; cx.fillRect(-6, -8, 12, 2); // tam orta işareti
    cx.restore();
  };
  const drawBird = () => {
    const x = bird.x, y = bird.y + Math.sin(t * 6) * 2, f = Math.sin(t * 14) * 6;
    cx.strokeStyle = '#FFFFFF'; cx.lineWidth = 2.4; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(x - 16, y - f); cx.quadraticCurveTo(x - 7, y - 8, x, y); cx.quadraticCurveTo(x + 7, y - 8, x + 16, y - f); cx.stroke();
    if (bird.carry) { cx.strokeStyle = 'rgba(255,255,255,.6)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y + 10); cx.stroke(); carried(bird.carry, x, y + 10 + R); }
  };
  const drawDrop = (d) => {
    const o = Math.min(1, d.open);
    if (o > 0) {
      const small = d.sp === BOMB ? .7 : 1, cw = (22 + 14 * o) * small, ch = (8 + 12 * o) * small, top = d.y - R - 16 - ch;
      cx.save(); cx.translate(d.x, d.y); cx.rotate(d.sway); cx.translate(-d.x, -d.y);
      cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 1;
      cx.beginPath(); cx.moveTo(d.x - cw, top + ch); cx.lineTo(d.x - 4, d.y - R + 2); cx.moveTo(d.x + cw, top + ch); cx.lineTo(d.x + 4, d.y - R + 2); cx.moveTo(d.x, top + ch); cx.lineTo(d.x, d.y - R); cx.stroke();
      const cols = d.sp === BOMB ? ['#B3262B', '#E5484D', '#B3262B', '#E5484D', '#B3262B'] : ['#E0603F', '#FFFFFF', '#3F8FCB', '#FFFFFF', '#E0603F'];
      for (let i = 0; i < 5; i++) { cx.fillStyle = cols[i]; cx.beginPath(); const a0 = Math.PI + i * Math.PI / 5, a1 = a0 + Math.PI / 5; cx.moveTo(d.x, top + ch); cx.ellipse(d.x, top + ch, cw, ch, 0, a0, a1); cx.closePath(); cx.fill(); }
      cx.restore();
    }
    carried(d.sp, d.x, d.y);
  };
  const drawIn = () => {
    // rüzgâr göstergesi
    if (started) { const m = Math.min(1, Math.abs(wind) / 50), dir = Math.sign(wind) || 1, len0 = 10 + m * 18, x = W / 2 - len0 / 2, y = 14; label(cx, 'rüzgâr', W / 2, y + 14, 10, .55); cx.globalAlpha = .55 + m * .4; cx.strokeStyle = '#BFE3FF'; cx.lineWidth = 2; cx.beginPath(); for (let i = 0; i < 3; i++) { const yy = y - 5 + i * 5, len = len0; cx.moveTo(dir > 0 ? x : x + len, yy); cx.lineTo(dir > 0 ? x + len : x, yy); } const hx = dir > 0 ? x + len0 + 5 : x - 5; cx.moveTo(hx - dir * 6, y - 8); cx.lineTo(hx, y); cx.lineTo(hx - dir * 6, y + 8); cx.stroke(); cx.globalAlpha = 1; }
    drawBird();
    if (drop) drawDrop(drop);
    for (const s of splash) { cx.fillStyle = `rgba(190,230,255,${Math.max(0, 1 - s.t / .7)})`; for (let i = -2; i <= 2; i++) { cx.beginPath(); cx.arc(s.x + i * 6, sea - 4 - Math.sin((s.t / .7) * Math.PI) * (14 - Math.abs(i) * 4), 2.4, 0, 7); cx.fill(); } }
    cx.fillStyle = 'rgba(90,170,220,.42)'; cx.beginPath(); cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, sea + Math.sin((x + wave) / 22) * 3);
    cx.lineTo(W, H); cx.closePath(); cx.fill();
    drawBoat();
    for (const b of booms) { const k = b.t / .6, r = 10 + k * 46; cx.globalAlpha = Math.max(0, 1 - k); cx.fillStyle = '#FFB347'; cx.beginPath(); cx.arc(b.x, b.y, r, 0, 7); cx.fill(); cx.fillStyle = '#FF5A3C'; cx.beginPath(); cx.arc(b.x, b.y, r * .62, 0, 7); cx.fill(); cx.fillStyle = '#FFF3C4'; cx.beginPath(); cx.arc(b.x, b.y, r * .28, 0, 7); cx.fill(); cx.globalAlpha = 1; }
    cx.fillStyle = 'rgba(90,170,220,.28)'; cx.beginPath(); cx.moveTo(0, H); for (let x = 0; x <= W; x += 8) cx.lineTo(x, sea + 8 + Math.sin((x - wave) / 18) * 2.5); cx.lineTo(W, H); cx.closePath(); cx.fill();
    hearts(cx, lives, MAXL, W);
    if (!started) label(cx, 'Başlamak için dokun · yüz teknenin üstüne gelince bırak', W / 2, H * .45, 12.5);
  };
  // Tam ekranda alan çerçeveli bir pencere gibi çizilir; altındaki boş yer dokunma alanıdır
  const draw = (dt = 0) => {
    cx.clearRect(0, 0, W0, H0);
    if (L) {
      cx.fillStyle = 'rgba(255,255,255,.04)'; cx.fillRect(OX, OY, W, H);
      cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = 1; cx.strokeRect(OX + .5, OY + .5, W - 1, H - 1);
      if (started) { const zy = OY + H + (H0 - OY - H) / 2; label(cx, 'Bırakmak için dokun', W0 / 2, zy, 13, .32); }
    }
    cx.save(); cx.translate(OX, OY); cx.beginPath(); cx.rect(0, 0, W, H); cx.clip();
    drawIn(); drawPops(cx, pops, dt);
    cx.restore();
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    t += dt; wave += dt * 50;
    boat.w = boatW();
    const bs = W * (.176 + lvl() * .3); // %10 hızlı başlar
    boat.x += boat.dir * bs * dt; if (boat.x > W - boat.w / 2 - 6) boat.dir = -1; if (boat.x < boat.w / 2 + 6) boat.dir = 1;
    if (started) {
      windT -= dt; if (windT <= 0) newWind();
      if (bird.carry || !drop) {
        bird.x += bird.dir * bird.sp * dt;
        if (bird.x > W + 30) { bird.dir = -1; } if (bird.x < -30) { bird.dir = 1; }
        if (!bird.carry && !drop && (bird.x > W + 20 || bird.x < -20)) load();
      } else { bird.x += bird.dir * bird.sp * 1.4 * dt; }
      if (drop) {
        drop.open = Math.min(1, drop.open + dt * 3);
        const term = termV() * (drop.sp === BOMB ? 1.25 : 1); // paraşüt açılınca düşüş yavaşlar; bomba daha hızlı
        drop.vy += 500 * dt; if (drop.open > .6) drop.vy = Math.min(drop.vy, term);
        drop.vx += (wind - drop.vx) * dt * 2;
        drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.sway = Math.sin(t * 2.4) * .12 + drop.vx / 600;
        const deck = sea - 10;
        if (drop.y + R >= deck) {
          const off = Math.abs(drop.x - boat.x);
          if (drop.sp === BOMB && off <= boat.w / 2 - 2) {
            booms.push({ x: drop.x, y: deck - 6, t: 0 }); shake = 1; drop = null; lives--; navigator.vibrate?.([40, 30, 60]);
            popText(pops, boat.x, deck - 46, 'Bomba tekneye düştü!', '#FF8A8A');
            if (lives <= 0) { draw(); setTimeout(() => { if (Q.mode) gameOver(); }, 500); return; }
          } else if (drop.sp === BOMB) {
            if (drop.y > sea + 4) { splash.push({ x: drop.x, t: 0 }); drop = null; navigator.vibrate?.(6); }
          } else if (off <= boat.w / 2 - 6) {
            const center = off < 8; landed++;
            setScore(Q.score + (center ? 20 : 10)); popText(pops, boat.x, deck - 40, center ? 'Tam orta! +20' : '+10', center ? '#FFE08A' : '#FFD27A');
            navigator.vibrate?.(center ? 18 : 8); drop = null;
          } else if (drop.y > sea + 4) {
            splash.push({ x: drop.x, t: 0 }); drop = null; lives--; navigator.vibrate?.(30);
            if (lives <= 0) { draw(); gameOver(); return; }
          }
        }
        if (drop && (drop.x < -40 || drop.x > W + 40)) { const bomb = drop.sp === BOMB; drop = null; if (!bomb) { lives--; if (lives <= 0) { draw(); gameOver(); return; } } }
      }
    } else { bird.x = W / 2 + Math.sin(now / 700) * W * .25; }
    for (let i = splash.length - 1; i >= 0; i--) { splash[i].t += dt; if (splash[i].t > .7) splash.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) { booms[i].t += dt; if (booms[i].t > .6) booms.splice(i, 1); }
    shake = Math.max(0, shake - dt * 1.6);
    Q.dbg = { lives, landed, bird: { x: bird.x, y: bird.y, carry: !!bird.carry, bomb: bird.carry === BOMB, dir: bird.dir, sp: bird.sp }, drop: drop && { x: drop.x, y: drop.y, bomb: drop.sp === BOMB }, boat: { x: boat.x, w: boat.w, dir: boat.dir, sp: bs }, sea, wind, term: termV(), started };
    draw(dt);
    Q.raf = requestAnimationFrame(loop);
  };
  const tap = () => {
    if (!started) { started = true; bird.x = -30; bird.dir = 1; load(); newWind(); return; }
    if (!bird.carry || drop) return;
    drop = { x: bird.x, y: bird.y + 10 + R, vx: bird.dir * bird.sp * .35, vy: 30, sp: bird.carry, open: 0, sway: 0 };
    bird.carry = null; navigator.vibrate?.(4);
  };
  In.down = tap; In.move = In.up = null;
  const key = (e) => { if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); tap(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => window.removeEventListener('keydown', key);
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}
