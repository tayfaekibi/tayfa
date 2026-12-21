// Radyo: Türkiye'deki ücretsiz internet radyoları (liste Radio Browser'dan, herkese açık ücretsiz rehber).
// Uygulama açıkken sayfalar arasında geçince çalmaya devam eder. Kilit ekranında istasyon adı görünür.
import { sb, me, nameOf, esc, svg, toast, openSheet, closeSheet, sheetHead } from './app.js';

const R = { audio: null, station: null, playing: false, loading: false, list: null, subs: new Set() };
const LAST = 'tayfa-radyo';
const CACHE = 'tayfa-radyo-liste';
const MIRRORS = ['https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info', 'https://de2.api.radio-browser.info'];
// Önce bunlar (adı bu kelimelerle başlayanlar), sonra en çok dinlenenler
const PIN = ['trt fm', 'trt türkü', 'trt nağme', 'trt radyo 1', 'trt radyo 3', 'power fm', 'power türk', 'kral fm', 'kral pop', 'süper fm', 'joy fm', 'joy türk',
  'metro fm', 'best fm', 'radyo fenomen', 'fenomen', 'number1', 'number one', 'virgin radio', 'radyo viva', 'show radyo', 'slow türk', 'pal fm', 'pal nostalji',
  'radyo seymen', 'alem fm', 'radyo d', 'radyo 7', 'açık radyo', 'radyo eksen'];

// Rehberdeki adresi bozuk/süreli olabilen istasyonlar için resmi yayın adresleri; sırayla denenir, en son rehberdeki adres
const FIXED = [
  { key: 'kral fm', name: 'Kral FM', urls: ['https://dygedge2.radyotvonline.net/kralfm/playlist.m3u8', 'https://ssldyg.radyotvonline.com/smil/smil:kralfm.smil/playlist.m3u8'] },
  { key: 'kral pop', name: 'Kral Pop', urls: ['https://ssldyg.radyotvonline.com/smil/smil:kralpop.smil/playlist.m3u', 'https://dygedge2.radyotvonline.net/kralpop/playlist.m3u8'] },
];
const fixedOf = (name) => { const n = norm(name); return FIXED.find((f) => n === f.key || n === `${f.key} radyo` || n === `${f.key} radio`); };
const urlsFor = (st) => [...new Set([...(fixedOf(st.name)?.urls || []), st.url].filter(Boolean))];
const withFixed = (list) => {
  const out = [...list];
  FIXED.forEach((f) => { if (!out.some((x) => fixedOf(x.name) === f)) out.push({ id: `fix-${f.key}`, name: f.name, url: f.urls[0], tags: 'pop', votes: 0 }); });
  return out.sort((a, b) => pinIdx(a.name) - pinIdx(b.name) || b.votes - a.votes);
};

export const state = () => ({ station: R.station, playing: R.playing, loading: R.loading });
export function onChange(fn) { R.subs.add(fn); return () => R.subs.delete(fn); }
const emit = () => { R.subs.forEach((f) => { try { f(); } catch (_) { /* */ } }); paintAll(); shareTrack(); };

try { R.station = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (_) { R.station = null; }

const norm = (s) => String(s || '').toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
const pinIdx = (name) => { const n = norm(name); const i = PIN.findIndex((p) => n.startsWith(p)); return i < 0 ? 999 : i; };

async function fetchList() {
  for (const m of MIRRORS) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`${m}/json/stations/search?countrycode=TR&hidebroken=true&order=clickcount&reverse=true&limit=300`, { signal: ctl.signal });
      clearTimeout(t);
      if (!r.ok) continue;
      return await r.json();
    } catch (_) { /* sıradaki sunucu */ }
  }
  throw new Error('Radyo listesi alınamadı, internet bağlantını kontrol et');
}
export async function stations() {
  if (R.list) return R.list;
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (c && Date.now() - c.at < 24 * 3600e3 && c.list?.length) { R.list = withFixed(c.list); return R.list; }
  } catch (_) { /* */ }
  const raw = await fetchList();
  const seen = new Set();
  const list = [];
  for (const s of raw) {
    const url = s.url_resolved || s.url;
    if (!url || !url.startsWith('https://')) continue; // uygulama güvenli olmayan yayını çalamaz
    const name = String(s.name || '').trim(); if (!name) continue;
    const k = norm(name); if (seen.has(k)) continue; seen.add(k);
    list.push({ id: s.stationuuid, name: name.slice(0, 60), url, tags: String(s.tags || '').split(',').slice(0, 2).join(', '), votes: s.clickcount || 0 });
  }
  list.sort((a, b) => pinIdx(a.name) - pinIdx(b.name) || b.votes - a.votes);
  R.list = withFixed(list.slice(0, 160));
  try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), list: R.list })); } catch (_) { /* */ }
  return R.list;
}

