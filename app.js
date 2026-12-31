import { createClient } from './vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC_KEY, APP_VERSION } from './config.js';
import * as Anilar from './anilar.js';
import * as Sohbet from './sohbet.js';
import * as Oyunlar from './oyunlar.js';
import * as Quiz from './quiz.js';
import { BOT_NAMES, isBot } from './supabase/functions/_shared/botai.js';
import { ek } from './supabase/functions/_shared/ek.js';
import { ART } from './cizim.js';
import * as Ozet from './ozet.js';
import * as Radio from './radio.js';
import * as Hava from './hava.js';
import * as KV from './kvkk.js';
import * as Hatirlat from './hatirlat.js';
import * as Kelime from './bilgi.js'; // kelime kutusu askıda (kelime.js duruyor); yerinde günün bilgisi
import { ensureDevice } from './e2e.js';
import * as Yuz from './yuz.js';
import * as Hizli from './hizli.js';
import * as Kafa from './kafatopu.js';
import * as Poligon from './poligon.js';
import * as Emir from './emir.js';
import * as Sapan from './sapan.js';
const wide = () => Kafa.isOpen() || Poligon.isOpen(); // yan ekranda, sayfanın üstünde açılan oyunlar

// Birden fazla grupta olan kişide seçili grup bu telefonda saklanır ve her istekte sunucuya bildirilir.
// Sunucu üyeliği doğrular; tek grubu olan kişide bu kayıt hiç tutulmaz.
const GRP_KEY = 'tayfa-grup';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const activeGid = () => { try { const g = localStorage.getItem(GRP_KEY); return g && UUID_RE.test(g) ? g : ''; } catch (_) { return ''; } };
const setActiveGid = (g) => { try { if (g) localStorage.setItem(GRP_KEY, g); else localStorage.removeItem(GRP_KEY); } catch (_) { /* */ } };
// Bildirimden gelen bağlantıda grup varsa (?g=...) uygulama o grupla açılır
try {
  const q = new URL(location.href).searchParams.get('g');
  if (q != null) { if (UUID_RE.test(q)) setActiveGid(q); history.replaceState(null, '', location.pathname + location.hash); }
} catch (_) { /* */ }

// İstekler asılı kalmasın: iPhone ağ değiştirince (Wi-Fi ↔ mobil) bazen cevap hiç gelmiyor, uygulama donuyordu.
// Her istek en fazla 15 sn bekler (dosya yüklemeleri 120 sn).
function fetchWithTimeout(input, init = {}) {
  const url = typeof input === 'string' ? input : input?.url || '';
  const ms = /\/storage\/v1\/object\/(?!sign)/.test(url) && (init.method || 'GET') !== 'GET' ? 120000 : 15000;
  const gid = url.startsWith(SUPABASE_URL) ? activeGid() : '';
  if (gid) { // seçili grup: her zaman gönderilen "x-client-info" başlığının sonuna eklenir
    const h = new Headers(init.headers || (typeof input !== 'string' && input?.headers) || undefined);
    h.set('x-client-info', (h.get('x-client-info') || 'tayfa') + ' g=' + gid);
    init = { ...init, headers: h };
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  if (init.signal) { if (init.signal.aborted) ctl.abort(); else init.signal.addEventListener('abort', () => ctl.abort(), { once: true }); }
  return fetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(t));
}
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: fetchWithTimeout },
});

// ------------------------------------------------------------------ tema: herkeste açık tema (koyu tema seçeneği kaldırıldı)
document.documentElement.dataset.theme = 'light';
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#13324B'); // iPhone üst/alt çubuk rengi sabit (manifest ile aynı)
try { localStorage.removeItem('tayfa-tema'); localStorage.removeItem('tayfa-mevsim'); } catch (_) { /* eski seçimler */ }

