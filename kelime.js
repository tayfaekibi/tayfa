// Saatin kelimesi: ana sayfada "Soru" satırının altında, her saat başı değişen yabancı dil kelimesi
// (08:00–01:00 arası saatte bir, günde 17 kelime; 01:00–08:00 arası günün son kelimesi durur).
// Kelimeler telefondaki listeden gelir; sunucuya istek gitmez. Herkese aynı saatte aynı kelime çıkar.
import { esc, openSheet, toast } from './app.js';
import { DATA } from './kelimeler-en.js';

const TZ = 'Europe/Istanbul', PER_DAY = 17, FIRST_HOUR = 8;
const KIND = { n: 'isim', v: 'fiil', a: 'sıfat', d: 'zarf' };
const W = DATA.trim().split('\n').map((l) => { const [e, w, ph, tr, k, ex, ext] = l.split('|'); return { e, w, ph, tr, k, ex, ext, key: w }; }).filter((x) => x.e && x.w && x.tr);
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
// ---------------------------------------------------------------- diller
// İngilizce liste ana listedir (ikon, Türkçe anlam, örnek cümlenin Türkçesi oradan gelir). Diğer dillerin
// dosyası aynı sıraya hizalıdır: "kelime|okunuş|örnek cümle"; boş satır = o dilde bu kelime yok
// (Türkçeyle aynı okunanlar bilerek boş bırakılır), o saatte o dilde sıradaki uygun kelime gösterilir.
export const LANGS = [
  { c: 'en', n: 'İngilizce', t: 'en-US' }, { c: 'de', n: 'Almanca', t: 'de-DE' }, { c: 'fr', n: 'Fransızca', t: 'fr-FR' },
  { c: 'es', n: 'İspanyolca', t: 'es-ES' }, { c: 'it', n: 'İtalyanca', t: 'it-IT' }, { c: 'ru', n: 'Rusça', t: 'ru-RU' },
  { c: 'ar', n: 'Arapça', t: 'ar-SA' }, { c: 'ja', n: 'Japonca', t: 'ja-JP' },
];
const LKEY = 'tayfa-dil', PACK = {}, STEP = 101;
let lang = 'en';
try { const v = localStorage.getItem(LKEY); if (LANGS.some((l) => l.c === v)) lang = v; } catch (_) { /* */ }
const langOf = (c) => LANGS.find((l) => l.c === c) || LANGS[0];
async function loadLang(c) {
  if (c === 'en' || PACK[c]) return true;
  try {
    const m = await import(`./kelimeler-${c}.js`);
    const rows = m.DATA.replace(/^\n/, '').replace(/\n$/, '').split('\n').map((l) => { const [w, ph, ex] = l.split('|'); return w && ex ? { w, ph: ph || '', ex } : null; });
    if (rows.filter(Boolean).length < 50) throw new Error('boş');
    PACK[c] = rows; return true;
  } catch (_) { return false; }
}
// Seçili dilde kelime: dil dosyası henüz inmediyse İngilizce gösterilir
function pick(pos) {
  const n = W.length, p = lang !== 'en' && PACK[lang];
  if (!p) return { ...W[ORDER[pos]], lc: 'en' };
  for (let k = 0; k < n; k++) {
    const i = ORDER[(pos + k * STEP) % n], x = p[i];
    if (x) { const b = W[i]; return { e: b.e, key: b.key, tr: b.tr, k: b.k, ext: b.ext, w: x.w, ph: x.ph, ex: x.ex, lc: lang }; }
  }
  return { ...W[ORDER[pos]], lc: 'en' };
}
const at = (day, slot) => pick((((day * PER_DAY + slot) % W.length) + W.length) % W.length);
export const current = () => { if (!W.length) return null; const { day, slot } = nowSlot(); return at(day, slot); };
function todays() { const { day, slot } = nowSlot(); const out = []; for (let i = slot - 1; i >= 0; i--) out.push(at(day, i)); return out; }