function ensureAudio() {
  if (R.audio) return R.audio;
  const a = new Audio();
  a.preload = 'none';
  a.addEventListener('playing', () => { R.playing = true; R.loading = false; emit(); });
  a.addEventListener('pause', () => { R.playing = false; R.loading = false; emit(); });
  a.addEventListener('waiting', () => { R.loading = true; emit(); });
  a.addEventListener('error', () => {
    if (!R.station || !a.getAttribute('src')) return;
    if (R.alt?.length) { a.src = R.alt.shift(); a.play().catch(() => { /* error olayı sıradakine geçer */ }); return; } // sıradaki yayın adresi
    R.playing = false; R.loading = false; emit();
    toast(`${R.station.name} şu an çalmıyor, başka bir istasyon dene`, 3500);
  });
  R.audio = a;
  return a;
}
function mediaSession() {
  if (!('mediaSession' in navigator) || !R.station) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: R.station.name, artist: 'Tayfa Radyo', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    navigator.mediaSession.setActionHandler('play', () => resume());
    navigator.mediaSession.setActionHandler('pause', () => pause());
    navigator.mediaSession.setActionHandler('stop', () => stop());
  } catch (_) { /* */ }
}
export function play(st) {
  const a = ensureAudio();
  R.station = st;
  try { localStorage.setItem(LAST, JSON.stringify(st)); } catch (_) { /* */ }
  const urls = urlsFor(st);
  R.alt = urls.slice(1);
  a.src = urls[0];
  R.loading = true; emit();
  a.play().catch((e) => { if (e?.name === 'NotAllowedError' || !R.alt?.length) { R.loading = false; emit(); toast('Radyo açılamadı, tekrar dene'); } });
  mediaSession();
}
export function resume() { if (!R.station) return openPicker(); if (!R.audio || !R.audio.src) return play(R.station); R.loading = true; emit(); R.audio.play().catch(() => play(R.station)); }
export function pause() { R.audio?.pause(); }
export function toggle() { if (R.playing || R.loading) pause(); else resume(); }
export function stop() {
  if (R.audio) { R.audio.pause(); R.audio.removeAttribute('src'); R.audio.load(); }
  R.playing = false; R.loading = false; R.closed = true; emit();
}

// ------------------------------------------------------------------ istasyon seçimi
export async function openPicker() {
  openSheet(`${sheetHead('Radyo')}
    <input class="input" id="rd-q" type="search" placeholder="İstasyon ara: Power, Kral, TRT…" autocomplete="off">
    <div class="rd-list" id="rd-list"><p class="sub" style="text-align:center;padding:20px">İstasyonlar yükleniyor…</p></div>`, async () => {
    let list = [];
    try { list = await stations(); } catch (e) { const l = document.getElementById('rd-list'); if (l) l.innerHTML = `<p class="sub" style="text-align:center;padding:20px">${esc(e.message)}</p>`; return; }
    const draw = (q) => {
      const box = document.getElementById('rd-list'); if (!box) return;
      const n = norm(q);
      const items = (n ? list.filter((s) => norm(s.name).includes(n) || norm(s.tags).includes(n)) : list).slice(0, 80);
      box.innerHTML = items.length ? items.map((s) => {
        const on = R.station?.id === s.id && (R.playing || R.loading);
        return `<button class="rd-item ${on ? 'on' : ''}" data-rd="${esc(s.id)}"><span class="rd-ic">${on ? (R.loading ? '…' : '♪') : svg('radio', 'class="ui-ic"')}</span>
          <span class="grow"><b>${esc(s.name)}</b>${s.tags ? `<small>${esc(s.tags)}</small>` : ''}</span>${on ? '<span class="rd-now">Çalıyor</span>' : ''}</button>`;
      }).join('') : '<p class="sub" style="text-align:center;padding:20px">Bulunamadı</p>';
      box.querySelectorAll('[data-rd]').forEach((b) => b.onclick = () => {
        const s = list.find((x) => x.id === b.dataset.rd); if (!s) return;
        if (R.station?.id === s.id && (R.playing || R.loading)) { pause(); } else { R.closed = false; play(s); }
        draw(document.getElementById('rd-q')?.value || '');
      });
    };
    draw('');
    document.getElementById('rd-q').addEventListener('input', (e) => draw(e.target.value));
  });
}