// ------------------------------------------------------------------ yardımcılar
const $app = document.getElementById('app');
// Telefonun üst çubuğu (iOS 26, "default" ayar): iPhone o alanı kendisi boyuyor; rengini sayfanın
// arka planından almasını sağlamak için arka plan lacivert. Ekranların üst kenarı da lacivertten başlar (style.css).
// Alt alan uygulamanındır, gökyüzü en alta kadar iner.
const TOP_C = '#13324B';
document.documentElement.style.backgroundColor = TOP_C; document.body.style.backgroundColor = TOP_C;
const $sheet = document.getElementById('sheet-root');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const ICON = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  memory: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  game: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  car: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v2H3zM5 11h14"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/>',
  poll: '<path d="M5 20V11M12 20V5M19 20v-7"/>',
  route: '<path d="M3 11l18-8-8 18-2-8z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  comment: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  map: '<path d="M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  micOff: '<path d="M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.9-.7"/><path d="M5 11a7 7 0 0 0 11.3 5.5M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18"/>',
  phoneOff: '<path d="M3 15.5c5-4 13-4 18 0l-2 3-3.5-1.2v-2.6a10 10 0 0 0-7 0v2.6L5 18.5z"/>',
  pinIt: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
  again: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.7A3.2 3.2 0 0 0 7 18z"/>',
  cloudSun: '<circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M9 20h8a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.6A3.2 3.2 0 0 0 9 20z"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.7A3.2 3.2 0 0 0 7 15z"/><path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2"/>',
  snow: '<path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.7A3.2 3.2 0 0 0 7 15z"/><path d="M9 19h.01M13 19h.01M17 19h.01M11 21h.01M15 21h.01"/>',
  storm: '<path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.7A3.2 3.2 0 0 0 7 15z"/><path d="M12 15l-2 4h3l-2 3"/>',
  fog: '<path d="M4 10h16M6 14h12M8 18h8"/>',
  muted: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
  sound: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  tavla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 4l1.5 6L9 4M10.5 4l1.5 6 1.5-6M15 4l1.5 6L18 4M6 20l1.5-6L9 20M10.5 20l1.5-6 1.5 6M15 20l1.5-6 1.5 6"/>',
  spade: '<path d="M12 3c3 4 7 6.5 7 10a4 4 0 0 1-6.3 3.3L14 21h-4l1.3-4.7A4 4 0 0 1 5 13c0-3.5 4-6 7-10z"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/><path d="M5 21h14"/>',
  keg: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5.8" stroke-width="1"/><path d="M10.6 10.2L12.4 9v6"/>',
  tile: '<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M10.5 9.5c0-1 .7-1.7 1.6-1.7s1.6.7 1.6 1.6c0 1.6-3.2 2.4-3.2 4.6h3.3"/><circle cx="12" cy="17.5" r="1" fill="currentColor"/>',
  bellOff: '<path d="M8.7 3.6A6 6 0 0 1 18 8c0 2.4.4 4.2.9 5.5M17 17H3s3-2 3-9c0-.6.1-1.2.3-1.8"/><path d="M10 21h4M3 3l18 18"/>',
  chevD: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M7 8l10-4"/><circle cx="15.5" cy="14" r="2.5"/><path d="M6.5 12.5h4M6.5 15.5h4"/>',
  edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>',
  cards: '<rect x="3.5" y="5" width="11" height="15" rx="2" transform="rotate(-8 9 12.5)"/><rect x="9.5" y="4" width="11" height="15" rx="2"/><path d="M15 9.2l1.6 2.3L15 13.8l-1.6-2.3z" fill="currentColor"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M9 4v16"/>',
};
const svg = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICON[n]}</svg>`;

const AV_COLORS = [['#F3D9CC', '#7A2E14'], ['#D9E7F5', '#1D4E7A'], ['#DDEFD9', '#2E5E1F'], ['#EDE1F5', '#5A2E7A'], ['#F5EBCF', '#6B4A00'], ['#D7EEEC', '#155E58']];
// ---- Kişi fotoğrafları: baş harf yerine görünen küçük yüz. Telefonda saklanır, yalnız değişen indirilir.
const AV_KEY = 'tayfa-yuz';
const AV = new Map(); // kişi → { v, d (veri), url (bellekteki kısa adres) }
function avPut(uid, v, d) {
  try {
    const bin = atob(String(d).split(',')[1] || ''), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const old = AV.get(uid)?.url;
    AV.set(uid, { v, d, url: URL.createObjectURL(new Blob([u8], { type: 'image/jpeg' })) });
    if (old) setTimeout(() => { try { URL.revokeObjectURL(old); } catch (_) { /* */ } }, 4000);
  } catch (_) { /* bozuk kayıt: baş harf görünür */ }
}
function avSave() { try { localStorage.setItem(AV_KEY, JSON.stringify(Object.fromEntries([...AV].map(([k, x]) => [k, { v: x.v, d: x.d }])))); } catch (_) { /* */ } }
function avClear() { AV.clear(); try { localStorage.removeItem(AV_KEY); } catch (_) { /* */ } }
try { for (const [k, x] of Object.entries(JSON.parse(localStorage.getItem(AV_KEY) || '{}'))) if (x && x.d) avPut(k, x.v, x.d); } catch (_) { /* */ }
const faceUrl = (uid) => AV.get(uid)?.url || '';
function setFace(uid, v, d) { if (d) avPut(uid, v, d); else AV.delete(uid); avSave(); }
let avAt = 0;
async function loadFaces(force) {
  if (!force && Date.now() - avAt < 120000) return false;
  const ids = S.members.filter((m) => m.status === 'active').map((m) => m.user_id);
  if (!ids.length) return false;
  avAt = Date.now();
  const { data, error } = await sb.from('avatars').select('user_id,v').in('user_id', ids);
  if (error) return false;
  const have = new Map((data || []).map((r) => [r.user_id, r.v]));
  let ch = false;
  for (const id of ids) if (AV.has(id) && !have.has(id)) { AV.delete(id); ch = true; }
  const need = [...have].filter(([id, v]) => AV.get(id)?.v !== v).map(([id]) => id);
  if (need.length) {
    const r = await sb.from('avatars').select('user_id,v,img').in('user_id', need);
    if (!r.error) for (const x of r.data || []) { avPut(x.user_id, x.v, x.img); ch = true; }
  }
  if (ch) avSave();
  return ch;
}
// Yeni fotoğraf geldiyse ekranı tazele (yazı yazılırken ya da oyun sırasında araya girmez; sonraki çizimde görünür)
function refreshFaces(force) {
  loadFaces(force).then((ch) => {
    if (!ch) return;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
    if (S.view === 'main' && S.tab === 'home' && !$sheet.firstElementChild) render();
  }).catch(() => {});
}
// ---- Haftanın unvanları (pazartesi 00:00'da sıfırlanır): bu haftanın o anki liderleri (sunucu hesaplar). quiz → beyin (sağ üst), game → zar (sol üst)
const TT = { quiz: ['🧠', 'Haftanın entelektüeli'], game: ['🎲', 'Haftanın oyuncusu'], sly: ['<img src="icons/uyanik.png" alt="" draggable="false">', 'Haftanın uyanığı'] };
// sly → tilki (sağ alt): bu hafta günün sorusu açıkken uygulamadan çıkan herkes
let ttAt = 0;
function loadTitles(force) {
  if (S.ctx.status !== 'active' || (!force && Date.now() - ttAt < 60000)) return;
  ttAt = Date.now();
  rpc('month_titles').then((t) => {
    const old = S.titles || {}, nu = t || {};
    S.titles = nu;
    if ((old.quiz || null) !== (nu.quiz || null) || (old.game || null) !== (nu.game || null) || JSON.stringify(old.sly || {}) !== JSON.stringify(nu.sly || {})) {
      if (S.view === 'main' && S.tab === 'home') { drawSocial(); const b = document.getElementById('h-me'); if (b) { b.querySelectorAll('.tt').forEach((x) => x.remove()); b.insertAdjacentHTML('beforeend', titleBadges(me())); } }
    }
  }).catch(() => {});
}
const titlesStale = () => { ttAt = 0; };
const titleBadges = (uid) => { const t = S.titles || {}; return (t.game && t.game === uid ? `<i class="tt tt-g" data-tt="game" role="img" aria-label="${TT.game[1]}">${TT.game[0]}</i>` : '') + (t.quiz && t.quiz === uid ? `<i class="tt tt-b" data-tt="quiz" role="img" aria-label="${TT.quiz[1]}">${TT.quiz[0]}</i>` : '') + (t.sly?.[uid] ? `<i class="tt tt-s" data-tt="sly" data-n="${+t.sly[uid]}" role="img" aria-label="${TT.sly[1]}">${TT.sly[0]}</i>` : ''); };
// İşarete dokununca üstünde küçük balon: "Haftanın entelektüeli" / "Haftanın oyuncusu"
// Balon yuvarlağın içine değil sayfaya konur; yeri ölçülüp ekranın içinde (kenarlardan en az 12 px) tutulur, uzunsa iki satır olur
function titleTip(badge) {
  document.querySelectorAll('.tt-tip').forEach((x) => x.remove());
  const host = badge.parentElement; if (!host) return;
  const h = document.documentElement, b = document.body;
  // iPhone'da innerWidth bazen gerçek genişlikten büyük gelir: en küçüğü esas alınır
  const W = ROT.on ? b.offsetWidth : Math.min(window.innerWidth, h.clientWidth || 9999, window.visualViewport?.width || 9999), H = ROT.on ? b.offsetHeight : window.innerHeight;
  let r = host.getBoundingClientRect();
  if (h.classList.contains('rot-l')) r = { left: W - r.bottom, right: W - r.top, top: r.left, bottom: r.right }; // sayfa döndürülmüşse onun kendi ölçüsüne çevir
  else if (h.classList.contains('rot-r')) r = { left: r.top, right: r.bottom, top: H - r.right, bottom: H - r.left };
  const tip = document.createElement('div'); tip.className = 'tt-tip'; tip.setAttribute('role', 'status');
  tip.textContent = (TT[badge.dataset.tt]?.[1] || '') + (badge.dataset.n ? ` · ${badge.dataset.n} kez çıktı` : '');
  const side = host.classList.contains('me-btn'); // profil düğmesi ekranın sağ üstünde: balon soluna açılır
  tip.style.maxWidth = `${Math.min(280, side ? r.left - 22 : W - 24)}px`;
  b.appendChild(tip);
  const w = tip.offsetWidth, t = tip.offsetHeight, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const x = side ? r.left - 10 - w : (r.left + r.right) / 2 - w / 2, up = r.top - 12 - t, y = side ? (r.top + r.bottom) / 2 - t / 2 : up >= 12 ? up : r.bottom + 12;
  tip.style.left = `${Math.round(clamp(x, 12, W - w - 12))}px`; tip.style.top = `${Math.round(clamp(y, 6, H - t - 12))}px`;
  navigator.vibrate?.(8);
  setTimeout(() => tip.classList.add('out'), 1900); setTimeout(() => tip.remove(), 2200);
}
const meFace = () => (faceUrl(me()) ? `<img class="me-ph" src="${faceUrl(me())}" alt="" draggable="false">` : esc(initialOf(S.ctx.display_name)));

// Kişi fotoğrafı yalnız rıza verenlerde görünür (sunucu zaten başkalarına göndermez; uygulama sahibinin ekranında da gizlenir)
const faceHidden = (id) => !!(id && id !== me() && S.kvList && S.kvList.some((r) => r.user_id === id && r.yuz !== true));
function avatar(name, id = '', cls = '') {
  let h = 0; for (const ch of String(id || name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AV_COLORS[h % AV_COLORS.length];
  const ini = String(name || '?').trim().charAt(0).toLocaleUpperCase('tr-TR');
  const bot = isBot(id), f = bot || faceHidden(id) ? '' : faceUrl(id);
  return `<span class="av ${cls} ${bot ? 'is-bot' : ''}${f ? ' ph' : ''}" style="background:${bot ? '#DCE6EF' : bg};color:${bot ? '#1D4E7A' : fg}" title="${esc(name)}">${f ? `<img src="${f}" alt="" draggable="false">` : esc(ini)}${bot ? '<i class="av-bot">🤖</i>' : ''}</span>`;
}

function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function errText(e) {
  const m = String(e?.message || e || 'Bir hata oluştu');
  const i = m.indexOf('TAYFA: ');
  if (i >= 0) return m.slice(i + 7);
  if (/Invalid login credentials/i.test(m)) return 'E-posta ya da şifre hatalı.';
  if (/already registered|already exists/i.test(m)) return 'Bu e-posta ile zaten bir hesap var.';
  if (/Password should be at least/i.test(m)) return 'Şifre en az 8 karakter olmalı.';
  if (/Email not confirmed/i.test(m)) return 'E-posta adresi henüz onaylanmamış.';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Çok sık denendi, birkaç dakika sonra tekrar dene.';
  if (/Token has expired|otp.*(invalid|expired)|invalid.*otp/i.test(m)) return 'Kod hatalı ya da süresi dolmuş.';
  if (/New password should be different/i.test(m)) return 'Yeni şifre eskisiyle aynı olamaz.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'İnternet bağlantısı yok gibi görünüyor.';
  return m;
}
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

const TZ = 'Europe/Istanbul';
const fmt = {
  day: (d) => new Intl.DateTimeFormat('tr-TR', { day: '2-digit', timeZone: TZ }).format(d),
  wd: (d) => new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: TZ }).format(d).toLocaleUpperCase('tr-TR').replace('.', ''),
  time: (d) => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d),
  long: (d) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d),
  short: (d) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d),
};

// ------------------------------------------------------------------ durum
const S = {
  session: null,
  ctx: {},            // my_context
  tab: 'home',
  view: 'main',       // main | admin
  events: [],
  rsvps: [],
  members: [],
  invites: [],
  authMode: 'login',
  setupNeeded: false,
  lastInvite: null,
};
let channel = null;

// ------------------------------------------------------------------ servis çalışanı ve bildirimler
let swReg = null;
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try { swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn(e); }
}

// Yeni sürüm gelince uygulamayı yenile (yazı yazılırken ya da oyun oynanırken değil, uygun anda)
let hadController = !!navigator.serviceWorker?.controller;
let pendingReload = false;
const safeToReload = () => {
  const a = document.activeElement;
  const typing = a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && a.value;
  return !typing && !document.getElementById('sb') && !document.getElementById('quiz') && S.view !== 'game' && !Hizli.isPlaying();
};
// Küçük açılır kutu (örn. tepkiye kim bastı): dokununca açılır, başka yere dokununca kapanır
export function whoPop(anchor, html) {
  document.querySelector('.who-pop')?.remove();
  const r = anchor.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'who-pop'; d.innerHTML = html;
  document.body.appendChild(d);
  const w = d.offsetWidth, h = d.offsetHeight;
  d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  d.style.top = `${r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8}px`;
  setTimeout(() => document.addEventListener('pointerdown', function off(e) {
    if (!d.contains(e.target)) { d.remove(); document.removeEventListener('pointerdown', off, true); }
  }, true), 0);
  setTimeout(() => d.remove(), 6000);
}
export function whoList(groups) { // groups: [[emoji, [uid...]], ...]
  return groups.map(([e, uids]) => `<div class="who-row"><span class="who-e">${e}</span><span>${uids.map((u) => esc(nameOf(u).split(' ')[0]) + (u === me() ? ' (sen)' : '')).join(', ')}</span></div>`).join('');
}
// Yeni sürüm: boştaysan kendiliğinden yenilenir, meşgulsen üstte "Yenile" bandı çıkar
function showUpdateBand() {
  if (document.getElementById('upd-band')) return;
  const b = document.createElement('button');
  b.id = 'upd-band'; b.className = 'upd-band';
  b.innerHTML = `${svg('refresh')}<span>Yeni sürüm var</span><b>Yenile</b>`;
  b.onclick = () => reloadQuiet();
  document.body.appendChild(b);
}
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (!hadController) { hadController = true; return; }
  if (safeToReload()) reloadQuiet(); else { pendingReload = true; showUpdateBand(); }
});
// Meşguliyet bitince (sayfa değişince) bekleyen güncellemeyi uygula
setInterval(() => { if (pendingReload && safeToReload() && document.visibilityState === 'visible') reloadQuiet(); }, 4000);

// Bildirime dokununca gidilecek yer (servis çalışanı kaydeder). iPhone'da mesaj bazen geç gelir;
// uygulama uyanınca birkaç kez bakılır, yönlendirme başarılı olunca kayıt silinir.
async function readNote(key) {
  try {
    const c = await caches.open('tayfa-yonlendirme');
    const r = await c.match(key);
    if (!r) return null;
    const t = await r.text();
    try { return JSON.parse(t); } catch (_) { return { url: t, at: Date.now() }; }
  } catch (_) { return null; }
}
async function checkPendingRoute() {
  const p = await readNote('pending');
  if (!p?.url) return;
  if (Date.now() - (p.at || 0) > 3 * 60 * 1000) { caches.open('tayfa-yonlendirme').then((c) => c.delete('pending')).catch(() => {}); return; }
  try {
    if (goUrl(p.url) !== false) await (await caches.open('tayfa-yonlendirme')).delete('pending');
  } catch (_) { /* */ }
}
function checkPendingSoon() {
  [0, 600, 1500, 3000].forEach((ms) => setTimeout(checkPendingRoute, ms));
}

// ------------------------------------------------------------------ bildirim kutusu
async function loadInbox() {
  if (S.ctx.status !== 'active') return;
  const { data, error } = await sb.from('inbox').select('*').eq('user_id', me()).order('created_at', { ascending: false }).limit(80);
  if (error) throw error;
  const dayAgo = Date.now() - 864e5;
  S.inbox = (data || []).filter((i) => new Date(i.created_at).getTime() > dayAgo);
  S.inboxUnread = S.inbox.filter((i) => !i.read_at).length;
  updateBell();
}
function updateBell() {
  const b = document.getElementById('h-bell'); if (!b) return;
  const n = S.inboxUnread || 0;
  b.querySelector('.n')?.remove();
  b.querySelector('.dot')?.remove();
  if (n) b.insertAdjacentHTML('beforeend', `<span class="n">${n > 9 ? '9+' : n}</span>`);
  else if (pushState() !== 'granted') b.insertAdjacentHTML('beforeend', '<span class="dot"></span>');
  b.setAttribute('aria-label', n ? `Bildirimler, ${n} okunmamış` : 'Bildirimler');
}
const kindOf = (i) => {
  const t = i.tag || '', u = i.url || '';
  if (/^king-/.test(t)) return ['game', 'crown'];
  if (/^(tavla|oyun-sohbet)-/.test(t) || u.includes('#oyun')) return ['game', 'dice'];
  if (/^(bahis|sohbet)-/.test(t) || u.includes('#sohbet')) return ['chat', 'chat'];
  if (/^(plan|onay|yorum)-/.test(t) || u.includes('#plan') || u.includes('#yonetim')) return ['plan', 'cal'];
  if (/^(album|tek)-/.test(t) || u.includes('#album') || u.includes('#anilar') || u.includes('#yeni')) return ['photo', 'img'];
  return ['other', 'bell'];
};
async function openInboxItem(i) {
  if (!i.read_at) {
    i.read_at = new Date().toISOString();
    S.inboxUnread = Math.max(0, (S.inboxUnread || 1) - 1);
    rpc('mark_inbox_read', { p_id: i.id }).catch(() => {});
  }
  if (goUrl(i.url) === false) goMain('home');
}
function inboxDay(d) {
  const k = (x) => new Intl.DateTimeFormat('tr-TR', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).format(x);
  const now = new Date();
  if (k(d) === k(now)) return 'BUGÜN';
  if (k(d) === k(new Date(now.getTime() - 864e5))) return 'DÜN';
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: TZ }).format(d).toLocaleUpperCase('tr-TR');
}
function ago(d) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return 'şimdi';
  if (s < 3600) return Math.floor(s / 60) + ' dk';
  if (s < 86400) return Math.floor(s / 3600) + ' sa';
  return fmt.time(d);
}
function renderInbox() {
  const dayAgo = Date.now() - 864e5; // bildirimler 1 gün saklanır
  const list = (S.inbox || []).filter((i) => new Date(i.created_at).getTime() > dayAgo);
  let body = ''; let day = '';
  let group = [];
  const flush = () => { if (group.length) body += `<div class="inbox">${group.join('')}</div>`; group = []; };
  list.forEach((i, idx) => {
    const d = new Date(i.created_at); const dk = inboxDay(d);
    if (dk !== day) { flush(); body += `<p class="inbox-day">${dk}</p>`; day = dk; }
    const [cls, ic] = kindOf(i);
    group.push(`<button class="ib ${i.read_at ? '' : 'new'}" data-ib="${idx}"><span class="ic ${cls}">${svg(ic)}</span>
      <span class="grow"><b>${esc(i.title)}</b><span>${esc(i.body)}</span></span>
      <span class="side">${esc(ago(d))}${i.read_at ? '' : '<i></i>'}</span></button>`);
  });
  flush();
  $app.innerHTML = `<div class="screen enter"><main class="content no-tabs">
    <div class="g-top"><button class="icon-btn" id="ib-back" aria-label="Geri">${svg('back')}</button>
      <div class="grow"><h1 style="font-size:22px">Bildirimler</h1></div>
      ${S.inboxUnread ? '<button class="btn small" id="ib-all" style="border:none;background:none;color:var(--accent)">Tümü okundu</button>' : ''}</div>
    ${list.length ? body : `<div class="card"><div class="empty">${ART.bell}<b style="color:var(--ink)">Bildirim yok</b><span>Yeni etkinlikler, oyun davetleri ve sana gelen yanıtlar burada görünür. Bildirimler 1 gün saklanır.</span></div></div>`}
    <p class="small" style="text-align:center">Son 30 günün bildirimleri burada durur</p>
  </main></div>`;
  document.getElementById('ib-back').onclick = () => goBack();
  document.getElementById('ib-all')?.addEventListener('click', async () => {
    try { await rpc('mark_inbox_read', { p_id: null }); } catch (e) { toast(errText(e)); }
    (S.inbox || []).forEach((i) => { i.read_at = i.read_at || new Date().toISOString(); });
    S.inboxUnread = 0; renderInbox();
  });
  $app.querySelectorAll('[data-ib]').forEach((b) => b.onclick = () => openInboxItem(list[+b.dataset.ib]));
}

// Uygulama açıkken gelen bildirim: üstte şerit
function atTarget(url) {
  if (!urlGroupOk(url)) return false;
  let h = ''; try { h = new URL(url || './', location.href).hash; } catch (_) { /* */ }
  const [k, id] = h.replace(/^#/, '').split('/');
  if (k === 'oyun') return S.view === 'game' && S.gameId === id;
  if (k === 'sohbet') return S.view === 'main' && S.tab === 'chat';
  if (k === 'yonetim') return S.view === 'admin';
  return false;
}
function showInApp(i) {
  if (Hizli.isPlaying()) return; // hızlı oyun sırasında bildirim açılmaz (zil kutusunda birikir)
  if (document.visibilityState !== 'visible' || atTarget(i.url)) return;
  if (pushState() === 'granted') return; // telefon bildirimi zaten geliyor, ikinci kez gösterme
  document.querySelector('.inapp')?.remove();
  const [, ic] = kindOf(i);
  const el = document.createElement('button');
  el.className = 'inapp';
  el.innerHTML = `<span class="ic">${svg(ic)}</span><span class="grow"><b>${esc(i.title)}</b><span>${esc(i.body)}</span></span><span class="go">Git</span>`;
  el.onclick = () => { el.remove(); openInboxItem(i); };
  document.body.appendChild(el);
  let y0 = null;
  el.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (y0 != null && y0 - e.touches[0].clientY > 25) { y0 = null; el.classList.add('out'); setTimeout(() => el.remove(), 200); } }, { passive: true });
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, 6000);
}

// Hızlı açılış: son görülen veriyi telefonda sakla, açılışta önce onu göster
const snapKey = () => 'tayfa-snap-' + me() + (activeGid() ? '-' + activeGid() : '');
function saveSnapshot() {
  try {
    localStorage.setItem(snapKey(), JSON.stringify({ ctx: S.ctx, members: S.members, events: S.events, rsvps: S.rsvps, commentCounts: S.commentCounts || {} }));
  } catch (_) { /* */ }
}
function loadSnapshot() {
  try {
    const o = JSON.parse(localStorage.getItem(snapKey()) || 'null');
    if (!o || o.ctx?.status !== 'active') return false;
    if (activeGid() && o.ctx.group_id !== activeGid()) return false;
    Object.assign(S, { ctx: o.ctx, members: o.members || [], events: o.events || [], rsvps: o.rsvps || [], commentCounts: o.commentCounts || {} });
    Hava.setPlace(S.ctx);
    return true;
  } catch (_) { return false; }
}
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function pushState() {
  if (!pushSupported()) return isIOS && !isStandalone ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return 'default';
}
function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function enablePush({ silent = false, quiet = false } = {}) {
  const st = pushState();
  if (st === 'needs-install') { if (!silent) showInstallSheet(); return false; }
  if (st === 'unsupported') { if (!silent) toast('Bu tarayıcı bildirimleri desteklemiyor.'); return false; }
  if (st === 'denied') { if (!silent && !quiet) toast('Bildirimler telefon ayarlarından kapalı.'); return false; }
  try {
    if (st === 'default') {
      if (silent) return false;
      const p = await Notification.requestPermission();
      if (p !== 'granted') { if (!quiet) toast('Bildirim izni verilmedi.'); return false; }
    }
    const reg = swReg || (await navigator.serviceWorker.ready);
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) });
    const j = sub.toJSON();
    await rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    if (!silent && !quiet) toast('Bildirimler açık');
    return true;
  } catch (e) {
    if (!silent) toast('Bildirim açılamadı: ' + errText(e));
    return false;
  }
}
async function disablePushForThisDevice() {
  try {
    const reg = swReg || (await navigator.serviceWorker?.ready);
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) { await rpc('delete_push_subscription', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  } catch (_) { /* yoksay */ }
}

// ------------------------------------------------------------------ veri
async function loadContext() {
  const [c0, kv] = await Promise.all([rpc('my_context'), rpc('kvkk_mine').catch(() => undefined)]);
  let ctx = c0 || {};
  if (kv !== undefined) S.kvkk = kv || { version: null };
  const act = (ctx.groups || []).filter((g) => g.status === 'active');
  if (act.length > 1) {
    let want = activeGid();
    if (!want || !act.some((g) => g.id === want)) { want = ctx.group_id; setActiveGid(want); }
    if (ctx.group_id !== want) {
      // Seçim sunucuya başlıkla ulaşmadıysa sunucuya kaydedilir; yine tutmazsa sunucunun dediği grup gösterilir
      // (ekranda bir grup, işlemde başka grup olmasın)
      try { await rpc('set_active_group', { p_group: want }); ctx = (await rpc('my_context')) || ctx; } catch (_) { /* */ }
      if (ctx.group_id !== want) setActiveGid(ctx.group_id);
    }
  } else if (activeGid()) setActiveGid('');
  S.ctx = ctx;
  Hava.setPlace(ctx);
  // Hiçbir grubu görünmüyorsa hesabın durup durmadığına bakılır: hesap silindiyse (grubu kapatıldıysa) giriş ekranına dönülür
  if (!ctx.status && !S._userChecked) {
    S._userChecked = true;
    try {
      const { error } = await sb.auth.getUser();
      if (error && [401, 403, 404].includes(error.status)) { setActiveGid(''); await sb.auth.signOut({ scope: 'local' }); return; }
    } catch (_) { /* bağlantı yoksa dokunma */ }
  }
  // Servis çalışanı bildirime dokunulunca sayfayı yenilemek gerekip gerekmediğini buradan anlar
  try {
    const c = await caches.open('tayfa-yonlendirme');
    if (act.length > 1) await c.put('grup', new Response(JSON.stringify({ g: ctx.group_id }))); else await c.delete('grup');
  } catch (_) { /* */ }
}
// ------------------------------------------------------------------ gruplar
const myGroups = () => (S.ctx.groups || []);
const multiGroup = () => myGroups().filter((g) => g.status === 'active').length > 1;
// Telefonda saklanan kayıtların grup eki: kişinin ilk grubunda ek yok (eski kayıtlar aynen geçerli)
const gsuf = () => (multiGroup() && S.ctx.group_id !== myGroups()[0]?.id ? '-' + S.ctx.group_id : '');
async function switchGroup(gid, hash) {
  if (!gid || gid === S.ctx.group_id) { if (hash) route(hash); return; }
  try { await rpc('set_active_group', { p_group: gid }); } catch (e) { toast(errText(e)); return; }
  setActiveGid(gid);
  try { history.replaceState(null, '', location.pathname + (hash && hash !== '#ana' ? hash : '')); } catch (_) { /* */ }
  reloadQuiet();
}
// Bildirim bağlantısı: başka gruba aitse önce o gruba geçilir. true: gidildi, false: gidilemedi
function goUrl(url) {
  let u; try { u = new URL(url || './', location.href); } catch (_) { return false; }
  const g = u.searchParams.get('g');
  if (g && g !== S.ctx.group_id && myGroups().some((x) => x.id === g && x.status === 'active')) { switchGroup(g, u.hash || '#ana'); return true; }
  return route(u.hash || '#ana');
}
const urlGroupOk = (url) => { try { const g = new URL(url || './', location.href).searchParams.get('g'); return !g || g === S.ctx.group_id; } catch (_) { return true; } };
async function loadGroupBadges() {
  if (!multiGroup()) { S.grpBadges = null; return; }
  try { S.grpBadges = (await rpc('group_badges')) || {}; } catch (_) { return; }
  drawMeDot();
}
const otherGroupsUnread = () => Object.entries(S.grpBadges || {}).some(([g, n]) => g !== S.ctx.group_id && n > 0)
  || (S.inbox || []).some((i) => !i.read_at && !urlGroupOk(i.url));
function drawMeDot() {
  const b = document.getElementById('h-me'); if (!b) return;
  b.querySelector('.me-dot')?.remove();
  if (multiGroup() && otherGroupsUnread()) b.insertAdjacentHTML('beforeend', '<i class="me-dot" aria-label="Diğer grupta okunmamış var"></i>');
}
async function loadData() {
  if (S.ctx.status !== 'active') return;
  Quiz.loadQuiz(); // ötekileri beklemez
  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
  const [ev, mem] = await Promise.all([
    sb.from('events').select('*').eq('group_id', S.ctx.group_id).gte('starts_at', since).order('starts_at'),
    sb.from('members').select('*').eq('group_id', S.ctx.group_id),
  ]);
  if (ev.error) throw ev.error;
  if (mem.error) throw mem.error;
  S.events = ev.data || [];
  S.members = mem.data || [];
  refreshFaces(); loadTitles();
  const ids = S.events.map((e) => e.id);
  if (ids.length) {
    const r = await sb.from('rsvps').select('*').in('event_id', ids);
    if (r.error) throw r.error;
    S.rsvps = r.data || [];
  } else S.rsvps = [];
  S.evStatus = [];
  if (ids.length) {
    const es = await sb.from('event_status').select('*').in('event_id', ids);
    S.evStatus = es.data || [];
  }
  if (ids.length) {
    const c = await sb.from('comments').select('target_id').eq('target_type', 'event').in('target_id', ids);
    S.commentCounts = {};
    for (const r of c.data || []) S.commentCounts[r.target_id] = (S.commentCounts[r.target_id] || 0) + 1;
  }
  // Yöneticiden "bildirimleri aç" hatırlatması: izin verilmemişse kart göster, verilmişse hatırlatmayı sil
  if (pushState() === 'granted') { if (!S.pushAskCleared) { S.pushAskCleared = true; rpc('clear_push_request').catch(() => {}); } S.pushAsk = null; }
  else { try { S.pushAsk = await rpc('my_push_request'); } catch (_) { S.pushAsk = null; } }
  if (isAdmin()) {
    S.invites = (await rpc('list_invites')) || [];
    try { S.pushOn = Object.fromEntries(((await rpc('member_push_status')) || []).map((r) => [r.user_id, r.devices])); } catch (_) { S.pushOn = null; }
    try { S.kvList = (await rpc('kvkk_list')) || []; } catch (_) { S.kvList = null; }
  }
  saveSnapshot();
  Sohbet.loadUnread().catch(() => {});
  if (!S._chatPre) { S._chatPre = true; setTimeout(() => { if (!(S.view === 'main' && S.tab === 'chat')) Sohbet.prefetch(); }, 1500); }
  loadInbox().then(drawMeDot).catch(() => {});
  loadGroupBadges().catch(() => {});
  Hatirlat.load().catch(() => {});
  loadOnThisDay().catch(() => {});
  loadSocial().catch(() => {});
  Hava.load().then(() => paintWeather()).catch(() => {});
}
// Hava verisi gelince ana sayfadaki efekti ve kutuyu tazele
function paintWeather() {
  if (!(S.view === 'main' && S.tab === 'home')) return;
  const top = document.querySelector('.home-top'); if (!top) return;
  const chip = document.getElementById('wx-chip');
  if (chip) { chip.outerHTML = Hava.heroHtml(); document.getElementById('wx-chip')?.addEventListener('click', () => Hava.openForecast()); }
  const cond = document.getElementById('wx-cond');
  if (cond) { cond.outerHTML = Hava.condHtml(); document.getElementById('wx-cond')?.addEventListener('click', () => Hava.openForecast()); }
  const root = top.closest('.home-sky') || top.parentElement;
  const old = root.querySelector(':scope > .wx-fx'); const html = seasonOn() ? Hava.fxHtml() : '';
  if (old) old.outerHTML = html || ''; else if (html) root.insertAdjacentHTML('afterbegin', html);
}

// ------------------------------------------------------------------ çevrimiçi ve açık oyun davetleri
async function loadSocial() {
  if (S.ctx.status !== 'active') return;
  const [on, calls] = await Promise.all([
    rpc('who_online').catch(() => null),
    Promise.resolve({ data: [] }), // "Tavla atan var mı?" kaldırıldı
  ]);
  const before = JSON.stringify([S.online, (S.calls || []).map((c) => c.id)]);
  if (on) S.online = on;
  S.calls = calls.data || S.calls || [];
  if (before !== JSON.stringify([S.online, S.calls.map((c) => c.id)])) drawSocial();
}
function pingOnline() {
  if (!S.session || S.ctx.status !== 'active' || document.visibilityState !== 'visible') return;
  rpc('ping_online').catch(() => {});
}
setInterval(() => { pingOnline(); if (S.session && document.visibilityState === 'visible') loadSocial().catch(() => {}); }, 30000);
const isOnline = (u) => u === me() || (S.online || []).includes(u);
function bindPeople() {
  const el = document.getElementById('top-people'); if (!el || el.tagName !== 'BUTTON') return;
  el.onclick = (ev) => {
    const tt = ev.target.closest?.('[data-tt]'); if (tt) { titleTip(tt); return; }
    const act = activeMembers().filter((m) => m.user_id !== me()).sort((x, y) => isOnline(y.user_id) - isOnline(x.user_id));
    openSheet(`${sheetHead('Tayfa')}${act.map((m) => `<div class="si-row">${avatar(m.display_name, m.user_id, isOnline(m.user_id) ? 'online' : '')}<span class="grow">${esc(m.display_name)}</span><small>${isOnline(m.user_id) ? 'çevrimiçi' : ''}</small></div>`).join('')}`);
  };
}
function drawSocial() {
  if (!(S.view === 'main' && S.tab === 'home')) return;
  const tp = document.getElementById('top-people'); if (tp) { tp.outerHTML = topPeople(); bindPeople(); }
  const cl = document.getElementById('calls'); if (cl) { cl.innerHTML = callCards(); bindCalls(); }
}
function topPeople() {
  const act = activeMembers();
  const others = act.filter((m) => m.user_id !== me()).sort((a, b) => isOnline(b.user_id) - isOnline(a.user_id));
  if (!others.length) return '<div id="top-people"></div>';
  const n = others.filter((m) => isOnline(m.user_id)).length;
  if (S.tab === 'home') {
    // Kişi daireleri (38 px, aralıklı): çevrimiçi olanlar önde ve yeşil halkalı, diğerleri soluk. Ekrana göre en çok 7 yer
    // (390 px ve üstü 7, 360-389 px 6, daha darında 5); sığmazsa son yerde "+N"
    const slots = Math.max(4, Math.min(7, Math.floor((window.innerWidth - 81) / 43)));
    const show = others.length <= slots ? others.slice() : others.slice(0, slots - 1), more = others.length - show.length;
    // unvan sahibi görünen sıranın dışında kaldıysa içeri alınır (işaret hep görünsün)
    const tl = S.titles || {}, titled = (u) => u === tl.quiz || u === tl.game || !!tl.sly?.[u];
    others.filter((m) => titled(m.user_id) && !show.includes(m)).forEach((m) => { for (let k = show.length - 1; k >= 0; k--) if (!titled(show[k].user_id)) { show[k] = m; break; } });
    const one = (m) => { const b = titleBadges(m.user_id), a = avatar(m.display_name, m.user_id, (isOnline(m.user_id) ? 'online' : 'away') + (b ? ' ttd' : '')); return b ? a.replace(/<\/span>$/, b + '</span>') : a; };
    return `<button class="h3-ppl" id="top-people" aria-label="${n ? `${n} kişi çevrimiçi` : `${act.length} kişi`}, listeyi aç">${show.map(one).join('')}${more > 0 ? `<span class="h3-more">+${more}</span>` : ''}</button>`;
  }
  return `<div class="top-people" id="top-people"><span class="avatars">${others.slice(0, 6).map((m) => avatar(m.display_name, m.user_id, isOnline(m.user_id) ? 'online' : '')).join('')}</span>
      <span>${n ? `<b class="on-n">${n} çevrimiçi</b>` : `${act.length} kişi`}</span></div>`;
}
const lenTxt = (c) => (c.match_to === 1 ? 'Tek el' : `${c.match_to || 5} sayılık`);
function callCards() {
  return (S.calls || []).map((c) => c.created_by === me()
    ? `<div class="call mine"><span class="call-ic">🎲</span><span class="grow"><b>Tavla davetin açık</b><span>${lenTxt(c)} · Kabul eden ilk kişiyle başlar</span></span><button class="btn small" data-call-x="${c.id}">İptal</button></div>`
    : `<div class="call"><span class="call-ic">🎲</span><span class="grow"><b>${esc(nameOf(c.created_by).split(' ')[0])} tavla arıyor</b><span>${lenTxt(c)} · İlk kabul eden oynar</span></span><button class="btn small primary" data-call-ok="${c.id}">Oyna</button></div>`).join('');
}
function bindCalls() {
  $app.querySelectorAll('[data-call-ok]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { const g = await rpc('accept_call', { p_call: b.dataset.callOk }); route('#oyun/' + g); }
    catch (e) { toast(errText(e)); loadSocial().catch(() => {}); }
  });
  $app.querySelectorAll('[data-call-x]').forEach((b) => b.onclick = async () => {
    try { await rpc('cancel_call', { p_call: b.dataset.callX }); S.calls = (S.calls || []).filter((c) => c.id !== b.dataset.callX); drawSocial(); }
    catch (e) { toast(errText(e)); }
  });
}
export async function openCall(len = 5) {
  try {
    await rpc('open_call', { p_kind: 'tavla', p_match: len });
    toast('Herkese haber gitti, ilk kabul eden seninle oynayacak 🎲', 3500);
    await loadSocial();
  } catch (e) { toast(errText(e)); }
}
try { localStorage.removeItem('tayfa-bot-tavla'); localStorage.removeItem('tayfa-bot-king'); } catch (_) { /* eski antrenman kayıtları */ }

// "Geçen yıl bugün": günde bir kez sorulur
async function loadOnThisDay() {
  const today = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ }).format(new Date());
  if (S.otdDay === today) return;
  const list = (await rpc('on_this_day')) || [];
  S.otdDay = today;
  S.otd = list;
  S.otdUrls = list.length ? await Anilar.thumbUrls(list.slice(0, 4).map((p) => p.thumb_path)) : null;
  if (S.view === 'main' && S.tab === 'home' && list.length && !document.getElementById('sb')) render();
}

// Hava durumu (Open-Meteo, ücretsiz, anahtarsız): plan konumu varsa onu, yoksa yer adını arar
const WX = new Map();
const WX_TEXT = [[0, 'Açık', 'sun'], [2, 'Parçalı bulutlu', 'cloudSun'], [3, 'Bulutlu', 'cloud'], [48, 'Sisli', 'fog'], [57, 'Çisenti', 'rain'],
  [67, 'Yağmurlu', 'rain'], [77, 'Karlı', 'snow'], [82, 'Sağanak', 'rain'], [86, 'Kar sağanağı', 'snow'], [99, 'Fırtınalı', 'storm']];
const WXP = new Map();
function weatherFor(e) {
  if (!WXP.has(e.id)) WXP.set(e.id, fetchWeather(e));
  return WXP.get(e.id);
}
async function fetchWeather(e) {
  const start = new Date(e.starts_at);
  const days = (start - Date.now()) / 864e5;
  if (days > 15 || days < -0.3) return null;
  try {
    let lat = e.lat, lng = e.lng;
    if (lat == null && e.place) {
      const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(e.place)}&count=1&language=tr&countryCode=TR`).then((r) => r.json());
      const r = g?.results?.[0];
      if (r) { lat = r.latitude; lng = r.longitude; }
    }
    if (lat == null) return null;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(start);
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=temperature_2m,weather_code&timezone=Europe%2FIstanbul&start_date=${day}&end_date=${day}`).then((r) => r.json());
    const hour = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: TZ }).format(start);
    const t = f?.hourly?.temperature_2m?.[hour]; const c = f?.hourly?.weather_code?.[hour];
    if (t == null || c == null) return null;
    const [, text, icon] = WX_TEXT.find(([max]) => c <= max) || WX_TEXT[WX_TEXT.length - 1];
    const w = { t: Math.round(t), text, icon };
    WX.set(e.id, w);
    return w;
  } catch (_) { return null; }
}
const wxChip = (w, short) => w ? `<span class="wx" title="${esc(w.text)}">${svg(w.icon)}${w.t}°${short ? '' : ' · ' + esc(w.text)}</span>` : '';
function fillWeather() {
  document.querySelectorAll('[data-wx]').forEach(async (el) => {
    const e = S.events.find((x) => x.id === el.dataset.wx); if (!e) return;
    const w = await weatherFor(e);
    if (w && el.isConnected) el.innerHTML = wxChip(w, !!el.dataset.short);
  });
}
const isAdmin = () => S.ctx.role === 'admin' && S.ctx.status === 'active';
const me = () => S.session?.user?.id;
const nameOf = (uid) => BOT_NAMES[uid] || S.members.find((m) => m.user_id === uid)?.display_name || 'Bir üye';
const activeMembers = () => S.members.filter((m) => m.status === 'active');
const pendingMembers = () => S.members.filter((m) => m.status === 'pending');
const pendingEvents = () => S.events.filter((e) => e.status === 'pending');

function subscribeRealtime() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  if (S.ctx.status !== 'active') return;
  let t;
  const refresh = () => { clearTimeout(t); t = setTimeout(() => refreshAll(), 400); };
  channel = sb.channel('tayfa-' + S.ctx.group_id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rsvps' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_calls' }, () => loadSocial().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'event_status' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kafa_duels' }, ({ new: d }) => { try { Kafa.onDuel(d); } catch (_) { /* */ } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sapan_duels' }, ({ new: d }) => { try { Sapan.onDuel(d); } catch (_) { /* */ } })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${S.ctx.group_id}` }, ({ new: m }) => {
      if (!m || m.game_id || m.kind === 'system' || m.sender === me()) return;
      if (S.view === 'main' && S.tab === 'chat' && document.visibilityState === 'visible') return; // sohbet açık: okunuyor
      S.unreadCount = (S.unreadCount || 0) + 1; S.unreadChat = true;
      updateTabDots();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox', filter: `user_id=eq.${me()}` }, ({ new: i }) => {
      if (!i || (S.inbox || []).some((x) => x.id === i.id)) return;
      S.inbox = [i, ...(S.inbox || [])];
      if (atTarget(i.url) && document.visibilityState === 'visible') { // zaten o ekrandayız: okundu say
        i.read_at = new Date().toISOString(); rpc('mark_inbox_read', { p_id: i.id }).catch(() => {});
        if (S.view === 'inbox') renderInbox();
        return;
      }
      S.inboxUnread = (S.inboxUnread || 0) + 1;
      updateBell();
      if (S.view === 'inbox') renderInbox();
      showInApp(i);
    })
    .subscribe();
}
async function refreshAll() {
  try {
    const before = S.ctx.status, beforeG = S.ctx.group_id;
    await loadContext();
    // Açık olan gruptan çıkarıldıysa (ya da grup başka yerden değiştiyse) uygulama yeni grupla baştan açılır
    if (beforeG && S.ctx.group_id && S.ctx.group_id !== beforeG) { reloadQuiet(); return; }
    if (S.ctx.status !== before) subscribeRealtime();
    await loadData();
  } catch (e) { console.warn(e); }
  if (S.ctx.status !== 'active' || S.view === 'admin' || (S.view === 'main' && S.tab === 'home')) render();
  else if (S.view === 'main') updateTabDots();
}

