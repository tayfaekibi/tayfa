// Grubun şehrinin hava durumu: ana sayfanın üstünde canlı efekt (güneş, bulut, yağmur, kar, sis, gece), sıcaklık ve 10 günlük tahmin.
// Veri: Open-Meteo (ücretsiz, üyeliksiz). Yarım saatte bir tazelenir.
import { esc, openSheet, sheetHead } from './app.js';

const TZ = 'Europe/Istanbul';
// Şehir grubun ayarından gelir (setPlace); ayar gelene kadar ve eski gruplarda Samsun
let LAT = 41.2867, LNG = 36.33, CITY = 'Samsun';
let KEY = 'tayfa-hava-samsun';
const H = { data: null, at: 0, loading: null };
function readCache() {
  H.data = null; H.at = 0; H.loading = null;
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c?.data) { H.data = c.data; H.at = c.at; } } catch (_) { /* */ }
}
readCache();
export function setPlace(p) {
  const lat = Number(p?.lat), lng = Number(p?.lng);
  if (!p?.city || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  if (lat === LAT && lng === LNG && p.city === CITY) return;
  LAT = lat; LNG = lng; CITY = String(p.city);
  KEY = lat === 41.2867 && lng === 36.33 ? 'tayfa-hava-samsun' : `tayfa-hava-${lat.toFixed(3)},${lng.toFixed(3)}`;
  readCache();
}

// Hava kodu → tür, yazı, simge
export function kindOf(code, day = true) {
  const c = +code;
  if (c === 0) return { k: day ? 'sun' : 'night', t: 'Açık', e: day ? '☀️' : '🌙' };
  if (c <= 2) return { k: day ? 'partly' : 'night-cloud', t: 'Parçalı bulutlu', e: day ? '🌤️' : '☁️' };
  if (c === 3) return { k: 'cloud', t: 'Bulutlu', e: '☁️' };
  if (c <= 48) return { k: 'fog', t: 'Sisli', e: '🌫️' };
  if (c <= 57) return { k: 'rain', t: 'Çisenti', e: '🌦️' };
  if (c === 65 || c === 67) return { k: 'heavy', t: 'Şiddetli yağmur', e: '🌧️' };
  if (c <= 67) return { k: 'rain', t: 'Yağmurlu', e: '🌧️' };
  if (c <= 77) return { k: 'snow', t: 'Karlı', e: '❄️' };
  if (c <= 82) return { k: 'heavy', t: 'Sağanak', e: '🌧️' };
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
  if (!c) return `<button class="wx-chip" id="wx-chip" aria-label="${esc(CITY)} hava durumu"><span>⛅</span><b>${esc(CITY)}</b></button>`;
  const k = kindOf(c.weather_code, !!c.is_day);
  return `<button class="wx-chip" id="wx-chip" aria-label="${esc(CITY)} ${Math.round(c.temperature_2m)} derece, ${k.t}"><span>${k.e}</span><b>${Math.round(c.temperature_2m)}°</b><small>${esc(CITY)}</small></button>`;
}

// Ana sayfa üstü: büyük ince sıcaklık (dokununca 10 günlük tahmin) ve durum satırı
export function heroHtml() {
  const c = now();
  return `<button class="hx-t" id="wx-chip" aria-label="${c ? `${esc(CITY)} ${Math.round(c.temperature_2m)} derece, 10 günlük tahmin` : `${esc(CITY)} hava durumu`}">${c ? `${Math.round(c.temperature_2m)}<sup>°</sup>` : '<sup>—</sup>'}</button>`;
}
export function condHtml() {
  const c = now();
  const k = c ? kindOf(c.weather_code, !!c.is_day) : null;
  // Ana sayfa bilgi satırı: simge + derece + il (durumun adı simgeden anlaşılır; ayrıntı dokununca açılır)
  const city = esc(CITY.toLocaleUpperCase('tr-TR'));
  return `<button class="hx-c h3-wx" id="wx-cond" aria-label="${c && k ? `${esc(CITY)} ${Math.round(c.temperature_2m)} derece, ${esc(k.t)}. 10 günlük tahmin` : `${esc(CITY)} hava durumu`}">${k ? `<span class="hx-e">${k.e}</span><b>${Math.round(c.temperature_2m)}°</b><span class="h3-city">${city}</span>` : `<span class="hx-e">⛅</span><span class="h3-city">${city}</span>`}</button>`;
}

// Arkadaki canlı efekt: tek bir canvas, katmanlı ve yumuşak (bulut, yağmur, kar, güneş, gece, fırtına, sis)
// Ekranın en üstündeki gökyüzü rengi (telefonun üst çubuğu bununla boyanır)
const TOPC = { sun: '#3D79B0', partly: '#3D79B0', cloud: '#5A6F86', rain: '#4A5D72', storm: '#2F3C4C', heavy: '#2F3C4C', snow: '#7D8FA3', fog: '#66788B', night: '#0D1A2E', 'night-cloud': '#1D2A3C' };
export function topColor() {
  const c = now(); if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const k = kindOf(c.weather_code, !!c.is_day).k, col = TOPC[k]; if (!col) return null;
  if (c.is_day || /^night/.test(k)) return col;
  const n = parseInt(col.slice(1), 16), h = (v) => Math.round(v * 0.5).toString(16).padStart(2, '0');
  return '#' + h(n >> 16) + h((n >> 8) & 255) + h(n & 255);
}
export function fxHtml() {
  const c = now();
  if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const k = kindOf(c.weather_code, !!c.is_day).k;
  const dim = !c.is_day && !/^night/.test(k);
  return `<div class="wx-fx k-${k}${dim ? ' dim' : ''}" aria-hidden="true"><canvas class="wx-cv" data-k="${k}"></canvas></div>`;
}

const FX = { cv: null, x: null, k: '', W: 0, H: 0, D: 1, L: [], P: [], S: [], B: [], flash: 0, nextF: 0, bolt: null, t0: 0, raf: 0 };
const R = Math.random;
// Yağmurun çarpacağı yüzeyler (canvas'a göre): üst düğmeler, hava/soru kutuları, alttaki kartların üst kenarı
FX.O = []; FX.oAt = 0;
function surfaces() {
  const cv = FX.cv, root = cv?.closest('.home-sky') || cv?.parentElement?.parentElement; if (!root) return [];
  const c = cv.getBoundingClientRect(); const out = [];
  const add = (el) => {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < c.top || r.top > c.bottom) return;
    const rad = Math.min(r.height / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
    out.push({ x1: r.left - c.left + rad * 0.4, x2: r.right - c.left - rad * 0.4, y: r.top - c.top });
  };
  // Kelime kutusu: hava efekti bu kutunun üst kenarında biter (yan boşluklar dahil), altına inmez
  const wc = root.querySelector('#word-card');
  if (wc) {
    const r = wc.getBoundingClientRect();
    FX.cut = Math.max(0, Math.min(FX.H, r.top - c.top));
    FX.card = { x1: r.left - c.left + 9, x2: r.right - c.left - 9 };
  } else { FX.cut = FX.H; FX.card = null; }
  // Güneş/ay: logonun sağı, sağdaki düğme sırasının solu, selam yazısının üstü. Hiçbir yazının/düğmenin üstüne binmez.
  { const sail = root.querySelector('.top-bar .hx-logo'), col = root.querySelector('.top-col'), hi = root.querySelector('.h3-row');
    if (sail && col && hi) {
      const s = sail.getBoundingClientRect(), k = col.getBoundingClientRect(), h = hi.getBoundingClientRect();
      const gn = root.querySelector('.hx-gname'), lr = gn ? Math.max(s.right, gn.getBoundingClientRect().right) : s.right; // grup adı varsa güneş/ay onun da sağında kalır
      const top = Math.max(4, s.top - c.top - 4), bot = h.top - c.top - 8, right = k.left - c.left - 16, left = lr - c.left + 16;
      const r = Math.max(10, Math.min(17, (bot - top) / 2 - 5, (right - left) / 2 - 5));
      FX.body = { x: Math.max(left + r + 4, right - r - 14), y: (top + bot) / 2, r };
    } else FX.body = null; }
  root.querySelectorAll('.top-bar .icon-btn, .top-bar .me-btn, .hx-line .q-chip, .hx-line .quiz-chip').forEach(add);
  return out.filter((o) => o.y < FX.cut - 4);
}
function surfaceHit(px, y0, y1) {
  for (const o of FX.O) if (px >= o.x1 && px <= o.x2 && y0 < o.y && y1 >= o.y) return o;
  return null;
}
// Damla bir yüzeye değdiği noktada sıçrar: ince damlacıklar farklı açılara fırlar, yay çizip söner;
// değdiği yerde kısa bir iz yayılır. Büyüklük damlanın hızına ve kalınlığına göre değişir.
function drip(px, y, z, big, pw = 1) {
  const k = (0.4 + z * 0.75) * (big ? 1.5 : 1) * pw;
  const n = Math.max(1, Math.round(1 + R() * 2 + k * 1.3));
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (R() - 0.5) * 2.1, sp = (0.7 + R() * 1.3) * k;
    FX.B.push({ t: 'drop', x: px, y: y - 0.6, vx: Math.cos(a) * sp - FX.wind * 0.9, vy: Math.sin(a) * sp, g: 0.16, life: 0, max: 15 + R() * 18, r: (0.55 + R() * 0.5) * (0.6 + z * 0.6) * (big ? 1.35 : 1), floor: y });
  }
  FX.B.push({ t: 'rip', x: px, y: y - 0.4, vx: 0, vy: 0, g: 0, life: 0, max: 15 + R() * 9, s: (3 + R() * 5) * k });
  if (FX.B.length > 320) FX.B.splice(0, FX.B.length - 320);
}
// Bulut örtüsü: yumuşak gürültü dokusu (tek tek yumak değil, gökyüzünü eşit kaplayan örtü).
// Doku yatayda kendi içinde döner; iki kopya yan yana çizilir, kenarda kesik görünmez.
function noiseTex(tw, th, cell, oct, seed) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const grids = [];
  for (let o = 0; o < oct; o++) {
    const gx = Math.round((tw / cell) * Math.pow(2, o)), gy = Math.ceil((th / cell) * Math.pow(2, o)) + 2;
    const g = new Float32Array(gx * gy); for (let i = 0; i < g.length; i++) g[i] = rnd(); grids.push({ g, gx, gy });
  }
  const out = new Float32Array(tw * th); const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < th; y++) for (let xx = 0; xx < tw; xx++) {
    let v = 0, a = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) {
      const { g, gx, gy } = grids[o]; const fx = (xx / tw) * gx, fy = (y / th) * (gy - 2);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0), xa = x0 % gx, x1 = (x0 + 1) % gx;
      const v00 = g[y0 * gx + xa], v10 = g[y0 * gx + x1], v01 = g[(y0 + 1) * gx + xa], v11 = g[(y0 + 1) * gx + x1];
      v += a * ((v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty); tot += a; a *= 0.5;
    }
    out[y * tw + xx] = v / tot;
  }
  return out;
}
// cov: kaplama, soft: kenar yumuşaklığı, c1/c2: açık/koyu ton, fs: aşağıda solmaya başladığı yer (1 = solmaz), fe: en altta kalan oran
function cloudSheet(cell, cov, soft, c1, c2, alpha, fs, fe, seed) {
  const tw = 220, th = Math.max(300, Math.round(tw * FX.H / FX.W)), n = noiseTex(tw, th, cell, 5, seed);
  const c = document.createElement('canvas'); c.width = tw; c.height = th;
  const g = c.getContext('2d'), im = g.createImageData(tw, th), d = im.data;
  for (let y = 0; y < th; y++) {
    const f = y / (th - 1); let q = f <= fs ? 0 : (f - fs) / (1 - fs); q = q * q * (3 - 2 * q);
    const fa = 1 - (1 - fe) * q;
    for (let xx = 0; xx < tw; xx++) {
      const v = n[y * tw + xx]; let t = (v - (1 - cov)) / soft; t = t < 0 ? 0 : t > 1 ? 1 : t; t = t * t * (3 - 2 * t);
      const k = Math.min(1, Math.max(0, (v - 0.35) * 1.6)), i = (y * tw + xx) * 4;
      d[i] = c2[0] + (c1[0] - c2[0]) * k; d[i + 1] = c2[1] + (c1[1] - c2[1]) * k; d[i + 2] = c2[2] + (c1[2] - c2[2]) * k; d[i + 3] = 255 * t * alpha * fa;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}
function sheet(v, ...a) { FX.L.push({ nz: 1, img: cloudSheet(...a), x: 0, v }); }
const area = () => (FX.W * FX.H) / (330 * 690);
// Damlalar rüzgârla sola kayar: sağ alt köşe de dolsun diye kayma payı kadar sağdan başlarlar
const HEAVY = (k) => k === 'storm' || k === 'heavy';
const RAINY = (k) => k === 'rain' || HEAVY(k);
const windBase = () => (HEAVY(FX.k) ? 0.34 : 0.16);
const spanX = () => FX.W + FX.H * (windBase() * 1.35 + 0.2) + 20; // en sert esintide de sağ kenar dolsun
// Yağış hiç aynı şekilde tekrar etmesin: yoğunluk dalgalanır, rüzgâr yavaşça değişir, ara sıra esinti gelir
FX.T = R() * 100; FX.ph = [R() * 6, R() * 6, R() * 6, R() * 6, R() * 6]; FX.gust = 0; FX.gustIn = 6 + R() * 10; FX.lv = 1; FX.wind = 0.16; FX.cut = 1e9; FX.card = null; FX.acc = null;
function drift(dtf) {
  const s = dtf / 60; FX.T += s; const T = FX.T, p = FX.ph;
  FX.gustIn -= s; if (FX.gustIn <= 0) { FX.gust = 0.9 + R() * 0.9; FX.gustIn = 7 + R() * 14; }
  FX.gust = Math.max(0, FX.gust - s * 0.45);
  const g = Math.min(1, FX.gust);
  FX.lv = Math.max(0.14, 0.64 + 0.24 * Math.sin(T / 5.3 + p[0]) + 0.2 * Math.sin(T / 11.7 + p[1]) + 0.12 * Math.sin(T / 2.1 + p[2])) * (1 + 0.45 * g);
  FX.wind = windBase() * (0.8 + 0.35 * Math.sin(T / 7.9 + p[3]) + 0.18 * Math.sin(T / 3.3 + p[4])) + 0.16 * g;
}
// Yeniden düşecek damla: yoğunluk azken daha geç gelir; ara sıra iri bir damla
function respawn(p) {
  p.x = R() * spanX(); p.big = R() < 0.012;
  p.y = -20 - R() * 60 - (R() > Math.min(1, FX.lv) ? R() * FX.H * (1.2 / FX.lv) : 0);
}
function fxInit() {
  const { k, W, H } = FX; FX.L = []; FX.P = []; FX.S = []; FX.bolt = null; FX.flash = 0;
  if (k === 'cloud') { sheet(0.12, 44, 0.78, 0.5, [214, 224, 236], [120, 136, 156], 0.95, 0, 0.55, 7); sheet(0.22, 30, 0.5, 0.35, [236, 242, 248], [150, 166, 186], 0.6, 0, 0.4, 19); }
  if (k === 'partly') { sheet(0.1, 52, 0.42, 0.45, [244, 248, 252], [178, 196, 216], 0.85, 0, 0.6, 23); }
  if (k === 'night-cloud') { sheet(0.1, 44, 0.66, 0.5, [120, 136, 160], [40, 52, 72], 0.7, 0, 0.5, 29); }
  if (k === 'rain') { sheet(0.14, 40, 0.85, 0.5, [170, 184, 200], [86, 100, 120], 0.95, 0.25, 0, 3); sheet(0.25, 28, 0.55, 0.4, [150, 164, 182], [70, 84, 104], 0.55, 0.2, 0, 11); }
  if (HEAVY(k)) { sheet(0.22, 40, 0.92, 0.45, [120, 134, 152], [44, 56, 72], 1, 0.3, 0, 5); sheet(0.4, 26, 0.6, 0.35, [100, 114, 134], [36, 46, 62], 0.7, 0.25, 0, 13); }
  if (k === 'snow') { sheet(0.08, 40, 0.85, 0.55, [226, 232, 240], [150, 164, 182], 0.9, 0.25, 0, 9); }
  if (k === 'sun') { sheet(0.1, 60, 0.28, 0.5, [255, 255, 255], [210, 226, 242], 0.35, 0.1, 0, 21); }
  if (k === 'fog') { const n = Math.max(5, Math.round(H / 110)); for (let i = 0; i < n; i++) FX.L.push({ fog: 1, y: 30 + (i + 0.5) * (H - 40) / n, x: R() * W, a: 0.06 + R() * 0.06, v: 0.06 + R() * 0.08, h: 70 + R() * 50 }); }
  if (RAINY(k)) {
    const st = HEAVY(k), n = Math.round((st ? 320 : 190) * area());
    for (let i = 0; i < n; i++) { const z = Math.pow(R(), 1.5); FX.P.push({ x: R() * spanX(), y: R() * H, z, l: (st ? 14 : 9) + z * (st ? 22 : 15), v: (st ? 9 : 6) + z * 7 }); }
  }
  if (k === 'snow') for (let i = 0, n = Math.round(150 * area()); i < n; i++) { const z = Math.pow(R(), 1.4); FX.P.push({ x: R() * (W + 30) - 15, y: R() * H, z, r: 0.8 + z * 2.6, v: 0.2 + z * 0.55, p: R() * 6.28, w: 4 + R() * 10, f: 0.6 + R() * 0.8 }); }
  if (k === 'night' || k === 'night-cloud') {
    for (let i = 0, n = Math.round((k === 'night' ? 140 : 70) * area()); i < n; i++) FX.S.push({ x: R() * W, y: R() * H * 0.96, r: R() < 0.9 ? 0.35 + R() * 0.6 : 1 + R() * 0.6, p: R() * 6.28, s: 0.3 + R() * 1.4, b: 0.3 + R() * 0.6 });
  }
  if (k === 'sun' || k === 'partly') for (let i = 0, n = Math.round(26 * area()); i < n; i++) FX.S.push({ x: R() * W, y: R() * H, r: 1 + R() * 2.5, v: 0.05 + R() * 0.12, p: R() * 6.28 });
  FX.nextF = performance.now() + 2500;
}
function mkBolt() {
  const { W, H } = FX; const pts = [[W * (0.25 + R() * 0.5), 0]];
  while (pts[pts.length - 1][1] < H * 0.55) { const [a, b] = pts[pts.length - 1]; pts.push([a + (R() - 0.5) * 26, b + 8 + R() * 16]); }
  return pts;
}
function fxFrame(t) {
  FX.raf = 0;
  const cv = FX.cv;
  if (!cv || !cv.isConnected) { FX.cv = null; return; }
  // Arka plandayken ya da soru penceresi açıkken çizim durur (pencere akıcı açılsın)
  if (document.hidden || document.body.classList.contains('quiz-open') || document.body.classList.contains('qg-on')) { FX.raf = requestAnimationFrame(fxFrame); FX.t0 = t; return; }
  const dt = Math.min(40, t - (FX.t0 || t)) / 16.7; FX.t0 = t;
  const { x, W, H, k } = FX;
  if (!FX.body) { FX.O = surfaces(); FX.oAt = t; }
  const BD = FX.body || { x: W * 0.62, y: 44, r: 15 }, SX = BD.x, SY = BD.y, BR = BD.r;
  x.clearRect(0, 0, W, H);
  if (k === 'sun' || k === 'partly') {
    // Güneş: yumuşak hale + ağır ağır dönen ince ışınlar + sıcak renkli parlak disk
    const kk = 1 + 0.06 * Math.sin(t / 2400);
    const g = x.createRadialGradient(SX, SY, 0, SX, SY, 170 * kk);
    g.addColorStop(0, 'rgba(255,238,196,.5)'); g.addColorStop(0.16, 'rgba(255,220,160,.2)'); g.addColorStop(0.5, 'rgba(255,208,140,.06)'); g.addColorStop(1, 'rgba(255,200,130,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalCompositeOperation = 'lighter'; x.translate(SX, SY); x.rotate(t / 42000);
    for (let i = 0; i < 12; i++) {
      x.rotate(Math.PI / 6);
      const L = BR * (i % 2 ? 2.8 : 3.9) * kk, rg = x.createLinearGradient(BR, 0, L, 0); rg.addColorStop(0, 'rgba(255,232,180,.22)'); rg.addColorStop(1, 'rgba(255,232,180,0)');
      x.fillStyle = rg; x.beginPath(); x.moveTo(BR * 0.9, -2.2); x.lineTo(L, -BR * 0.42); x.lineTo(L, BR * 0.42); x.lineTo(BR * 0.9, 2.2); x.fill();
    }
    x.restore();
    const h2 = x.createRadialGradient(SX, SY, BR * 0.9, SX, SY, BR * 2.3 * kk); h2.addColorStop(0, 'rgba(255,226,150,.5)'); h2.addColorStop(1, 'rgba(255,226,150,0)');
    x.fillStyle = h2; x.beginPath(); x.arc(SX, SY, BR * 2.3 * kk, 0, 7); x.fill();
    const d = x.createRadialGradient(SX - BR * 0.3, SY - BR * 0.3, BR * 0.1, SX, SY, BR);
    d.addColorStop(0, '#FFFDF2'); d.addColorStop(0.55, '#FFE9A6'); d.addColorStop(1, '#FFC95C');
    x.fillStyle = d; x.beginPath(); x.arc(SX, SY, BR, 0, 7); x.fill();
    FX.S.forEach((s) => {
      s.y -= s.v * dt; s.p += 0.01 * dt; if (s.y < -5) { s.y = H + 5; s.x = R() * W; }
      x.fillStyle = `rgba(255,235,200,${0.18 + 0.15 * Math.sin(s.p)})`; x.beginPath(); x.arc(s.x + Math.sin(s.p) * 6, s.y, s.r, 0, 7); x.fill();
    });
  }
  if (k === 'night' || k === 'night-cloud') {
    // Dolunay: geniş soluk hale, ince parlak halka, hafif gölgeli disk ve silik "denizler"
    const kk = 1 + 0.04 * Math.sin(t / 3200);
    const g = x.createRadialGradient(SX, SY, 0, SX, SY, 150 * kk); g.addColorStop(0, 'rgba(196,214,255,.3)'); g.addColorStop(0.2, 'rgba(190,210,255,.12)'); g.addColorStop(1, 'rgba(190,210,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const h2 = x.createRadialGradient(SX, SY, BR * 0.9, SX, SY, BR * 1.9 * kk); h2.addColorStop(0, 'rgba(226,236,255,.42)'); h2.addColorStop(1, 'rgba(226,236,255,0)');
    x.fillStyle = h2; x.beginPath(); x.arc(SX, SY, BR * 1.9 * kk, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(SX, SY, BR, 0, 7); x.clip();
    const d = x.createRadialGradient(SX - BR * 0.35, SY - BR * 0.35, BR * 0.1, SX, SY, BR * 1.05);
    d.addColorStop(0, '#FFFFFF'); d.addColorStop(0.6, '#EEF2FA'); d.addColorStop(1, '#C9D3E6');
    x.fillStyle = d; x.fillRect(SX - BR, SY - BR, BR * 2, BR * 2);
    x.fillStyle = 'rgba(150,164,192,.3)';
    for (const [mx, my, mr] of [[-0.3, -0.25, 0.3], [0.15, -0.42, 0.2], [0.34, 0.05, 0.25], [-0.12, 0.34, 0.22], [-0.5, 0.2, 0.13], [0.4, 0.48, 0.1]]) { x.beginPath(); x.arc(SX + mx * BR, SY + my * BR, mr * BR, 0, 7); x.fill(); }
    x.restore();
    // Kayan yıldız: yalnız açık gecede, yaklaşık 10 saniyede bir. İnce uzun iz bırakıp süzülür, belirip söner.
    if (k === 'night') {
      if (!FX.nextShoot) FX.nextShoot = t + 3500 + R() * 3000;
      if (!FX.shoot && t >= FX.nextShoot) {
        const lim = Math.max(60, Math.min(FX.cut || H, H) - 30), dir = R() < 0.5 ? 1 : -1, ang = (0.2 + R() * 0.3) * (R() < 0.8 ? 1 : 0.5);
        FX.shoot = { x: dir > 0 ? W * (0.05 + R() * 0.4) : W * (0.55 + R() * 0.4), y: 14 + R() * lim * 0.35, vx: Math.cos(ang) * dir, vy: Math.sin(ang), t0: t, dur: 900 + R() * 500, len: 150 + R() * 110, lim };
        FX.nextShoot = t + 8000 + R() * 5000;
      }
      const sh = FX.shoot;
      if (sh) {
        const p = (t - sh.t0) / sh.dur;
        if (p >= 1) FX.shoot = null;
        else {
          const e = 1 - (1 - p) * (1 - p), hx = sh.x + sh.vx * sh.len * 1.5 * e, hy = sh.y + sh.vy * sh.len * 1.5 * e;
          const a = Math.sin(Math.PI * Math.min(1, p * 1.1)) * (hy > sh.lim ? 0 : 1), tl = sh.len * (0.35 + 0.65 * Math.sin(Math.PI * p));
          const tx = hx - sh.vx * tl, ty = hy - sh.vy * tl;
          const lg = x.createLinearGradient(hx, hy, tx, ty); lg.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); lg.addColorStop(0.25, `rgba(205,222,255,${0.45 * a})`); lg.addColorStop(1, 'rgba(190,210,255,0)');
          x.save(); x.lineCap = 'round'; x.strokeStyle = lg; x.lineWidth = 1.8; x.beginPath(); x.moveTo(hx, hy); x.lineTo(tx, ty); x.stroke();
          const hg = x.createRadialGradient(hx, hy, 0, hx, hy, 7); hg.addColorStop(0, `rgba(255,255,255,${a})`); hg.addColorStop(1, 'rgba(200,220,255,0)');
          x.fillStyle = hg; x.beginPath(); x.arc(hx, hy, 7, 0, 7); x.fill(); x.restore();
        }
      }
    }
    FX.S.forEach((s) => {
      const a = s.b * (0.55 + 0.45 * Math.sin(s.p + (t / 1000) * s.s));
      x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 7); x.fill();
      if (s.r > 1) { x.fillStyle = `rgba(200,220,255,${a * 0.25})`; x.beginPath(); x.arc(s.x, s.y, s.r * 3, 0, 7); x.fill(); }
    });
  }
  FX.L.forEach((c) => {
    if (c.fog) {
      x.save();
      const g = x.createLinearGradient(0, c.y - c.h / 2, 0, c.y + c.h / 2);
      g.addColorStop(0, 'rgba(215,225,236,0)'); g.addColorStop(0.5, `rgba(215,225,236,${c.a})`); g.addColorStop(1, 'rgba(215,225,236,0)');
      x.fillStyle = g; c.x = (c.x + c.v * dt) % (W * 2); x.translate(c.x - W, 0); x.fillRect(-W, c.y - c.h / 2, W * 3, c.h); x.restore();
      return;
    }
    c.x = (c.x + c.v * dt) % W; x.drawImage(c.img, c.x, 0, W, H); x.drawImage(c.img, c.x - W, 0, W, H);
  });
  // Açık havada güneşin diski ince pus katmanının da önünde kalsın (parlak ve net görünsün)
  if (k === 'sun') {
    const d = x.createRadialGradient(SX - BR * 0.3, SY - BR * 0.3, BR * 0.1, SX, SY, BR);
    d.addColorStop(0, '#FFFDF2'); d.addColorStop(0.55, '#FFE9A6'); d.addColorStop(1, '#FFC95C');
    x.fillStyle = d; x.beginPath(); x.arc(SX, SY, BR, 0, 7); x.fill();
  }
  // Kelime kutusunun üst kenarı: gökyüzü görüntüsü (bulut, sis, güneş, yıldız) oraya doğru yumuşakça söner, altında hiçbir şey kalmaz
  if (t - FX.oAt > 250) { FX.O = surfaces(); FX.oAt = t; }
  const cut = Math.round(Math.min(H, FX.cut) * FX.D) / FX.D, card = FX.card; // tam piksele oturur (yarım pikselde ince çizgi kalmasın)
  if (cut < H) {
    const fh = Math.min(RAINY(k) || k === 'snow' ? 70 : 110, cut);
    x.save(); x.globalCompositeOperation = 'destination-out';
    const mg = x.createLinearGradient(0, cut - fh, 0, cut); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = mg; x.fillRect(0, cut - fh, W, fh); x.fillStyle = '#000'; x.fillRect(0, cut - 1, W, H - cut + 1);
    x.restore();
  }
  drift(dt);
  if (RAINY(k) && cut > 0) {
    const wind = FX.wind; x.lineCap = 'round';
    x.save(); x.beginPath(); x.rect(0, 0, W, cut); x.clip();
    FX.P.forEach((p) => {
      const big = p.big ? 1.5 : 1, len = p.l * (p.big ? 1.3 : 1), sp = p.v * dt * 0.6 * (p.big ? 1.12 : 1);
      const tipX = p.x - len * wind, ny = p.y + sp;
      if (p.z > 0.2) {
        const hit = surfaceHit(tipX, p.y + len, ny + len);
        if (hit) { drip(tipX, hit.y, p.z, HEAVY(k), big); respawn(p); return; }
      }
      // kesim çizgisine değen damla orada biter: kutunun üstündeyse sıçrar, yan boşluklarda sıçramadan kaybolur
      if (ny + len >= cut) {
        const hx = tipX - (cut - (p.y + len)) * wind;
        if (p.y + len < cut) { x.strokeStyle = `rgba(200,222,245,${(HEAVY(k) ? 0.1 : 0.07) + p.z * 0.32})`; x.lineWidth = (0.5 + p.z * (HEAVY(k) ? 1.2 : 0.9)) * big; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(tipX, p.y + len); x.stroke(); }
        if (card && hx > card.x1 && hx < card.x2) drip(hx, cut, p.z, HEAVY(k), big * (0.8 + p.v / 16));
        respawn(p); return;
      }
      const a = (HEAVY(k) ? 0.1 : 0.07) + p.z * 0.32;
      const g = x.createLinearGradient(p.x, p.y, tipX, p.y + len);
      g.addColorStop(0, 'rgba(200,222,245,0)'); g.addColorStop(1, `rgba(200,222,245,${a})`);
      x.strokeStyle = g; x.lineWidth = (0.5 + p.z * (HEAVY(k) ? 1.2 : 0.9)) * big; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(tipX, p.y + len); x.stroke();
      p.y = ny; p.x -= sp * wind;
    });
    x.restore();
  }
  if (k === 'snow' && cut > 0) {
    // Kar: kutunun üst kenarına konan taneler ince bir tabaka olarak birikir ve yavaşça erir
    const AW = 5;
    if (card && (!FX.acc || FX.acc.n !== Math.ceil((card.x2 - card.x1) / AW))) FX.acc = { n: Math.ceil((card.x2 - card.x1) / AW), h: new Float32Array(Math.ceil((card.x2 - card.x1) / AW)) };
    const sway = (FX.wind - 0.16) * 2.2;
    x.save(); x.beginPath(); x.rect(0, 0, W, cut); x.clip();
    FX.P.forEach((p) => {
      p.p += 0.01 * p.f * dt; const px = p.x + Math.sin(p.p) * p.w;
      if (p.z < 0.35) { x.fillStyle = `rgba(255,255,255,${0.18 + p.z * 0.4})`; x.beginPath(); x.arc(px, p.y, p.r * 1.6, 0, 7); x.fill(); }
      else {
        const g = x.createRadialGradient(px, p.y, 0, px, p.y, p.r);
        g.addColorStop(0, `rgba(255,255,255,${0.55 + p.z * 0.4})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, p.y, p.r, 0, 7); x.fill();
      }
      p.y += p.v * dt * (0.75 + 0.5 * Math.min(1.3, FX.lv)); p.x -= sway * p.v * dt;
      if (p.y >= cut - 1) {
        if (card && FX.acc && p.z >= 0.35 && px > card.x1 && px < card.x2) {
          const i = Math.min(FX.acc.n - 1, Math.max(0, Math.floor((px - card.x1) / AW)));
          FX.acc.h[i] = Math.min(4.2, FX.acc.h[i] + 0.22 * p.r); if (i > 0) FX.acc.h[i - 1] = Math.min(4.2, FX.acc.h[i - 1] + 0.08 * p.r); if (i < FX.acc.n - 1) FX.acc.h[i + 1] = Math.min(4.2, FX.acc.h[i + 1] + 0.08 * p.r);
        }
        p.y = -6 - R() * 30 - (R() > Math.min(1, FX.lv) ? R() * H * 0.6 : 0); p.x = R() * (W + 60) - 15;
      }
    });
    if (card && FX.acc) {
      const a = FX.acc; x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.moveTo(card.x1, cut);
      for (let i = 0; i < a.n; i++) { a.h[i] = Math.max(0, a.h[i] - 0.0016 * dt); x.lineTo(card.x1 + (i + 0.5) * AW, cut - a.h[i]); }
      x.lineTo(card.x2, cut); x.closePath(); x.fill();
    }
    x.restore();
  }
  if (k === 'storm') {
    x.save(); x.beginPath(); x.rect(0, 0, W, cut); x.clip();
    if (t > FX.nextF) { FX.flash = 1; FX.bolt = R() < 0.6 ? mkBolt() : null; FX.nextF = t + 5000 + R() * 6000; }
    if (FX.flash > 0) {
      const f = FX.flash > 0.7 ? FX.flash : FX.flash * 0.6;
      x.fillStyle = `rgba(215,228,255,${f * 0.2})`; x.fillRect(0, 0, W, H);
      if (FX.bolt && FX.flash > 0.55) {
        x.strokeStyle = `rgba(235,242,255,${(FX.flash - 0.5) * 1.4})`; x.lineWidth = 1.4; x.shadowColor = 'rgba(200,220,255,.9)'; x.shadowBlur = 12;
        x.beginPath(); FX.bolt.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.shadowBlur = 0;
      }
      FX.flash -= 0.045 * dt;
    }
    x.restore();
  }
  if (cut < H) { x.save(); x.beginPath(); x.rect(0, 0, W, cut); x.clip(); drawBursts(dt); x.restore(); } else drawBursts(dt);
  FX.raf = requestAnimationFrame(fxFrame);
}

// ------------------------------------------------------------------ dokununca sıçrama (havaya göre)
function burst(x, y, small) {
  const k = FX.k, B = FX.B, n = small ? 0.5 : 1;
  const add = (o) => B.push(Object.assign({ x, y, vx: 0, vy: 0, g: 0, life: 0, max: 40, r: 2 }, o));
  if (RAINY(k)) {
    drip(x, y, 0.9, HEAVY(k)); if (!small) drip(x, y, 0.7, HEAVY(k));
  } else if (k === 'snow') {
    for (let i = 0; i < Math.round(12 * n); i++) add({ t: 'flake', vx: (R() - 0.5) * 2.4, vy: -0.6 - R() * 2, g: 0.025, max: 70 + R() * 40, r: 1 + R() * 2.2, p: R() * 6.28 });
  } else if (k === 'sun' || k === 'partly') {
    for (let i = 0; i < Math.round(10 * n); i++) { const a = R() * 6.28, sp = 0.8 + R() * 2.2; add({ t: 'spark', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: -0.01, max: 34 + R() * 20, r: 2 + R() * 2.5 }); }
    add({ t: 'glow', max: 30, r: 0, s: 34 });
  } else if (k === 'night' || k === 'night-cloud') {
    for (let i = 0; i < Math.round(7 * n); i++) add({ t: 'star', x: x + (R() - 0.5) * 60, y: y + (R() - 0.5) * 40, max: 40 + R() * 40, r: 2 + R() * 3, d: R() * 12 });
  } else {
    for (let i = 0; i < Math.round(7 * n); i++) { const a = R() * 6.28, sp = 0.5 + R() * 1.2; add({ t: 'puff', vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, max: 50 + R() * 20, r: 8 + R() * 10 }); }
  }
  if (B.length > 220) B.splice(0, B.length - 220);
  if (!FX.raf && FX.cv) { FX.t0 = 0; FX.raf = requestAnimationFrame(fxFrame); }
}
function drawBursts(dt) {
  const { x } = FX, B = FX.B;
  for (let i = B.length - 1; i >= 0; i--) {
    const b = B[i];
    if (b.d > 0) { b.d -= dt; continue; }
    b.life += dt; const f = 1 - b.life / b.max;
    if (f <= 0) { B.splice(i, 1); continue; }
    b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.t === 'drip') {
      x.fillStyle = `rgba(220,236,252,${0.75 * f})`; x.beginPath(); x.arc(b.x, b.y, b.r, 0, 7); x.fill();
    } else if (b.t === 'drop') {
      if (b.floor != null && b.y > b.floor) { B.splice(i, 1); continue; } // değdiği yüzeyin altına inmez
      x.strokeStyle = `rgba(215,234,252,${0.88 * (1 - (1 - f) * (1 - f))})`; x.lineWidth = b.r; x.lineCap = 'round';
      x.beginPath(); x.moveTo(b.x, b.y); x.lineTo(b.x - b.vx * 1.6, b.y - b.vy * 1.6); x.stroke();
    } else if (b.t === 'rip') {
      const w = b.s * (1 - f);
      x.strokeStyle = `rgba(215,234,252,${0.5 * f})`; x.lineWidth = 1; x.lineCap = 'round';
      x.beginPath(); x.moveTo(b.x - w, b.y); x.lineTo(b.x + w, b.y); x.stroke();
    } else if (b.t === 'ring') {
      const rr = b.s * (1 - f * f);
      x.strokeStyle = `rgba(205,228,250,${0.55 * f})`; x.lineWidth = 1.3;
      x.beginPath(); x.ellipse(b.x, b.y, rr, rr * 0.42, 0, 0, 7); x.stroke();
    } else if (b.t === 'flake') {
      b.p += 0.05 * dt; b.vx *= 0.985;
      x.fillStyle = `rgba(255,255,255,${0.9 * f})`; x.beginPath(); x.arc(b.x + Math.sin(b.p) * 3, b.y, b.r, 0, 7); x.fill();
    } else if (b.t === 'spark') {
      b.vx *= 0.96; b.vy *= 0.96;
      x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = `rgba(255,226,160,${0.9 * f})`;
      const r = b.r * f; x.beginPath(); x.moveTo(b.x, b.y - r * 2); x.lineTo(b.x + r * 0.45, b.y); x.lineTo(b.x, b.y + r * 2); x.lineTo(b.x - r * 0.45, b.y); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(b.x - r * 2, b.y); x.lineTo(b.x, b.y + r * 0.45); x.lineTo(b.x + r * 2, b.y); x.lineTo(b.x, b.y - r * 0.45); x.closePath(); x.fill(); x.restore();
    } else if (b.t === 'glow') {
      const rr = b.s * (1.2 - f * 0.6); const g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, rr);
      g.addColorStop(0, `rgba(255,224,170,${0.35 * f})`); g.addColorStop(1, 'rgba(255,224,170,0)'); x.fillStyle = g; x.fillRect(b.x - rr, b.y - rr, rr * 2, rr * 2);
    } else if (b.t === 'star') {
      const a = Math.sin(Math.PI * (b.life / b.max)); const r = b.r * a;
      x.fillStyle = `rgba(255,255,255,${0.95 * a})`;
      x.beginPath(); x.moveTo(b.x, b.y - r * 2.2); x.lineTo(b.x + r * 0.35, b.y); x.lineTo(b.x, b.y + r * 2.2); x.lineTo(b.x - r * 0.35, b.y); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(b.x - r * 2.2, b.y); x.lineTo(b.x, b.y + r * 0.35); x.lineTo(b.x + r * 2.2, b.y); x.lineTo(b.x, b.y - r * 0.35); x.closePath(); x.fill();
    } else if (b.t === 'puff') {
      b.vx *= 0.97; b.vy *= 0.97; const rr = b.r * (1.6 - f * 0.6);
      const g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, rr);
      g.addColorStop(0, `rgba(225,235,246,${0.28 * f})`); g.addColorStop(1, 'rgba(225,235,246,0)'); x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, rr, 0, 7); x.fill();
    }
  }
}
// Ana sayfanın üst alanında boş bir yere dokununca (düğmeler hariç)
const NOT_FX = 'button, a, input, textarea, select, label, [role="button"], [data-wx], .chip, .wx-chip, .q-chip, .av, .avatars, .card, .next';
let lastMove = 0;
function fxPoint(e) {
  const cv = FX.cv; if (!cv || !cv.isConnected) return null;
  const top = cv.closest('.home-sky')?.querySelector('.home-top') || cv.parentElement?.parentElement;
  if (!top || !top.contains(e.target) || e.target.closest(NOT_FX)) return null;
  const r = cv.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  return x >= 0 && y >= 0 && x <= r.width && y <= Math.min(r.height, FX.cut - 6) ? [x, y] : null;
}
document.addEventListener('pointerdown', (e) => { const p = fxPoint(e); if (p) burst(p[0], p[1], false); }, { passive: true });
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !e.buttons) return;
  const now = performance.now(); if (now - lastMove < 70) return;
  const p = fxPoint(e); if (p) { lastMove = now; burst(p[0], p[1], true); }
}, { passive: true });
// Sayfada efekt kutusu belirdiğinde (ana sayfa her çizildiğinde) motoru ona bağla
function fxAttach() {
  const cv = document.querySelector('.wx-cv');
  if (!cv) return;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv === FX.cv && w === FX.W && h === FX.H) return;
  if (!w || !h) return;
  const sameKind = FX.k === cv.dataset.k && FX.W === w && FX.H === h && FX.L.length;
  FX.cv = cv; FX.x = cv.getContext('2d'); FX.D = Math.min(2, window.devicePixelRatio || 1);
  FX.W = w; FX.H = h; cv.width = Math.round(w * FX.D); cv.height = Math.round(h * FX.D); FX.x.setTransform(FX.D, 0, 0, FX.D, 0, 0);
  if (!sameKind) { FX.k = cv.dataset.k; fxInit(); }
  if (!FX.raf) { FX.t0 = 0; FX.raf = requestAnimationFrame(fxFrame); }
}
setInterval(fxAttach, 400);
document.addEventListener('scroll', () => { FX.oAt = 0; }, { capture: true, passive: true }); // sayfa kayınca kutunun yeri hemen yeniden ölçülür
new MutationObserver(() => fxAttach()).observe(document.documentElement, { childList: true, subtree: true });

export async function openForecast() {
  openSheet(`${sheetHead(`${esc(CITY)} hava durumu`)}<div id="wx-body"><p class="sub" style="text-align:center;padding:20px">Yükleniyor…</p></div>`, async () => {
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
// Testler için: efekt türünü zorla değiştir ve güneş/ayın yerini oku
export function __force(k) { if (!FX.cv) return; FX.k = k; FX.shoot = null; FX.nextShoot = 0; fxInit(); }
export const __body = () => FX.body;
