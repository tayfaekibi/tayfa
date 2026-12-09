// Günün bilgisi: ana sayfada eski "saatin kelimesi" kutusunun yerinde. Günde bir bilgi: her gün 13:30'da
// yenisi gelir (bildirimle), ertesi gün 13:30'a kadar durur. Yedi konu sırayla döner:
// Türk tarihi → dünya tarihi → Türkiye coğrafyası → dünya coğrafyası → Türk edebiyatı → dünya edebiyatı → jeoloji.
// Bilgiler telefondaki listeden gelir; sunucuya istek gitmez, herkese aynı anda aynı bilgi çıkar.
// (Kelime kutusu askıda: kelime.js ve kelimeler-*.js dosyaları duruyor, yalnız ana sayfada kullanılmıyor.)
import { esc, openSheet } from './app.js';
import { DATA as TT } from './bilgi-tt.js';
import { DATA as DT } from './bilgi-dt.js';
import { DATA as TC } from './bilgi-tc.js';
import { DATA as DC } from './bilgi-dc.js';
import { DATA as TE } from './bilgi-te.js';
import { DATA as DE } from './bilgi-de.js';
import { DATA as JE } from './bilgi-je.js';

const TZ = 'Europe/Istanbul', AT_MIN = 13 * 60 + 30; // her gün 13:30'da yeni bilgi (bildirimi sunucu gönderir: bilgi_notify)
const BASE_DAY = Date.UTC(2026, 11, 9) / 864e5; // ilk bilgi: 9 Aralık 2026 (sunucudaki bilgi_idx ile aynı hesap)
const CATS = [
  { n: 'Türk tarihi', c: '#8A5A2B', d: TT }, { n: 'Dünya tarihi', c: '#6B3FA0', d: DT },
  { n: 'Türkiye coğrafyası', c: '#1F6F8B', d: TC }, { n: 'Dünya coğrafyası', c: '#2F7D4F', d: DC },
  { n: 'Türk edebiyatı', c: '#A0453A', d: TE }, { n: 'Dünya edebiyatı', c: '#44508F', d: DE },
  { n: 'Jeoloji', c: '#5B6470', d: JE },
].map((k) => ({ ...k, rows: k.d.trim().split('\n').map((l) => { const [e, s, x] = l.split('|'); return e && s && x ? { e, s, x } : null; }).filter(Boolean) }));
const OK = CATS.every((k) => k.rows.length > 0);
const LEN = OK ? CATS.length * Math.min(...CATS.map((k) => k.rows.length)) : 0; // her konudan eşit sayıda

function nowIdx() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  let day = Math.floor(Date.UTC(+p.year, +p.month - 1, +p.day) / 864e5);
  if ((+p.hour % 24) * 60 + +p.minute < AT_MIN) day -= 1; // 13:30'a kadar dünün bilgisi durur
  return day - BASE_DAY;
}
function at(idx) {
  if (!LEN) return null;
  const i = ((idx % LEN) + LEN) % LEN, k = CATS[i % CATS.length], r = k.rows[Math.floor(i / CATS.length)];
  return { ...r, cat: k.n, col: k.c, id: i };
}
export const current = () => at(nowIdx());

// Türkçe hece bölme: kelimelere yalnız bölünebilecekleri yerlere görünmez tire (­) konur; telefon kelimeyi
// ancak satıra sığmazsa orada böler ve sonuna tire koyar. Kural: her hecede bir ünlü olur; iki ünlü arasındaki
// ünsüzlerden yalnız sonuncusu sonraki heceye geçer (an-laş-ma, Türk-çe, kont-rol). Satır sonunda tek harf, yeni satırda
// üç harften kısa parça kalmaz; kesme işaretinin yanından ve rakam içeren kelimelerden bölünmez.
const VOW = 'aeıioöuüâîûAEIİOÖUÜÂÎÛ';
function hyWord(w) {
  if (/\d/.test(w) || w.length < 5) return w;
  // kesme işaretinden sonrası ve sondaki noktalama bölmeye karışmaz (parça uzunluğu yalnız harflerle sayılır)
  let ap = w.search(/['’]/); if (ap < 0) { const m = w.match(/[^\p{L}]+$/u); ap = m ? w.length - m[0].length : -1; }
  const head = ap < 0 ? w : w.slice(0, ap), tail = ap < 0 ? '' : w.slice(ap);
  const vs = []; for (let i = 0; i < head.length; i++) if (VOW.includes(head[i])) vs.push(i);
  let out = '', last = 0;
  for (let k = 1; k < vs.length; k++) {
    const c = vs[k] - vs[k - 1] === 1 ? vs[k] : vs[k] - 1;
    if (c < 2 || head.length - c < 3 || !/\p{L}/u.test(head[c - 1]) || !/\p{L}/u.test(head[c])) continue;
    out += head.slice(last, c) + '­'; last = c;
  }
  return out + head.slice(last) + tail;
}
const hy = (t) => esc(String(t).split(' ').map(hyWord).join(' ')); // önce bölme yerleri, sonra kaçış (kesme işareti görünsün diye)


const tile = (b) => `background:linear-gradient(145deg,${b.col},color-mix(in srgb,${b.col} 62%,#0B1622))`;
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="M12.5 6.5 18 12l-5.5 5.5"/></svg>';
const XBTN = '<button class="icon-btn x-btn" data-close aria-label="Kapat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';

export function cardHtml() {
  const b = current(); if (!b) return '';
  // Kutu boyu sabit (konu adı + 3 satır); yazı dikeyde ortalanır. Ok sabit: sağ altta, beyin yuvarlağının hizasında.
  return `<div class="wd-card bg-card" id="word-card" data-b="${b.id}">
    <span class="bg-g"><span class="bg-cat">${esc(b.cat)}</span><span class="bg-s">${hy(b.s)}</span></span>
    <button class="bg-go" id="bg-go" aria-label="Açıklamayı aç">${ARROW}</button></div>`;
}
export function bind() {
  const g = document.getElementById('bg-go'); if (!g) return;
  g.onclick = (e) => { e.stopPropagation(); openInfo(); };
}
function refresh() { const c = document.getElementById('word-card'); if (c) { c.outerHTML = cardHtml(); bind(); } }
// 13:30'da bilgi değişince kutu kendiliğinden yenilenir
setInterval(() => {
  const c = document.getElementById('word-card'), b = current();
  if (c && b && c.dataset.b !== String(b.id)) refresh();
}, 20000);

export function openInfo() {
  const b = current(); if (!b) return;
  openSheet(`<div class="sheet-head"><h2 style="font-size:20px">Bunu biliyor muydun?</h2>${XBTN}</div>
    <div class="bg-hero"><span class="wd-tile big" style="${tile(b)}">${b.e}</span>
      <div class="bg-hg"><span class="bg-cat" style="color:${b.col}">${esc(b.cat)}</span><b>${hy(b.s)}</b></div></div>
    <div class="wd-box bg-x"><p>${hy(b.x)}</p></div>
    <p class="small" style="text-align:center;margin:0">Her gün 13:30'da yeni bir bilgi gelir.</p>`);
}