// ------------------------------------------------------------------ çizim
let lastView = null, lastGame = null;
// Sayfa geçişi: sekmeler arasında yana kayma, alt sayfalara girerken sağdan, dönerken soldan
const TAB_ORDER = ['home', 'memory', 'chat', 'game'];
// Açılış ekranı: sıfırdan açılışta 2,25 sn (gemi ve dolan yazı), bildirimle ya da yeni sürümle açılışta kısa
const T0 = window.__spT0 || performance.now(); // açılış ekranının çizildiği an
const QUICK = document.documentElement.classList.contains('sp-quick');
try { sessionStorage.removeItem('tayfa-yenilendi'); } catch (_) { /* */ }
function hideSplash() {
  const sp = document.getElementById('splash'); if (!sp || sp.dataset.out) return;
  sp.dataset.out = '1';
  // Stil dosyası artık açılışı bekletmiyor; açılış ekranı, stil uygulanmadan kalkmasın (en fazla 3 sn bekler)
  const styled = () => !!getComputedStyle(document.documentElement).getPropertyValue('--navy').trim();
  const fade = (n = 0) => { if (!styled() && n < 60) { setTimeout(() => fade(n + 1), 50); return; } sp.style.opacity = '0'; setTimeout(() => sp.remove(), 380); };
  setTimeout(fade, Math.max(0, (QUICK ? 250 : 2250) - (performance.now() - T0)));
}
// Yeni sürüm için yenilerken açılış ekranı kısa geçsin
function reloadQuiet() { try { sessionStorage.setItem('tayfa-yenilendi', '1'); } catch (_) { /* */ } location.reload(); }
// ---------------------------------------------------------------- sayfa geçişleri
// Eski ekranın görüntüsü (kopyası) kısa süre üstte/altta tutulur, yeni ekran aynı anda gelir:
//  - sekmeler arası: eski ekran silikleşir, yenisi altında belirir; alttaki seçili hap yeni sekmeye kayar
//  - alt sayfaya giriş (albüm, oyun, yönetim, bildirimler): yeni sayfa sağdan gelir, eskisi hafifçe sola çekilir
//  - geri dönüş: sayfa sağa çekilir, alttaki ekran yerine oturur
// Çizim eskisi gibi anında yapılır (kod akışı değişmez); telefonda "hareketi azalt" açıksa geçiş yoktur.
const PG = { ghost: null, anims: [], pillFrom: null, dragAt: 0 };
// Belleği az telefonlarda (ucuz Android) cam bulanıklığı kaydırmayı ağırlaştırır: orada düz yarı saydam renk kullanılır
try { if (navigator.deviceMemory && navigator.deviceMemory <= 3) document.documentElement.classList.add('lowfx'); } catch (_) { /* */ }
const PG_EASE = 'cubic-bezier(.32,.72,0,1)';
const noMotion = () => { try { return ROT.on || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
// ---------------------------------------------------------------- ekran yönü
// King, Batak, Okey ve 101 dışında uygulama dik kalır.
//  - Android: ekran gerçekten dik kilitlenir.
//  - iPhone: kilit yok; telefon yan çevrilince içerik ters yöne döndürülür, göze dönmemiş gibi dik görünür.
const ROT = { on: false, apiOk: false, t: 0 };
function applyOrient() {
  let free = false;
  try { free = wide() || (S.view === 'game' && Oyunlar.rotateOk()); } catch (_) { /* */ }
  try {
    const so = window.screen && screen.orientation;
    if (so && typeof so.lock === 'function') {
      if (free && wide()) so.lock('landscape').then(() => { ROT.apiOk = true; }, () => { try { so.unlock(); } catch (_) { /* */ } });
      else if (free) { if (ROT.apiOk && so.unlock) so.unlock(); }
      else so.lock('portrait').then(() => { ROT.apiOk = true; if (ROT.on) applyOrient(); }, () => { ROT.apiOk = false; });
    }
  } catch (_) { /* */ }
  const phone = (navigator.maxTouchPoints || 0) > 0 && Math.min(screen.width, screen.height) < 600;
  const raw = typeof window.orientation === 'number' ? window.orientation : (window.screen && screen.orientation ? screen.orientation.angle : 0);
  const ang = ((raw % 360) + 360) % 360;
  const side = phone && !free && !ROT.apiOk && window.innerWidth > window.innerHeight ? (ang === 90 ? 'l' : ang === 270 ? 'r' : '') : '';
  const h = document.documentElement, b = document.body;
  if (side) {
    if (!ROT.on) pgClear();
    ROT.on = true; h.classList.toggle('rot-l', side === 'l'); h.classList.toggle('rot-r', side === 'r');
    b.style.width = `${window.innerHeight}px`; b.style.height = `${window.innerWidth}px`;
  } else if (ROT.on) {
    ROT.on = false; h.classList.remove('rot-l', 'rot-r'); b.style.width = ''; b.style.height = '';
  }
  setAppH();
  fitTopCol();
}
// Tam ekran sayfaların (Oyunlar, Anılar haritası) yüksekliği uygulamanın kendi ölçüsüyle verilir: iPhone'da ana ekrandan
// açılan uygulamada telefon yandan dike dönünce ekran yüksekliği ölçüsü (100dvh) yan haldeki kısa değerde takılı kalabiliyor.
function setAppH() {
  if (wide()) return; // Kafa topu, Poligon yan ekranda oynanır; altındaki ana sayfanın boyu değişmez
  const hh = ROT.on ? window.innerWidth : window.innerHeight;
  if (hh > 200) document.documentElement.style.setProperty('--app-h', `${hh}px`);
}
setAppH();
window.addEventListener('pageshow', () => { setAppH(); setTimeout(setAppH, 500); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { setAppH(); setTimeout(setAppH, 500); } });
try { document.fonts && document.fonts.ready.then(() => fitTopCol()); } catch (_) { /* */ }
const orientSoon = () => { clearTimeout(ROT.t); ROT.t = setTimeout(applyOrient, 60); setTimeout(applyOrient, 400); setTimeout(applyOrient, 1000); };
window.addEventListener('orientationchange', orientSoon);
window.addEventListener('resize', orientSoon);
// Ana sayfada sağdaki düğme sırası: hep aynı yerden başlar; yöneticide kelime kutusunun altında,
// diğerlerinde (bir düğme eksik) kelime kutusunun üstünde biter. Aradaki boşluk buna göre açılır.
function fitTopCol() {
  const col = document.querySelector('.home-top .top-col'), card = document.getElementById('word-card');
  if (!col) return;
  col.style.height = '';
  if (!card || ROT.on) return;
  const n = col.children.length, top = col.offsetTop, edge = card.offsetTop + (n >= 6 ? card.offsetHeight : 0);
  const h = edge - top, min = n * 38 + (n - 1) * 3;
  if (h >= min && h <= n * 38 + (n - 1) * 22) col.style.height = `${h}px`;
}
function pgClear() {
  PG.anims.forEach((a) => { try { a.cancel(); } catch (_) { /* */ } }); PG.anims = [];
  if (PG.ghost) { PG.ghost.remove(); PG.ghost = null; }
  $app.style.boxShadow = '';
  document.querySelectorAll('.tab-ink, .tab-tip').forEach((e) => e.remove());
  document.querySelectorAll('.tabbar.inking').forEach((e) => e.classList.remove('inking'));
}
function pgSnapshot(type) {
  const scr = $app.firstElementChild; if (!scr || typeof scr.animate !== 'function') return null;
  if (scr.getElementsByTagName('*').length > 2500) return null; // çok kalabalık ekran (uzun sohbet): kopyalama, sade geç
  const obar = scr.querySelector('.tabbar'), on = obar && obar.querySelector('.tab.on'), pill = PG.pillFrom || (on ? on.getBoundingClientRect() : null);
  PG.pillFrom = null;
  const barBg = obar ? getComputedStyle(obar).backgroundColor : null;
  const clone = scr.cloneNode(true);
  clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  if (type === 'tab') clone.querySelectorAll('.tabbar').forEach((e) => e.remove()); // sekme çubuğu yerinde kalır, yalnız hap kayar
  // Çizim alanlarının (hava efekti vb.) o anki görüntüsünü de taşı
  const a = scr.querySelectorAll('canvas'), b = clone.querySelectorAll('canvas');
  a.forEach((c, k) => { try { if (b[k] && c.width && c.height) b[k].getContext('2d').drawImage(c, 0, 0); } catch (_) { /* */ } });
  const g = document.createElement('div'); g.className = 'pg-ghost pg-' + type; g.setAttribute('aria-hidden', 'true');
  const sc = document.createElement('div'); sc.className = 'pg-ghost-sc'; sc.appendChild(clone); g.appendChild(sc);
  return { g, sc, top: $app.scrollTop, pill, barBg };
}
// Sekme geçişi: eski ekranın kopyası yok. Yeni içerik geldiği yönden 18 piksel kayarak ve belirerek girer (240 ms);
// alt menü yerinde durur, seçili hap eski sekmeden yenisine kayar.
function pgTabBefore() {
  const obar = $app.querySelector('.tabbar'), on = obar && obar.querySelector('.tab.on');
  const pill = PG.pillFrom || (on ? on.getBoundingClientRect() : null);
  PG.pillFrom = null;
  return { tab: true, pill, barBg: obar ? getComputedStyle(obar).backgroundColor : null, from: obar && on ? [...obar.querySelectorAll('.tab')].indexOf(on) : -1 };
}
function pgTab({ pill, barBg, from }) {
  const A = (el, kf, o) => { const an = el.animate(kf, { easing: PG_EASE, fill: 'backwards', ...o }); PG.anims.push(an); return an; };
  const scr = $app.firstElementChild; if (!scr) return;
  const bar = scr.querySelector('.tabbar'), on = bar && bar.querySelector('.tab.on');
  const to = bar && on ? [...bar.querySelectorAll('.tab')].indexOf(on) : -1;
  const dir = from >= 0 && to >= 0 && to !== from ? (to > from ? 1 : -1) : 0;
  // Sayfanın zemini (gökyüzü) yerinde kalır, içindeki parçalar girer. Sabit konumlu parçalar (hava efekti, sohbet alanı)
  // kendileri hareket ettirilir; kapsayıcı oynatılsaydı bu parçalar geçiş süresince yerinden kayardı.
  const main = [...scr.children].find((c) => c.classList.contains('content'));
  let parts = main ? [...main.children] : [...scr.children].filter((c) => c !== bar);
  if (parts.length > 40) parts = main ? [main] : [];
  parts.forEach((el) => {
    const slide = dir && parts.length <= 40 && el !== main && getComputedStyle(el).transform === 'none';
    A(el, slide ? [{ transform: `translateX(${dir * 18}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
  });
  if (bar && barBg) { const nb = getComputedStyle(bar).backgroundColor; if (nb !== barBg) A(bar, [{ backgroundColor: barBg }, { backgroundColor: nb }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' }); }
  if (bar && on && pill) {
    const br = bar.getBoundingClientRect(), nr = on.getBoundingClientRect(), cs = getComputedStyle(on);
    const ink = document.createElement('i'); ink.className = 'tab-ink';
    ink.style.cssText = `top:${nr.top - br.top}px;height:${nr.height}px;background:${cs.backgroundColor};border-radius:${cs.borderRadius};box-shadow:${cs.boxShadow}`;
    bar.prepend(ink); bar.classList.add('inking');
    A(ink, [{ left: `${pill.left - br.left}px`, width: `${pill.width}px` }, { left: `${nr.left - br.left}px`, width: `${nr.width}px` }], { duration: 320, fill: 'both' });
  }
  const mine = PG.anims.slice();
  setTimeout(() => { if (PG.anims.length === mine.length && PG.anims.every((x, i) => x === mine[i])) pgClear(); }, 400); // bitince temizle (araya yeni geçiş girmediyse)
}
function pgRun(type, snap) {
  if (type === 'tab') return pgTab(snap);
  const { g, sc, top } = snap, done = () => { if (PG.ghost === g) pgClear(); };
  $app.after(g); // kopya hep asıl ekrandan sonra durur: kod asıl ekranın parçalarını bulmaya devam eder
  sc.scrollTop = top; PG.ghost = g;
  const A = (el, kf, o) => { const an = el.animate(kf, { easing: PG_EASE, fill: 'both', ...o }); PG.anims.push(an); return an; };
  let main;
  if (type === 'fwd') {
    $app.style.boxShadow = '-14px 0 34px rgba(0,0,0,.28)';
    A(g, [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-22%)', opacity: .55 }], { duration: 360 });
    main = A($app, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: 360, fill: 'backwards' });
  } else {
    A($app, [{ transform: 'translateX(-22%)', opacity: .55 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 340, fill: 'backwards' });
    main = A(g, [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: 340 });
  }
  const longest = PG.anims.reduce((m, a) => { const t = a.effect.getComputedTiming(); return Math.max(m, (t.delay || 0) + (t.duration || 0)); }, 0);
  setTimeout(done, longest + 60); // bitiş olayı gelmese de kopya mutlaka kaldırılır
  if (main && main.finished) main.finished.then(done).catch(() => {});
}
// Alttaki menüde parmağı sürükleyerek sekme değiştirme: hap parmağı izler, bırakılan sekme açılır
function bindTabDrag(bar) {
  if (!bar || !window.PointerEvent) return;
  let st = null;
  const off = () => ROT.on; // içerik ters çevrilmişken parmak yönü şaşar: sürükleme kapalı, dokunma çalışır
  const tabs = () => [...bar.querySelectorAll('.tab')];
  const nearest = (x) => tabs().reduce((b, t) => { const r = t.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2)); return !b || d < b.d ? { t, d } : b; }, null)?.t;
  const place = (x) => {
    const br = bar.getBoundingClientRect(), left = Math.max(6, Math.min(br.width - st.w - 6, x - br.left - st.w / 2));
    st.ink.style.transform = `translateX(${left}px)`;
    const aim = nearest(x); tabs().forEach((t) => t.classList.toggle('aim', t === aim));
    if (st.tip && aim) {
      if (st.tipKey !== aim.dataset.tab) { st.tipKey = aim.dataset.tab; const ic = aim.querySelector('svg'); st.tip.innerHTML = `${ic ? ic.outerHTML : ''}<b>${esc(aim.getAttribute('aria-label') || '')}</b>`; }
      const tw = st.tip.offsetWidth || 76;
      st.tip.style.transform = `translateX(${Math.max(2, Math.min(br.width - tw - 2, x - br.left - tw / 2))}px)`;
    }
  };
  bar.addEventListener('pointerdown', (e) => { if (off() || (e.pointerType === 'mouse' && e.button !== 0)) return; st = { x: e.clientX, id: e.pointerId, drag: false }; });
  bar.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.drag) {
      if (Math.abs(e.clientX - st.x) < 10) return;
      const on = bar.querySelector('.tab.on'); if (!on) { st = null; return; }
      pgClear();
      const br = bar.getBoundingClientRect(), r = on.getBoundingClientRect(), cs = getComputedStyle(on);
      const ink = document.createElement('i'); ink.className = 'tab-ink';
      ink.style.cssText = `top:${r.top - br.top}px;height:${r.height}px;width:${r.width}px;background:${cs.backgroundColor};border-radius:${cs.borderRadius};box-shadow:${cs.boxShadow}`;
      // Parmak ikonu kapattığı için çubuğun üstünde, parmağın hizasında hangi sekmede olunduğunu gösteren baloncuk
      const tip = document.createElement('div'); tip.className = 'tab-tip'; tip.setAttribute('aria-hidden', 'true'); bar.append(tip); st.tip = tip;
      bar.prepend(ink); bar.classList.add('inking', 'dragging');
      try { bar.setPointerCapture(e.pointerId); } catch (_) { /* */ }
      bar.style.setProperty('--aim', cs.color);
      st.drag = true; st.ink = ink; st.w = r.width; // sekmeler eşit genişlikte: elips boyunu korur
    }
    e.preventDefault(); place(e.clientX);
  });
  const end = (e, cancel) => {
    if (!st || e.pointerId !== st.id) return;
    const s0 = st; st = null; if (!s0.drag) return;
    PG.dragAt = Date.now();
    const t = cancel ? null : nearest(e.clientX), key = t && t.dataset.tab, from = s0.ink.getBoundingClientRect();
    tabs().forEach((x) => x.classList.remove('aim'));
    if (key && key !== S.tab) { PG.pillFrom = from; S.tab = key; render(); $app.scrollTop = 0; return; }
    // Aynı sekmede bırakıldı: hap yerine döner
    const on = bar.querySelector('.tab.on'), br = bar.getBoundingClientRect(), r = on && on.getBoundingClientRect();
    const fin = () => { s0.ink.remove(); bar.classList.remove('inking', 'dragging'); };
    s0.tip?.remove();
    if (!r || noMotion() || !s0.ink.animate) { fin(); return; }
    s0.ink.animate([{ transform: s0.ink.style.transform }, { transform: `translateX(${r.left - br.left}px)` }], { duration: 220, easing: PG_EASE, fill: 'forwards' }).finished.then(fin, fin);
  };
  bar.addEventListener('pointerup', (e) => end(e, false));
  bar.addEventListener('pointercancel', (e) => end(e, true));
}
function render() {
  if (S.view !== 'game') document.body.classList.remove('okey-mode');
  let type = null, snap = null;
  try {
    const key = S.view === 'main' ? 'main:' + S.tab : S.view === 'game' ? 'game:' + S.gameId : S.view === 'album' ? 'album:' + S.albumId : S.view;
    const prev = render.lastKey; render.lastKey = key;
    if (prev && prev !== key && S.session && S.ctx.status === 'active' && !noMotion() && !document.getElementById('splash')?.offsetParent) {
      type = prev.startsWith('main:') && key.startsWith('main:') ? 'tab' : key.startsWith('main:') ? 'back' : 'fwd';
      pgClear();
      snap = type === 'tab' ? pgTabBefore() : pgSnapshot(type);
    }
  } catch (_) { type = null; snap = null; }
  const r = renderNow();
  hideSplash();
  if (snap) { try { pgRun(type, snap); } catch (_) { pgClear(); } }
  try { applyOrient(); Promise.resolve(r).then(applyOrient, () => {}); } catch (_) { /* */ }
  try { Hizli.sync(); } catch (_) { /* */ }
  return r;
}
function renderNow() {
  // Oyun ekranından herhangi bir yolla çıkılınca (bildirim, geri, kaydırma) kanalı hemen kapat, sunucuya bildir
  if (lastView === 'game' && (S.view !== 'game' || S.gameId !== lastGame)) Oyunlar.closeGame();
  lastView = S.view; lastGame = S.gameId;
  if (S.view !== 'main' || S.tab !== 'chat') Sohbet.unmount();
  if (!S.session) return renderAuth();
  if (kvNeeded()) return renderKvkkGate();
  if (!S.ctx.status) return renderNoGroup();
  if (S.ctx.status === 'pending') return renderPending();
  if (S.view === 'admin' && isAdmin()) return renderAdmin();
  if (S.view === 'album') return Anilar.renderAlbum();
  if (S.view === 'game') return Oyunlar.renderGame();
  if (S.view === 'inbox') return renderInbox();
  renderMain();
}

// Bildirim bağlantıları ve adres çubuğu: #turnuva/<id>, #yonetim, #anilar, #album/<id>, #sohbet, #oyun/<id>, #plan/<id>, #bildirimler
// Gidilebildiyse true döner.
export function route(hash) {
  if (!S.session || S.ctx.status !== 'active') return false;
  const [k, id] = String(hash || '').replace(/^#/, '').split('/');
  if ((k === 'kafa' || k === 'sapan') && id) { // kafa topu / sapan daveti: bulunulan ekranın üstünde açılır
    if (location.hash) history.replaceState(null, '', location.pathname);
    (k === 'kafa' ? Kafa : Sapan).openInvite(id);
    return true;
  }
  if (Kafa.isOpen()) Kafa.close();
  if (Poligon.isOpen()) Poligon.close();
  if (Emir.isOpen()) Emir.close();
  if (Sapan.isOpen()) Sapan.close();
  if (k === 'yonetim' && isAdmin()) { S.view = 'admin'; }
  else if (k === 'album' && id) { S.view = 'album'; S.albumId = id; }
  else if (k === 'oyun' && id) { S.view = 'game'; S.gameId = id; }
  else if (k === 'sohbet') { S.view = 'main'; S.tab = 'chat'; }
  else if (k === 'anilar') { S.view = 'main'; S.tab = 'memory'; }
  else if (k === 'oyunlar') { S.view = 'main'; S.tab = 'game'; }
  else if (k === 'bildirimler') { S.view = 'inbox'; }
  else if (k === 'yeni' && id) { // yeni fotoğraflar: ana sayfanın üstünde tam ekran
    const [, , count, ts] = String(hash).replace(/^#/, '').split('/');
    if (S.view !== 'main' && S.view !== 'album') { S.view = 'main'; S.tab = 'home'; }
    closeSheet(); render();
    if (location.hash) history.replaceState(null, '', location.pathname);
    Anilar.openNew({ album: id, count, ts });
    return true;
  }
  else if (k === 'hatirlat' && id) { // kişisel hatırlatıcı bildirimi: ana sayfanın üstünde küçük pencere
    if (S.view !== 'main') { S.view = 'main'; S.tab = 'home'; }
    closeSheet(); render();
    if (location.hash) history.replaceState(null, '', location.pathname);
    Hatirlat.openFire(id);
    return true;
  }
  else if (k === 'bilgi') { // günün bilgisi bildirimi: ana sayfa + açıklama penceresi
    S.view = 'main'; S.tab = 'home';
    closeSheet(); render();
    if (location.hash) history.replaceState(null, '', location.pathname);
    Kelime.openInfo();
    return true;
  }
  else if (k === 'soru') { // günün sorusu: ana sayfanın üstünde tam ekran
    S.view = 'main'; S.tab = 'home';
    closeSheet(); render();
    if (location.hash) history.replaceState(null, '', location.pathname);
    Quiz.openQuiz();
    return true;
  }
  else if (k === 'turnuva' && id) { // turnuva: Oyunlar sekmesinin üstünde açılır
    S.view = 'main'; S.tab = 'game';
    closeSheet(); render();
    if (location.hash) history.replaceState(null, '', location.pathname);
    Oyunlar.openTournament(id);
    return true;
  }
  else if (k === 'ana' || k === '') { S.view = 'main'; S.tab = 'home'; }
  else if (k === 'plan' && id) {
    const e = S.events.find((x) => x.id === id);
    if (e && e.status === 'pending' && isAdmin()) { S.view = 'admin'; }
    else {
      S.view = 'main'; S.tab = 'home';
      closeSheet(); render();
      setTimeout(() => {
        const el = document.getElementById('ev-' + id);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
      }, 60);
      return true;
    }
  }
  else return false;
  closeSheet();
  document.querySelector('.inapp')?.remove();
  render();
  $app.scrollTop = 0;
  return true;
}
export function goMain(tab) {
  S.view = 'main'; if (tab) S.tab = tab;
  if (location.hash) history.replaceState(null, '', location.pathname);
  render();
}

// Geri: açık pencere varsa onu kapat, değilse bir üst ekrana dön
function goBack() {
  const viewer = document.getElementById('viewer');
  if (viewer) { document.getElementById('v-close')?.click(); return true; }
  if (document.getElementById('sb')) { closeSheet(); return true; }
  if (S.view === 'album') { goMain('memory'); return true; }
  if (S.view === 'game') { goMain('game'); return true; }
  if (S.view === 'admin' || S.view === 'inbox') { goMain('home'); return true; }
  if (S.view === 'main' && S.tab !== 'home') { goMain('home'); return true; }
  return false;
}

// Ekranın sol kenarından sağa kaydırınca geri git (telefon uygulamalarındaki gibi)
(function edgeSwipe() {
  let x0 = null, y0 = 0, active = false, ind = null;
  const EDGE = 24, NEED = 70;
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.clientX > EDGE || !S.session) { x0 = null; return; }
    x0 = t.clientX; y0 = t.clientY; active = false;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (x0 == null) return;
    const t = e.touches[0]; const dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
    if (!active) {
      if (dy > 24 && dy > dx) { x0 = null; return; }
      if (dx > 12) {
        active = true;
        ind = document.createElement('div'); ind.className = 'edge-back'; ind.innerHTML = svg('back');
        document.body.appendChild(ind);
      }
    }
    if (active && ind) {
      const p = Math.min(1, dx / NEED);
      ind.style.opacity = String(p);
      ind.style.transform = `translateX(${-44 + p * 60}px) scale(${0.7 + p * 0.3})`;
    }
  }, { passive: true });
  const end = (e) => {
    if (x0 == null) return;
    const dx = (e.changedTouches?.[0]?.clientX ?? x0) - x0;
    x0 = null;
    if (ind) { ind.remove(); ind = null; }
    if (active && dx >= NEED) goBack();
    active = false;
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', () => { x0 = null; active = false; ind?.remove(); ind = null; });
})();

// ---- giriş / kayıt
function renderAuth() {
  const setup = S.setupNeeded;
  const mode = setup ? 'setup' : S.authMode;
  const installHint = isIOS && !isStandalone
    ? `<button class="banner" id="install-hint"><span class="pip"></span><span class="grow">Bildirimler için Tayfa'yı ana ekrana ekle</span><span>Nasıl?</span></button>` : '';
  $app.innerHTML = `
  <div class="auth">
    <div class="auth-head">
      <div class="logo-big"></div>
      <h1>${setup ? 'Tayfa kurulumu' : mode === 'login' ? 'Tayfa' : 'Tayfaya katıl'}</h1>
      <p class="sub">${setup ? 'İlk hesabı sen açıyorsun, grubun yöneticisi olacaksın.' : mode === 'login' ? 'Arkadaş grubunun buluşma yeri' : 'Davet kodun sadece senin e-postanla çalışır'}</p>
    </div>
    ${installHint}
    ${setup ? '' : `<div class="seg" role="tablist">
      <button class="${mode === 'login' ? 'on' : ''}" data-mode="login">Giriş yap</button>
      <button class="${mode === 'signup' ? 'on' : ''}" data-mode="signup">Kayıt ol</button></div>`}
    <form id="auth-form" class="auth" style="padding:0;gap:14px" novalidate>
      ${mode === 'signup' ? field('kod', 'Davet kodu', 'text', 'TAYFA-XXXX-XXXX', 'autocapitalize="characters" autocomplete="off"') : ''}
      ${mode === 'setup' ? field('grup', 'Grubun adı', 'text', 'Tayfa', 'autocomplete="off" maxlength="60"', 'Tayfa') : ''}
      ${mode !== 'login' ? field('ad', 'Adın', 'text', 'Grupta görünecek adın', 'autocomplete="given-name" maxlength="40"') : ''}
      ${field('eposta', 'E-posta', 'email', 'ornek@mail.com', 'autocomplete="email" autocapitalize="off"')}
      ${field('sifre', 'Şifre', 'password', mode === 'login' ? 'Şifren' : 'En az 10 karakter', mode === 'login' ? 'autocomplete="current-password"' : 'autocomplete="new-password" minlength="8"')}
      ${mode !== 'login' ? `
      <div class="kvkk">
        <span class="kvkk-title">${svg('shield')}KVKK</span>
        ${check('c1', `<a href="aydinlatma.html" target="_blank">Aydınlatma Metni</a>'ni okudum, bilgilendirildim. <b>(zorunlu)</b>`)}
        <p class="kv-free sm"><a href="acik-riza.html" target="_blank">Açık Rıza Metni</a> · isteğe bağlı. Onaylamasan da uygulamanın tamamını kullanabilirsin; ama ikisinde de bir seçim yapmalısın.</p>
        ${KV.RIZA.map((r) => rizaChoice(r, null, 'su')).join('')}
      </div>` : ''}
      <p class="err" id="auth-err"></p>
      <button class="btn primary block" style="height:52px" type="submit" id="auth-btn">${mode === 'login' ? 'Giriş yap' : mode === 'setup' ? 'Grubu kur' : 'Kayıt ol'}</button>
      ${mode === 'signup' ? '<p class="small" style="text-align:center">Kayıttan sonra yönetici onayı beklenir.</p>' : ''}
      ${mode === 'login' ? '<button class="btn ghost-link" type="button" id="forgot">Şifremi unuttum</button>' : ''}
    </form>
    <p class="small" style="text-align:center;margin-top:8px">Sürüm ${APP_VERSION}</p>
  </div>`;
  $app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { S.authMode = b.dataset.mode; renderAuth(); });
  document.getElementById('install-hint')?.addEventListener('click', showInstallSheet);
  document.getElementById('auth-form').onsubmit = (ev) => { ev.preventDefault(); submitAuth(mode); };
  bindRiza($app, 'su');
  document.getElementById('forgot')?.addEventListener('click', () => showForgotSheet(val('eposta')));
}

// ------------------------------------------------------------------ şifre sıfırlama
// İki yol: yöneticinin verdiği kod (XXXX-XXXX) ya da e-postaya gelen 6 haneli kod.
function pwFields(prefix) {
  return `<div class="field"><label for="${prefix}-p1">Yeni şifre</label><input class="input" id="${prefix}-p1" type="password" autocomplete="new-password" minlength="10" placeholder="En az 10 karakter"></div>
    <div class="field"><label for="${prefix}-p2">Yeni şifre (tekrar)</label><input class="input" id="${prefix}-p2" type="password" autocomplete="new-password" minlength="10" placeholder="Aynısını yaz"></div>`;
}
// Yeni şifre kuralı: en az 10 karakter, çok bilinen / kolay tahmin edilen şifre olmasın (mevcut şifreler etkilenmez)
const COMMON_PW = ['1234567890', '0123456789', '0987654321', '9876543210', '1234567891', '123456789a', '1q2w3e4r5t', 'qwertyuiop', 'qwerty12345', 'qwerty123456',
  'asdfghjkl1', 'password12', 'password123', 'password1234', 'parola1234', 'parola12345', 'sifre12345', 'sifre123456', '1234512345', '1122334455', '1212121212',
  'iloveyou12', 'galatasaray', 'fenerbahce', 'besiktas1903', 'trabzonspor', 'samsunspor', 'qazwsxedcr', 'abcdefghij', 'abc1234567', 'a123456789', 'tayfa12345'];
function weakPw(pw, email = '') {
  const p = pw.toLocaleLowerCase('tr').replace(/\u0307/g, '').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u');
  if (pw.length < 10) return 'Şifre en az 10 karakter olmalı.';
  if (COMMON_PW.includes(p) || /^(.)\1+$/.test(p) || /^(..?.?)\1+$/.test(p) || new Set(p).size < 5) return 'Bu şifre çok kolay tahmin edilir, başka bir şifre seç.';
  const local = (email.split('@')[0] || '').toLowerCase();
  if (p.includes('tayfa') || (local.length >= 4 && p.includes(local))) return 'Şifrende "tayfa" ya da e-posta adın geçmesin.';
  return '';
}
function readPw(prefix, errEl, email = '') {
  const a = document.getElementById(prefix + '-p1').value, b = document.getElementById(prefix + '-p2').value;
  const w = weakPw(a, email); if (w) { errEl.textContent = w; return null; }
  if (a !== b) { errEl.textContent = 'İki şifre aynı değil.'; return null; }
  return a;
}
function showForgotSheet(email = '') {
  openSheet(`${sheetHead('Şifremi unuttum')}
    <p class="sub" style="margin:0">Grup yöneticinden <b>şifre kodu</b> iste ya da e-postana kod gönder. Kodu ve yeni şifreni yazınca giriş yaparsın.</p>
    <div class="field"><label for="fg-mail">E-posta</label><input class="input" id="fg-mail" type="email" autocapitalize="off" autocomplete="email" placeholder="ornek@mail.com" value="${esc(email)}"></div>
    <div class="field"><label for="fg-code">Kod</label><input class="input" id="fg-code" type="text" autocapitalize="characters" autocomplete="one-time-code" placeholder="ABCD-1234 ya da 6 rakam"></div>
    ${pwFields('fg')}
    <p class="err" id="fg-err"></p>
    <button class="btn primary block" id="fg-go" style="height:50px">Şifremi yenile ve giriş yap</button>
    <button class="btn block" id="fg-mailcode">${svg('send')}E-postama kod gönder</button>
    <p class="small" id="fg-note" style="text-align:center;margin:0">Yöneticinin verdiği kod 30 dakika geçerlidir ve bir kez kullanılır.</p>`, () => {
    const err = document.getElementById('fg-err');
    const mail = () => document.getElementById('fg-mail').value.trim().toLowerCase();
    document.getElementById('fg-mailcode').onclick = async (ev) => {
      err.textContent = ''; const b = ev.currentTarget;
      if (!mail().includes('@')) { err.textContent = 'Önce e-postanı yaz.'; return; }
      b.disabled = true;
      try {
        const { error } = await sb.auth.resetPasswordForEmail(mail());
        if (error) throw error;
        document.getElementById('fg-note').textContent = 'E-postana 6 haneli kod gönderildi (gereksiz klasörüne de bak). Gelmezse yöneticiden kod iste.';
      } catch (e) { err.textContent = errText(e); }
      b.disabled = false;
    };
    document.getElementById('fg-go').onclick = async (ev) => {
      err.textContent = ''; const b = ev.currentTarget;
      const email = mail(); const code = document.getElementById('fg-code').value.trim();
      if (!email.includes('@')) { err.textContent = 'E-postanı yaz.'; return; }
      if (!code) { err.textContent = 'Kodu yaz.'; return; }
      const pw = readPw('fg', err, email); if (!pw) return;
      b.disabled = true;
      try {
        if (/^\d{6,8}$/.test(code.replace(/\s/g, ''))) {
          const { error } = await sb.auth.verifyOtp({ email, token: code.replace(/\s/g, ''), type: 'recovery' });
          if (error) throw error;
          const r = await sb.auth.updateUser({ password: pw });
          if (r.error) throw r.error;
        } else {
          const st = await rpc('reset_password_with_code', { p_email: email, p_code: code, p_new: pw });
          const msg = { kisa: 'Şifre en az 10 karakter olmalı.', gecersiz: 'E-posta ya da kod hatalı, ya da kodun süresi dolmuş.', cok: 'Çok fazla yanlış deneme oldu. Yöneticiden yeni kod iste.' }[st];
          if (msg) throw new Error('TAYFA: ' + msg);
          const { error } = await sb.auth.signInWithPassword({ email, password: pw });
          if (error) throw error;
        }
        closeSheet(); toast('Şifren yenilendi');
      } catch (e) { err.textContent = errText(e); b.disabled = false; }
    };
  });
}
function showChangePasswordSheet() {
  openSheet(`${sheetHead('Şifremi değiştir')}
    ${pwFields('cp')}
    <p class="err" id="cp-err"></p>
    <button class="btn primary block" id="cp-go" style="height:50px">Kaydet</button>`, () => {
    document.getElementById('cp-go').onclick = async (ev) => {
      const err = document.getElementById('cp-err'); err.textContent = '';
      const pw = readPw('cp', err, S.user?.email || ''); if (!pw) return;
      const b = ev.currentTarget; b.disabled = true;
      try { const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error; closeSheet(); toast('Şifren değişti'); }
      catch (e) { err.textContent = errText(e); b.disabled = false; }
    };
  });
}
async function showResetCode(m) {
  try {
    const code = await rpc('create_reset_code', { p_user: m.user_id });
    const self = m.user_id === me();
    const text = `Tayfa şifre kodun: ${code}\nGiriş ekranında "Şifremi unuttum"a bas, e-postanı, bu kodu ve yeni şifreni yaz. Kod 30 dakika geçerli, bir kez kullanılır.`;
    openSheet(`${sheetHead(self ? 'Senin şifre kodun' : `${esc(m.display_name)} için şifre kodu`)}
      <div class="code-box" style="font-size:28px;letter-spacing:3px;text-align:center;font-weight:800;padding:16px">${esc(code)}</div>
      <p class="sub" style="margin:0">${self ? 'Giriş ekranında "Şifremi unuttum"a basıp e-postanı, bu kodu ve yeni şifreni yaz.' : 'Bu kodu arkadaşına ilet. Giriş ekranında "Şifremi unuttum"a basıp e-postasını, kodu ve yeni şifresini yazacak.'} Kod 30 dakika geçerli, bir kez kullanılır.</p>
      <button class="btn primary block" id="rc-share">${svg('send')}Paylaş</button>
      <button class="btn block" data-close>Kapat</button>`, () => {
      document.getElementById('rc-share').onclick = async () => {
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Kopyalandı'); } } catch (_) { /* vazgeçti */ }
      };
    });
  } catch (e) { toast(errText(e)); }
}
function field(id, label, type, ph, attrs = '', value = '') {
  return `<div class="field"><label for="f-${id}">${label}</label><input class="input" id="f-${id}" type="${type}" placeholder="${esc(ph)}" value="${esc(value)}" ${attrs}></div>`;
}
function check(id, html) {
  return `<div class="check"><input type="checkbox" id="${id}"><label for="${id}">${html}</label></div>`;
}
const val = (id) => (document.getElementById('f-' + id)?.value || '').trim();
// ---- KVKK: açık rıza seçimi (iki eşit düğme; biri öne çıkarılmaz). cur: true/false/null
function rizaChoice(r, cur, ns) {
  const b = (v, t) => `<button type="button" class="kv-opt ${cur === v ? 'on' : ''}" data-rz="${ns}:${r.key}" data-v="${v ? 1 : 0}" aria-pressed="${cur === v}">${t}</button>`;
  return `<div class="kv-q" data-rzq="${ns}:${r.key}"><b>${esc(r.title)}</b><p>${esc(r.body)}</p><p class="kv-note">${esc(r.no)}</p>
    <div class="kv-opts">${b(true, 'Onaylıyorum')}${b(false, 'Onaylamıyorum')}</div></div>`;
}
function rizaPicked(ns) {
  const o = {};
  for (const r of KV.RIZA) { const on = document.querySelector(`[data-rz="${ns}:${r.key}"].on`); o[r.key] = on ? on.dataset.v === '1' : null; }
  return o;
}
function bindRiza(root, ns, onChange) {
  root.querySelectorAll(`[data-rz^="${ns}:"]`).forEach((b) => b.addEventListener('click', () => {
    root.querySelectorAll(`[data-rz="${b.dataset.rz}"]`).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    onChange?.();
  }));
}
let kvCtrl = null;
async function kvController() { if (kvCtrl) return kvCtrl; try { kvCtrl = await rpc('kvkk_controller'); } catch (_) { kvCtrl = null; } return kvCtrl; }
const kvNeeded = () => S.session && S.kvkk && S.kvkk.version !== KV.KVKK_VERSION;
// Güncel metin onaylanmadan uygulamaya girilmez: önce aydınlatma metni ("Okudum"), sonra açık rıza (iki konuda seçim)
function renderKvkkGate() {
  const step = S.kvStep || 1;
  if (step === 1) {
    $app.innerHTML = `<div class="screen kv-gate"><main class="content">
      <div class="kv-head">${svg('shield')}<div><b>${S.kvkk?.version ? 'Aydınlatma metni güncellendi' : 'Aydınlatma metni'}</b><small>Adım 1 / 2 · Lütfen oku</small></div></div>
      <article class="kv-doc" id="kv-doc">${KV.aydinlatmaHtml(kvCtrl)}</article>
      <button class="btn primary block kv-go" id="kv-read">Okudum, bilgilendirildim</button>
    </main></div>`;
    if (!kvCtrl) kvController().then((c) => { if (c && S.kvStep !== 2 && document.getElementById('kv-doc')) document.getElementById('kv-doc').innerHTML = KV.aydinlatmaHtml(c); });
    document.getElementById('kv-read').onclick = () => { S.kvStep = 2; renderKvkkGate(); window.scrollTo(0, 0); };
    return;
  }
  $app.innerHTML = `<div class="screen kv-gate"><main class="content">
    <div class="kv-head">${svg('shield')}<div><b>Açık rıza</b><small>Adım 2 / 2 · İki konuda da seçim yap</small></div></div>
    <p class="kv-free">Bu rızalar isteğe bağlıdır. Onaylamasan da uygulamanın tamamını kullanmaya devam edebilirsin.</p>
    <p class="small">Aşağıdaki iki konu yalnızca senin açık rızanla yapılır. Kararını istediğin zaman <b>Profil → Gizlilik</b>'ten değiştirebilirsin. <a href="acik-riza.html" target="_blank">Açık Rıza Metni'nin tamamı</a></p>
    ${KV.RIZA.map((r) => rizaChoice(r, null, 'gt')).join('')}
    <p class="err" id="kv-err"></p>
    <button class="btn primary block kv-go" id="kv-ok" disabled>Devam</button>
    <button class="btn block" id="kv-back">‹ Aydınlatma metnine dön</button>
  </main></div>`;
  const ok = document.getElementById('kv-ok');
  bindRiza($app, 'gt', () => { const c = rizaPicked('gt'); ok.disabled = c.foto == null || c.yuz == null; });
  document.getElementById('kv-back').onclick = () => { S.kvStep = 1; renderKvkkGate(); };
  ok.onclick = async () => {
    const c = rizaPicked('gt'); if (c.foto == null || c.yuz == null) return;
    ok.disabled = true; ok.textContent = 'Kaydediliyor…';
    try { S.kvkk = await rpc('kvkk_record', { p_foto: c.foto, p_yuz: c.yuz }); S.kvStep = 1; avClear(); render(); refreshFaces(true); }
    catch (e) { document.getElementById('kv-err').textContent = errText(e); ok.disabled = false; ok.textContent = 'Devam'; }
  };
}
// Profil → Gizlilik: metinleri oku, rıza kararını değiştir
function showPrivacySheet() {
  const k = S.kvkk || {};
  openSheet(`${sheetHead('Gizlilik')}
    <p class="small">Onay tarihin: ${k.at ? esc(new Date(k.at).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })) : '—'} · Sürüm ${esc(k.version || '—')}</p>
    <p class="kv-free sm">Rızalar isteğe bağlıdır; vermesen de uygulamanın tamamını kullanırsın. İstediğin zaman değiştirebilirsin.</p>
    ${KV.RIZA.map((r) => rizaChoice(r, k[r.key] ?? null, 'pv')).join('')}
    <p class="err" id="pv-err"></p>
    <button class="btn primary block" id="pv-save" disabled>Kararımı kaydet</button>
    <button class="btn block" id="pv-ayd">${svg('shield')}Aydınlatma metni</button>
    <a class="btn block" href="acik-riza.html" target="_blank" style="text-decoration:none">Açık rıza metni</a>`, (sh) => {
    const save = document.getElementById('pv-save');
    bindRiza(sh, 'pv', () => { const c = rizaPicked('pv'); save.disabled = c.foto == null || c.yuz == null || (c.foto === k.foto && c.yuz === k.yuz); });
    save.onclick = async () => {
      const c = rizaPicked('pv'); save.disabled = true;
      try { S.kvkk = await rpc('kvkk_record', { p_foto: c.foto, p_yuz: c.yuz }); closeSheet(); toast('Kararın kaydedildi'); avClear(); refreshFaces(true); render(); }
      catch (e) { document.getElementById('pv-err').textContent = errText(e); save.disabled = false; }
    };
    document.getElementById('pv-ayd').onclick = async () => {
      const c = await kvController();
      openSheet(`${sheetHead('Aydınlatma metni')}<article class="kv-doc">${KV.aydinlatmaHtml(c)}</article><button class="btn block" data-close>Kapat</button>`);
    };
  });
}

async function submitAuth(mode) {
  const err = document.getElementById('auth-err');
  const btn = document.getElementById('auth-btn');
  err.textContent = '';
  const email = val('eposta').toLowerCase();
  const password = document.getElementById('f-sifre').value;
  if (!email.includes('@')) return (err.textContent = 'Geçerli bir e-posta yaz.');
  if (mode === 'login') { if (!password) return (err.textContent = 'Şifreni yaz.'); }
  else { const w = weakPw(password, email); if (w) return (err.textContent = w); }
  btn.disabled = true;
  try {
    if (mode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return; // onAuthStateChange devam ettirir
    }
    const name = val('ad');
    if (!name) throw new Error('TAYFA: Adını yaz.');
    if (!document.getElementById('c1').checked) throw new Error('TAYFA: Aydınlatma metnini onaylaman gerekiyor.');
    const ch = rizaPicked('su');
    if (ch.foto == null || ch.yuz == null) throw new Error('TAYFA: Açık rıza metnindeki iki konuda da "Onaylıyorum" ya da "Onaylamıyorum" seç.');
    const meta = {
      display_name: name,
      aydinlatma: true,
      kvkk: KV.KVKK_VERSION,
      riza_foto: ch.foto,
      riza_yuz: ch.yuz,
    };
    if (mode === 'setup') {
      meta.group_name = val('grup') || 'Tayfa';
    } else {
      const code = val('kod').toUpperCase();
      if (!code) throw new Error('TAYFA: Davet kodunu yaz.');
      const st = await rpc('check_invite', { p_code: code, p_email: email });
      const msg = { gecersiz: 'Davet kodu geçersiz.', kullanilmis: 'Bu davet kodu daha önce kullanılmış.', suresi_dolmus: 'Davet kodunun süresi dolmuş, yöneticiden yenisini iste.', eposta: 'Bu davet kodu başka bir e-posta adresi için üretilmiş.' }[st];
      if (msg) throw new Error('TAYFA: ' + msg);
      meta.invite_code = code;
    }
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: meta } });
    if (error) throw error;
    if (!data.session) {
      err.textContent = 'Hesap açıldı ama e-posta onayı bekleniyor. Yöneticiye haber ver (Supabase\'de "Confirm email" kapalı olmalı).';
      btn.disabled = false;
    }
  } catch (e) {
    let m = errText(e);
    if (/Database error saving new user/i.test(m)) m = 'Kayıt tamamlanamadı. Davet kodunu ve e-postayı kontrol et.';
    err.textContent = m;
    btn.disabled = false;
  }
}

function renderNoGroup() {
  $app.innerHTML = `<div class="screen"><div class="content no-tabs">
    <div class="soon"><div class="big">${svg('user')}</div><h2>Bir gruba üye değilsin</h2>
    <p class="sub">Üyeliğin kaldırılmış ya da reddedilmiş olabilir. Grup yöneticisiyle konuş.</p>
    <button class="btn" id="logout">Çıkış yap</button></div></div></div>`;
  document.getElementById('logout').onclick = logout;
}

function renderPending() {
  const ps = pushState();
  $app.innerHTML = `<div class="screen"><div class="content no-tabs">
    <div class="soon">
      <div class="big">${svg('clock')}</div>
      <h1 style="font-size:24px">Onay bekleniyor</h1>
      <p class="sub">Merhaba ${esc(S.ctx.display_name)}. <b>${esc(S.ctx.group_name)}</b> yöneticisi kaydını onayladığında uygulama açılacak.</p>
      ${ps === 'granted' ? '<p class="small">Onaylanınca bildirim gelecek.</p>'
        : `<button class="btn primary" id="push">${svg('bell')}Onaylanınca bildirim al</button>`}
      <button class="btn" id="check">Tekrar kontrol et</button>
      <button class="btn danger small" id="logout" style="margin-top:12px">Çıkış yap</button>
    </div></div></div>`;
  document.getElementById('push')?.addEventListener('click', async () => { await enablePush(); renderPending(); });
  document.getElementById('check').onclick = refreshAll;
  document.getElementById('logout').onclick = logout;
}

// ---- ana ekran
function renderMain() {
  const tabs = [['home', 'Ana sayfa', 'home'], ['memory', 'Anılar', 'memory'], ['chat', 'Sohbet', 'chat'], ['game', 'Oyunlar', 'game']];
  let body = '';
  if (S.tab !== 'chat') Sohbet.unmount();
  if (S.tab === 'home') body = homeView();
  else if (S.tab === 'memory') body = Anilar.tabView();
  else if (S.tab === 'chat') body = Sohbet.tabView();
  else body = Oyunlar.tabView();
  $app.innerHTML = `<div class="screen">
    <main class="content ${S.tab === 'chat' ? 'chat-content' : ''} ${S.tab === 'home' ? 'home-sky' : ''} ${S.tab === 'memory' && Anilar.isMapMode() ? 'al-full-c' : ''} ${S.tab === 'chat' || S.tab === 'game' ? 'sky-scope' : ''}">${body}</main>

    <nav class="tabbar" aria-label="Ana menü">${tabs.map(([k, l, i]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-tab="${k}" aria-label="${l}">${svg(i)}<span>${l}</span><i class="tab-dot hidden" data-dot="${k}"></i><i class="tab-n hidden" data-n="${k}"></i></button>`).join('')}</nav>
  </div>`;
  $app.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { if (Date.now() - PG.dragAt < 350) return; S.tab = b.dataset.tab; render(); $app.scrollTop = 0; });
  bindTabDrag($app.querySelector('.tabbar'));
  document.getElementById('fab')?.addEventListener('click', () => showEventSheet());
  document.getElementById('rem-add')?.addEventListener('click', () => Hatirlat.openForm());
  Hatirlat.bindToday();
  Kelime.bind();
  bindHome();
  if (S.tab === 'memory') Anilar.mount();
  else if (S.tab === 'chat') Sohbet.mount();
  else if (S.tab === 'game') Oyunlar.mount();
  updateTabDots();
}
export function updateTabDots() {
  const n = $app.querySelector('[data-n="chat"]');
  const cnt = S.tab === 'chat' && S.view === 'main' ? 0 : (S.unreadCount || 0);
  if (n) { n.classList.toggle('hidden', !cnt); n.textContent = cnt > 99 ? '99+' : String(cnt); }
  const g = $app.querySelector('[data-dot="game"]');
  if (g) g.classList.toggle('hidden', !(S.myTurnGames > 0 && S.tab !== 'game'));
  Oyunlar.drawChatCount?.();
}

const initialOf = (s) => String(s || '?').trim().charAt(0).toLocaleUpperCase('tr-TR');
function header(title, subtitle, opts = {}) {
  const adminDot = pendingMembers().length + pendingEvents().length > 0 ? '<span class="dot"></span>' : '';
  const left = opts.brand
    ? `<div class="brand"><img src="icons/icon-192.png" alt=""><b>Tayfa</b></div>`
    : `<div style="flex:1;min-width:0"><h1>${title}</h1>${subtitle ? `<p class="sub" style="margin-top:2px">${subtitle}</p>` : ''}</div>`;
  return `<header class="topbar">${left}
    <div class="topbar-actions">${opts.extra || ''}
      <button class="icon-btn rd-top ${Radio.state().playing ? 'on' : ''}" data-rd-ic aria-label="Radyo">${svg('radio')}</button>
      <button class="icon-btn" id="h-bell" aria-label="Bildirimler">${svg('bell')}</button>
      ${isAdmin() ? `<button class="icon-btn" id="h-admin" aria-label="Yönetim">${svg('shield')}${adminDot}</button>` : ''}
      <button class="me-btn" id="h-me" aria-label="Profil">${meFace()}${titleBadges(me())}</button>
    </div></header>`;
}
function bindHeader() {
  document.getElementById('h-bell')?.addEventListener('click', () => { S.view = 'inbox'; render(); $app.scrollTop = 0; });
  document.getElementById('h-admin')?.addEventListener('click', () => { S.view = 'admin'; location.hash = 'yonetim'; render(); $app.scrollTop = 0; });
  document.getElementById('h-me')?.addEventListener('click', (ev) => { const tt = ev.target.closest?.('[data-tt]'); if (tt) { titleTip(tt); return; } showProfileSheet(); });
  drawMeDot();
  Radio.bindAll();
  updateBell();
}

function greeting() {
  const h = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: TZ }).format(new Date());
  return h < 5 ? 'İyi geceler' : h < 11 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
}

// Gelenler (renkli, yeşil ✓) ve gelmeyenler (soluk, kırmızı ✕) yan yana; her grupta en fazla 4 yuvarlak
function rsvpFaces(yes, no, max = 4) {
  const face = (r, ok) => `<span class="rs-av ${ok ? '' : 'rs-no'}">${avatar(nameOf(r.user_id), r.user_id)}<i class="rs-b ${ok ? 'ok' : 'x'}">${ok ? '✓' : '✕'}</i></span>`;
  const grp = (list, ok) => list.length ? `<span class="rs-grp">${list.slice(0, max).map((r) => face(r, ok)).join('')}</span>${list.length > max ? `<span class="rs-more">+${list.length - max}</span>` : ''}` : '';
  const a = grp(yes, true), b = grp(no, false);
  return a || b ? `<span class="rs-faces">${a}${a && b ? '<span class="rs-sep"></span>' : ''}${b}</span>` : '';
}
function rsvpText(yes, no, waiting) {
  const p = [];
  if (yes) p.push(`<span class="rs-t-ok">${yes} geliyor</span>`);
  if (no) p.push(`<span class="rs-t-x">${no} gelemiyor</span>`);
  if (waiting) p.push(`<span class="rs-t-w">${waiting} bekleniyor</span>`);
  return p.join(' · ') || 'Henüz cevap yok';
}

function heroCard(e) {
  const d = new Date(e.starts_at);
  const rs = S.rsvps.filter((r) => r.event_id === e.id);
  const yes = rs.filter((r) => r.answer === 'yes');
  const no = rs.filter((r) => r.answer === 'no');
  const mine = rs.find((r) => r.user_id === me())?.answer;
  const waiting = Math.max(0, activeMembers().length - rs.length);
  const days = Math.round((new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)) - new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()))) / 864e5);
  const mins = Math.round((d - Date.now()) / 6e4);
  const when = days === 0 ? 'Bugün' : days === 1 ? 'Yarın' : days < 7 && days > 1 ? fmt.wd(d) : esc(fmt.short(d).split(' ').slice(0, 2).join(' '));
  const left = mins < 0 ? 'başladı' : mins < 60 ? `${mins} dk kaldı` : mins < 48 * 60 ? `${Math.floor(mins / 60)} sa ${mins % 60} dk kaldı` : `${days} gün kaldı`;
  const faces = yes.slice(0, 4).map((r) => avatar(nameOf(r.user_id), r.user_id)).join('') + no.slice(0, 2).map((r) => `<span class="cf-no">${avatar(nameOf(r.user_id), r.user_id)}</span>`).join('');
  // Etkinlik günü: diğerlerinin durumu (Yoldayım…) ve benim durum düğmelerim
  const t0 = d.getTime(), dayOn = Date.now() >= t0 - 8 * 36e5 && Date.now() <= t0 + 4 * 36e5;
  const sts = dayOn ? (S.evStatus || []).filter((x) => x.event_id === e.id) : [];
  const myS = sts.find((x) => x.user_id === me())?.status;
  const others = sts.filter((x) => x.user_id !== me()).map((x) => `<span class="evs-chip">${avatar(nameOf(x.user_id), x.user_id)}${esc(nameOf(x.user_id).split(' ')[0])} ${EV_ST[x.status][2]}</span>`).join('');
  const SHORT = { yolda: 'Yoldayım', gec: '10 dk', vardi: 'Vardım' };
  const stBtns = dayOn && mine === 'yes' ? Object.entries(EV_ST).map(([k, [ic]]) => `<button class="ce-a ${myS === k ? 'on' : ''}" data-evst="${k}" data-ev="${e.id}">${ic}<span>${SHORT[k]}</span></button>`).join('') : '';
  const nC = S.commentCounts?.[e.id];
  const acts = `${stBtns}
    ${routeHref(e) ? `<a class="ce-a" href="${routeHref(e)}" target="_blank" rel="noopener">${svg('pin', 'class="ui-ic"')}<span>Yol</span></a>` : ''}
    <button class="ce-a" data-com="${e.id}">${svg('comment', 'class="ui-ic"')}${nC ? `<i class="ce-n">${nC}</i>` : ''}<span>Yorum</span></button>
    ${isAdmin() ? `<button class="ce-a ce-del" data-del="${e.id}" aria-label="Etkinliği sil">${svg('trash', 'class="ui-ic"')}</button>` : ''}`;
  return `<section class="next ce" id="ev-${e.id}">
    <div class="ce-top"><span class="cine-chip">${svg('calendar')}${when} ${esc(fmt.time(d))} · <b>${left}</b></span><span class="grow"></span><span class="ev-wx" data-wx="${e.id}" data-short="1">${wxChip(WX.get(e.id), true)}</span></div>
    ${e.place ? `<div class="ce-k">${svg('pin')}<span>${esc(e.place)}</span></div>` : ''}
    <h2>${esc(e.title)}</h2>
    ${e.note ? `<p class="ce-note">${esc(e.note)}</p>` : ''}
    <div class="cine-row">
      <button class="cine-faces" data-who="${e.id}">${faces ? `<span class="cf">${faces}</span>` : ''}<small>${rsvpText(yes.length, no.length, waiting)}</small></button>
      <span class="grow"></span>
      ${mine === 'yes' ? `<button class="cbtn on" data-rsvp="${e.id}" data-a="no" aria-label="Gelemem olarak değiştir">✓ Geliyorum</button>`
        : `${mine !== 'no' ? `<button class="cbtn gh" data-rsvp="${e.id}" data-a="no">Gelemem</button>` : `<button class="cbtn gh on-no" data-rsvp="${e.id}" data-a="yes" aria-label="Geliyorum olarak değiştir">Gelemem ✓</button>`}<button class="cbtn" data-rsvp="${e.id}" data-a="yes">Geliyorum</button>`}
    </div>
    ${others ? `<div class="evs-chips ce-others">${others}</div>` : ''}
    <div class="ce-acts">${acts}</div>
  </section>`;
}
function routeHref(e) {
  if (e.lat == null && !e.place) return '';
  const dest = e.lat != null ? `${e.lat},${e.lng}` : e.place;
  return isIOS ? `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}${e.place ? `&q=${encodeURIComponent(e.place)}` : ''}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}
