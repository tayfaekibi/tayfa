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

// Ana sayfa üstü: büyük ince sıcaklık (dokununca 10 günlük tahmin) ve durum satırı
export function heroHtml() {
  const c = now();
  return `<button class="hx-t" id="wx-chip" aria-label="${c ? `Samsun ${Math.round(c.temperature_2m)} derece, 10 günlük tahmin` : 'Samsun hava durumu'}">${c ? `${Math.round(c.temperature_2m)}<sup>°</sup>` : '<sup>—</sup>'}</button>`;
}
export function condHtml() {
  const c = now();
  const k = c ? kindOf(c.weather_code, !!c.is_day) : null;
  return `<button class="hx-c" id="wx-cond">${k ? `<span class="hx-e">${k.e}</span>${esc(k.t)} · ${CITY}` : `⛅ ${CITY}`}</button>`;
}

// Arkadaki canlı efekt: tek bir canvas, katmanlı ve yumuşak (bulut, yağmur, kar, güneş, gece, fırtına, sis)
export function fxHtml() {
  const c = now();
  if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const k = kindOf(c.weather_code, !!c.is_day).k;
  return `<div class="wx-fx k-${k}" aria-hidden="true"><canvas class="wx-cv" data-k="${k}"></canvas></div>`;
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
  root.querySelectorAll('.top-bar .icon-btn, .top-bar .me-btn, .hx-line .q-chip, .hx-line .quiz-chip, .over > section, .over > button, .over > .minis > *, .over > div.cine-more:not(:empty), :scope > section.card').forEach(add);
  return out;
}
function surfaceHit(px, y0, y1) {
  for (const o of FX.O) if (px >= o.x1 && px <= o.x2 && y0 < o.y && y1 >= o.y) return o;
  return null;
}
function drip(px, y, z, big) {
  const n = Math.round((2 + z * 2.5) * (big ? 1.3 : 1));
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (R() - 0.5) * 1.9, sp = (0.55 + R() * 1.1) * (0.5 + z * 0.6) * (big ? 1.2 : 1);
    FX.B.push({ t: 'drip', x: px + (R() - 0.5) * 2, y: y - 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.2, life: 0, max: 11 + R() * 8, r: 0.35 + z * 0.45 });
  }
  if (FX.B.length > 260) FX.B.splice(0, FX.B.length - 260);
}
function makeCloud(w, h, tone, soft, shade = '40,60,85') {
  const D = FX.D, c = document.createElement('canvas'); c.width = Math.ceil(w * D); c.height = Math.ceil(h * D);
  const g = c.getContext('2d'); g.scale(D, D);
  try { g.filter = `blur(${soft}px)`; } catch (_) { /* */ }
  // gövde: ortası kabarık, altı düz büyük yumaklar
  const n = 34 + Math.floor(R() * 14);
  for (let i = 0; i < n; i++) {
    const t = R(), pk = Math.sin(t * Math.PI), px = w * (0.12 + 0.76 * t), r = h * (0.1 + 0.2 * pk * (0.55 + R() * 0.45));
    const py = h * 0.66 - r * (0.35 + R() * 0.5) * pk - R() * h * 0.04;
    const gr = g.createRadialGradient(px, py - r * 0.2, r * 0.05, px, py, r);
    gr.addColorStop(0, `rgba(${tone},.6)`); gr.addColorStop(0.6, `rgba(${tone},.35)`); gr.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  }
  // üst kenarda küçük kıvrımlar
  for (let i = 0; i < 46; i++) {
    const t = R(), pk = Math.sin(t * Math.PI), px = w * (0.1 + 0.8 * t), r = h * (0.06 + 0.07 * R());
    const py = h * 0.66 - h * (0.18 + 0.34 * pk) * (0.8 + R() * 0.3) + r * (0.2 + R() * 1.2);
    const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${tone},.4)`); gr.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  }
  // ışık üstten, gölge alttan
  g.filter = 'none'; g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, h * 0.15, 0, h * 0.75);
  sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, `rgba(${shade},.75)`);
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
  return c;
}
// Yağmurlu/kapalı havada gökyüzünü kaplayan yumuşak bulut tavanı
function makeDeck(w, h, tone, shade) {
  const D = FX.D, c = document.createElement('canvas'); c.width = Math.ceil(w * D); c.height = Math.ceil(h * D);
  const g = c.getContext('2d'); g.scale(D, D);
  try { g.filter = 'blur(10px)'; } catch (_) { /* */ }
  for (let i = 0; i < 110; i++) {
    const px = R() * w, py = h * (0.1 + R() * 0.6), rx = 30 + R() * 80, ry = rx * (0.18 + R() * 0.16);
    g.fillStyle = `rgba(${R() < 0.55 ? tone : shade},${0.18 + R() * 0.22})`; g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, 7); g.fill();
  }
  g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
  const m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,.85)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, w, h);
  return c;
}
function deck(tone, shade, a, v) {
  const w = Math.max(FX.W * 1.3, 420), h = 210, img = makeDeck(w, h, tone, shade), x0 = -R() * (w - FX.W);
  FX.L.push({ img, w, h, x: x0, y: -30, a, v, deck: w * 2 }, { img, w, h, x: x0 - w, y: -30, a, v, deck: w * 2 });
}
function layer(n, scale, alpha, speed, tone, soft, yMin, yMax, shade) {
  for (let i = 0; i < n; i++) {
    const w = (170 + R() * 120) * scale, h = w * 0.45, y = yMin + R() * (yMax - yMin);
    FX.L.push({ img: makeCloud(w, h, tone, soft, shade), w, h, x: R() * (FX.W + w) - w, y, y0: y, a: alpha * (0.75 + R() * 0.5), v: speed * (0.7 + R() * 0.6) });
  }
}
// Bulutları ekranın tamamına eşit yay: her biri kendi yükseklik bandında, yatayda dengeli dağılmış;
// aşağı indikçe küçülür ve soluklaşır. Soldan ekran dışından girip sağdan çıkarlar (kenarda kesik görünmez).
function spread(n, scale, alpha, speed, tone, soft, shade, from = 0.12, to = 0.92) {
  const { W, H } = FX;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.2 + R() * 0.6) / n, yy = H * (from + (to - from) * f);
    const sc = scale * (1 - 0.3 * f), w = (170 + R() * 110) * sc, h = w * 0.45, y = yy - h / 2;
    const x = (((i * 0.618) + R() * 0.15) % 1) * (W + w) - w;
    FX.L.push({ img: makeCloud(w, h, tone, soft, shade), w, h, x, y, y0: y, a: alpha * (1 - 0.5 * f) * (0.85 + R() * 0.3), v: speed * (0.7 + R() * 0.6) * (1 - 0.3 * f) });
  }
}
const dens = () => Math.min(2.2, Math.max(1, FX.H / 320));
// Damlalar rüzgârla sola kayar: sağ alt köşe de dolsun diye kayma payı kadar sağdan başlarlar
const windOf = () => (FX.k === 'storm' ? 0.32 : 0.18);
const spanX = () => FX.W + FX.H * windOf() + 20;
function fxInit() {
  const { k, W, H } = FX; FX.L = []; FX.P = []; FX.S = []; FX.bolt = null; FX.flash = 0;
  if (k === 'cloud') { deck('150,166,186', '96,112,134', 0.5, 0.04); layer(3, 1, 0.7, 0.06, '200,214,230', 3, -10, 60, '70,88,110'); spread(7, 1, 0.75, 0.09, '222,232,244', 3, '100,118,140'); }
  if (k === 'partly') { layer(1, 1, 0.85, 0.06, '235,241,248', 2, 10, 70, '120,136,156'); spread(5, 0.9, 0.85, 0.07, '235,241,248', 2, '120,136,156'); }
  if (k === 'night-cloud') { layer(2, 1, 0.45, 0.06, '150,166,190', 3, -10, 60, '30,42,60'); spread(5, 1, 0.42, 0.06, '150,166,190', 3, '30,42,60'); }
  if (k === 'rain') { deck('120,138,160', '70,86,108', 0.9, 0.05); layer(2, 1.2, 0.7, 0.08, '150,166,186', 4, -20, 40, '40,54,74'); layer(2, 1, 0.65, 0.13, '138,154,176', 4, 10, 70, '36,50,70'); spread(4, 1.1, 0.42, 0.1, '138,154,176', 4, '36,50,70', 0.2, 0.9); }
  if (k === 'storm') { deck('95,110,132', '48,60,80', 1, 0.08); layer(3, 1.3, 0.75, 0.12, '120,136,158', 4, -20, 50, '26,36,52'); layer(2, 1.1, 0.7, 0.2, '105,120,142', 4, 10, 80, '22,30,46'); spread(4, 1.2, 0.45, 0.16, '105,120,142', 4, '22,30,46', 0.2, 0.9); }
  if (k === 'snow') { deck('190,202,218', '130,146,166', 0.6, 0.04); layer(2, 1.1, 0.6, 0.05, '215,225,238', 4, -10, 50, '90,106,128'); spread(4, 1, 0.38, 0.05, '215,225,238', 4, '90,106,128', 0.2, 0.9); }
  if (k === 'fog') { const n = Math.max(5, Math.round(H / 110)); for (let i = 0; i < n; i++) FX.L.push({ fog: 1, y: 30 + (i + 0.5) * (H - 40) / n, x: R() * W, a: 0.06 + R() * 0.06, v: 0.06 + R() * 0.08, h: 70 + R() * 50 }); }
  if (k === 'rain' || k === 'storm') {
    const n = Math.round((k === 'storm' ? 140 : 100) * Math.min(1.8, dens()));
    for (let i = 0; i < n; i++) { const z = Math.pow(R(), 1.6); FX.P.push({ x: R() * spanX(), y: R() * H, z, l: 6 + z * 16, v: 5 + z * 7 }); }
  }
  if (k === 'snow') for (let i = 0, n = Math.round(90 * Math.min(1.8, dens())); i < n; i++) { const z = Math.pow(R(), 1.4); FX.P.push({ x: R() * (W + 30) - 15, y: R() * H, z, r: 0.8 + z * 2.6, v: 0.2 + z * 0.55, p: R() * 6.28, w: 4 + R() * 10, f: 0.6 + R() * 0.8 }); }
  if (k === 'night' || k === 'night-cloud') {
    for (let i = 0, n = Math.round((k === 'night' ? 70 : 35) * dens()); i < n; i++) FX.S.push({ x: R() * W, y: R() * H * 0.96, r: R() < 0.9 ? 0.35 + R() * 0.6 : 1 + R() * 0.6, p: R() * 6.28, s: 0.3 + R() * 1.4, b: 0.3 + R() * 0.6 });
  }
  if (k === 'sun' || k === 'partly') for (let i = 0, n = Math.round(14 * dens()); i < n; i++) FX.S.push({ x: R() * W, y: R() * H, r: 1 + R() * 2.5, v: 0.05 + R() * 0.12, p: R() * 6.28 });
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
  if (document.hidden) { FX.raf = requestAnimationFrame(fxFrame); FX.t0 = t; return; }
  const dt = Math.min(40, t - (FX.t0 || t)) / 16.7; FX.t0 = t;
  const { x, W, H, k } = FX;
  const SX = W - 44, SY = Math.min(100, H * 0.4); // güneş/ay: selamlamanın sağındaki boşluk
  x.clearRect(0, 0, W, H);
  if (k === 'sun' || k === 'partly') {
    const kk = 1 + 0.05 * Math.sin(t / 2600);
    const g = x.createRadialGradient(SX, SY, 0, SX, SY, 230 * kk);
    g.addColorStop(0, 'rgba(255,224,170,.42)'); g.addColorStop(0.18, 'rgba(255,205,140,.2)'); g.addColorStop(0.5, 'rgba(255,190,120,.06)'); g.addColorStop(1, 'rgba(255,190,120,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalCompositeOperation = 'lighter'; x.translate(SX, SY); x.rotate(t / 45000);
    for (let i = 0; i < 12; i++) {
      x.rotate(Math.PI / 6);
      const rg = x.createLinearGradient(0, 0, 260, 0); rg.addColorStop(0, 'rgba(255,225,170,.07)'); rg.addColorStop(1, 'rgba(255,225,170,0)');
      x.fillStyle = rg; x.beginPath(); x.moveTo(0, 0); x.lineTo(260, -9 - (i % 3) * 5); x.lineTo(260, 9 + (i % 3) * 5); x.fill();
    }
    x.restore();
    FX.S.forEach((s) => {
      s.y -= s.v * dt; s.p += 0.01 * dt; if (s.y < -5) { s.y = H + 5; s.x = R() * W; }
      x.fillStyle = `rgba(255,235,200,${0.18 + 0.15 * Math.sin(s.p)})`; x.beginPath(); x.arc(s.x + Math.sin(s.p) * 6, s.y, s.r, 0, 7); x.fill();
    });
  }
  if (k === 'night' || k === 'night-cloud') {
    const g = x.createRadialGradient(SX, SY, 0, SX, SY, 140); g.addColorStop(0, 'rgba(190,210,255,.2)'); g.addColorStop(1, 'rgba(190,210,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.translate(SX, SY); x.fillStyle = 'rgba(240,244,255,.92)'; x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill();
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(5, -4, 11.5, 0, 7); x.fill(); x.restore();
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
    x.globalAlpha = c.a; x.drawImage(c.img, c.x, c.y, c.w, c.h); x.globalAlpha = 1;
    c.x += c.v * dt;
    if (c.deck) { if (c.x > W) c.x -= c.deck; } else if (c.x > W + 10) { c.x = -c.w - R() * 40; c.y = c.y0 + (R() - 0.5) * 16; }
  });
  if (k === 'rain' || k === 'storm') {
    const wind = windOf(); x.lineCap = 'round';
    if (t - FX.oAt > 1000) { FX.O = surfaces(); FX.oAt = t; }
    FX.P.forEach((p) => {
      if (p.z > 0.2) {
        const tipX = p.x - p.l * wind, ny = p.y + p.v * dt * 0.55;
        const hit = surfaceHit(tipX, p.y + p.l, ny + p.l);
        if (hit) { drip(tipX, hit.y, p.z, k === 'storm'); p.y = -20 - R() * 60; p.x = R() * spanX(); return; }
      }
      const a = 0.06 + p.z * 0.3;
      const g = x.createLinearGradient(p.x, p.y, p.x - p.l * wind, p.y + p.l);
      g.addColorStop(0, 'rgba(200,222,245,0)'); g.addColorStop(1, `rgba(200,222,245,${a})`);
      x.strokeStyle = g; x.lineWidth = 0.5 + p.z * 0.9; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.l * wind, p.y + p.l); x.stroke();
      p.y += p.v * dt * 0.55; p.x -= p.v * wind * dt * 0.55; if (p.y > H) { p.y = -20 - R() * 40; p.x = R() * spanX(); }
    });
  }
  if (k === 'snow') {
    FX.P.forEach((p) => {
      p.p += 0.01 * p.f * dt; const px = p.x + Math.sin(p.p) * p.w;
      if (p.z < 0.35) { x.fillStyle = `rgba(255,255,255,${0.18 + p.z * 0.4})`; x.beginPath(); x.arc(px, p.y, p.r * 1.6, 0, 7); x.fill(); }
      else {
        const g = x.createRadialGradient(px, p.y, 0, px, p.y, p.r);
        g.addColorStop(0, `rgba(255,255,255,${0.55 + p.z * 0.4})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(px, p.y, p.r, 0, 7); x.fill();
      }
      p.y += p.v * dt; if (p.y > H + 6) { p.y = -6; p.x = R() * (W + 30) - 15; }
    });
  }
  if (k === 'storm') {
    if (t > FX.nextF) { FX.flash = 1; FX.bolt = R() < 0.6 ? mkBolt() : null; FX.nextF = t + 8000 + R() * 10000; }
    if (FX.flash > 0) {
      const f = FX.flash > 0.7 ? FX.flash : FX.flash * 0.6;
      x.fillStyle = `rgba(210,225,255,${f * 0.16})`; x.fillRect(0, 0, W, H);
      if (FX.bolt && FX.flash > 0.55) {
        x.strokeStyle = `rgba(235,242,255,${(FX.flash - 0.5) * 1.4})`; x.lineWidth = 1.4; x.shadowColor = 'rgba(200,220,255,.9)'; x.shadowBlur = 12;
        x.beginPath(); FX.bolt.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.shadowBlur = 0;
      }
      FX.flash -= 0.045 * dt;
    }
  }
  drawBursts(dt);
  FX.raf = requestAnimationFrame(fxFrame);
}

// ------------------------------------------------------------------ dokununca sıçrama (havaya göre)
function burst(x, y, small) {
  const k = FX.k, B = FX.B, n = small ? 0.5 : 1;
  const add = (o) => B.push(Object.assign({ x, y, vx: 0, vy: 0, g: 0, life: 0, max: 40, r: 2 }, o));
  if (k === 'rain' || k === 'storm') {
    drip(x, y, 0.9, k === 'storm'); if (!small) drip(x, y, 0.7, k === 'storm');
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
      x.strokeStyle = `rgba(205,228,250,${0.85 * f})`; x.lineWidth = b.r; x.lineCap = 'round';
      x.beginPath(); x.moveTo(b.x, b.y); x.lineTo(b.x - b.vx * 1.6, b.y - b.vy * 1.6); x.stroke();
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
  return x >= 0 && y >= 0 && x <= r.width && y <= r.height ? [x, y] : null;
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
new MutationObserver(() => fxAttach()).observe(document.documentElement, { childList: true, subtree: true });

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
