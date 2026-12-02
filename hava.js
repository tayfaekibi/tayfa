// Samsun hava durumu: ana sayfanın üstünde canlı efekt (güneş, bulut, yağmur, kar, sis, gece), sıcaklık ve 10 günlük tahmin.
// Veri: Open-Meteo (ücretsiz, üyeliksiz). Yarım saatte bir tazelenir.
import { esc, openSheet, sheetHead } from './app.js';

const LAT = 41.2867, LNG = 36.33, CITY = 'Samsun', TZ = 'Europe/Istanbul';
const KEY = 'tayfa-hava-samsun';
const H = { data: null, at: 0, loading: null };

try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c?.data) { H.data = c.data; H.at = c.at; } } catch (_) { /* */ }

// Hava kodu → tür, yazı, simge
export function kindOf(code, day = true) {
  const c = +code;
  if (c === 0) return { k: day ? 'sun' : 'night', t: 'Açık', e: day ? '☀️' : '🌙' };
  if (c <= 2) return { k: day ? 'partly' : 'night-cloud', t: 'Parçalı bulutlu', e: day ? '🌤️' : '☁️' };
  if (c === 3) return { k: 'cloud', t: 'Bulutlu', e: '☁️' };
  if (c <= 48) return { k: 'fog', t: 'Sisli', e: '🌫️' };
  if (c <= 57) return { k: 'rain', t: 'Çisenti', e: '🌦️' };
  if (c <= 67) return { k: 'rain', t: 'Yağmurlu', e: '🌧️' };
  if (c <= 77) return { k: 'snow', t: 'Karlı', e: '❄️' };
  if (c <= 82) return { k: 'rain', t: 'Sağanak', e: '🌧️' };
  if (c <= 86) return { k: 'snow', t: 'Kar sağanağı', e: '🌨️' };
  return { k: 'storm', t: 'Fırtına', e: '⛈️' };
}