// Uydu karoları: sadece ekranda görününce yüklenir
const TILE_IO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((en) => {
  if (en.isIntersecting) { paintTiles(en.target); TILE_IO.unobserve(en.target); }
}), { rootMargin: '150px' }) : null;
function paintTiles(el) {
  if (el.dataset.done) return; el.dataset.done = '1';
  const lat = +el.dataset.lat, lng = +el.dataset.lng, z = +(el.dataset.z || 15), T = 256;
  const W = el.clientWidth || 340, H = el.clientHeight || 220;
  const n = 2 ** z, wx = ((lng + 180) / 360) * T * n;
  const r = (lat * Math.PI) / 180, wy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * T * n;
  const x0 = wx - W * 0.6, y0 = wy - H * 0.52;
  let h = '';
  for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + W) / T); tx++) {
    for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + H) / T); ty++) {
      h += `<img alt="" decoding="async" style="left:${Math.round(tx * T - x0)}px;top:${Math.round(ty * T - y0)}px" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}">`;
    }
  }
  // Kareler arkada iner; hepsi gelince (en geç 4 sn) harita tek parça halinde yumuşakça belirir
  el.innerHTML = `<div class="tm-in">${h}</div>`;
  const box = el.firstElementChild, imgs = [...box.querySelectorAll('img')];
  let left = imgs.length; const show = () => box.classList.add('on');
  const one = () => { if (--left <= 0) show(); };
  imgs.forEach((im) => { if (im.complete) one(); else { im.onload = one; im.onerror = () => { im.remove(); one(); }; } });
  setTimeout(show, 4000);
}
function paintAllTiles(root = $app) { root.querySelectorAll('.tmap:not([data-done])').forEach((el) => (TILE_IO ? TILE_IO.observe(el) : paintTiles(el))); }
// Küçük kartlar: sıra sende olan maç, okunmamış sohbet
function miniCards() {
  const list = S.myTurnList || [];
  const cards = [];
  if (list.length) {
    const g = list[0], k = g.state?.kind || g.kind || 'tavla';
    const nm = { king: 'King', batak: 'Batak', okey: 'Okey', okey101: '101' }[k] || 'Tavla';
    let sub = nm;
    if (k === 'tavla' || !g.state?.kind) { const opp = g.players.find((p) => p !== me()); const pi = g.players.indexOf(me()); sub = `${nm} · ${esc(nameOf(opp).split(' ')[0])}${g.state?.score ? ` · ${g.state.score[pi]}–${g.state.score[1 - pi]}` : ''}`; }
    cards.push(`<button class="mini g-mini" data-go-game="${g.id}"><span class="mi-ic" style="--c1:#E2694D;--c2:#C4452B">${svg('dice')}</span><span class="mi-t"><b>Sıra sende${list.length > 1 ? ` · ${list.length}` : ''}</b><small>${sub}</small></span></button>`);
  }
  const n = S.tab === 'chat' ? 0 : (S.unreadCount || 0);
  if (n) {
    const who = [...new Set(S.unreadFrom || [])].slice(0, 2).map((u) => esc(nameOf(u).split(' ')[0])).join(', ');
    cards.push(`<button class="mini" data-go-chat><span class="mi-ic" style="--c1:#2BB386;--c2:#16855F">${svg('chat')}</span><span class="mi-t"><b>${n} mesaj</b><small>${who || 'Sohbet'}</small></span></button>`);
  }
  return cards.length ? `<div class="minis ${cards.length === 1 ? 'one' : ''}">${cards.join('')}</div>` : '';
}
const SAIL = '<svg class="logo" viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="27" fill="#FFFFFF" fill-opacity="0.1"/><path d="M60 22 L60 78 L30 78 Z" fill="#FFFFFF"/><path d="M66 30 L66 78 L90 78 Z" fill="#FF7A59"/><path d="M26 86 H94 L86 96 H34 Z" fill="#FFFFFF"/></svg>';
const SAIL2 = '<span class="hx-logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 3L5 17h6z" fill="#FFFFFF"/><path d="M12.5 6l5.5 11h-5.5z" fill="#F08A5D"/><path d="M4 19h16l-2 2H6z" fill="#FFFFFF"/></svg></span>';
function topBlock() {
  const first = (S.ctx.display_name || '').split(' ')[0];
  // "SALI · 8 ARALIK"
  const dp = Object.fromEntries(new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const dayCap = `${dp.weekday} · ${dp.day} ${dp.month}`.toLocaleUpperCase('tr-TR');
  const adminDot = pendingMembers().length + pendingEvents().length > 0 ? '<span class="dot"></span>' : '';
  // Sağ üstten aşağı inen düğme sırası (eski yatay sıranın sağdan sola okunuşu): profil, yönetim, zil, radyo, etkinlik, hatırlat
  return `<section class="home-top" style="--tc:${isAdmin() ? 6 : 5}">
    <header class="top-bar">${SAIL2}${multiGroup() ? `<span class="hx-gname">${esc(String(S.ctx.group_name || '').toLocaleUpperCase('tr-TR'))}</span>` : ''}
      <nav class="top-col" aria-label="Kısayollar">
        <button class="me-btn" id="h-me" aria-label="Profil">${meFace()}${titleBadges(me())}</button>
        ${isAdmin() ? `<button class="icon-btn" id="h-admin" aria-label="Yönetim">${svg('shield')}${adminDot}</button>` : ''}
        <button class="icon-btn" id="h-bell" aria-label="Bildirimler">${svg('bell')}</button>
        <button class="icon-btn rd-top ${Radio.state().playing ? 'on' : ''}" data-rd-ic aria-label="Radyo">${svg('radio')}</button>
        <button class="icon-btn add-top" id="fab" aria-label="${isAdmin() ? 'Etkinlik ekle' : 'Etkinlik öner'}"><span>Etkinlik</span>${svg('plus')}</button>
        <button class="icon-btn add-top rem-top" id="rem-add" aria-label="Hatırlatıcı ekle"><span>Hatırlat</span>${svg('plus')}</button>
      </nav>
    </header>
    <div class="h3-row"><h1 class="top-hi h3-hi">${greeting()}, <b class="hi-name">${esc(first)}${newYear() ? ' <span class="ny">✨</span>' : ''}</b></h1></div>
    <div class="h3-rule"></div>
    <div class="h3-meta"><span class="h3-cap">${esc(dayCap)}</span><i class="h3-sep">|</i>${Hava.condHtml()}<span class="grow"></span>${Quiz.chipHtml()}</div>
    <div class="h3-prow">${topPeople()}</div>
    ${Kelime.cardHtml()}
    ${Hatirlat.todayHtml()}
  </section>`;
}
// Mevsim süsü: Aralık ve Ocak başında hafif kar, yılbaşında küçük ışıltı (Profil'den kapatılır)
const seasonOn = () => true; // hava efekti ve mevsim süsleri herkeste hep açık (seçenek kaldırıldı)
function mdNow() { const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()).split('-').map(Number); return { m: p[1], d: p[2] }; }
const snowSeason = () => { const { m, d } = mdNow(); return m === 12 || (m === 1 && d <= 10); };
const newYear = () => { const { m, d } = mdNow(); return seasonOn() && ((m === 12 && d >= 25) || (m === 1 && d <= 3)); };
function snowHtml() {
  if (!seasonOn() || !snowSeason() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  let h = '';
  for (let i = 0; i < 22; i++) {
    const x = (i * 47) % 100, dur = 7 + ((i * 13) % 7), del = -((i * 29) % 14), sz = 3 + (i % 3) * 1.5, drift = (i % 2 ? 1 : -1) * (8 + (i % 4) * 6);
    h += `<i style="left:${x}%;width:${sz}px;height:${sz}px;animation-duration:${dur}s;animation-delay:${del}s;--dx:${drift}px"></i>`;
  }
  return `<div class="snow" aria-hidden="true">${h}</div>`;
}

function turnStrip() {
  const list = S.myTurnList || [];
  if (!list.length) return '';
  const g = list[0];
  if (g.state?.kind === 'king') {
    return `<button class="strip" data-go-game="${g.id}"><span class="ic">${svg('crown')}</span>
    <span class="grow"><b>Sıra sende${list.length > 1 ? ` · ${list.length} oyun` : ''}</b><span>King · ${g.state.phase === 'choose' ? `${g.state.hand}. eli sen seçeceksin` : `${g.state.hand}. el`}</span></span>
    <span class="go">Oyna</span></button>`;
  }
  if (g.state?.kind && g.state.kind !== 'tavla') {
    const k = g.state.kind, st = g.state;
    const nm = { batak: 'Batak', okey: 'Okey', okey101: '101' }[k] || 'Oyun';
    const what = k === 'batak' ? (st.phase === 'bid' ? (st.mode === 'koz' ? 'sözünü söyle' : 'ihale sırası sende') : st.phase === 'trump' ? 'kozu seç' : `${st.hand}. el`) : `${st.hand || 1}. el`;
    return `<button class="strip" data-go-game="${g.id}"><span class="ic">${svg(k === 'batak' ? 'spade' : 'tile')}</span>
    <span class="grow"><b>Sıra sende${list.length > 1 ? ` · ${list.length} oyun` : ''}</b><span>${nm} · ${what}</span></span>
    <span class="go">Oyna</span></button>`;
  }
  const opp = g.players.find((p) => p !== me());
  const pi = g.players.indexOf(me());
  const sc = g.state?.score ? `${g.state.score[pi]}–${g.state.score[1 - pi]}` : '';
  return `<button class="strip" data-go-game="${g.id}"><span class="ic">${svg('dice')}</span>
    <span class="grow"><b>Sıra sende${list.length > 1 ? ` · ${list.length} maç` : ''}</b><span>${esc(nameOf(opp))} ile tavla${sc ? ' · ' + sc : ''}</span></span>
    <span class="go">Oyna</span></button>`;
}
function otdCard() {
  const list = S.otd || [];
  if (!list.length) return '';
  const p = list[0];
  const years = new Date().getFullYear() - new Date(p.taken_at).getFullYear();
  const shown = list.slice(0, 4);
  const url = S.otdUrls || (() => '');
  const title = p.is_loose ? (p.place || 'Anılar') : p.album;
  const more = list.length - shown.length;
  return `<button class="otd2 nosave" data-otd="${p.album_id}" data-loose="${p.is_loose ? 1 : 0}">
    <span class="o2-h"><span class="o2-k">${svg('img')}${years <= 1 ? 'Geçen yıl bugün' : `${years} yıl önce bugün`}</span><span class="grow"></span><span class="o2-n">${esc(title)}</span>${svg('chev')}</span>
    <span class="o2-g n${shown.length}">${shown.map((x) => `<i style="background-image:url('${url(x.thumb_path)}')"></i>`).join('')}${more > 0 ? `<i class="o2-more">+${more}</i>` : ''}</span>
  </button>`;
}

function homeView() {
  const upcoming = S.events.filter((e) => e.status === 'approved');
  const myPending = S.events.filter((e) => e.status === 'pending' && e.created_by === me());
  const waitCount = pendingMembers().length + pendingEvents().length;
  let h = (seasonOn() ? Hava.fxHtml() : '') + topBlock();
  let o = `<div data-rd-slot>${Radio.miniHtml()}</div>`;
  if (S.pushAsk && pushState() !== 'granted') {
    // Yöneticinin "bildirimleri aç" hatırlatması: bildirimler açılana kadar durur, kapatılamaz.
    // İzin telefonda reddedilmiş/engellenmişse uygulama izin penceresini yeniden açamaz; o zaman adım adım yol gösterilir.
    o += pushAskHtml();
  }
  if (!upcoming.length) {
    o += `<p class="cine-none">Yaklaşan plan yok</p>`;
  } else o += heroCard(upcoming[0]);
  o += miniCards();
  if (isAdmin() && waitCount) {
    const parts = [];
    if (pendingEvents().length) parts.push(`${pendingEvents().length} etkinlik`);
    if (pendingMembers().length) parts.push(`${pendingMembers().length} üye`);
    o += `<button class="banner" id="go-admin"><span class="pip"></span><span class="grow">${parts.join(' ve ')} onayını bekliyor</span><span>İncele</span></button>`;
  }

  o += `<div id="calls">${callCards()}</div>`;
  o += Ozet.summaryCard();
  o += otdCard();
  h += `<div class="over">${o}</div>`;
  if (myPending.length) {
    h += `<p class="section-title">Onayını bekleyen önerilerin</p>`;
    h += myPending.map((e) => `<section class="card"><div class="ev-head">${dateBox(e)}<div style="flex:1;min-width:0"><h2>${esc(e.title)}</h2>
      <div class="ev-meta"><span>${esc(fmt.short(new Date(e.starts_at)))}</span>${e.place ? `<span>${esc(e.place)}</span>` : ''}</div></div>
      <span class="pill" style="background:var(--warn-bg);color:var(--warn-ink)">Onay bekliyor</span></div>
      <button class="btn small danger" data-withdraw="${e.id}" style="align-self:flex-start">Öneriyi geri çek</button></section>`).join('');
  }
  if (upcoming.length > 1) {
    h += `<p class="section-title">Diğer etkinlikler</p>`;
    h += upcoming.slice(1).map(eventCard).join('');
  }
  return h;
}
// Etkinlik günü: Yoldayım / 10 dk gecikirim / Vardım
const EV_ST = { yolda: [svg('car', 'class="ui-ic"'), 'Yoldayım', 'yolda'], gec: [svg('clock', 'class="ui-ic"'), '10 dk gecikirim', '10 dk geç'], vardi: [svg('pin', 'class="ui-ic"'), 'Vardım', 'vardı'] };
function evDay(e, mine) {
  const t = new Date(e.starts_at).getTime(), now = Date.now();
  if (now < t - 8 * 36e5 || now > t + 4 * 36e5) return '';
  const sts = (S.evStatus || []).filter((x) => x.event_id === e.id);
  const myS = sts.find((x) => x.user_id === me())?.status;
  const chips = sts.filter((x) => x.user_id !== me()).map((x) => `<span class="evs-chip">${avatar(nameOf(x.user_id), x.user_id)}${EV_ST[x.status][0]} ${esc(nameOf(x.user_id).split(' ')[0])} ${EV_ST[x.status][2]}</span>`).join('');
  return `<div class="ev-day">${chips ? `<div class="evs-chips">${chips}</div>` : ''}
    ${mine === 'yes' ? `<div class="evs-btns">${Object.entries(EV_ST).map(([k, [ic, l]]) => `<button class="evs-b ${myS === k ? 'on' : ''}" data-evst="${k}" data-ev="${e.id}"><span>${ic}</span>${l}</button>`).join('')}</div>` : ''}</div>`;
}
function routeBtn(e) {
  if (e.lat == null && !e.place) return '';
  const dest = e.lat != null ? `${e.lat},${e.lng}` : e.place;
  const href = isIOS ? `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}${e.place ? `&q=${encodeURIComponent(e.place)}` : ''}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
  return `<a class="btn small" href="${href}" target="_blank" rel="noopener">${svg('pin')}Yol tarifi</a>`;
}
function dateBox(e) {
  const d = new Date(e.starts_at);
  return `<div class="datebox"><span>${esc(fmt.wd(d))}</span><b>${esc(fmt.day(d))}</b></div>`;
}
function eventCard(e) {
  const d = new Date(e.starts_at);
  const rs = S.rsvps.filter((r) => r.event_id === e.id);
  const yes = rs.filter((r) => r.answer === 'yes');
  const no = rs.filter((r) => r.answer === 'no');
  const mine = rs.find((r) => r.user_id === me())?.answer;
  const waiting = Math.max(0, activeMembers().length - rs.length);
  return `<section class="card" id="ev-${e.id}">
    <div class="ev-head">${dateBox(e)}<div style="flex:1;min-width:0"><h2>${esc(e.title)}</h2>
      <div class="ev-meta"><span>${svgInline('clock')}${esc(fmt.time(d))}</span>${e.place ? `<span>${svgInline('pin')}${esc(e.place)}</span>` : ''}</div></div>
      <span data-wx="${e.id}">${wxChip(WX.get(e.id))}</span></div>
    ${e.note ? `<p class="ev-note">${esc(e.note)}</p>` : ''}
    <button class="people rs-col" data-who="${e.id}" style="border:none;background:none;padding:0;text-align:left">
      ${rsvpFaces(yes, no)}<span class="rs-txt">${rsvpText(yes.length, no.length, waiting)}</span></button>
    <div class="row2">
      <button class="btn ${mine === 'yes' ? 'ok-on' : mine ? '' : 'primary'}" data-rsvp="${e.id}" data-a="yes">${mine === 'yes' ? '✓ Geliyorum' : 'Geliyorum'}</button>
      <button class="btn ${mine === 'no' ? 'no-on' : ''}" data-rsvp="${e.id}" data-a="no">Gelemem</button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="display:flex;gap:8px"><button class="btn small" data-com="${e.id}">${svg('comment')}Yorumlar${S.commentCounts?.[e.id] ? ' · ' + S.commentCounts[e.id] : ''}</button>${routeBtn(e)}</span>
      ${isAdmin() ? `<button class="btn small danger" data-del="${e.id}">Etkinliği sil</button>` : ''}
    </div>
  </section>`;
}
const svgInline = (n) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px" aria-hidden="true">${ICON[n]}</svg>`;

// ---- "Bildirimleri aç" kutusu
// Durumlar: izin sorulmadı · engellendi (telefon/Chrome) · pencere çıkmadı (Chrome sessizce reddetti ya da cevap gelmedi)
// · tarayıcıda açık (iPhone'da ana ekrana eklenmeli) · desteklenmiyor. Kutunun altında küçük bir durum satırı vardır.
function pushAskInfo() {
  const st = pushState(), blocked = st === 'denied' || S.paTry === 'nope' || S.paTry === 'timeout';
  const iosPath = 'Ayarlar → Bildirimler → Tayfa → "Bildirimlere İzin Ver"';
  const steps = isAndroid
    ? `<ol class="pa-steps"><li>Telefonun <b>Ayarlar → Uygulamalar → Tayfa → Bildirimler</b> → aç. (Tayfa yoksa aynı yerden <b>Chrome → Bildirimler</b> → aç.)</li>
       <li>Olmazsa Chrome'da <b>⋮ → Ayarlar → Site ayarları → Bildirimler</b> → <b>tayfaekibi.github.io</b> → <b>İzin ver</b>.</li>
       <li>Tayfa'ya geri dön; bu kutu kendiliğinden kalkar.</li></ol>`
    : isIOS ? `<ol class="pa-steps"><li>${iosPath}</li><li>Tayfa'ya geri dön; bu kutu kendiliğinden kalkar.</li></ol>`
    : '<ol class="pa-steps"><li>Tarayıcının site ayarlarından bu siteye bildirim izni ver.</li><li>Sayfaya geri dön; bu kutu kendiliğinden kalkar.</li></ol>';
  const durum = st === 'needs-install' ? 'Safari\'de açık — önce ana ekrana eklenmeli'
    : st === 'unsupported' ? 'bu telefon/tarayıcı bildirimi desteklemiyor'
    : st === 'denied' ? 'izin telefonda engellenmiş'
    : S.paTry === 'timeout' ? 'izin penceresi açılmadı (cevap gelmedi)'
    : S.paTry === 'nope' ? 'izin penceresi çıkmadı ya da kapatıldı'
    : 'izin henüz sorulmadı';
  return { st, blocked, steps, durum };
}
function pushAskHtml() {
  const who = esc(String(S.pushAsk).split(' ')[0]), I = pushAskInfo();
  const msg = I.blocked ? 'Telefon izin penceresini açmıyor. Şu adımlarla aç:' : 'Etkinlik, onay ve "sıra sende" haberleri telefonuna gelsin. "Aç"a bas, çıkan pencerede "İzin ver"i seç.';
  const btns = I.blocked
    ? `${isAndroid ? '<button class="btn small primary" id="pa-set">Ayarlara git</button>' : ''}<button class="btn small ${isAndroid ? '' : 'primary'}" id="pa-on">Tekrar dene</button>`
    : '<button class="btn small primary" id="pa-on">Aç</button>';
  return `<section class="push-ask ${I.blocked ? 'den' : ''}"><span class="pa-ic">${svg('bell')}</span><div class="grow"><b>${who} bildirimleri açmanı istiyor</b>
      <small>${msg}</small>${I.blocked ? I.steps : ''}<small class="pa-st">Durum: ${I.durum}</small></div>
      <div class="pa-b">${btns}</div></section>`;
}

function bindHome() {
  document.getElementById('pa-on')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.textContent = 'Bekle…';
    // İzin penceresi dokunuşun hemen ardından açılmalı (iPhone kuralı): önce hiçbir şey beklenmez.
    // Telefon 4 sn içinde cevap vermezse (pencere hiç açılmadıysa) düğme kilitli kalmaz, kutu adımları gösterir.
    const r = await Promise.race([enablePush({ quiet: true }), new Promise((res) => setTimeout(() => res('timeout'), 4000))]);
    if (r === true) { S.paTry = null; S.pushAsk = null; S.pushAskCleared = true; rpc('clear_push_request').catch(() => {}); toast('Bildirimler açık'); }
    else S.paTry = r === 'timeout' ? 'timeout' : 'nope';
    render();
  });
  document.getElementById('pa-set')?.addEventListener('click', () => {
    // Android: Chrome'un bildirim ayarını açmayı dener; telefon izin vermezse adımlar kutuda yazılı
    const t0 = Date.now();
    location.href = 'intent:#Intent;action=android.settings.APP_NOTIFICATION_SETTINGS;S.android.provider.extra.APP_PACKAGE=com.android.chrome;S.app_package=com.android.chrome;end';
    setTimeout(() => { if (!document.hidden && Date.now() - t0 < 2500) toast('Ayarlar açılamadı; kutudaki adımları izle.'); }, 1500);
  });
  bindHeader();
  if (S.tab === 'home' && S.view === 'main') fillWeather();
  $app.querySelectorAll('[data-go-game]').forEach((b) => b.onclick = () => route('#oyun/' + b.dataset.goGame));
  $app.querySelectorAll('[data-otd]').forEach((b) => b.onclick = () => route(b.dataset.loose === '1' ? '#anilar' : '#album/' + b.dataset.otd));
  Quiz.bindQuizCard($app);
  loadTitles();
  Hizli.mountFab();
  Ozet.bindSummaryCard($app);
  document.getElementById('wx-chip')?.addEventListener('click', () => Hava.openForecast());
  document.getElementById('wx-cond')?.addEventListener('click', () => Hava.openForecast());
  $app.querySelectorAll('[data-go-chat]').forEach((b) => b.onclick = () => goMain('chat'));
  bindPeople();
  paintAllTiles();
  Radio.bindAll();
  bindCalls();
  $app.querySelectorAll('[data-evst]').forEach((b) => b.onclick = async () => {
    const cur = S.evStatus.find((x) => x.event_id === b.dataset.ev && x.user_id === me())?.status;
    const next = cur === b.dataset.evst ? null : b.dataset.evst;
    b.disabled = true;
    try { await rpc('set_event_status', { p_event: b.dataset.ev, p_status: next }); await loadData(); render(); if (next) toast('Gelenlere haber verildi'); }
    catch (e) { toast(errText(e)); b.disabled = false; }
  });
  document.getElementById('go-admin')?.addEventListener('click', () => { S.view = 'admin'; location.hash = 'yonetim'; render(); });
  document.getElementById('go-push')?.addEventListener('click', async () => { await enablePush(); render(); });
  $app.querySelectorAll('[data-rsvp]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await rpc('set_rsvp', { p_event: b.dataset.rsvp, p_answer: b.dataset.a }); await loadData(); render(); }
    catch (e) { toast(errText(e)); b.disabled = false; }
  });
  $app.querySelectorAll('[data-withdraw]').forEach((b) => b.onclick = async () => {
    if (!confirm('Öneriyi geri çekmek istiyor musun?')) return;
    try { await rpc('delete_event', { p_event: b.dataset.withdraw }); await loadData(); render(); toast('Öneri geri çekildi'); }
    catch (e) { toast(errText(e)); }
  });
  $app.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    if (!confirm('Bu etkinlik herkes için silinecek. Emin misin?')) return;
    try { await rpc('delete_event', { p_event: b.dataset.del }); await loadData(); render(); toast('Etkinlik silindi'); }
    catch (e) { toast(errText(e)); }
  });
  $app.querySelectorAll('[data-who]').forEach((b) => b.onclick = () => showWhoSheet(b.dataset.who));
  $app.querySelectorAll('[data-com]').forEach((b) => b.onclick = () => {
    const e = S.events.find((x) => x.id === b.dataset.com);
    Anilar.showComments('event', b.dataset.com, e?.title || 'Etkinlik', async () => { await loadData(); if (S.view === 'main' && S.tab === 'home') render(); });
  });
}