// Her kelimenin kendi rengi: (İngilizce) kelimeden türetilen sabit ton; dil değişince renk aynı kalır
function tileStyle(w) {
  let h = 0; for (const c of w.key) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `background:linear-gradient(145deg,hsl(${h} 46% 46%),hsl(${(h + 14) % 360} 52% 30%))`;
}
const SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

let voices = [];
try { const sy = window.speechSynthesis; if (sy) { voices = sy.getVoices(); sy.addEventListener?.('voiceschanged', () => { voices = sy.getVoices(); }); } } catch (_) { /* */ }
// Basılan düğme okuma bitene kadar turuncu kalır (.on); bitince eski haline döner
let onBtn = null, onTimer = 0;
function lit(btn) {
  clearTimeout(onTimer);
  if (onBtn && onBtn !== btn) onBtn.classList.remove('on');
  onBtn = btn || null;
  if (btn) btn.classList.add('on');
}
function unlit(btn) { if (btn) btn.classList.remove('on'); if (onBtn === btn) { onBtn = null; clearTimeout(onTimer); } }
function say(text, lc, btn, rate = 0.92) {
  try {
    const sy = window.speechSynthesis; if (!sy || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('yok');
    sy.cancel();
    const tag = langOf(lc).t, two = tag.slice(0, 2), re = new RegExp(`^${tag.replace('-', '[-_]')}`, 'i'), re2 = new RegExp(`^${two}`, 'i');
    const u = new SpeechSynthesisUtterance(text); u.lang = tag; u.rate = rate;
    const v = voices.find((x) => re.test(x.lang) && x.localService) || voices.find((x) => re.test(x.lang)) || voices.find((x) => re2.test(x.lang));
    if (v) u.voice = v;
    else if (voices.length && lc !== 'en') toast(`Bu telefonda ${langOf(lc).n} sesi yüklü olmayabilir`);
    lit(btn);
    u.onend = u.onerror = () => unlit(btn);
    // Bazı telefonlar bitiş olayını göndermez: tahmini süre sonunda düğme yine söner
    onTimer = setTimeout(() => unlit(btn), Math.max(1800, (text.length * 130) / rate + 900));
    sy.speak(u);
  } catch (_) { unlit(btn); toast('Bu telefonda sesli okuma kullanılamıyor'); }
}

export function cardHtml() {
  const w = current(); if (!w) return '';
  return `<div class="wd-card" id="word-card" role="button" tabindex="0" data-w="${esc(w.lc + ':' + w.key)}" aria-label="${esc(w.w)}: ${esc(w.tr)}">
    <span class="wd-tile" style="${tileStyle(w)}">${w.e}</span>
    <span class="wd-g"><span class="wd-l1"><b dir="auto">${esc(w.w)}</b><i>${KIND[w.k] || ''}</i></span><span class="wd-l2">${esc(w.tr)}<small>${esc(w.ph)}</small></span></span>
    <button class="wd-lang" id="wd-lang" aria-label="Dil: ${esc(langOf(lang).n)}. Değiştir">${lang.toUpperCase()}</button>
    <button class="wd-say" id="wd-say" aria-label="Kelimeyi dinle">${SPK}</button></div>`;
}
function refresh() { const c = document.getElementById('word-card'); if (c) { c.outerHTML = cardHtml(); bind(); } }
export function bind() {
  const c = document.getElementById('word-card'); if (!c) return;
  c.onclick = () => openWord();
  const b = document.getElementById('wd-say');
  if (b) b.onclick = (e) => { e.stopPropagation(); const w = current(); if (w) say(w.w, w.lc, b); };
  const l = document.getElementById('wd-lang');
  if (l) l.onclick = (e) => { e.stopPropagation(); openLangs(); };
}
// Saat başı kelime değişince kart kendiliğinden yenilenir
setInterval(() => {
  const c = document.getElementById('word-card'), w = current();
  if (c && w && c.dataset.w !== `${w.lc}:${w.key}`) refresh();
}, 20000);
// Açılışta: kayıtlı dil İngilizce değilse dosyası yüklenince kart o dile döner
if (lang !== 'en') loadLang(lang).then((ok) => { if (ok) refresh(); });

const XBTN = '<button class="icon-btn x-btn" data-close aria-label="Kapat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
function openLangs() {
  openSheet(`<div class="sheet-head"><h2 style="font-size:20px">Kelime dili</h2>${XBTN}</div>
    <div class="wd-langs">${LANGS.map((l) => `<button class="wd-lrow ${l.c === lang ? 'sel' : ''}" data-lc="${l.c}"><b>${l.c.toUpperCase()}</b><span>${l.n}</span><i>${l.c === lang ? '✓' : ''}</i></button>`).join('')}</div>
    <p class="small" style="text-align:center;margin:0">Seçtiğin dil bu telefonda kalır. Aynı saatte her dilde aynı anlam gelir.</p>`, (el) => {
    el.querySelectorAll('[data-lc]').forEach((b) => b.onclick = async () => {
      const c = b.dataset.lc; if (c === lang) { el.querySelector('[data-close]')?.click(); return; }
      b.classList.add('busy');
      const ok = await loadLang(c);
      b.classList.remove('busy');
      if (!ok) { toast(`${langOf(c).n} listesi indirilemedi. İnternet bağlantını kontrol edip yeniden dene.`); return; }
      lang = c; try { localStorage.setItem(LKEY, c); } catch (_) { /* */ }
      refresh(); el.querySelector('[data-close]')?.click();
    });
  });
}

function openWord() {
  const w = current(); if (!w) return;
  const list = todays();
  openSheet(`<div class="sheet-head"><h2 style="font-size:20px">Kelime <span class="wd-hl">${esc(langOf(w.lc).n)}</span></h2>${XBTN}</div>
    <div class="wd-hero"><span class="wd-tile big" style="${tileStyle(w)}">${w.e}</span>
      <div class="wd-hg"><b dir="auto">${esc(w.w)}</b><span class="wd-ph">/${esc(w.ph)}/ <i>${KIND[w.k] || ''}</i></span><span class="wd-tr">${esc(w.tr)}</span></div></div>
    <div class="wd-btns"><button class="btn" id="wd-s1">${SPK}Kelime</button><button class="btn" id="wd-s2">${SPK}Cümle</button><button class="btn" id="wd-s3">Yavaş</button></div>
    <div class="wd-box"><span class="wd-cap">Örnek</span><b dir="auto">${esc(w.ex)}</b><span>${esc(w.ext)}</span></div>
    <div class="wd-box"><span class="wd-cap">Bugün gelenler</span>
      ${list.length ? list.map((x, i) => `<div class="wd-row"><span class="wd-tile sm" style="${tileStyle(x)}">${x.e}</span><span class="grow"><b dir="auto">${esc(x.w)}</b> <span>${esc(x.tr)}</span></span><button class="wd-mini" data-ws="${i}" aria-label="${esc(x.w)} kelimesini dinle">${SPK}</button></div>`).join('')
    : '<span>Günün ilk kelimesi bu.</span>'}</div>
    <p class="small" style="text-align:center;margin:0">Her gün 08:00–01:00 arası saatte bir yeni kelime gelir.</p>`, (el) => {
    const b1 = el.querySelector('#wd-s1'), b2 = el.querySelector('#wd-s2'), b3 = el.querySelector('#wd-s3');
    b1.onclick = () => say(w.w, w.lc, b1);
    b2.onclick = () => say(w.ex, w.lc, b2);
    b3.onclick = () => say(`${w.w}. ${w.ex}`, w.lc, b3, 0.6);
    el.querySelectorAll('[data-ws]').forEach((b) => b.onclick = () => say(list[+b.dataset.ws].w, list[+b.dataset.ws].lc, b));
  });
}