export function load(force) {
  if (!force && H.data && Date.now() - H.at < 30 * 60e3) return Promise.resolve(H.data);
  if (H.loading) return H.loading;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LNG}&timezone=${encodeURIComponent(TZ)}&forecast_days=10`
    + '&current=temperature_2m,weather_code,is_day,wind_speed_10m,apparent_temperature'
    + '&hourly=temperature_2m,weather_code,is_day,precipitation_probability&forecast_hours=24'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max';
  H.loading = fetch(url).then((r) => r.json()).then((d) => {
    if (!d?.current) throw new Error('hava yok');
    H.data = d; H.at = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify({ data: d, at: H.at })); } catch (_) { /* */ }
    return d;
  }).catch(() => H.data).finally(() => { H.loading = null; });
  return H.loading;
}
export const now = () => H.data?.current || null;

// Üstteki küçük kutu
export function chipHtml() {
  const c = now();
  if (!c) return `<button class="wx-chip" id="wx-chip" aria-label="Samsun hava durumu"><span>⛅</span><b>${CITY}</b></button>`;
  const k = kindOf(c.weather_code, !!c.is_day);
  return `<button class="wx-chip" id="wx-chip" aria-label="Samsun ${Math.round(c.temperature_2m)} derece, ${k.t}"><span>${k.e}</span><b>${Math.round(c.temperature_2m)}°</b><small>${CITY}</small></button>`;
}

// Arkadaki canlı efekt
export function fxHtml() {
  const c = now();
  if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const k = kindOf(c.weather_code, !!c.is_day).k;
  const n = (cnt, fn) => Array.from({ length: cnt }, (_, i) => fn(i)).join('');
  let h = '';
  if (k === 'sun' || k === 'partly') h += '<i class="wx-sun"></i>';
  if (k === 'night' || k === 'night-cloud') {
    h += '<i class="wx-moon"></i>' + n(18, (i) => `<i class="wx-star" style="left:${(i * 37) % 100}%;top:${(i * 23) % 70}%;animation-delay:${-(i % 5) * 0.7}s"></i>`);
  }
  if (k === 'partly' || k === 'cloud' || k === 'night-cloud' || k === 'rain' || k === 'storm' || k === 'snow') {
    const cnt = k === 'partly' || k === 'night-cloud' ? 2 : 4;
    h += n(cnt, (i) => `<i class="wx-cloud ${k === 'rain' || k === 'storm' ? 'dark' : ''}" style="top:${8 + (i * 19) % 46}%;animation-duration:${38 + i * 9}s;animation-delay:${-i * 13}s;transform:scale(${0.8 + (i % 3) * 0.25})"></i>`);
  }
  if (k === 'rain' || k === 'storm') h += n(34, (i) => `<i class="wx-drop" style="left:${(i * 29) % 100}%;animation-duration:${0.6 + (i % 5) * 0.08}s;animation-delay:${-(i * 0.13) % 1}s"></i>`);
  if (k === 'storm') h += '<i class="wx-flash"></i>';
  if (k === 'snow') h += n(26, (i) => `<i class="wx-flake" style="left:${(i * 47) % 100}%;width:${3 + (i % 3) * 1.5}px;height:${3 + (i % 3) * 1.5}px;animation-duration:${7 + (i * 13) % 7}s;animation-delay:${-((i * 29) % 14)}s;--dx:${(i % 2 ? 1 : -1) * (8 + (i % 4) * 6)}px"></i>`);
  if (k === 'fog') h += n(3, (i) => `<i class="wx-fog" style="top:${20 + i * 25}%;animation-delay:${-i * 6}s"></i>`);
  return `<div class="wx-fx k-${k}" aria-hidden="true">${h}</div>`;
}

// 10 günlük tahmin
export async function openForecast() {
  openSheet(`${sheetHead(`${CITY} hava durumu`)}<div id="wx-body"><p class="sub" style="text-align:center;padding:20px">Yükleniyor…</p></div>`, async () => {
    const d = await load();
    const box = document.getElementById('wx-body'); if (!box) return;
    if (!d) { box.innerHTML = '<p class="sub" style="text-align:center;padding:20px">Hava durumu alınamadı, internet bağlantını kontrol et.</p>'; return; }
    const c = d.current; const ck = kindOf(c.weather_code, !!c.is_day);
    const hrs = d.hourly.time.map((t, i) => ({ t, temp: d.hourly.temperature_2m[i], code: d.hourly.weather_code[i], day: d.hourly.is_day[i], p: d.hourly.precipitation_probability?.[i] }))
      .filter((_, i) => i % 2 === 0).slice(0, 12);
    const dn = (iso, i) => i === 0 ? 'Bugün' : i === 1 ? 'Yarın' : new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: TZ }).format(new Date(iso + 'T12:00:00+03:00'));
    const lo = Math.min(...d.daily.temperature_2m_min), hi = Math.max(...d.daily.temperature_2m_max);
    const bar = (a, b) => { const l = ((a - lo) / (hi - lo || 1)) * 100, r = ((b - lo) / (hi - lo || 1)) * 100; return `<i class="wx-bar"><b style="left:${l}%;width:${Math.max(4, r - l)}%"></b></i>`; };
    box.innerHTML = `
      <div class="wx-now k-${ck.k}"><span class="wx-big">${ck.e}</span><div><b>${Math.round(c.temperature_2m)}°</b><span>${ck.t} · hissedilen ${Math.round(c.apparent_temperature)}° · rüzgâr ${Math.round(c.wind_speed_10m)} km/s</span></div></div>
      <div class="wx-hours">${hrs.map((h) => `<div><small>${h.t.slice(11, 16)}</small><span>${kindOf(h.code, !!h.day).e}</span><b>${Math.round(h.temp)}°</b>${h.p ? `<em>%${h.p}</em>` : '<em>&nbsp;</em>'}</div>`).join('')}</div>
      <div class="wx-days">${d.daily.time.map((t, i) => {
        const k = kindOf(d.daily.weather_code[i], true);
        const p = d.daily.precipitation_probability_max?.[i];
        return `<div class="wx-day"><span class="wx-dn">${esc(dn(t, i))}</span><span class="wx-de" title="${esc(k.t)}">${k.e}</span>
          <span class="wx-p">${p ? `💧%${p}` : ''}</span><span class="wx-lo">${Math.round(d.daily.temperature_2m_min[i])}°</span>${bar(d.daily.temperature_2m_min[i], d.daily.temperature_2m_max[i])}<span class="wx-hi">${Math.round(d.daily.temperature_2m_max[i])}°</span></div>`;
      }).join('')}</div>
      <p class="small" style="text-align:center">Kaynak: Open-Meteo · yarım saatte bir güncellenir</p>`;
  });
}
