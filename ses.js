// Oyun sesleri: zar, tavla taşı, kart, okey taşı, "sıra sende" ve kazanma. Tavla taşı ve zar gerçek kayıttır
// (snd/ klasörü, Kenney CC0 — her hamlede birkaç kayıttan biri, hafif farklı perdeyle); diğerleri telefonda
// Web Audio ile o an üretilir. Kayıtlar yüklenemezse üretilen sese düşülür. Oyun ekranlarındaki hoparlör düğmesi
// bütün oyunların sesini birlikte açıp kapatır; seçim bu telefonda kalır. Canlı ses ve radyo bundan etkilenmez.
const KEY = 'tayfa-oyun-sesi';
let on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch (_) { /* */ }
let ctx = null, master = null, noiseBuf = null;

function ac() {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    loadBank();
    return ctx;
  } catch (_) { return null; }
}
// iPhone sesi ancak bir dokunuştan sonra açar: ilk dokunuşta ses motoru uyandırılır
const unlock = () => { if (!on) return; const c = ac(); if (!c) return; const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(master); s.start(0); };
document.addEventListener('pointerdown', unlock, { passive: true });
document.addEventListener('touchend', unlock, { passive: true });

// ---- Gerçek kayıtlar: tas = taş tahtaya, ust = taş taşın üstüne, kir = kırılan taş, zar = zar atışı
const BANK = { tas: 5, ust: 3, kir: 3, zar: 4 }, BUF = {};
let bankP = null;
function loadBank() {
  if (bankP || !ctx) return;
  const dec = (a) => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej));
  bankP = Promise.all(Object.entries(BANK).flatMap(([k, n]) => Array.from({ length: n }, (_, i) =>
    fetch(`./snd/${k}${i + 1}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(dec)
      .then((b) => { (BUF[k] = BUF[k] || [])[i] = b; }).catch(() => {}))));
}
// Kayıt çal: yoksa false döner (üretilen sese düşülür). Ses kapalıysa true (hiçbir şey çalmaz).
function sample(k, vol = 1, delay = 0) {
  if (!on) return true;
  const c = ac(); if (!c) return true;
  const L = (BUF[k] || []).filter(Boolean); if (!L.length) return false;
  try {
    const s = c.createBufferSource(); s.buffer = L[Math.floor(Math.random() * L.length)];
    s.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = c.createGain(); g.gain.value = vol; s.connect(g); g.connect(master);
    s.start(c.currentTime + 0.005 + delay);
  } catch (_) { /* */ }
  return true;
}

// Kısa gürültü patlaması (tık, hışırtı)
function noise(t, { dur = 0.05, f = 3000, q = 1, type = 'bandpass', vol = 0.5, f2 = null, att = 0.002 } = {}) {
  const c = ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
  const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}
// Kısa ton (tahta gövdesi, zil)
function tone(t, { f = 440, dur = 0.12, type = 'sine', vol = 0.3, f2 = null, att = 0.004 } = {}) {
  const c = ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const run = (fn) => { const c = ac(); if (!c) return; try { fn(c.currentTime + 0.01); } catch (_) { /* */ } };
const R = Math.random;

// Tavla zarı: elde sallanma, tahtaya düşüp birkaç kez sekme, sonunda durma
export const dice = () => sample('zar', 1.25, .05) || diceSynth();
const diceSynth = () => run((t) => {
  for (let i = 0; i < 5; i++) noise(t + i * 0.045 + R() * 0.02, { dur: 0.03, f: 2400 + R() * 1400, q: 3, vol: 0.18 });
  let x = t + 0.26;
  for (const [gap, v] of [[0, 0.6], [0.11, 0.42], [0.09, 0.3], [0.07, 0.2], [0.06, 0.12]]) {
    x += gap;
    noise(x, { dur: 0.045, f: 1700 + R() * 600, q: 2.5, vol: v });
    tone(x, { f: 210 + R() * 40, dur: 0.06, vol: v * 0.35, type: 'triangle' });
    noise(x + 0.012 + R() * 0.02, { dur: 0.035, f: 2300 + R() * 700, q: 2.5, vol: v * 0.7 });
  }
});
// Tavla taşı tahtaya konunca: ahşap "tak"; kendi taşının üstüne konunca taş-taş "tık"
export const checker = (onTop = false) => (onTop ? sample('ust', 1.1) : sample('tas', .8)) || checkerSynth();
const checkerSynth = () => run((t) => {
  tone(t, { f: 190, f2: 150, dur: 0.09, type: 'triangle', vol: 0.5 });
  noise(t, { dur: 0.035, f: 1600, q: 1.4, vol: 0.45 });
});
// Kırılan taş: daha sert çarpışma
export const hit = () => sample('kir', .9) || hitSynth();
const hitSynth = () => run((t) => {
  tone(t, { f: 230, f2: 170, dur: 0.08, type: 'triangle', vol: 0.5 }); noise(t, { dur: 0.03, f: 2000, q: 1.5, vol: 0.5 });
  tone(t + 0.07, { f: 260, f2: 190, dur: 0.1, type: 'triangle', vol: 0.45 }); noise(t + 0.07, { dur: 0.04, f: 2600, q: 1.5, vol: 0.45 });
});
// Kart masaya atılınca: kısa hışırtı + hafif şaplak
export const card = () => run((t) => {
  noise(t, { dur: 0.09, f: 2600, f2: 1400, q: 0.8, vol: 0.35, att: 0.01 });
  noise(t + 0.07, { dur: 0.03, f: 900, q: 1, vol: 0.25 });
});
// Kart dağıtma: arka arkaya hızlı hışırtılar
export const deal = () => run((t) => { for (let i = 0; i < 8; i++) noise(t + i * 0.075, { dur: 0.06, f: 3000 + R() * 800, f2: 1500, q: 0.9, vol: 0.22, att: 0.008 }); });
// Eli toplama: kartların sürüklenip toplanması
export const collect = () => run((t) => { noise(t, { dur: 0.28, f: 900, f2: 2600, q: 0.7, vol: 0.22, att: 0.06 }); noise(t + 0.22, { dur: 0.05, f: 1200, q: 1, vol: 0.18 }); });
// Okey taşı çekme: plastik taşın kayması ve kalkması
export const tileDraw = () => run((t) => { noise(t, { dur: 0.08, f: 1800, f2: 3200, q: 1.2, vol: 0.2, att: 0.02 }); tone(t + 0.06, { f: 1150, dur: 0.035, type: 'triangle', vol: 0.12 }); });
// Okey taşı masaya bırakma: sert plastik "tok"
export const tile = () => run((t) => {
  tone(t, { f: 520, f2: 380, dur: 0.06, type: 'triangle', vol: 0.4 });
  noise(t, { dur: 0.03, f: 3200, q: 2, vol: 0.45 }); noise(t + 0.028, { dur: 0.02, f: 2800, q: 2, vol: 0.18 });
});
// Taşların karıştırılıp dağıtılması
export const shuffle = () => run((t) => { for (let i = 0; i < 12; i++) noise(t + i * 0.05 + R() * 0.02, { dur: 0.03, f: 2600 + R() * 1200, q: 2.5, vol: 0.18 }); });
// Sıra sana geldi: yumuşak iki notalı çan
export const turn = () => run((t) => { tone(t, { f: 880, dur: 0.35, vol: 0.16 }); tone(t + 0.12, { f: 1318.5, dur: 0.5, vol: 0.14 }); });
// Kazandın: kısa neşeli arpej
export const win = () => run((t) => {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(t + i * 0.1, { f, dur: 0.32, type: 'triangle', vol: 0.2 }); tone(t + i * 0.1, { f: f * 2, dur: 0.2, vol: 0.05 }); });
  tone(t + 0.42, { f: 1046.5, dur: 0.7, type: 'triangle', vol: 0.18 });
});

// Kafa topu: ayak, kafa, sekme, direk, düdük, gol sevinci (v: 0–1 vuruş gücü)
export const ktKick = () => run((t) => { tone(t, { f: 190, f2: 70, dur: 0.12, vol: 0.6 }); noise(t, { dur: 0.04, f: 1500, q: 0.8, vol: 0.4 }); });
export const ktHead = (v = 1) => run((t) => { tone(t, { f: 330, f2: 210, dur: 0.07, type: 'triangle', vol: 0.4 * v }); noise(t, { dur: 0.025, f: 1100, q: 1, vol: 0.25 * v }); });
export const ktBounce = (v = 1) => run((t) => { tone(t, { f: 150, f2: 90, dur: 0.08, vol: 0.35 * v }); });
export const ktPost = () => run((t) => { tone(t, { f: 1240, dur: 0.35, vol: 0.2 }); tone(t, { f: 1873, dur: 0.25, vol: 0.1 }); noise(t, { dur: 0.02, f: 3000, q: 2, vol: 0.3 }); });
export const ktWhistle = (n = 1) => run((t) => { for (let i = 0; i < n; i++) { const x = t + i * 0.26; for (let q = 0; q < (i === n - 1 ? 9 : 4); q++) tone(x + q * 0.035, { f: q % 2 ? 2350 : 2480, dur: 0.05, type: 'square', vol: 0.05 }); } });
export const ktGoal = () => run((t) => { noise(t, { dur: 1.3, f: 700, f2: 1100, q: 0.5, vol: 0.5, att: 0.12 }); [523.25, 659.25, 783.99].forEach((f, i) => tone(t + 0.05 + i * 0.09, { f, dur: 0.3, type: 'triangle', vol: 0.18 })); });

// Poligon: silahlar (0 tüfek, 1 çifte, 2 makineli, 3 roket) ve hedefler
export const pgShot = (g) => run((t) => {
  if (g === 0) { noise(t, { dur: 0.09, f: 1900, f2: 500, q: 0.6, vol: 0.7 }); tone(t, { f: 210, f2: 60, dur: 0.12, vol: 0.55 }); }
  else if (g === 1) { noise(t, { dur: 0.2, f: 1300, f2: 260, q: 0.5, vol: 0.95 }); tone(t, { f: 150, f2: 42, dur: 0.22, vol: 0.75 }); noise(t + 0.24, { dur: 0.03, f: 2600, q: 3, vol: 0.22 }); noise(t + 0.33, { dur: 0.03, f: 2000, q: 3, vol: 0.25 }); }
  else if (g === 2) { noise(t, { dur: 0.05, f: 2200, f2: 800, q: 0.7, vol: 0.45 }); tone(t, { f: 240, f2: 90, dur: 0.06, vol: 0.35 }); }
  else { noise(t, { dur: 0.3, f: 500, f2: 2200, q: 0.8, vol: 0.5, att: 0.02 }); tone(t, { f: 120, f2: 60, dur: 0.15, vol: 0.5 }); }
});
export const pgCan = () => run((t) => { const k = 0.9 + R() * 0.3; tone(t, { f: 1150 * k, f2: 980 * k, dur: 0.16, type: 'triangle', vol: 0.26 }); tone(t, { f: 2710 * k, dur: 0.1, vol: 0.12 }); noise(t, { dur: 0.03, f: 3400, q: 1.5, vol: 0.35 }); tone(t + 0.17, { f: 860 * k, dur: 0.07, type: 'triangle', vol: 0.1 }); });
export const pgGlass = () => run((t) => { noise(t, { dur: 0.12, f: 5200, q: 0.7, vol: 0.5 }); for (let i = 0; i < 6; i++) tone(t + i * 0.022 + R() * 0.03, { f: 2300 + R() * 3200, dur: 0.09 + R() * 0.12, vol: 0.09 }); });
export const pgPop = () => run((t) => { noise(t, { dur: 0.045, f: 1500, q: 0.5, vol: 0.85 }); tone(t, { f: 520, f2: 130, dur: 0.06, vol: 0.4 }); });
export const pgDuck = () => run((t) => { for (const [d, f] of [[0, 620], [0.11, 540]]) { tone(t + d, { f, f2: f * 0.72, dur: 0.085, type: 'sawtooth', vol: 0.13, att: 0.012 }); noise(t + d, { dur: 0.07, f: 1250, q: 4, vol: 0.22, att: 0.01 }); } });
export const pgDing = (b) => run((t) => { tone(t, { f: 1568, dur: 0.35, vol: 0.2 }); if (b) tone(t + 0.07, { f: 2093, dur: 0.5, vol: 0.22 }); noise(t, { dur: 0.03, f: 1400, q: 1, vol: 0.4 }); });
export const pgStar = () => run((t) => [1047, 1319, 1568, 2093].forEach((f, i) => tone(t + i * 0.055, { f, dur: 0.22, type: 'triangle', vol: 0.2 })));
export const pgUp = (m) => run((t) => [523, 659, 784].forEach((f, i) => tone(t + i * 0.05, { f: f * (1 + (m - 2) * 0.12), dur: 0.18, type: 'square', vol: 0.06 })));
export const pgBad = () => run((t) => { tone(t, { f: 220, f2: 150, dur: 0.2, type: 'sawtooth', vol: 0.2 }); tone(t + 0.2, { f: 165, f2: 100, dur: 0.32, type: 'sawtooth', vol: 0.2 }); });
export const pgBoom = (big) => run((t) => { noise(t, { dur: big ? 0.75 : 0.45, f: 700, f2: 90, q: 0.4, type: 'lowpass', vol: 1 }); tone(t, { f: 110, f2: 32, dur: big ? 0.55 : 0.35, vol: 0.85 }); });
export const pgBell = (n = 1) => run((t) => { for (let i = 0; i < n; i++) { tone(t + i * 0.2, { f: 1865, dur: 0.5, vol: 0.2 }); tone(t + i * 0.2, { f: 2794, dur: 0.35, vol: 0.09 }); } });
export const pgTick = () => run((t) => tone(t, { f: 880, dur: 0.06, type: 'triangle', vol: 0.22 }));
export const pgLoad = () => run((t) => { noise(t, { dur: 0.03, f: 2400, q: 3, vol: 0.35 }); noise(t + 0.1, { dur: 0.04, f: 1700, q: 3, vol: 0.4 }); });

// Dediğimi Yap: düğme tıkı, doğru (seri uzadıkça tizleşir), düğmenin gülüşü, küçük tık, telefon, fitil, bip
export const emBas = () => run((t) => { tone(t, { f: 180, f2: 120, dur: 0.05, type: 'triangle', vol: 0.4 }); noise(t, { dur: 0.018, f: 2100, q: 1.5, vol: 0.3 }); });
export const emOk = (n = 1) => run((t) => { const f = 523 * Math.pow(2, Math.min(12, n) / 12); tone(t, { f, dur: 0.1, type: 'triangle', vol: 0.26 }); tone(t + 0.07, { f: f * 1.5, dur: 0.18, type: 'triangle', vol: 0.24 }); });
export const emHa = () => run((t) => { for (let i = 0; i < 4; i++) { tone(t + i * 0.13, { f: 330 - i * 34, f2: 250 - i * 30, dur: 0.1, type: 'sawtooth', vol: 0.12, att: 0.015 }); noise(t + i * 0.13, { dur: 0.08, f: 900, q: 2, vol: 0.12, att: 0.012 }); } });
export const emTik = () => run((t) => noise(t, { dur: 0.02, f: 2500, q: 4, vol: 0.28 }));
export const emZil = () => run((t) => { for (let i = 0; i < 9; i++) tone(t + i * 0.05, { f: i % 2 ? 1320 : 1050, dur: 0.055, type: 'square', vol: 0.05 }); });
export const emFitil = () => run((t) => noise(t, { dur: 0.06, f: 5200, q: 0.8, vol: 0.12 }));
export const emBip = (long) => run((t) => tone(t, { f: 740, dur: long ? 0.55 : 0.14, type: 'triangle', vol: 0.32 }));

// Sapan: kafayı tutma, lastiği germe, fırlatma, kafa kafaya çarpma, duvar, lastiğe değme, geçitten geçme (v: 0–1 hız)
export const spTut = () => run((t) => noise(t, { dur: 0.03, f: 1500, q: 1.5, vol: 0.2 }));
export const spGer = () => run((t) => { tone(t, { f: 120, f2: 210, dur: 0.16, type: 'sawtooth', vol: 0.05, att: 0.03 }); noise(t, { dur: 0.14, f: 700, f2: 1300, q: 5, vol: 0.12, att: 0.04 }); });
export const spFirlat = (v = 1) => run((t) => { tone(t, { f: 240 + 90 * v, f2: 110, dur: 0.22, type: 'triangle', vol: 0.2 + 0.25 * v }); noise(t, { dur: 0.12, f: 1200, f2: 3200, q: 0.8, vol: 0.1 + 0.18 * v, att: 0.01 }); });
export const spTak = (v = 1) => { if (v < 0.12) return; sample(v > 0.55 ? 'kir' : 'ust', 0.25 + 0.75 * v) || hitSynth(); };
export const spDuvar = (v = 1) => { if (v < 0.1) return; sample('tas', 0.2 + 0.6 * v) || checkerSynth(); };
export const spLastik = (v = 1) => run((t) => tone(t, { f: 170, f2: 120, dur: 0.12, type: 'triangle', vol: 0.08 + 0.2 * v }));
export const spGec = (_, mine = true) => run((t) => { tone(t, { f: mine ? 784 : 392, dur: 0.1, type: 'triangle', vol: 0.18 }); tone(t + 0.07, { f: mine ? 1175 : 311, dur: 0.18, type: 'triangle', vol: 0.16 }); });

// Tombala: keseden taş çıkması (şıkırtı + tok ahşap), pul koyma, kazanan borusu
export const tbTas = () => run((t) => { for (let i = 0; i < 6; i++) noise(t + i * 0.045 + R() * 0.02, { dur: 0.03, f: 1500 + R() * 900, q: 3, vol: 0.22 }); tone(t + 0.34, { f: 420, f2: 250, dur: 0.09, type: 'triangle', vol: 0.5 }); noise(t + 0.34, { dur: 0.04, f: 1700, q: 1.2, vol: 0.5 }); });
export const tbPul = () => run((t) => { noise(t, { dur: 0.025, f: 2600, q: 2.5, vol: 0.35 }); tone(t, { f: 620, f2: 480, dur: 0.05, type: 'triangle', vol: 0.18 }); });
export const tbFanfar = () => run((t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.12, { f, dur: i === 3 ? 0.55 : 0.14, type: 'triangle', vol: 0.24 })));

// ---- Açma / kapama düğmesi (bütün oyunlarda tek ayar)
const IC_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const IC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6"/><path d="m22 9-6 6"/></svg>';
export const isOn = () => on;
export const bankInfo = () => Object.fromEntries(Object.entries(BUF).map(([k, v]) => [k, v.filter(Boolean).length]));
const label = () => (on ? 'Oyun seslerini kapat' : 'Oyun seslerini aç');
// cls: düğmenin sınıfı (oyun üst çubuğunda "icon-btn", okey masasında "ol-ib")
export const btnHtml = (cls) => `<button class="${cls} snd-btn ${on ? '' : 'off'}" data-snd aria-label="${label()}" aria-pressed="${on ? 'false' : 'true'}">${on ? IC_ON : IC_OFF}</button>`;
export function paint() {
  document.querySelectorAll('[data-snd]').forEach((b) => { b.innerHTML = on ? IC_ON : IC_OFF; b.classList.toggle('off', !on); b.setAttribute('aria-label', label()); b.setAttribute('aria-pressed', on ? 'false' : 'true'); });
}
export function toggle() {
  on = !on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* */ }
  if (!on && ctx) ctx.suspend().catch(() => {});
  paint();
  if (on) checker();
}
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-snd]'); if (b) { e.preventDefault(); toggle(); } });
