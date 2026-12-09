// Oyun sesleri: zar, tavla taşı, kart, okey taşı, "sıra sende" ve kazanma. Ses dosyası yok; hepsi telefonda
// Web Audio ile o an üretilir (uygulama ağırlaşmaz, internet gerekmez). Oyun ekranlarındaki hoparlör düğmesi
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
    return ctx;
  } catch (_) { return null; }
}
// iPhone sesi ancak bir dokunuştan sonra açar: ilk dokunuşta ses motoru uyandırılır
const unlock = () => { if (!on) return; const c = ac(); if (!c) return; const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(master); s.start(0); };
document.addEventListener('pointerdown', unlock, { passive: true });
document.addEventListener('touchend', unlock, { passive: true });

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
export const dice = () => run((t) => {
  for (let i = 0; i < 5; i++) noise(t + i * 0.045 + R() * 0.02, { dur: 0.03, f: 2400 + R() * 1400, q: 3, vol: 0.18 });
  let x = t + 0.26;
  for (const [gap, v] of [[0, 0.6], [0.11, 0.42], [0.09, 0.3], [0.07, 0.2], [0.06, 0.12]]) {
    x += gap;
    noise(x, { dur: 0.045, f: 1700 + R() * 600, q: 2.5, vol: v });
    tone(x, { f: 210 + R() * 40, dur: 0.06, vol: v * 0.35, type: 'triangle' });
    noise(x + 0.012 + R() * 0.02, { dur: 0.035, f: 2300 + R() * 700, q: 2.5, vol: v * 0.7 });
  }
});
// Tavla taşı tahtaya konunca: tok ahşap "tak"
export const checker = () => run((t) => {
  tone(t, { f: 190, f2: 150, dur: 0.09, type: 'triangle', vol: 0.5 });
  noise(t, { dur: 0.035, f: 1600, q: 1.4, vol: 0.45 });
});
// Kırılan taş: iki taşın çarpışması
export const hit = () => run((t) => {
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

// ---- Açma / kapama düğmesi (bütün oyunlarda tek ayar)
const IC_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const IC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6"/><path d="m22 9-6 6"/></svg>';
export const isOn = () => on;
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