function soonView(tab) {
  const info = {
    memory: ['memory', 'Anılar', 'Fotoğraflar ve harita bir sonraki sürümde geliyor.'],
    chat: ['chat', 'Sohbet', 'Uçtan uca şifreli grup sohbeti ve sesli mesajlar yakında burada.'],
    game: ['game', 'Oyunlar', 'Tavla, Batak, King ve Okey sırayla geliyor.'],
  }[tab];
  return `${header(info[1])}<div class="soon"><div class="big">${svg(info[0])}</div><h2>Yakında</h2><p class="sub">${info[2]}</p></div>`;
}

// ---- yönetim
function renderAdmin() {
  const pm = pendingMembers();
  const pe = pendingEvents();
  const act = activeMembers().sort((a, b) => (a.role === 'admin' ? -1 : 1) - (b.role === 'admin' ? -1 : 1) || a.display_name.localeCompare(b.display_name, 'tr'));
  $app.innerHTML = `<div class="screen"><main class="content no-tabs">
    <button class="back" id="back">${svg('back')}Geri</button>
    <header><h1>Yönetim</h1><p class="sub" style="margin-top:2px">Bu ekranı sadece sen görüyorsun</p></header>

    <section class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Onay bekleyen etkinlikler</h2>${pe.length ? `<span class="pill" style="background:var(--accent);color:#fff">${pe.length}</span>` : ''}</div>
      ${pe.length ? pe.map((e) => `<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">
        <div class="list-row">${avatar(nameOf(e.created_by), e.created_by, 'lg')}<div class="grow"><div class="name">${esc(e.title)}</div>
        <div class="small">${esc(nameOf(e.created_by))} önerdi · ${esc(fmt.short(new Date(e.starts_at)))}${e.place ? ' · ' + esc(e.place) : ''}</div></div></div>
        ${e.note ? `<p class="ev-note small" style="color:var(--ink)">${esc(e.note)}</p>` : ''}
        <div class="row2"><button class="btn primary" data-ev-ok="${e.id}">Onayla ve duyur</button><button class="btn" data-ev-no="${e.id}">Reddet</button></div></div>`).join('<hr style="border:none;border-top:1px solid var(--line);margin:4px 0">')
      : '<p class="small">Onay bekleyen etkinlik yok.</p>'}
    </section>

    <section class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Onay bekleyen üyeler</h2>${pm.length ? `<span class="pill" style="background:var(--accent);color:#fff">${pm.length}</span>` : ''}</div>
      ${pm.length ? pm.map((m) => `<div style="display:flex;flex-direction:column;gap:10px">
        <div class="list-row">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow"><div class="name">${esc(m.display_name)}</div><div class="small">${esc(fmt.short(new Date(m.created_at)))} kayıt oldu</div></div></div>
        <div class="row2"><button class="btn primary" data-m-ok="${m.user_id}">Onayla</button><button class="btn" data-m-no="${m.user_id}">Reddet</button></div></div>`).join('')
      : '<p class="small">Onay bekleyen üye yok.</p>'}
    </section>

    <section class="card"><h2>Davet oluştur</h2>
      <p class="small">Arkadaşının e-postasını yaz. Kod tek kullanımlık, 48 saat geçerli ve sadece o e-postayla çalışır.</p>
      <form id="inv-form" style="display:flex;gap:8px"><label for="inv-mail" class="hidden">E-posta</label>
        <input class="input" id="inv-mail" type="email" placeholder="arkadas@mail.com" autocapitalize="off" style="flex:1;min-width:0">
        <button class="btn primary" type="submit">Kod üret</button></form>
      ${S.lastInvite ? inviteBox(S.lastInvite) : ''}
      ${S.invites.filter((i) => i.code !== S.lastInvite?.code).length ? `<p class="section-title" style="margin-top:6px">Açık davetler</p>` + S.invites.filter((i) => i.code !== S.lastInvite?.code).map((i) => `
        <div class="list-row"><div class="grow"><div class="name" style="font-size:14px">${esc(i.code)}</div><div class="small">${esc(i.email)} · ${esc(fmt.short(new Date(i.expires_at)))}'e kadar</div></div>
        <button class="btn small" data-inv-share="${esc(i.code)}">Paylaş</button><button class="btn small danger" data-inv-del="${esc(i.code)}">İptal</button></div>`).join('') : ''}
    </section>

    <section class="card"><h2>Üyeler · ${act.length}</h2>
      ${act.map((m) => `<div class="list-row adm-row">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow"><div class="name">${esc(m.display_name)}${m.user_id === me() ? ' (sen)' : ''}</div><div class="small">${m.role === 'admin' ? 'Yönetici' : 'Üye'}${S.pushOn ? (S.pushOn[m.user_id] ? ' · <span class="push-on">🔔 Bildirim açık</span>' : ' · <span class="push-off">🔕 Bildirim kapalı</span>') : ''}</div></div>
        ${S.pushOn && !S.pushOn[m.user_id] && m.user_id !== me() ? `<button class="btn small" data-nudge="${m.user_id}">Hatırlat</button>` : ''}
        <button class="btn small" data-pwc="${m.user_id}">Şifre kodu</button>
        ${m.user_id !== me() ? `<button class="btn small danger" data-rm="${m.user_id}">Çıkar</button>` : ''}</div>`).join('')}
    </section>
    ${S.kvList ? `<section class="card"><h2>KVKK onayları</h2>
      <p class="small">Herkesin aydınlatma metnini okuyup okumadığı ve açık rıza kararları. Kişi kararını değiştirirse burada görünür.</p>
      ${S.kvList.map((r) => { const v2 = r.version === KV.KVKK_VERSION, yn = (x) => (x === true ? '<span class="kv-y">✓ Onayladı</span>' : x === false ? '<span class="kv-n">✗ Onaylamadı</span>' : '<span class="kv-w">—</span>');
        return `<div class="list-row kv-row">${avatar(r.name, r.user_id)}<div class="grow"><div class="name">${esc(r.name)}${r.status === 'pending' ? ' · <small>onay bekliyor</small>' : ''}</div>
          ${v2 ? `<div class="small">Aydınlatma: <span class="kv-y">✓ Okudu</span> · ${esc(new Date(r.at).toLocaleDateString('tr-TR'))}${r.changes > 1 ? ` · ${r.changes - 1} kez değiştirdi` : ''}</div>
          <div class="small">Fotoğraf/konum: ${yn(r.foto)} · Kişi fotoğrafı: ${yn(r.yuz)}</div>` : '<div class="small"><span class="kv-w">⏳ Güncel metni henüz görmedi</span> (uygulamayı açınca ekran çıkar)</div>'}</div></div>`; }).join('')}
    </section>` : ''}
    ${S.ctx.owner ? `<section class="card"><h2>Kişi fotoğrafları</h2>
      <p class="small">Baş harf yerine görünen yüz fotoğrafı. Albümden bir fotoğraf açıp her kişinin yüzünü sen seçersin.</p>
      <div class="yz-strip">${act.map((m) => avatar(m.display_name, m.user_id, 'lg')).join('')}</div>
      <button class="btn primary block" id="yz-open">${svg('camera')}Fotoğrafları düzenle</button></section>` : ''}
    ${canDeleteGroup() ? `<button class="btn block danger" id="g-del">Grubu sil</button>` : ''}
  </main></div>`;
  document.getElementById('yz-open')?.addEventListener('click', () => Yuz.open(() => { if (S.view === 'admin') renderAdmin(); }));
  document.getElementById('g-del')?.addEventListener('click', showDeleteGroupSheet);

  document.getElementById('back').onclick = () => { S.view = 'main'; history.replaceState(null, '', location.pathname); render(); };
  document.getElementById('inv-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const mail = document.getElementById('inv-mail').value.trim();
    try { S.lastInvite = await rpc('create_invite', { p_email: mail }); S.invites = (await rpc('list_invites')) || []; renderAdmin(); }
    catch (e) { toast(errText(e)); }
  };
  const act2 = async (sel, fn, msg, ask) => $app.querySelectorAll(sel).forEach((b) => b.onclick = async () => {
    if (ask && !confirm(ask)) return;
    b.disabled = true;
    try { await fn(b); await loadData(); renderAdmin(); if (msg) toast(msg); }
    catch (e) { toast(errText(e)); b.disabled = false; }
  });
  act2('[data-ev-ok]', (b) => rpc('decide_event', { p_event: b.dataset.evOk, p_ok: true }), 'Etkinlik onaylandı, herkese duyuruldu');
  act2('[data-ev-no]', (b) => rpc('decide_event', { p_event: b.dataset.evNo, p_ok: false }), 'Etkinlik reddedildi', 'Bu etkinliği reddetmek istiyor musun?');
  act2('[data-m-ok]', (b) => rpc('decide_member', { p_user: b.dataset.mOk, p_ok: true }), 'Üye onaylandı');
  act2('[data-m-no]', (b) => rpc('decide_member', { p_user: b.dataset.mNo, p_ok: false }), 'Kayıt reddedildi', 'Bu kaydı reddetmek istiyor musun?');
  $app.querySelectorAll('[data-pwc]').forEach((b) => b.onclick = () => showResetCode(activeMembers().find((x) => x.user_id === b.dataset.pwc) || { user_id: b.dataset.pwc, display_name: '' }));
  act2('[data-nudge]', (b) => rpc('request_push', { p_user: b.dataset.nudge }), 'Hatırlatma bırakıldı; uygulamayı açınca görecek');
  act2('[data-rm]', (b) => rpc('remove_member', { p_user: b.dataset.rm }), 'Üye çıkarıldı', 'Bu kişiyi gruptan çıkarmak istiyor musun? Erişimi hemen kesilir.');
  act2('[data-inv-del]', (b) => rpc('cancel_invite', { p_code: b.dataset.invDel }).then(() => { if (S.lastInvite?.code === b.dataset.invDel) S.lastInvite = null; }), 'Davet iptal edildi');
  $app.querySelectorAll('[data-inv-share]').forEach((b) => b.onclick = () => shareInvite(S.invites.find((i) => i.code === b.dataset.invShare) || { code: b.dataset.invShare }));
  document.getElementById('inv-copy')?.addEventListener('click', () => copyText(S.lastInvite.code));
  document.getElementById('inv-share')?.addEventListener('click', () => shareInvite(S.lastInvite));
}
function inviteBox(inv) {
  return `<div class="code-box"><div><div class="code">${esc(inv.code)}</div><div class="small" style="color:var(--accent-ink)">${esc(inv.email)} · 48 saat geçerli</div></div>
    <button class="icon-btn" id="inv-copy" aria-label="Kodu kopyala" style="border:none">${svg('copy')}</button></div>
    <button class="btn block" id="inv-share">${svg('share')}Daveti paylaş</button>`;
}
function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
async function shareInvite(inv) {
  const text = `Tayfa'ya davetlisin!\n\n1) Bu linki Safari (iPhone) ya da Chrome (Android) ile aç: ${appUrl()}\n2) Ana ekrana ekle\n3) "Kayıt ol" de ve şu kodu gir: ${inv.code}\n\nKod sadece ${inv.email || 'davet edilen'} e-postasıyla, 48 saat çalışır.`;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  copyText(text, 'Davet metni kopyalandı');
}
async function copyText(t, msg = 'Kopyalandı') {
  try { await navigator.clipboard.writeText(t); toast(msg); } catch (_) { prompt('Kopyala:', t); }
}

