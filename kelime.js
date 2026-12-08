// Saatin kelimesi: ana sayfada "Soru" satırının altında, her saat başı değişen İngilizce kelime
// (08:00–01:00 arası saatte bir, günde 17 kelime; 01:00–08:00 arası günün son kelimesi durur).
// Kelimeler telefondaki listeden gelir; sunucuya istek gitmez. Herkese aynı saatte aynı kelime çıkar.
import { esc, openSheet, toast } from './app.js';
import { DATA } from './kelimeler-en.js';

const TZ = 'Europe/Istanbul', PER_DAY = 17, FIRST_HOUR = 8;
const KIND = { n: 'isim', v: 'fiil', a: 'sıfat', d: 'zarf' };
const W = DATA.trim().split('\n').map((l) => { const [e, w, ph, tr, k, ex, ext] = l.split('|'); return { e, w, ph, tr, k, ex, ext }; }).filter((x) => x.e && x.w && x.tr);
// Liste karışık sırayla döner (sabit tohum: herkeste aynı sıra)
const ORDER = (() => {
  const a = W.map((_, i) => i); let s = 20261208;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
})();
function nowSlot() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  let day = Math.floor(Date.UTC(+p.year, +p.month - 1, +p.day) / 864e5), h = +p.hour % 24, slot;
  if (h < FIRST_HOUR) { day -= 1; slot = PER_DAY - 1; } else slot = h - FIRST_HOUR; // gece yarısından sonra önceki günün son kelimesi
  return { day, slot };
}
const at = (day, slot) => W[ORDER[(((day * PER_DAY + slot) % W.length) + W.length) % W.length]];
export const current = () => { if (!W.length) return null; const { day, slot } = nowSlot(); return at(day, slot); };
function todays() { const { day, slot } = nowSlot(); const out = []; for (let i = slot - 1; i >= 0; i--) out.push(at(day, i)); return out; }

// Her kelimenin kendi rengi: kelimeden türetilen sabit bir ton
function tileStyle(w) {
  let h = 0; for (const c of w.w) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `background:linear-gradient(145deg,hsl(${h} 46% 46%),hsl(${(h + 14) % 360} 52% 30%))`;
}
const SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

let voices = [];
try { const sy = window.speechSynthesis; if (sy) { voices = sy.getVoices(); sy.addEventListener?.('voiceschanged', () => { voices = sy.getVoices(); }); } } catch (_) { /* */ }
function say(text, rate = 0.92) {
  try {
    const sy = window.speechSynthesis; if (!sy || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('yok');
    sy.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = rate;
    const v = voices.find((x) => /^en[-_]US/i.test(x.lang) && x.localService) || voices.find((x) => /^en[-_]US/i.test(x.lang)) || voices.find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    sy.speak(u);
  } catch (_) { toast('Bu telefonda sesli okuma kullanılamıyor'); }
}

export function cardHtml() {
  const w = current(); if (!w) return '';
  return `<div class="wd-card" id="word-card" role="button" tabindex="0" data-w="${esc(w.w)}" aria-label="${esc(w.w)}: ${esc(w.tr)}">
    <span class="wd-tile" style="${tileStyle(w)}">${w.e}</span>
    <span class="wd-g"><span class="wd-l1"><b>${esc(w.w)}</b><i>${KIND[w.k] || ''}</i></span><span class="wd-l2">${esc(w.tr)}<small>${esc(w.ph)}</small></span></span>
    <button class="wd-say" id="wd-say" aria-label="Kelimeyi dinle">${SPK}</button></div>`;
}
export function bind() {
  const c = document.getElementById('word-card'); if (!c) return;
  c.onclick = () => openWord();
  const b = document.getElementById('wd-say');
  if (b) b.onclick = (e) => { e.stopPropagation(); const w = current(); if (w) say(w.w); };
}
// Saat başı kelime değişince kart kendiliğinden yenilenir
setInterval(() => {
  const c = document.getElementById('word-card'), w = current();
  if (c && w && c.dataset.w !== w.w) { c.outerHTML = cardHtml(); bind(); }
}, 20000);

function openWord() {
  const w = current(); if (!w) return;
  const list = todays();
  openSheet(`<div class="sheet-head"><h2 style="font-size:20px">Kelime</h2><button class="icon-btn x-btn" data-close aria-label="Kapat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="wd-hero"><span class="wd-tile big" style="${tileStyle(w)}">${w.e}</span>
      <div class="wd-hg"><b>${esc(w.w)}</b><span class="wd-ph">/${esc(w.ph)}/ <i>${KIND[w.k] || ''}</i></span><span class="wd-tr">${esc(w.tr)}</span></div></div>
    <div class="wd-btns"><button class="btn primary" id="wd-s1">${SPK}Kelime</button><button class="btn" id="wd-s2">${SPK}Cümle</button><button class="btn" id="wd-s3">Yavaş</button></div>
    <div class="wd-box"><span class="wd-cap">Örnek</span><b>${esc(w.ex)}</b><span>${esc(w.ext)}</span></div>
    <div class="wd-box"><span class="wd-cap">Bugün gelenler</span>
      ${list.length ? list.map((x, i) => `<div class="wd-row"><span class="wd-tile sm" style="${tileStyle(x)}">${x.e}</span><span class="grow"><b>${esc(x.w)}</b> <span>${esc(x.tr)}</span></span><button class="wd-mini" data-ws="${i}" aria-label="${esc(x.w)} kelimesini dinle">${SPK}</button></div>`).join('')
    : '<span>Günün ilk kelimesi bu.</span>'}</div>
    <p class="small" style="text-align:center;margin:0">Her gün 08:00–01:00 arası saatte bir yeni kelime gelir.</p>`, (el) => {
    el.querySelector('#wd-s1').onclick = () => say(w.w);
    el.querySelector('#wd-s2').onclick = () => say(w.ex);
    el.querySelector('#wd-s3').onclick = () => say(`${w.w}. ${w.ex}`, 0.6);
    el.querySelectorAll('[data-ws]').forEach((b) => b.onclick = () => say(list[+b.dataset.ws].w));
  });
}