// ------------------------------------------------------------------ küçük düğmeler
// Oyun ekranı: canlı sesin yanındaki küçük radyo düğmesi
export function pillHtml() {
  const s = R.station, on = R.playing || R.loading;
  return `<button class="rd-pill ${on ? 'on' : ''}" data-rd-pill aria-label="Radyo">${on ? `<i class="rd-eq"><b></b><b></b><b></b></i>` : svg('radio', 'class="ui-ic"')}<span>${on && s ? esc(s.name) : 'Radyo'}</span></button>`;
}
// Ana sayfa: çalarken mini çalar (durdur, kapat, kanal değiştir)
export function miniHtml() {
  const s = R.station;
  if (!s || R.closed || !(R.playing || R.loading || R.audio?.src)) return '';
  const on = R.playing || R.loading;
  return `<div class="rd-mini" data-rd-mini><span class="rd-mic">${on ? '<i class="rd-eq"><b></b><b></b><b></b></i>' : '📻'}</span>
    <span class="grow"><small>RADYO</small><b>${esc(s.name)}</b></span>
    <button class="rd-b" data-rd-act="toggle" aria-label="${on ? 'Durdur' : 'Çal'}">${svg(on ? 'pause' : 'play')}</button>
    <button class="rd-b" data-rd-act="pick" aria-label="Kanal değiştir">${svg('grid')}</button>
    <button class="rd-b" data-rd-act="close" aria-label="Kapat">${svg('x')}</button></div>`;
}
// Ekrandaki radyo parçalarını tazele ve bağla
export function paintAll() {
  document.querySelectorAll('[data-rd-pill]').forEach((el) => { el.outerHTML = pillHtml(); });
  document.querySelectorAll('[data-rd-slot]').forEach((el) => { el.innerHTML = miniHtml(); });
  document.querySelectorAll('[data-rd-ic]').forEach((el) => el.classList.toggle('on', R.playing || R.loading));
  bindAll();
}
export function bindAll() {
  document.querySelectorAll('[data-rd-pill]').forEach((b) => b.onclick = openPicker);
  document.querySelectorAll('[data-rd-ic]').forEach((b) => b.onclick = openPicker);
  document.querySelectorAll('[data-rd-act]').forEach((b) => b.onclick = () => {
    const a = b.dataset.rdAct;
    if (a === 'toggle') toggle(); else if (a === 'pick') openPicker(); else stop();
  });
}

// ------------------------------------------------------------------ masada kim hangi radyoyu dinliyor (sadece o masadakiler görür, kaydedilmez)
const SH = { ch: null, game: null, map: new Map(), sent: null };
export function shareJoin(gameId) {
  if (SH.game === gameId && SH.ch) return;
  shareLeave();
  SH.game = gameId; SH.sent = null;
  SH.ch = sb.channel('radyo-' + gameId, { config: { presence: { key: me() } } })
    .on('presence', { event: 'sync' }, () => {
      const st = SH.ch?.presenceState?.() || {};
      SH.map = new Map(Object.entries(st).map(([uid, metas]) => [uid, metas?.[metas.length - 1]?.st || null]));
      paintTags();
    })
    .subscribe((status) => { if (status === 'SUBSCRIBED') { SH.sent = null; shareTrack(); } });
}
export function shareLeave() {
  if (SH.ch) { try { SH.ch.untrack?.(); } catch (_) { /* */ } sb.removeChannel(SH.ch); }
  SH.ch = null; SH.game = null; SH.map = new Map(); SH.sent = null;
  document.querySelectorAll('.rd-tag').forEach((e) => e.remove());
}
function shareTrack() {
  if (!SH.ch) return;
  const on = (R.playing || R.loading) && R.station;
  const key = on ? R.station.id : '';
  if (SH.sent === key) return;
  SH.sent = key;
  SH.ch.track({ st: on ? { id: R.station.id, name: R.station.name, url: R.station.url } : null })?.catch?.(() => {});
}
// Koltuklara "📻 Power FM" etiketi; dokununca aynı kanal açılır
export function paintTags() {
  document.querySelectorAll('.rd-tag').forEach((e) => e.remove());
  for (const [uid, st] of SH.map) {
    if (!st || uid === me()) continue;
    const seat = document.querySelector(`[data-vu="${uid}"]`);
    if (!seat) continue;
    const b = document.createElement('button');
    b.className = 'rd-tag' + (R.station?.id === st.id && R.playing ? ' same' : '');
    b.innerHTML = `<span>📻</span><em>${esc(st.name)}</em>`;
    b.setAttribute('aria-label', `${nameOf(uid).split(' ')[0]} ${st.name} dinliyor, sen de dinle`);
    b.onclick = (e) => {
      e.stopPropagation();
      if (R.station?.id === st.id && (R.playing || R.loading)) { toast(`Zaten ${st.name} çalıyor`); return; }
      R.closed = false; play(st);
      toast(`${st.name} açılıyor 📻`);
    };
    // okey masasında adın altına (yanına değil): perlerin üstüne taşmasın
    (seat.matches('.ol-seat.left, .ol-seat.right') ? seat.querySelector('.ol-nm') || seat : seat).appendChild(b);
  }
  if (document.querySelector('.ol-board')) dispatchEvent(new Event('tayfa-refit'));
}