// ------------------------------------------------------------------ alt sayfalar (sheet)
function openSheet(html, onMount) {
  $sheet.innerHTML = `<div class="sheet-backdrop" id="sb"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  const bd = document.getElementById('sb');
  bd.addEventListener('click', (e) => { if (e.target === bd) closeSheet(); });
  $sheet.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  onMount?.($sheet.querySelector('.sheet'));
}
function closeSheet() { $sheet.innerHTML = ''; }
const sheetHead = (t) => `<div class="sheet-head"><h2 style="font-size:20px">${t}</h2><button class="icon-btn x-btn" data-close aria-label="Kapat">${svg('x')}</button></div>`;

function showEventSheet(pre = {}) {
  const d = new Date(Date.now() + 24 * 3600 * 1000); d.setMinutes(0, 0, 0); d.setHours(20);
  const local = pre.when || new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  openSheet(`${sheetHead(isAdmin() ? 'Etkinlik' : 'Etkinlik öner')}
    ${isAdmin() ? '' : '<p class="info">Önerin yöneticinin onayından sonra herkese duyurulur.</p>'}
    <form id="ev-form" style="display:flex;flex-direction:column;gap:14px" novalidate>
      ${field('ev-title', 'Ne yapıyoruz?', 'text', 'Halı saha, kahvaltı, mangal…', 'maxlength="80"', pre.title || '')}
      <div class="field"><label for="f-ev-when">Ne zaman?</label><input class="input" id="f-ev-when" type="datetime-local" value="${esc(local)}"></div>
      ${field('ev-place', 'Nerede? (isteğe bağlı)', 'text', 'Mekân ya da adres', 'maxlength="80"', pre.place || '')}
      <button type="button" class="btn block" id="ev-loc">${svg('pin')}${pre.lat != null ? 'Konum seçildi · değiştir' : 'Haritada konum seç (hava durumu için)'}</button>
      <div class="field"><label for="f-ev-note">Not (isteğe bağlı)</label><textarea class="input" id="f-ev-note" maxlength="500" placeholder="Topu getiren, saat değişikliği…">${esc(pre.note || '')}</textarea></div>
      <p class="err" id="ev-err"></p>
      <button class="btn primary block" style="height:52px" type="submit" id="ev-btn">${isAdmin() ? 'Ekle ve duyur' : 'Öneriyi gönder'}</button>
    </form>`, () => {
    const grab = () => ({ ...pre, title: val('ev-title'), when: document.getElementById('f-ev-when').value, place: val('ev-place'), note: document.getElementById('f-ev-note').value });
    document.getElementById('ev-loc').onclick = () => {
      const keep = grab();
      Anilar.pickLocation({ lat: keep.lat ?? null, lng: keep.lng ?? null }, async (ll) => {
        keep.lat = ll.lat; keep.lng = ll.lng;
        setTimeout(() => showEventSheet(keep), 0);
      });
    };
    document.getElementById('ev-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const err = document.getElementById('ev-err'); const btn = document.getElementById('ev-btn');
      const title = val('ev-title'); const when = document.getElementById('f-ev-when').value;
      if (!title) return (err.textContent = 'Etkinliğin adını yaz.');
      if (!when) return (err.textContent = 'Tarih ve saat seç.');
      btn.disabled = true;
      try {
        const args = { p_title: title, p_place: val('ev-place'), p_note: document.getElementById('f-ev-note').value.trim(), p_starts_at: new Date(when).toISOString() };
        if (pre.lat != null) Object.assign(args, { p_lat: pre.lat, p_lng: pre.lng });
        await rpc('propose_event', args);
        closeSheet(); await loadData(); render();
        toast(isAdmin() ? 'Etkinlik eklendi, herkese duyuruldu' : 'Önerin yöneticiye gönderildi');
      } catch (e) { err.textContent = errText(e); btn.disabled = false; }
    };
  });
}

function showWhoSheet(eid) {
  const e = S.events.find((x) => x.id === eid); if (!e) return;
  const rs = S.rsvps.filter((r) => r.event_id === eid);
  const by = (a) => rs.filter((r) => r.answer === a).map((r) => r.user_id);
  const answered = new Set(rs.map((r) => r.user_id));
  const silent = activeMembers().filter((m) => !answered.has(m.user_id)).map((m) => m.user_id);
  const block = (t, ids) => ids.length ? `<p class="section-title">${t} · ${ids.length}</p>` + ids.map((u) => `<div class="list-row">${avatar(nameOf(u), u, 'lg')}<div class="grow name">${esc(nameOf(u))}</div></div>`).join('') : '';
  openSheet(`${sheetHead(esc(e.title))}<p class="sub">${esc(fmt.long(new Date(e.starts_at)))}${e.place ? ' · ' + esc(e.place) : ''}</p>
    ${block('Geliyor', by('yes'))}${block('Gelemiyor', by('no'))}${block('Cevap vermedi', silent)}`);
}

function showNotifySheet() {
  const st = pushState();
  const text = {
    granted: 'Bildirimler bu cihazda açık. Yeni etkinlikler ve onaylar sana bildirim olarak gelir.',
    default: 'Bildirimleri açarsan yeni etkinlikler, onaylar ve hatırlatmalar telefonuna gelir.',
    denied: 'Bildirimler telefon ayarlarından kapatılmış. Ayarlar > Bildirimler > Tayfa bölümünden açabilirsin.',
    'needs-install': 'iPhone\'da bildirim alabilmek için Tayfa\'yı önce ana ekrana eklemelisin.',
    unsupported: 'Bu tarayıcı bildirimleri desteklemiyor. iPhone\'da Safari, Android\'de Chrome kullan.',
  }[st];
  openSheet(`${sheetHead('Bildirimler')}<p class="sub" style="line-height:1.5">${text}</p>
    ${st === 'default' ? `<button class="btn primary block" id="n-on">${svg('bell')}Bildirimleri aç</button>` : ''}
    ${st === 'needs-install' ? `<button class="btn primary block" id="n-inst">Nasıl eklenir?</button>` : ''}
    ${st === 'granted' ? `<button class="btn block" id="n-test">Bu cihazı yeniden kaydet</button>` : ''}
    <p class="section-title">Sohbet bildirimleri</p>
    <div class="seg3">${[['all', 'Tümü'], ['mentions', 'Bahsedilince'], ['off', 'Kapalı']].map(([k, l]) =>
      `<button data-cn="${k}" class="${(S.members.find((m) => m.user_id === me())?.chat_notify || 'all') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="small">Etkinlikler, onaylar ve oyun sırası bildirimleri bu ayardan etkilenmez.</p>
    ${quietBlock()}`, () => {
    bindQuiet();
    document.querySelectorAll('[data-cn]').forEach((b) => b.onclick = async () => {
      try {
        await rpc('set_chat_notify', { p_mode: b.dataset.cn });
        const m = S.members.find((x) => x.user_id === me()); if (m) m.chat_notify = b.dataset.cn;
        document.querySelectorAll('[data-cn]').forEach((x) => x.classList.toggle('on', x === b));
        toast('Kaydedildi');
      } catch (e) { toast(errText(e)); }
    });
    document.getElementById('n-on')?.addEventListener('click', async () => { await enablePush(); closeSheet(); render(); });
    document.getElementById('n-inst')?.addEventListener('click', showInstallSheet);
    document.getElementById('n-test')?.addEventListener('click', async () => { await enablePush(); closeSheet(); });
  });
}

// Sessiz saatler: bu saatlerde telefona hiç bildirim gelmez, bildirim kutusunda bekler
function quietBlock() {
  const m = S.members.find((x) => x.user_id === me()) || {};
  const on = m.quiet_from != null;
  const opt = (sel) => Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === sel ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
  return `<p class="section-title">Sessiz saatler</p>
    <label class="sw-row" for="q-on"><span class="grow"><b>Sessiz saatler</b><span>Bu saatlerde bildirim gelmez, sabah bildirim kutusunda görürsün</span></span>
      <span class="switch"><input type="checkbox" id="q-on" ${on ? 'checked' : ''}><i></i></span></label>
    <div class="q-hours ${on ? '' : 'off'}"><select class="input" id="q-from">${opt(on ? m.quiet_from : 23)}</select><span>–</span><select class="input" id="q-to">${opt(on ? m.quiet_to : 8)}</select></div>`;
}
function bindQuiet() {
  const save = async () => {
    const on = document.getElementById('q-on').checked;
    const f = +document.getElementById('q-from').value, t = +document.getElementById('q-to').value;
    document.querySelector('.q-hours')?.classList.toggle('off', !on);
    if (on && f === t) { toast('Başlangıç ve bitiş aynı olamaz'); return; }
    try {
      await rpc('set_quiet_hours', { p_from: on ? f : null, p_to: on ? t : null });
      const m = S.members.find((x) => x.user_id === me()); if (m) { m.quiet_from = on ? f : null; m.quiet_to = on ? t : null; }
      toast(on ? `Sessiz saatler: ${String(f).padStart(2, '0')}:00 – ${String(t).padStart(2, '0')}:00` : 'Sessiz saatler kapalı');
    } catch (e) { toast(errText(e)); }
  };
  ['q-on', 'q-from', 'q-to'].forEach((id) => document.getElementById(id)?.addEventListener('change', save));
}

function showInstallSheet() {
  const android = /android/i.test(navigator.userAgent);
  openSheet(`${sheetHead('Ana ekrana ekle')}
    ${android ? `<ol class="sub" style="line-height:1.7;padding-left:20px;margin:0">
      <li>Chrome'da sağ üstteki <b>⋮</b> menüsüne dokun.</li>
      <li><b>Uygulamayı yükle</b> ya da <b>Ana ekrana ekle</b>'yi seç.</li>
      <li>Tayfa'yı ana ekrandaki simgesinden aç.</li></ol>`
    : `<ol class="sub" style="line-height:1.7;padding-left:20px;margin:0">
      <li>Bu sayfayı <b>Safari</b>'de aç.</li>
      <li>Alttaki <b>Paylaş</b> düğmesine (kare ve yukarı ok) dokun.</li>
      <li>Listeyi kaydırıp <b>Ana Ekrana Ekle</b>'yi seç, sonra <b>Ekle</b> de.</li>
      <li>Tayfa'yı ana ekrandaki simgesinden aç ve bildirimleri aç.</li></ol>`}
    <button class="btn block" data-close>Tamam</button>`);
}

function showProfileSheet() {
  openSheet(`${sheetHead('Profil')}
    <div class="list-row">${avatar(S.ctx.display_name, me(), 'lg')}<div class="grow"><div class="name">${esc(S.ctx.display_name)}</div>
      <div class="small">${esc(S.session.user.email)} · ${isAdmin() ? 'Yönetici' : 'Üye'} · ${esc(S.ctx.group_name)}</div></div></div>
    ${groupsBox()}
    <button class="btn block" id="p-priv">${svg('shield')}Gizlilik · aydınlatma ve açık rıza</button>
    <button class="btn block" id="p-rem">⏰ Hatırlatıcılarım${Hatirlat.count() ? ` · ${Hatirlat.count()}` : ''}</button>
    <button class="btn block" id="p-notify">${svg('bell')}Bildirim ayarı</button>
    <button class="btn block" id="p-pw">${svg('lock')}Şifremi değiştir</button>
    ${isAdmin() ? '<button class="btn block" id="p-yr">✨ Yıl özetini önizle</button>' : ''}
    <button class="btn block" id="p-join">${svg('plus')}Davet koduyla gruba katıl</button>
    <button class="btn block danger" id="p-out">Çıkış yap</button>
    <p class="diag" id="p-diag">Son bildirim bilgisi okunuyor…</p>
    <p class="small" style="text-align:center">Tayfa · Sürüm ${APP_VERSION}</p>`, () => {
    diagLine().then((t) => { const el = document.getElementById('p-diag'); if (el) el.innerHTML = t; });
    document.getElementById('p-notify').onclick = () => { closeSheet(); showNotifySheet(); };
    document.getElementById('p-priv').onclick = () => { closeSheet(); showPrivacySheet(); };
    document.getElementById('p-rem').onclick = () => { closeSheet(); setTimeout(() => Hatirlat.openList(), 220); };
    document.getElementById('p-pw').onclick = () => { closeSheet(); setTimeout(showChangePasswordSheet, 250); };
    document.getElementById('p-out').onclick = () => { closeSheet(); logout(); };
    document.getElementById('p-join').onclick = () => { closeSheet(); setTimeout(showJoinSheet, 250); };
    document.getElementById('g-new')?.addEventListener('click', () => { closeSheet(); setTimeout(showNewGroupSheet, 250); });
    document.querySelectorAll('[data-grp]').forEach((b) => b.onclick = () => { closeSheet(); switchGroup(b.dataset.grp, '#ana'); });
    document.getElementById('p-yr')?.addEventListener('click', () => {
      closeSheet();
      const { m } = mdNow(); const y = +new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(new Date());
      Ozet.openSummary(m === 1 ? y - 1 : y);
    });
  });
}

// Profildeki grup kutusu: birden fazla grubu olan ya da grup açabilen kişide görünür
function groupsBox() {
  const gs = myGroups();
  if (gs.length < 2 && !S.ctx.owner) return '';
  const rows = gs.map((g) => {
    const on = g.id === S.ctx.group_id, wait = g.status !== 'active';
    const n = !on && !wait ? ((S.grpBadges || {})[g.id] || 0) : 0;
    const sub2 = wait ? 'Yönetici onayı bekleniyor' : (g.role === 'admin' ? 'Yönetici' : 'Üye') + (on ? ' · açık' : '');
    return `<button class="grp-row ${on ? 'on' : ''}" ${on || wait ? 'disabled' : `data-grp="${esc(g.id)}"`}>
      <span class="grp-ic">${esc(initialOf(g.name))}</span>
      <span class="grow"><b>${esc(g.name)}</b><span>${sub2}</span></span>
      ${n ? `<span class="grp-n">${n > 99 ? '99+' : n}</span>` : ''}${on ? `<span class="grp-ck">${svg('check')}</span>` : ''}</button>`;
  }).join('');
  return `<div class="grp-box"><div class="grp-h">Gruplar</div>${rows}
    ${S.ctx.owner ? `<button class="btn block" id="g-new">${svg('plus')}Grup oluştur</button>` : ''}</div>`;
}
function showNewGroupSheet() {
  let place = null, timer = null, seq = 0;
  openSheet(`${sheetHead('Grup oluştur')}
    <p class="sub" style="margin:0">Yeni grup şimdiki grubun aynısı gibi çalışır. Yöneticisi sen olursun, üyeleri Yönetim'den davet koduyla eklersin.</p>
    ${field('gn', 'Grubun adı', 'text', 'Örn. Lise Tayfası', 'maxlength="60" autocomplete="off"')}
    ${field('gc', 'Şehir (hava durumu için)', 'text', 'Şehir adı yaz, listeden seç', 'autocomplete="off"')}
    <div class="city-list" id="gc-list"></div>
    <p class="err" id="gn-err"></p>
    <button class="btn primary block" id="gn-go" style="height:50px">Grubu oluştur</button>`, () => {
    const inp = document.getElementById('f-gc'), list = document.getElementById('gc-list'), err = document.getElementById('gn-err');
    const search = async () => {
      const q = inp.value.trim(); const my = ++seq;
      if (q.length < 2) { list.innerHTML = ''; return; }
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=tr&format=json`).then((x) => x.json());
        if (my !== seq) return;
        const res = (r.results || []).filter((c) => c.latitude != null && c.longitude != null);
        list.innerHTML = res.length ? res.map((c, i) => `<button class="city-row" data-ci="${i}"><b>${esc(c.name)}</b><span>${esc([c.admin1, c.country].filter(Boolean).join(', '))}</span></button>`).join('')
          : '<p class="small" style="margin:0;padding:4px 2px">Şehir bulunamadı</p>';
        list.querySelectorAll('[data-ci]').forEach((b) => b.onclick = () => {
          const c = res[+b.dataset.ci];
          place = { city: c.name, lat: c.latitude, lng: c.longitude };
          inp.value = c.name; list.innerHTML = `<p class="small" style="margin:0;padding:4px 2px">Seçildi: <b>${esc([c.name, c.admin1, c.country].filter(Boolean).join(', '))}</b></p>`;
          err.textContent = '';
        });
      } catch (_) { if (my === seq) list.innerHTML = '<p class="small" style="margin:0;padding:4px 2px">Şehir aranamadı, internetini kontrol et</p>'; }
    };
    inp.addEventListener('input', () => { place = null; clearTimeout(timer); timer = setTimeout(search, 350); });
    document.getElementById('gn-go').onclick = async (ev) => {
      err.textContent = '';
      const name = val('gn');
      if (name.length < 2) { err.textContent = 'Grubun adını yaz.'; return; }
      if (myGroups().some((g) => g.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) { err.textContent = 'Bu adda bir grubun zaten var.'; return; }
      if (!place) { err.textContent = 'Şehri yazıp çıkan listeden seç.'; return; }
      const b = ev.currentTarget; b.disabled = true;
      try {
        const gid = await rpc('create_group', { p_name: name, p_city: place.city, p_lat: place.lat, p_lng: place.lng });
        closeSheet();
        await switchGroup(gid, '#yonetim'); // yeni grup açılır; ilk iş üyeleri davet etmek
      } catch (e) { err.textContent = errText(e); b.disabled = false; }
    };
  });
}
// Sonradan açılan grup silinebilir (ilk grup silinemez); sadece uygulamanın sahibi
const canDeleteGroup = () => !!S.ctx.owner && isAdmin() && myGroups().length > 1 && myGroups()[0]?.id !== S.ctx.group_id;
// Depodaki dosyalar (fotoğraflar, sesli mesajlar, anlık fotoğraflar) grup kaydından önce silinir
async function wipeGroupFiles(gid, onStep) {
  let done = 0, failed = 0;
  for (const bucket of ['photos', 'chat']) {
    const st = sb.storage.from(bucket);
    const walk = async (prefix, depth) => {
      const files = [];
      for (let off = 0; ; off += 1000) {
        const { data, error } = await st.list(prefix, { limit: 1000, offset: off });
        if (error) throw error;
        for (const e of data || []) {
          if (e.id) files.push(`${prefix}/${e.name}`);
          else if (depth < 4) files.push(...await walk(`${prefix}/${e.name}`, depth + 1));
        }
        if (!data || data.length < 1000) break;
      }
      return files;
    };
    const all = await walk(gid, 0);
    for (let i = 0; i < all.length; i += 100) {
      const { error } = await st.remove(all.slice(i, i + 100));
      if (error) failed += Math.min(100, all.length - i); else done += Math.min(100, all.length - i);
      onStep?.(done, failed);
    }
  }
  return { done, failed };
}
function showDeleteGroupSheet() {
  const name = S.ctx.group_name, gid = S.ctx.group_id;
  const others = activeMembers().filter((m) => m.user_id !== me()).length;
  openSheet(`${sheetHead('Grubu sil')}
    <div class="info" style="background:#FBE4E0;color:#7A1F12"><b>${esc(name)}</b> grubu ve içindeki her şey kalıcı olarak silinir: mesajlar, fotoğraflar ve albümler, etkinlikler, oyunlar, davetler${others ? ` ve ${others} üyenin üyeliği` : ''}. Geri alınamaz.<br><br>Başka grubu olmayan üyelerin hesabı da silinir; uygulamaya giriş yapamazlar.</div>
    ${field('gd', `Onaylamak için grubun adını yaz: ${esc(name)}`, 'text', name, 'autocomplete="off" autocorrect="off" spellcheck="false"')}
    <p class="err" id="gd-err"></p>
    <button class="btn danger block" id="gd-go" style="height:50px" disabled>Grubu kalıcı olarak sil</button>`, () => {
    const inp = document.getElementById('f-gd'), go = document.getElementById('gd-go'), err = document.getElementById('gd-err');
    const same = () => inp.value.trim().toLocaleLowerCase('tr') === name.trim().toLocaleLowerCase('tr');
    inp.addEventListener('input', () => { go.disabled = !same(); });
    go.onclick = async () => {
      if (!same()) return;
      go.disabled = true; inp.disabled = true; err.textContent = '';
      document.querySelectorAll('#sb [data-close]').forEach((b) => { b.disabled = true; });
      try {
        go.textContent = 'Dosyalar siliniyor…';
        try { await wipeGroupFiles(gid, (d) => { go.textContent = `Dosyalar siliniyor… ${d}`; }); } catch (e) { console.warn('dosya silme', e); }
        go.textContent = 'Grup siliniyor…';
        await rpc('delete_group', { p_group: gid, p_name: inp.value.trim() });
        // kalan ilk gruba dön
        const first = myGroups().find((g) => g.id !== gid && g.status === 'active');
        try { if (first) await rpc('set_active_group', { p_group: first.id }); } catch (_) { /* */ }
        setActiveGid(first?.id || '');
        try { localStorage.removeItem('tayfa-snap-' + me() + '-' + gid); } catch (_) { /* */ }
        try { history.replaceState(null, '', location.pathname); } catch (_) { /* */ }
        reloadQuiet();
      } catch (e) {
        err.textContent = errText(e); go.textContent = 'Grubu kalıcı olarak sil'; go.disabled = false; inp.disabled = false;
        document.querySelectorAll('#sb [data-close]').forEach((b) => { b.disabled = false; });
      }
    };
  });
}
function showJoinSheet() {
  openSheet(`${sheetHead('Gruba katıl')}
    <p class="sub" style="margin:0">Başka bir grubun yöneticisi sana davet kodu verdiyse buraya yaz. Kod, bu hesabın e-postası için verilmiş olmalı; yönetici onaylayınca grup listende görünür.</p>
    ${field('jc', 'Davet kodu', 'text', 'Örn. TAYFA-AB12-CD34', 'maxlength="24" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"')}
    <p class="err" id="jc-err"></p>
    <button class="btn primary block" id="jc-go" style="height:50px">Katılma isteği gönder</button>`, () => {
    document.getElementById('jc-go').onclick = async (ev) => {
      const err = document.getElementById('jc-err'); err.textContent = '';
      const code = val('jc'); if (!code) { err.textContent = 'Davet kodunu yaz.'; return; }
      const b = ev.currentTarget; b.disabled = true;
      try { const g = await rpc('join_with_code', { p_code: code }); closeSheet(); toast(`${g} grubuna katılma isteğin yöneticiye gitti`); refreshAll(); }
      catch (e) { err.textContent = errText(e); b.disabled = false; }
    };
  });
}

// Bildirim tanılama: telefona en son ne zaman bildirim geldi, dokununca uygulamaya haber ulaştı mı
// iPhone'un uygulamaya üstte bıraktığı boşluk (üst çubuk teşhisi için)
function safeTopPx() {
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding-top:env(safe-area-inset-top)';
  document.body.appendChild(d); const v = parseFloat(getComputedStyle(d).paddingTop) || 0; d.remove(); return Math.round(v);
}
async function diagLine() {
  const push = await readNote('last-push'); const click = await readNote('last-click');
  const t = (x) => x ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(x.at)) : '—';
  let tap = 'henüz dokunulmadı';
  if (click) tap = `dokunma algılandı (${t(click)})`;
  if (push && (!click || click.at < push.at)) tap += ' · son bildirime dokunma algılanmadı';
  const appMsg = S.lastOpenMsg ? ` · uygulamaya ulaştı (${t({ at: S.lastOpenMsg })})` : '';
  const scr = `<br><b>Üst boşluk:</b> ${safeTopPx()} px · ekran ${window.innerHeight}/${screen.height} · ${navigator.standalone ? 'ana ekrandan' : 'tarayıcıda'}`;
  return scr.slice(4) + '<br>' + `<b>Son bildirim:</b> ${push ? `${esc(push.title)} · ${t(push)}` : 'bu cihazda kayıt yok'}<br><b>Dokunma:</b> ${tap}${appMsg}<br><b>İzin:</b> ${esc({ granted: 'açık', default: 'sorulmadı', denied: 'kapalı', 'needs-install': 'ana ekrana eklenmeli', unsupported: 'desteklenmiyor' }[pushState()])}`;
}

async function logout() {
  if (!confirm('Çıkış yapmak istiyor musun? Bu cihaza bildirim gelmeyi bırakır.')) return;
  await disablePushForThisDevice();
  await Sohbet.clearCache();
  setActiveGid('');
  await sb.auth.signOut();
}

// ------------------------------------------------------------------ başlangıç
async function onSession(session) {
  S.session = session;
  if (!session) {
    if (channel) { sb.removeChannel(channel); channel = null; }
    S.ctx = {}; S.events = []; S.members = []; S.view = 'main'; avClear();
    try { S.setupNeeded = await rpc('setup_needed'); } catch (_) { S.setupNeeded = false; }
    return render();
  }
  const fast = loadSnapshot();
  if (fast) { render(); if (location.hash) route(location.hash); }
  try {
    await loadContext();
    await loadData();
    subscribeRealtime();
    enablePush({ silent: true }); // izin önceden verildiyse aboneliği tazele
    if (S.ctx.status === 'active') {
      ensureDevice(me(), rpc).catch((e) => console.warn('cihaz anahtarı', e)); // şifreli sohbet için
      pingOnline();
      Oyunlar.loadMyTurns().then(updateTabDots).catch(() => {});
      Anilar.warmUp();
    }
  } catch (e) { if (!fast) toast(errText(e)); }
  if (!fast || S.view === 'main' && S.tab === 'home' || S.ctx.status !== 'active') render();
  else updateTabDots();
  if (location.hash && !fast) route(location.hash);
  checkPendingSoon();
}

// Stil dosyası açılışı bekletmeden yükleniyor; ekranlar ölçüm yapmadan (harita, hava efekti) önce onu bekler (en fazla 3 sn)
const cssReady = new Promise((res) => {
  const ok = () => !!getComputedStyle(document.documentElement).getPropertyValue('--navy').trim();
  if (ok()) { res(); return; }
  document.querySelector('link[href="style.css"]')?.addEventListener('load', () => res(), { once: true });
  const t = setInterval(() => { if (ok()) { clearInterval(t); res(); } }, 40);
  setTimeout(() => { clearInterval(t); res(); }, 3000);
});
let lastUid;
sb.auth.onAuthStateChange((event, session) => {
  const uid = session?.user?.id;
  if (event === 'TOKEN_REFRESHED' && uid === lastUid) { S.session = session; return; }
  lastUid = uid;
  setTimeout(() => cssReady.then(() => onSession(session))); // supabase kilidinin dışında çalıştır
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (pendingReload && safeToReload()) { reloadQuiet(); return; }
  swReg?.update?.().catch(() => {});
  // Bildirim izni telefonun ayarlarından açılıp uygulamaya dönüldüyse: aboneliği kur, hatırlatma kutusunu kaldır
  if (S.pushAsk && pushState() === 'granted') enablePush({ silent: true }).then((ok) => { if (!ok) return; S.pushAsk = null; S.pushAskCleared = true; rpc('clear_push_request').catch(() => {}); if (S.view === 'main' && S.tab === 'home') render(); });
  if (S.session) { checkPendingSoon(); refreshAll(); pingOnline(); }
});
window.addEventListener('hashchange', () => route(location.hash));
// Sayfa yakınlaştırılamaz (iPhone iki parmak); fotoğraf ekranı ve haritalar kendi yakınlaştırmasını yapar
const ZOOM_OK = '.viewer-stage, .maplibregl-map, .map';
document.addEventListener('gesturestart', (e) => { if (!e.target.closest?.(ZOOM_OK)) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturechange', (e) => { if (!e.target.closest?.(ZOOM_OK)) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && !e.target.closest?.(ZOOM_OK)) e.preventDefault(); }, { passive: false });
// Ana sayfa aşağı çekilince esnemesin (iPhone): en üstteyken aşağı sürükleme engellenir
let pullY = null;
document.addEventListener('touchstart', (e) => { pullY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (pullY == null || S.view !== 'main' || S.tab !== 'home' || document.getElementById('sb') || document.getElementById('quiz')) return;
  const dy = e.touches[0].clientY - pullY;
  if (dy <= 0 || $app.scrollTop > 0) return;
  // içi kayan bir kutudaysa (sohbet listesi, harita) dokunma
  let el = e.target;
  while (el && el !== document.body) {
    if (el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollTop > 0) return;
    if (el.closest?.('.maplibregl-map, .map')) return;
    el = el.parentElement;
  }
  e.preventDefault();
}, { passive: false });

// Basılı tutunca iPhone menüsü çıkmasın (yazı kutuları hariç)
document.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'open' && e.data.url) {
    S.lastOpenMsg = Date.now();
    let ok = false;
    try { ok = goUrl(e.data.url); } catch (_) { /* */ }
    if (ok) caches.open('tayfa-yonlendirme').then((c) => c.delete('pending')).catch(() => {});
  }
  if (S.session) refreshAll();
});

try { navigator.serviceWorker?.startMessages?.(); } catch (_) { /* */ }

export {
  S, esc, svg, ICON, avatar, toast, errText, rpc, fmt, openSheet, closeSheet, sheetHead, field, val,
  isAdmin, me, nameOf, activeMembers, faceUrl, faceHidden, applyOrient, isOnline, setFace, titlesStale, render, header, bindHeader, svgInline, copyText, loadData, goBack, ek, gsuf, multiGroup, pushState, enablePush,
};

registerSW();
