// "Dediğimi Yap": tek düğmeli komut oyunu. Dik ve tek elle oynanır. Üstte küçük parçalardan bir halka, içinde komut; altta yüzü ve
// huyu olan düğme. Parmak hep aşağıda kalır, komutu kapatmaz. Komutları emirler.js üretir; burada çizim, turlar, can ve bonuslar var.
import { esc, rpc, me, nameOf, activeMembers, faceUrl, faceHidden } from './app.js';
import * as Hizli from './hizli.js';
import * as Ses from './ses.js';
import * as E from './emirler.js';

const SEG = 36, SEEN = 'tayfa-emir-goruldu';
let G = null;
export const isOpen = () => !!G;
export const debug = () => G; // deneme için
const pick = (l) => l[Math.floor(Math.random() * l.length)], rnd = (a, b) => a + Math.random() * (b - a);
const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
const AFERIN = ['Aferin', 'Vay be', 'Olur böyle', 'Hmm, iyi', 'Şanstır şans', 'Fena değil', 'Kolaydı zaten', 'Peki peki', 'Gözüm üstünde', 'Hızlıymışsın', 'Alıştın sen', 'Bunu saymam', 'Eh işte', 'Doğru', 'Beklemiyordum', 'Tamam be'];
const OH = ['Hah hah ha!', 'Yazık oldu', 'Ben demiştim', 'Olmadı bu', 'Kaptım canını', 'Dalga mı geçiyorsun?', 'Bir daha düşün', 'Çok güzel yandın', 'Ayıp ama', 'Göz var, izan var', 'Üzülme, alışırsın'];
const TUR = {
  '': ['', ''], sessiz: ['SESSİZ TUR', 'Yazı yok. Gülerse BAS, gülmezse basma'], yalan: ['YALANCI TUR', 'Ne derse TERSİNİ yap'], ters: ['TERS DÜNYA', 'Her şey baş aşağı'], grup: ['BİZİMKİLER TURU', 'Yüzlere iyi bak'], hizli: ['HIZLI TUR', 'Her şey daha çabuk'], patron: ['PATRON TURU', 'Düğme kızdı! Hatasız bitirirsen bir can'],
};
const BON = { can: ['❤️', '+1 CAN'], yavas: ['⏱️', 'YAVAŞLADI'], x2: ['✖️2', 'İKİ KAT PUAN'], kalkan: ['🛡️', 'KALKAN'] };

export function open() {
  end();
  const el = document.createElement('div'); el.className = 'em'; el.id = 'em';
  let seen = { i: [], k: [] }; try { const s = JSON.parse(localStorage.getItem(SEEN) || 'null'); if (s?.i && s?.k) seen = s; } catch (_) { /* */ }
  G = { el, seen, set: new Set(seen.i), known: new Set(seen.k), faces: new Map(), last: 0, time: 0, mode: '', press: 0, held: false, finger: null, px: 0, py: 0, fx: [], blink: 2 };
  el.innerHTML = `<canvas id="em-cv"></canvas><div class="em-top"><span class="em-l" id="em-l"></span><span class="em-s"><b id="em-sc">0</b><small id="em-tr"></small></span><span class="em-b">${Ses.btnHtml('kt-ib')}<button class="kt-ib" id="em-x" aria-label="Oyunu kapat">✕</button></span></div><div class="kt-ov" id="em-ov"></div>`;
  document.body.appendChild(el); document.body.classList.add('kt-on');
  el.querySelector('#em-x').onclick = () => { if (G.mode === 'over') close(); else pause(); };
  bind(el); G.onR = () => { layout(); setTimeout(layout, 350); }; window.addEventListener('resize', G.onR);
  G.onV = () => { if (document.hidden) pause(); else if (G) G.last = 0; }; document.addEventListener('visibilitychange', G.onV);
  try { navigator.wakeLock?.request('screen').then((w) => { if (G) G.wake = w; else w.release(); }, () => {}); } catch (_) { /* */ }
  const beat = () => { if (G && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); }; beat(); G.beat = setInterval(beat, 20000);
  layout(); begin(); loop(0);
}
export const close = () => end();
function end() {
  const g = G; if (!g) return; G = null; cancelAnimationFrame(g.raf); clearInterval(g.beat);
  window.removeEventListener('resize', g.onR); document.removeEventListener('visibilitychange', g.onV); window.removeEventListener('keydown', g.kd); window.removeEventListener('keyup', g.ku);
  try { g.wake?.release(); } catch (_) { /* */ } g.el.remove(); document.body.classList.remove('kt-on'); rpc('set_presence_place', { p_place: null }).catch(() => {});
}
const $ = (s) => G?.el.querySelector(s);
function ov(html) { const o = $('#em-ov'); if (!o) return null; o.innerHTML = html ? `<div class="kt-box">${html}</div>` : ''; o.classList.toggle('on', !!html); return o; }
function begin() {
  const g = G; Object.assign(g, { score: 0, lives: 3, round: 0, combo: 0, best: 0, tur: '', son: [], fill: 0, show: 0, bonus: [], slow: 0, x2: 0, shield: false, task: null, okN: 0, paused: false, pops: [], warned: false, col: 0 });
  g.people = activeMembers().map((m) => ({ id: m.user_id, ad: String(m.display_name || nameOf(m.user_id)).split(' ')[0] }));
  g.rec0 = Hizli.recordOf('emir'); g.recU = Hizli.recordUser('emir');
  rpc('quick_start', { p_game: 'emir' }).catch(() => {}); ov(''); nextRound();
}
function pause() {
  const g = G; if (!g || g.paused || g.mode === 'over') return; g.paused = true; release(true);
  const o = ov('<h3>Duraklatıldı</h3><p>Yeni bir komutla devam edersin, serin sıfırlanır.</p><div><button class="p" id="a">Devam et</button><button class="s" id="b">Çık</button></div>');
  o.querySelector('#a').onclick = () => { ov(''); if (!G) return; G.paused = false; G.last = 0; if (G.mode === 'task') { G.combo = 0; hud(); newTask(); } }; o.querySelector('#b').onclick = close;
}

// ------------------------------------------------------------------ turlar
function nextRound() {
  const g = G; g.round++; g.k = Math.min(1, (g.round - 1) / 13); g.need = 6 + Math.min(5, Math.floor(g.round / 2)); g.p = 0; g.fill = 0; g.clean = true;
  const ozel = ['ters', 'hizli', 'yalan', 'sessiz', ...(g.people.length > 1 ? ['grup'] : [])].filter((t) => t !== g.lastT);
  g.tur = g.round % 5 === 0 ? 'patron' : g.round > 2 && Math.random() < .42 ? pick(ozel) : ''; if (g.tur) g.lastT = g.tur; if (['yalan', 'sessiz', 'grup'].includes(g.tur)) g.need = 6;
  g.bonus = []; const kinds = g.lives < 3 ? ['can', 'yavas', 'x2', 'kalkan'] : ['yavas', 'x2', 'kalkan', 'can'];
  const n = Math.random() < .35 ? 2 : 1; for (let i = 0; i < n; i++) g.bonus.push({ k: i ? pick(kinds) : Math.random() < .5 ? kinds[0] : pick(kinds), at: Math.floor(SEG * rnd(.35 + i * .3, .62 + i * .3)) });
  const [a, b] = TUR[g.tur]; g.mode = 'ann'; g.mt = 0; g.ann = { a: a || `${g.round}. TUR`, b: b || (g.round === 1 ? 'Düğme ne derse onu yap' : pick(['Hazır mısın?', 'Isındım artık', 'Biraz zorlaşıyor', 'Şimdi görürsün', 'Gözünü dört aç', 'Bakalım bakalım'])), d: a ? 2.3 : 1.5 };
  if (!a && g.rec0 && g.recU !== me() && !g.warned && g.score > g.rec0 * .7 && g.score < g.rec0) { g.warned = true; g.ann = { a: `REKORA ${fmt(g.rec0 - g.score)} PUAN`, b: `${String(nameOf(g.recU)).split(' ')[0]} seni izliyor, heyecanlanma`, f: g.recU, d: 2.4 }; }
  g.mood = g.tur === 'patron' ? 'kızgın' : g.tur === 'yalan' ? 'yalan' : 'idle'; if (g.tur === 'patron') Ses.pgBoom(false); else if (g.round > 1) Ses.pgStar(); hud();
}
function newTask() {
  const g = G; let j = E.make({ round: g.round, k: g.k, people: g.people, tur: g.tur === 'hizli' ? '' : g.tur, seen: g.set, son: g.son });
  g.task = j; g.t = 0; g.mode = 'task'; g.block = g.held; g.ev = {}; g.mood = j.mood || (g.tur === 'patron' ? 'kızgın' : g.combo > 14 ? 'terli' : 'idle');
  const fresh = j.k && !g.known.has(j.k); g.known.add(j.k); g.set.add(j.id); g.son.push(j.fam); g.son = g.son.slice(-3);
  const real = j.kind === 'rhythm' || j.kind === 'beat' || j.vis === 'gizli' || j.vis === 'cnt0'; // gerçek saniyeyle oynananlar hızlanmaz
  g.rate = real ? 1 : (1.04 + .3 * g.k) * (g.tur === 'patron' || g.tur === 'hizli' ? 1.16 : 1) * (fresh ? .78 : 1) * (g.slow > 0 ? .76 : 1); if (g.slow > 0) g.slow--;
}
function result(r) {
  const g = G, j = g.task; if (g.mode !== 'task') return; const ok = r === 'ok'; g.mode = 'res'; g.mt = 0; g.res = { ok };
  if (ok) {
    const m = Math.min(10, g.round) * (g.x2 > g.time ? 2 : 1) * (g.tur === 'patron' ? 2 : 1); let got = 10 * m; g.combo++; g.best = Math.max(g.best, g.combo); g.okN++;
    if (j.fx) { if (j.fx.p != null) got = j.fx.p; if (j.fx.g) bonus(j.fx.g); }
    if (g.combo % 10 === 0) { got += 50; pop(`${g.combo} SERİ +50`, '#FFD27A'); }
    g.score = Math.max(0, g.score + got); g.p++; g.res.t = j.fx ? j.fx.t : pick(AFERIN); g.res.s = got ? `${got > 0 ? '+' : ''}${got}` : ''; g.res.d = j.fx ? 1.15 : g.tur === 'patron' ? .32 : .5;
    g.mood = g.tur === 'patron' ? 'kızgın' : j.fx && j.fx.p < 0 ? 'gülüş' : g.combo > 14 ? 'terli' : 'mutlu'; Ses.emOk(Math.min(12, g.combo)); burst('#7BE08A', 12); navigator.vibrate?.(10);
  } else {
    g.combo = 0; g.clean = false; let s = ''; if (g.shield) { g.shield = false; s = 'Kalkan korudu!'; Ses.pgDing(true); } else { g.lives--; g.p = Math.max(0, g.p - .5); Ses.emHa(); navigator.vibrate?.([50, 40, 50]); }
    g.shake = .35; g.res = { ok, t: r[1], s: s || pick(OH), d: 1.55 }; g.mood = s ? 'kızgın' : 'gülüş'; burst('#FF6A55', 16);
  }
  hud();
}
function after() { // sonuç gösterildikten sonra
  const g = G; if (g.lives <= 0) { over(); return; }
  if (g.p >= g.need) { if (g.tur === 'patron' && g.clean) bonus('can'); g.score += 50; pop('TUR TAMAM +50', '#FFD27A'); hud(); nextRound(); return; }
  newTask();
}
function bonus(k) { const g = G; if (k === 'can') { if (g.lives < 5) g.lives++; } else if (k === 'yavas') g.slow = 5; else if (k === 'x2') g.x2 = g.time + 25; else g.shield = true; pop(`${BON[k][0]} ${BON[k][1]}`, '#FFD27A'); Ses.pgStar(); hud(); }
const pop = (t, c) => G.pops.push({ t, c, l: 1.5 });
function burst(c, n) { const g = G, v = g.v; for (let i = 0; i < n; i++) { const a = rnd(0, 7), s = rnd(80, 300); g.fx.push({ x: v.bx + Math.cos(a) * v.br, y: v.by + Math.sin(a) * v.br * .8, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, l: rnd(.3, .7), c, r: rnd(3, 7) }); } }
function hud() { const g = G; $('#em-l').textContent = (g.lives > 3 ? `❤️×${g.lives}` : '❤️'.repeat(Math.max(0, g.lives))) + (g.shield ? '🛡️' : ''); $('#em-sc').textContent = fmt(g.score); $('#em-tr').textContent = `${g.round}. tur${g.combo > 2 ? ` · ${g.combo} seri` : ''}`; }
function over() {
  const g = G; g.mode = 'over'; g.mt = 0; g.mood = 'gülüş'; g.task = null; g.seen = { i: [...g.set].slice(-1500), k: [...g.known].filter(Boolean) }; g.set = new Set(g.seen.i); try { localStorage.setItem(SEEN, JSON.stringify(g.seen)); } catch (_) { /* */ }
  const sc = g.score, rec = Hizli.recordOf('emir');
  const save = sc > 0 ? rpc('quick_score', { p_game: 'emir', p_score: sc }).then((r) => { if (r) Hizli.setRecords(r); return !!r; }).catch(() => false) : Promise.resolve(true);
  Promise.all([Promise.race([save, new Promise((r) => setTimeout(() => r(false), 4000))]), new Promise((r) => setTimeout(r, 900))]).then(([ok]) => {
    if (G !== g || g.mode !== 'over') return; const yeni = sc > rec && ok; if (yeni) Ses.win(); g.mood = yeni ? 'kızgın' : 'gülüş'; const ru = Hizli.recordUser('emir'), r1 = Hizli.recordOf('emir');
    const o = ov(`<h3>${yeni ? 'Of, geçtin beni!' : pick(['Bitti mi hemen?', 'Yine beklerim', 'Bir daha dene bakalım', 'Az kalmıştı… değil mi?'])}</h3><p class="big">${fmt(sc)}</p><p>${g.round}. tur · ${g.okN} doğru · en uzun seri ${g.best}</p><p class="nr">${yeni ? 'Bu haftanın rekoru! 🏆' : !ok ? 'İnternet yok, puan kaydedilemedi' : r1 ? `Rekor: ${esc(String(nameOf(ru)).split(' ')[0])} ${fmt(r1)}` : ''}</p><div><button class="p" id="a">Tekrar</button><button class="s" id="b">Kapat</button></div>`);
    o.querySelector('#a').onclick = () => { if (G) begin(); }; o.querySelector('#b').onclick = close;
  });
}

// ------------------------------------------------------------------ dokunma
function local(cx, cy) { const h = document.documentElement.classList, b = document.body; return h.contains('rot-l') ? [b.offsetWidth - cy, cx] : h.contains('rot-r') ? [cy, b.offsetHeight - cx] : [cx, cy]; }
function press(id, cx, cy) {
  const g = G, v = g.v; if (!g || g.paused || g.finger != null || !v) return; const [x, y] = local(cx, cy); if (y < v.cy + v.R + 4) return; // düğmenin bölgesi: halkanın altı
  g.finger = id; g.held = true; g.px = (x - v.bx) / v.br; g.py = (y - v.by) / v.br; Ses.emBas();
  if (g.mode !== 'task') { g.block = true; return; } if (g.t < .15) { g.block = true; return; } g.block = false; const r = g.task.down(g.t, g.px, g.py); if (r) result(r);
}
function release(quiet) { const g = G; if (!g || !g.held) return; g.held = false; g.finger = null; if (g.block || quiet) { g.block = false; return; } if (g.mode === 'task') { const r = g.task.up(g.t); if (r) result(r); } }
function bind(el) {
  const isB = (e) => e.target.closest?.('button');
  el.addEventListener('touchstart', (e) => { if (isB(e)) return; if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) press(t.identifier, t.clientX, t.clientY); }, { passive: false });
  el.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  const up = (e) => { if (!isB(e) && e.cancelable) e.preventDefault(); if (!G) return; for (const t of e.changedTouches) if (t.identifier === G.finger) release(); if (!e.touches.length && G.held) release(); };
  el.addEventListener('touchend', up, { passive: false }); el.addEventListener('touchcancel', up, { passive: false });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !isB(e)) press('m', e.clientX, e.clientY); }); el.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') release(); });
  G.kd = (e) => { if (e.key === ' ' && !e.repeat && G?.v) { e.preventDefault(); press('k', G.v.bx, G.v.by); } }; G.ku = (e) => { if (e.key === ' ') release(); }; window.addEventListener('keydown', G.kd); window.addEventListener('keyup', G.ku);
}

// ------------------------------------------------------------------ döngü
function loop(now) {
  const g = G; if (!g) return; g.raf = requestAnimationFrame(loop); let dt = g.last ? (now - g.last) / 1000 : 0; g.last = now; dt = Math.min(.05, Math.max(0, dt));
  if (!g.paused) { g.time += dt; g.mt += dt; step(g, dt); } if (G === g) draw(g, dt);
}
function step(g, dt) {
  const aim = g.need ? Math.min(1, g.p / g.need) * SEG : 0; g.fill += (aim - g.fill) * Math.min(1, dt * 9);
  for (const b of g.bonus) if (!b.got && g.fill >= b.at + .5) { b.got = true; bonus(b.k); }
  if (g.mode === 'ann') { if (g.mt > g.ann.d) newTask(); return; } if (g.mode === 'res') { if (g.mt > g.res.d) after(); return; } if (g.mode !== 'task') return;
  const j = g.task, d = dt * g.rate; g.t += d; sounds(g, j); const r = j.tick(g.t, d, g.held && !g.block); if (r) { result(r); return; }
  if (g.t >= j.lim) result(typeof j.end === 'function' ? j.end() : j.end);
}
function sounds(g, j) {
  const e = g.ev, t = g.t, once = (k, f) => { if (!e[k]) { e[k] = 1; f(); } };
  if (j.kind === 'stream') { const i = j.idx(t); if (i !== e.i) { e.i = i; if (i >= 0) Ses.emTik(); } } else if (j.kind === 'beat') { for (let i = -2; i < j.n; i++) if (t >= j.at(i)) once('b' + i, () => Ses.ktHead(i < 0 ? .5 : 1)); } else if (j.vis === 'ring') { for (let i = 0; i < j.n; i++) if (t >= .9 + i * .95) once('r' + i, Ses.emZil); } else if (j.vis === 'cnt' || j.vis === 'cnt0') { const n = Math.floor(t / j.sp); if (n !== e.n && t < j.at + .3 && (j.vis === 'cnt' || n < 2)) { e.n = n; Ses.pgTick(); } } else if (j.kind === 'react') { const s = j.stage(t); if (s !== e.s) { e.s = s; if (s === 'go' && j.vis !== 'fuse') Ses.pgDing(true); else if (s === 'fake') Ses.emTik(); } if (j.vis === 'fuse' && Math.floor(t * 9) !== e.f) { e.f = Math.floor(t * 9); Ses.emFitil(); } } else if (j.kind === 'phase') { const s = j.step(t).at; if (s !== e.s) { e.s = s; Ses.pgDing(false); } } else if (j.kind === 'sneak') { const s = j.eye(t); if (s !== e.s) { e.s = s; if (s) Ses.emTik(); } } else if (j.kind === 'rhythm' && j.hear && t < j.lead) { let a = .6; [...j.pat].forEach((c, i) => { if (t >= a) once('h' + i, () => Ses.emBip(c === '-')); a += c === '-' ? .72 : .4; }); } else if (j.kind === 'taps' && j.show) { const i = Math.floor((t - j.show.lead) / j.show.ea); if (i !== e.i && i >= 0 && i < j.show.it.length) { e.i = i; Ses.emTik(); } }
}

// ------------------------------------------------------------------ çizim
function layout() {
  const g = G; if (!g) return; const el = g.el, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; const cs = getComputedStyle(el), st = parseFloat(cs.paddingTop) || 0, sb = parseFloat(cs.paddingBottom) || 0, dpr = Math.min(2, window.devicePixelRatio || 1), cv = $('#em-cv');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const top = st + 58, bot = h - Math.max(sb, 10), R = Math.min((w - 26) / 2, (bot - top) * .315, 230), cy = top + R + 4, y0 = cy + R + 10, br = Math.min(w * .27, (bot - y0) * .4, 130);
  g.v = { w, h, dpr, R, cx: w / 2, cy, bx: w / 2, by: y0 + (bot - y0) * .5, br, y0, bot };
}
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";
// Metni verilen genişlik ve satır sayısına sığdırır; satırları ve yazı boyunu döndürür
const memoT = new Map();
function fit(x, text, maxW, maxH, big, cy = null) { // cy verilirse satırlar halkanın içine de sığar
  const v = G.v, k = `${text}|${maxW | 0}|${maxH | 0}|${big | 0}|${cy == null ? '' : cy | 0}`; if (memoT.has(k)) return memoT.get(k); let out;
  for (let s = big; s >= 11; s -= 1) {
    x.font = `800 ${s}px ${FONT}`; let ok = false;
    for (const f of [1, .86, .72, .6]) { const W = maxW * f, L = []; ok = true; for (const par of String(text).split('\n')) { let c = ''; for (const w of par.split(' ')) { const q = c ? `${c} ${w}` : w; if (x.measureText(q).width > W && c) { L.push(c); c = w; } else c = q; if (x.measureText(w).width > W) ok = false; } L.push(c); }
      out = { s, L }; const lh = s * 1.16; if (L.length * lh > maxH) ok = false; if (ok && cy != null) L.forEach((l, i) => { const d = Math.abs(cy + (i - (L.length - 1) / 2) * lh - v.cy) + s * .4, r = v.R * .83; if (d >= r || x.measureText(l).width / 2 > Math.sqrt(r * r - d * d)) ok = false; }); if (ok) break; }
    if (ok) break;
  }
  if (memoT.size > 300) memoT.clear(); memoT.set(k, out); return out;
}
function text(x, t, cx, cy, maxW, maxH, big, col = '#FFF', o = {}) {
  if (!t) return; const f = fit(x, t, maxW, maxH, big, o.ring ? cy : null), lh = f.s * 1.16; x.font = `800 ${f.s}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; const y0 = cy - (f.L.length - 1) * lh / 2;
  f.L.forEach((l, i) => { if (o.fall > 0) { x.save(); let px = cx - x.measureText(l).width / 2; [...l].forEach((ch, q) => { const w = x.measureText(ch).width, h = ((q * 37 + i * 91) % 100) / 100, d = Math.max(0, o.fall - h * .5); x.save(); x.translate(px + w / 2, y0 + i * lh + Math.min(G.v.R * .5, d * d * 160)); x.rotate(Math.min(1.4, d) * (h - .5) * 2.4); x.fillText(ch, 0, 0); x.restore(); px += w; }); x.restore(); } else x.fillText(l, cx, y0 + i * lh); });
}
const circ = (x, a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const emo = (x, e, a, b, s) => { x.font = `${s}px system-ui, 'Apple Color Emoji', 'Noto Color Emoji', sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#FFF'; x.fillText(e, a, b + s * .05); };
const SK = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function face(u) {
  let c = G.faces.get(u); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 220; G.faces.set(u, c); const x = c.getContext('2d'); let h = 0; for (const ch of String(u)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  circ(x, 110, 110, 110, SK[h % SK.length]); x.fillStyle = '#FFF'; x.font = `700 104px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(nameOf(u) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR'), 110, 118);
  const s = faceHidden(u) ? '' : faceUrl(u); if (s) { const im = new Image(); im.onload = () => { x.save(); x.beginPath(); x.arc(110, 110, 110, 0, 7); x.clip(); x.drawImage(im, 0, 0, 220, 220); x.restore(); }; im.src = s; } return c;
}
function shape(x, s, a, b, r, c) {
  x.fillStyle = c; x.beginPath(); if (s === 'kare') x.roundRect(a - r * .85, b - r * .85, r * 1.7, r * 1.7, r * .14); else if (s === 'daire') x.arc(a, b, r, 0, 7); else if (s === 'üçgen') { x.moveTo(a, b - r); x.lineTo(a + r, b + r * .8); x.lineTo(a - r, b + r * .8); } else if (s === 'elmas') { x.moveTo(a, b - r * 1.1); x.lineTo(a + r * .8, b); x.lineTo(a, b + r * 1.1); x.lineTo(a - r * .8, b); } else if (s === 'yıldız') { for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + i * Math.PI / 5, z = i % 2 ? r * .46 : r * 1.08; x.lineTo(a + Math.cos(q) * z, b + Math.sin(q) * z); } } else { x.moveTo(a, b + r); x.bezierCurveTo(a - r * 1.7, b - r * .1, a - r * .9, b - r * 1.25, a, b - r * .42); x.bezierCurveTo(a + r * .9, b - r * 1.25, a + r * 1.7, b - r * .1, a, b + r); } x.closePath(); x.fill();
}
function item(x, it, a, b, s) {
  if (!it) return; if (it.dot) { circ(x, a, b, s * .62, it.dot); x.fillStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.ellipse(a - s * .2, b - s * .26, s * .2, s * .12, -.6, 0, 7); x.fill(); } else if (it.s) shape(x, it.s, a, b, s * .58, it.c); else if (it.e) emo(x, it.e, a, b, s * 1.2); else if (it.f) x.drawImage(face(it.f), a - s * .68, b - s * .68, s * 1.36, s * 1.36);
  else if (it.mix) { const r = s * .68; x.drawImage(face(it.mix[0]), 0, 0, 220, 110, a - r, b - r, r * 2, r); x.drawImage(face(it.mix[1]), 0, 110, 220, 110, a - r, b, r * 2, r); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2; x.setLineDash([5, 5]); x.beginPath(); x.moveTo(a - r, b); x.lineTo(a + r, b); x.stroke(); x.setLineDash([]); } else if (it.w != null) { const short = it.w.length < 6; text(x, it.fl ? `${it.w}. kat` : it.w, a, b, G.v.R * 1.4, s * 1.4, short ? s * .86 : s * .56, it.c || '#FFF', {}); }
}
// ---- düğme
const SKIN = { '': ['#F2694B', '#C93F24', '#8A2612'], baby: ['#FFC9A6', '#F0A57C', '#B8714C'], bomb: ['#4A5561', '#262E37', '#10151B'], fox: ['#F58A32', '#D8651A', '#8E3D0B'], ok: ['#5CCB7C', '#33A257', '#1B6B36'], bad: ['#E8473A', '#B52418', '#74130B'] };
const COLR = [['#F2694B', '#C93F24', '#8A2612'], ['#4EA6E8', '#2479BD', '#124B7A'], ['#9C78E0', '#6F4BB8', '#432A7A'], ['#3FBF9B', '#228F70', '#115444'], ['#F2A93B', '#CF8116', '#8A500A'], ['#EC6FA0', '#C24477', '#7E2349']];
function button(x, a, b, r, mood, o = {}) {
  const g = G, pal = o.skin ? SKIN[o.skin] : g.tur === 'patron' ? SKIN.bad : COLR[(g.round - 1) % COLR.length], d = (o.press ? .05 : .17) * r, up = o.press ? r * .12 : 0, y = b + up;
  x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(a, b + r * .3, r * 1.12, r * 1.02, 0, 0, 7); x.fill();
  circ(x, a, b + r * .16, r * 1.1, '#22364A'); circ(x, a, b + r * .12, r * 1.06, '#33506B'); circ(x, a, y + d, r * .95, pal[2]);
  const q = x.createRadialGradient(a - r * .3, y - r * .45, r * .1, a, y, r * 1.05); q.addColorStop(0, pal[0]); q.addColorStop(1, pal[1]); circ(x, a, y, r * .95, q);
  if (o.skin === 'fox') { x.fillStyle = pal[1]; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(a + s * r * .82, y - r * .4); x.lineTo(a + s * r * .72, y - r * 1.2); x.lineTo(a + s * r * .2, y - r * .85); x.fill(); } x.fillStyle = '#FFF1E0'; x.beginPath(); x.ellipse(a, y + r * .42, r * .55, r * .4, 0, 0, 7); x.fill(); }
  if (o.skin === 'bomb' && o.fuse != null) { const l = Math.max(0, o.fuse), sx = a + r * .3, sy = y - r * .88; x.fillStyle = '#5C6873'; x.beginPath(); x.roundRect(sx - r * .16, sy - r * .1, r * .32, r * .2, 5); x.fill(); x.strokeStyle = '#D9C09A'; x.lineWidth = 5; x.lineCap = 'round'; const P = (k) => [sx + k * r * .85, sy - Math.sin(k * 2.2) * r * .42]; x.beginPath(); x.moveTo(sx, sy); for (let k = 0; k <= l; k += .05) x.lineTo(...P(k)); x.stroke(); const [fx, fy] = P(l); circ(x, fx, fy, 9 + rnd(0, 5), '#FFB13C'); circ(x, fx, fy, 5, '#FFF6D0'); }
  if (o.skin === 'baby') { x.strokeStyle = pal[2]; x.lineWidth = r * .05; x.lineCap = 'round'; x.beginPath(); x.arc(a, y - r * .86, r * .12, 0, 4.4); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.ellipse(a - r * .34, y - r * .58, r * .3, r * .13, -.5, 0, 7); x.fill();
  // yüz
  const ex = r * .32, ey = y - r * .1, t = g.time, wink = (g.blink < .12), L = o.look || [0, 0], dark = o.skin === 'bomb' ? '#FFF' : '#2A1610'; x.lineCap = 'round'; x.lineJoin = 'round';
  const eye = (s, k) => { const cx = a + s * ex; if (k === 'c' || wink) { x.strokeStyle = dark; x.lineWidth = r * .06; x.beginPath(); x.arc(cx, ey - r * .02, r * .13, .3, Math.PI - .3); x.stroke(); } else if (k === 'h') { x.strokeStyle = dark; x.lineWidth = r * .07; x.beginPath(); x.arc(cx, ey + r * .08, r * .14, Math.PI + .3, -.3); x.stroke(); } else { circ(x, cx, ey, r * .17, '#FFF'); circ(x, cx + L[0] * r * .08, ey + L[1] * r * .07, r * .09, '#1C1210'); circ(x, cx + L[0] * r * .08 + r * .03, ey + L[1] * r * .07 - r * .035, r * .03, '#FFF'); } };
  const brow = (s, a1, up2) => { x.strokeStyle = dark; x.lineWidth = r * .07; x.beginPath(); x.moveTo(a + s * (ex - r * .17), ey - r * .27 - up2 + a1 * r); x.lineTo(a + s * (ex + r * .17), ey - r * .27 - up2 - a1 * r); x.stroke(); };
  const mouth = (f) => { x.strokeStyle = dark; x.lineWidth = r * .065; f(); }; const my = y + r * .36, smile = (w, h) => mouth(() => { x.beginPath(); x.moveTo(a - w * r, my); x.quadraticCurveTo(a, my + h * r, a + w * r, my); x.stroke(); });
  if (mood === 'uyku') { eye(-1, 'c'); eye(1, 'c'); circ(x, a, my, r * .07, dark); } else if (mood === 'gülüş') { eye(-1, 'h'); eye(1, 'h'); const o2 = .2 + .06 * Math.sin(t * 24); x.fillStyle = '#5A130B'; x.beginPath(); x.moveTo(a - r * .36, my - r * .08); x.quadraticCurveTo(a, my - r * .02, a + r * .36, my - r * .08); x.quadraticCurveTo(a + r * .26, my + r * o2 * 1.7, a, my + r * o2 * 1.7); x.quadraticCurveTo(a - r * .26, my + r * o2 * 1.7, a - r * .36, my - r * .08); x.fill(); x.fillStyle = '#FF8E86'; x.beginPath(); x.ellipse(a, my + r * o2 * 1.15, r * .16, r * .09, 0, 0, 7); x.fill(); } else if (mood === 'mutlu') { eye(-1); eye(1); brow(-1, 0, r * .04); brow(1, 0, r * .04); smile(.32, .34); } else if (mood === 'kızgın') { eye(-1); eye(1); brow(-1, .09, -r * .04); brow(1, .09, -r * .04); mouth(() => { x.beginPath(); x.moveTo(a - r * .26, my + r * .1); x.quadraticCurveTo(a, my - r * .14, a + r * .26, my + r * .1); x.stroke(); }); } else if (mood === 'üzgün') { eye(-1); eye(1); brow(-1, -.08, 0); brow(1, -.08, 0); mouth(() => { x.beginPath(); x.moveTo(a - r * .2, my + r * .12); x.quadraticCurveTo(a, my - r * .06, a + r * .2, my + r * .12); x.stroke(); }); const k = (t * .9) % 1; x.globalAlpha = 1 - k; circ(x, a - ex, ey + r * (.2 + k * .5), r * .06, '#8CD3FF'); x.globalAlpha = 1; } else if (mood === 'yalan') { L[0] = Math.sin(t * 2.2) > 0 ? 1 : -1; eye(-1); eye(1); brow(1, 0, r * .12); mouth(() => { x.beginPath(); for (let i = 0; i <= 8; i++) x.lineTo(a - r * .26 + i * r * .065, my + (i % 2 ? r * .05 : 0)); x.stroke(); }); circ(x, a + r * .7, y - r * .35 + ((t * .5) % 1) * r * .4, r * .06, '#8CD3FF'); } else if (mood === 'terli') { eye(-1); eye(1); brow(-1, -.05, r * .05); brow(1, -.05, r * .05); smile(.2, -.06); for (const s of [-1, 1]) { const k = (t * .8 + (s > 0 ? .5 : 0)) % 1; x.globalAlpha = 1 - k; circ(x, a + s * r * .72, y - r * .3 + k * r * .6, r * .065, '#8CD3FF'); } x.globalAlpha = 1; } else if (mood === 'kırp') { eye(-1); eye(1, Math.sin(t * 7) > 0 ? 'c' : ''); smile(.24, .2); } else if (mood === 'düz') { eye(-1); eye(1); smile(.2, 0); } else { eye(-1); eye(1); brow(1, 0, r * .07); smile(.25, .14); }
}
// ---- halka ve içi
function ring(x, g) {
  const v = g.v, R = v.R, w = R * .105; circ(x, v.cx, v.cy, R - w * .5, 'rgba(8,18,30,.72)');
  for (let i = 0; i < SEG; i++) { const a0 = -Math.PI / 2 + i / SEG * Math.PI * 2 + .022, a1 = a0 + Math.PI * 2 / SEG - .044, on = i < g.fill - .3; x.strokeStyle = on ? `hsl(${150 - 110 * i / SEG}, 72%, 58%)` : 'rgba(255,255,255,.13)'; x.lineWidth = w; x.lineCap = 'butt'; x.beginPath(); x.arc(v.cx, v.cy, R - w * .5, a0, a1); x.stroke(); }
  for (const b of g.bonus) { const a = -Math.PI / 2 + (b.at + .5) / SEG * Math.PI * 2, px = v.cx + Math.cos(a) * (R - w * .5), py = v.cy + Math.sin(a) * (R - w * .5), s = w * (b.got ? 1.1 : 1.5 + .14 * Math.sin(g.time * 5)); if (b.got) continue; circ(x, px, py, s * .72, '#16283A'); x.strokeStyle = '#FFD27A'; x.lineWidth = 2; x.stroke(); if (b.k === 'x2') { x.fillStyle = '#FFD27A'; x.font = `800 ${s * .72}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×2', px, py + 1); } else emo(x, BON[b.k][0], px, py, s * .82); }
  if (g.mode === 'task' && !['gizli', 'cnt0', 'fuse', 'cnt', 'ring'].includes(g.task.vis)) { const k = Math.max(0, 1 - g.t / g.task.lim); x.strokeStyle = k < .28 ? '#FF6A55' : 'rgba(255,255,255,.55)'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(v.cx, v.cy, R - w * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); x.stroke(); }
}
function meter(x, j, a, b, w, h) { x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.roundRect(a - w / 2, b - h / 2, w, h, h / 2); x.fill(); x.save(); x.clip(); x.fillStyle = '#3FC46A'; x.fillRect(a - w / 2 + w * j.lo, b - h / 2, w * (j.hi - j.lo), h); if (j.v != null) { x.fillStyle = 'rgba(255,210,122,.92)'; x.fillRect(a - w / 2, b - h * .22, w * Math.min(1, j.v), h * .44); } x.restore(); }
function visual(x, g, j) {
  const v = g.v, R = v.R, cx = v.cx, y = v.cy + R * .28, t = g.t, s = R * .52; let top = v.cy - R * .4, mh = R * .56; // üst: komut, alt: resim
  const say = (o = {}) => text(x, j.say, cx, o.y ?? top, R * (o.w || 1.36), o.h || mh, o.big || R * .2, '#FFF', { ring: 1, fall: j.mod === 'dus' ? Math.max(0, t - 1.05) : 0 }), sub = (tx, yy = v.cy + R * .63) => text(x, tx, cx, yy, R * 1.25, R * .26, R * .115, 'rgba(255,255,255,.85)', { ring: 1 });
  if (j.kind === 'stream') {
    if (j.memo && t < j.lead) { say(); if (t < j.lead - .25) item(x, j.memo, cx, y, s); return; } const i = j.idx(t); say({ big: R * .18, h: R * .56, y: v.cy - R * .42 }); if (i >= 0 && j.items[i]) { const q = (t - j.lead) % j.each; if (j.blink && q < .13) return; const z = Math.min(1, .7 + q * 3); x.save(); x.translate(cx, y); x.scale(z, z); item(x, j.items[i], 0, 0, s); x.restore(); } else if (!j.memo) for (let q = 0; q < 3; q++) circ(x, cx + (q - 1) * R * .16, y, R * .035, `rgba(255,255,255,${.25 + .5 * (Math.floor(t * 5) % 3 === q)})`);
  } else if (j.kind === 'taps') {
    if (j.show) { say({ big: R * .17 }); const i = Math.floor((t - j.show.lead) / j.show.ea), q = (t - j.show.lead) % j.show.ea; if (i >= 0 && i < j.show.it.length) { if (q > .1) item(x, j.show.it[i], cx, y, s); } else if (i >= 0) emo(x, '❓', cx, y, s); } else if (j.face) { x.drawImage(face(j.face), cx - s * .55, v.cy - R * .72, s * 1.1, s * 1.1); say({ y: v.cy + R * .16, h: R * .5 }); if (j.n > 1) dots(); } else { say({ y: v.cy - (j.n > 1 || j.sub ? R * .12 : 0), h: R * .85, big: R * .24 }); if (j.n > 1) dots(); }
    if (j.sub) sub(j.sub);
  } else if (j.kind === 'no') {
    if (j.fake) { const w = R * 1.24, h = R * .82; x.fillStyle = '#F4F6F9'; x.beginPath(); x.roundRect(cx - w / 2, v.cy - h / 2, w, h, 18); x.fill(); text(x, j.say, cx, v.cy - h * .22, w * .86, h * .34, R * .15, '#1B2A38'); x.fillStyle = '#2F7FE0'; x.beginPath(); x.roundRect(cx - w * .43, v.cy + h * .08, w * .86, h * .3, 12); x.fill(); text(x, j.fake, cx, v.cy + h * .235, w * .8, h * .26, R * .1, '#FFF'); } else { say({ y: v.cy - (j.e || j.sub ? R * .26 : 0), h: R * (j.e ? .6 : .85), big: R * .24 }); if (j.e) emo(x, j.e, cx, v.cy + R * .36, s * .95); if (j.sub) sub(j.sub); }
  } else if (j.kind === 'gauge') {
    say({ y: v.cy - R * .46, h: R * .4 }); if (j.vis === 'gizli') { emo(x, '🤐', cx, v.cy + R * .16, s); sub(j.sub, v.cy + R * .62); return; }
    if (j.vis === 'bal') { const r = s * (.2 + j.v * .5); x.fillStyle = '#F07AA5'; x.beginPath(); x.ellipse(cx, v.cy + R * .06, r, r * 1.15, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(cx - r * .35, v.cy + R * .06 - r * .45, r * .16, r * .28, .5, 0, 7); x.fill(); } else if (j.vis === 'cay') glass(x, cx, v.cy + R * .04, s * .58, j.v); else emo(x, j.e, cx + (g.held && !g.block ? rnd(-2, 2) : 0), v.cy + R * .06, s * (.76 + j.v * .26));
    meter(x, j, cx, v.cy + R * .46, R * 1.16, R * .13); sub(j.sub, v.cy + R * .65);
  } else if (j.kind === 'zone') {
    say({ y: v.cy - R * .5, h: R * .32 }); const p = j.pos(t), yy = v.cy + R * (j.vis === 'orbit' ? .15 : .2); if (j.vis === 'orbit') { const r = R * .39; x.lineCap = 'butt'; x.lineWidth = R * .11; x.strokeStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.arc(cx, yy, r, 0, 7); x.stroke(); x.strokeStyle = '#3FC46A'; x.beginPath(); x.arc(cx, yy, r, j.lo * 6.283 - 1.571, j.hi * 6.283 - 1.571); x.stroke(); const a = p * 6.283 - 1.571; circ(x, cx + Math.cos(a) * r, yy + Math.sin(a) * r, R * .075, '#FFF'); if (j.hits > 1) text(x, `${j.h}/${j.hits}`, cx, yy, R * .5, R * .3, R * .17); } else if (j.vis === 'ball') { const gy = yy + R * .4; x.fillStyle = '#3FC46A'; x.beginPath(); x.roundRect(cx - R * .5, gy, R, R * .06, 5); x.fill(); emo(x, j.e, cx, gy - R * .11 - p * R * .62, R * .24); } else { x.fillStyle = 'rgba(255,255,255,.16)'; const w = R * 1.3; x.beginPath(); x.roundRect(cx - w / 2, yy, w, R * .13, 9); x.fill(); x.fillStyle = '#3FC46A'; x.beginPath(); x.roundRect(cx - w / 2 + w * j.lo, yy, w * (j.hi - j.lo), R * .13, 7); x.fill(); const mx = cx - w / 2 + w * p; x.fillStyle = '#FFF'; x.fillRect(mx - 2, yy - R * .05, 4, R * .23); emo(x, j.e, mx, yy - R * .17, R * .22); if (j.hits > 1) sub(`${j.h}/${j.hits} kere`, v.cy + R * .55); else if (j.sub) sub(j.sub); }
    if (j.hits > 1 && j.vis === 'orbit') sub(j.sub, v.cy + R * .71);
  } else if (j.kind === 'react') {
    say({ y: v.cy - R * .47, h: R * .42 }); if (j.vis === 'fuse') { emo(x, t > j.at ? '😱' : '💣', cx, y, s); return; } if (j.vis === 'cnt' || j.vis === 'cnt0') { const el = Math.floor(t / j.sp), n = j.n - el, hide = j.vis === 'cnt0' && el >= 2; text(x, hide ? '?' : String(Math.max(0, n)), cx, y, R, R * .8, R * .55, n <= 0 && !hide ? '#7BE08A' : '#FFF'); return; } if (j.vis === 'ring') { const q = t - .9, on = q >= 0 && (q % .95) < .5 && q < j.n * .95; x.save(); x.translate(cx, y); if (on) x.rotate(Math.sin(t * 46) * .16); emo(x, '📱', 0, 0, s); x.restore(); if (on) text(x, 'ZIRR!', cx, v.cy + R * .72, R, R * .2, R * .14, '#FFD27A'); return; }
    const st = j.stage(t), z = j.st[st] || j.st.pre, k = st === 'go' ? 1.2 : 1; emo(x, z[0], cx, v.cy + R * .18, s * k); text(x, z[1], cx, v.cy + R * .62, R * 1.15, R * .26, st === 'go' ? R * .18 : R * .12, st === 'go' ? '#7BE08A' : '#FFF');
  } else if (j.kind === 'rhythm') {
    const L = t < j.lead; say({ y: v.cy - R * .34, h: R * .56, big: R * .19 }); if (j.hear) { if (L) { emo(x, '🔊', cx, y, s * .9); return; } } const n = j.want.length, w = R * .26, x0 = cx - (n - 1) * w / 2; for (let i = 0; i < n; i++) { const dn = i < j.got.length, c = dn ? '#7BE08A' : 'rgba(255,255,255,.35)', ch = j.hear && !dn ? '?' : j.want[i]; if (ch === '?' || j.rev && !dn) circ(x, x0 + i * w, y, R * .045, c); else if (ch === '.') circ(x, x0 + i * w, y, R * .055, c); else { x.fillStyle = c; x.beginPath(); x.roundRect(x0 + i * w - R * .1, y - R * .045, R * .2, R * .09, R * .045); x.fill(); } }
  } else if (j.kind === 'beat') {
    say({ y: v.cy - R * .46, h: R * .42 }); const nx = Math.ceil((t - j.t0) / j.T), to = j.at(nx) - t, q = Math.max(0, Math.min(1, to / j.T)), hot = 1 + .3 * Math.max(0, 1 - Math.abs(((t - j.t0) / j.T) - Math.round((t - j.t0) / j.T)) * 6); emo(x, j.e, cx, y - R * .02, s * .8 * hot); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 3; x.beginPath(); x.arc(cx, y - R * .02, R * (.27 + q * .2), 0, 7); x.stroke(); text(x, nx <= 0 && t < j.t0 - j.T * .5 ? 'Dinle…' : `${j.h}/${j.n}`, cx, v.cy + R * .76, R, R * .16, R * .11, '#FFD27A');
  } else if (j.kind === 'phase') { const st = j.step(t); emo(x, j.e, cx, v.cy + R * .3 + Math.sin(t * 5) * 4, s * .9); text(x, st.w, cx, v.cy - R * .32, R * 1.36, R * .6, R * .22, st.dn ? '#7BE08A' : '#FFB08A'); } else if (j.kind === 'sneak') {
    say({ y: v.cy - R * .52, h: R * .3, big: R * .15 }); const e = j.eye(t), [, who, run, goal] = j.e, yy = v.cy - R * .1; x.save(); x.translate(cx, yy); x.globalAlpha = e === 0 ? .45 : 1; if (e === 1) x.rotate(Math.sin(t * 30) * .1); emo(x, who, 0, 0, s * (e === 2 ? .85 : .7)); x.restore(); text(x, ['Bakmıyor', 'Dönüyor…', 'BAKIYOR!'][e], cx, yy + R * .29, R, R * .18, R * .12, ['#7BE08A', '#FFD27A', '#FF6A55'][e]); const w = R * 1.12, y2 = v.cy + R * .46; x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(cx - w / 2, y2 + R * .1, w, 4); emo(x, goal, cx + w / 2, y2, R * .2); emo(x, run, cx - w / 2 + (w - R * .2) * j.p, y2 - (g.held && !g.block ? Math.abs(Math.sin(t * 16)) * 6 : 0), R * .2); sub(j.sub, v.cy + R * .69);
  } else if (j.kind === 'spot') say({ y: v.cy, h: R, big: R * .22 }); else if (j.kind === 'risk') { say({ y: v.cy - R * .46, h: R * .3 }); emo(x, j.e, cx, v.cy - R * .02, s * .85); if (j.mode === 'greed') text(x, `+${Math.floor(j.v / .3) * 10}`, cx, v.cy + R * .37, R, R * .22, R * .2, '#FFD27A'); sub(j.sub, v.cy + R * .6); }
  function dots() { const n = j.n, w = Math.min(R * .13, R * 1.2 / n), x0 = cx - (n - 1) * w / 2; for (let i = 0; i < n; i++) circ(x, x0 + i * w, v.cy + R * (j.sub ? .5 : .55), w * .3, i < j.c ? '#7BE08A' : 'rgba(255,255,255,.28)'); }
}
function glass(x, a, b, s, v) { // ince belli
  const P = () => { x.beginPath(); x.moveTo(a - s * .5, b - s * .8); x.quadraticCurveTo(a - s * .3, b - s * .1, a - s * .42, b + s * .25); x.quadraticCurveTo(a - s * .5, b + s * .7, a - s * .25, b + s * .75); x.lineTo(a + s * .25, b + s * .75); x.quadraticCurveTo(a + s * .5, b + s * .7, a + s * .42, b + s * .25); x.quadraticCurveTo(a + s * .3, b - s * .1, a + s * .5, b - s * .8); x.closePath(); };
  x.save(); P(); x.fillStyle = 'rgba(255,255,255,.14)'; x.fill(); x.clip(); x.fillStyle = `hsl(${32 - v * 26}, 88%, ${56 - v * 36}%)`; const h = s * 1.55 * Math.min(1, .15 + v); x.fillRect(a - s, b + s * .75 - h, s * 2, h); x.restore(); P(); x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = 2.5; x.stroke(); x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(a, b + s * .84, s * .72, s * .1, 0, 0, 7); x.fill();
}
function draw(g, dt) {
  const v = g.v; if (!v) return; const x = g.cx || (g.cx = $('#em-cv').getContext('2d')), j = g.mode === 'task' || g.mode === 'res' ? g.task : null; g.blink -= dt; if (g.blink < 0) g.blink = rnd(1.6, 4); g.shake = Math.max(0, (g.shake || 0) - dt);
  const jx = rnd(-1, 1) * g.shake * 22, jy = rnd(-1, 1) * g.shake * 22; x.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); const dark = g.mode === 'task' && j?.dark && g.t > 1.1;
  const h0 = g.tur === 'patron' ? 356 : g.tur === 'yalan' ? 275 : g.tur === 'ters' ? 165 : 208 + (g.round * 9) % 40, bg = x.createLinearGradient(0, 0, 0, v.h); bg.addColorStop(0, `hsl(${h0}, 48%, 20%)`); bg.addColorStop(1, `hsl(${h0 + 14}, 52%, 11%)`); x.fillStyle = bg; x.fillRect(0, 0, v.w, v.h);
  x.save(); x.translate(v.bx, v.by); x.fillStyle = 'rgba(255,255,255,.026)'; for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); if (i === 0) x.rotate(g.time * .06); x.beginPath(); x.moveTo(0, 0); x.lineTo(v.h, -v.h * .13); x.lineTo(v.h, v.h * .13); x.fill(); } x.restore();
  x.save(); x.translate(jx, jy); ring(x, g);
  x.save(); if (g.mode === 'task') { const m = j.mod; if (m === 'ters') { x.translate(v.cx, v.cy); x.rotate(Math.PI); x.translate(-v.cx, -v.cy); } else if (m === 'sal') x.translate(rnd(-5, 5), rnd(-5, 5)); else if (m === 'kay') x.translate(Math.sin(g.t * 4.2) * v.R * .13, 0); else if (m === 'kor') x.globalAlpha = (g.t % 1.15) > .82 && g.t > .8 ? .05 : 1; visual(x, g, j); } else if (g.mode === 'res') { const k = Math.min(1, g.mt / .12), r = g.res; x.translate(v.cx, v.cy); x.scale(.7 + .3 * k, .7 + .3 * k); x.translate(-v.cx, -v.cy); text(x, r.t, v.cx, v.cy - v.R * .06, v.R * 1.4, v.R * .8, r.ok ? v.R * .26 : v.R * .24, r.ok ? '#7BE08A' : '#FF8A78'); text(x, r.s, v.cx, v.cy + v.R * .48, v.R * 1.2, v.R * .3, r.ok ? v.R * .2 : v.R * .15, r.ok ? '#FFD27A' : 'rgba(255,255,255,.8)'); } else if (g.mode === 'ann') { const a = g.ann; if (a.f) x.drawImage(face(a.f), v.cx - v.R * .26, v.cy - v.R * .74, v.R * .52, v.R * .52); text(x, a.a, v.cx, v.cy - v.R * (a.f ? 0 : .14), v.R * 1.4, v.R * .55, v.R * .27, '#FFD27A', { ring: 1 }); text(x, a.b, v.cx, v.cy + v.R * .4, v.R * 1.25, v.R * .42, v.R * .14, '#FFF', { ring: 1 }); } x.restore();
  // düğme(ler)
  const pr = g.held, L = g.held ? [Math.max(-1, Math.min(1, g.px)), Math.max(-1, Math.min(1, g.py))] : [Math.sin(g.time * .8) * .5, -.55];
  if (g.mode === 'task' && j.kind === 'spot') { if (!dark) j.b(g.t).forEach((q) => button(x, v.bx + q.x * v.br, v.by + q.y * v.br, q.r * v.br, j.look === 'kırpan' ? (q.real ? 'kırp' : 'düz') : j.look === 'gülen' ? (q.real ? 'mutlu' : 'kızgın') : j.dark ? 'uyku' : j.move ? 'gülüş' : 'üzgün', { press: false, look: L })); } else { let m = g.mood; if (g.mode === 'task' && j.vis === 'sleep') m = g.t >= j.at ? 'üzgün' : 'uyku'; const pulse = g.mode === 'task' && j.kind === 'rhythm' && j.hear && g.t < j.lead; button(x, v.bx + (m === 'gülüş' ? Math.sin(g.time * 30) * 2 : g.tur === 'patron' ? rnd(-1.5, 1.5) : 0), v.by, v.br * (pulse ? 1.03 : 1), m, { press: pr, look: L, skin: g.mode === 'res' && !g.res.ok && j?.skin === 'bomb' ? 'bad' : j?.skin, fuse: j?.vis === 'fuse' ? 1 - g.t / j.at : null }); }
  x.restore(); if (dark) { const q = x.createLinearGradient(0, v.y0 - 20, 0, v.y0 + 20); q.addColorStop(0, 'rgba(3,6,10,0)'); q.addColorStop(1, 'rgba(3,6,10,.97)'); x.fillStyle = q; x.fillRect(0, v.y0 - 20, v.w, v.h); }
  g.fx = g.fx.filter((f) => (f.l -= dt) > 0); for (const f of g.fx) { f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt; x.globalAlpha = Math.min(1, f.l * 3); x.fillStyle = f.c; x.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r); } x.globalAlpha = 1;
  const p = g.pops[0]; if (p) { p.l -= dt; if (p.l <= 0) g.pops.shift(); const y = v.y0 + 14 - (1.5 - p.l) * 8, w = Math.min(v.w - 30, 240); x.globalAlpha = Math.min(1, p.l * 3); x.fillStyle = 'rgba(8,16,26,.85)'; x.beginPath(); x.roundRect(v.cx - w / 2, y - 17, w, 34, 17); x.fill(); text(x, p.t, v.cx, y + 1, w - 20, 26, 17, p.c); x.globalAlpha = 1; }
  if (g.x2 > g.time && g.mode !== 'over') text(x, `×2 · ${Math.ceil(g.x2 - g.time)} sn`, v.w - 44, v.y0 + 8, 80, 20, 14, '#FFD27A'); if (g.slow > 0) text(x, `⏱️ ${g.slow}`, 34, v.y0 + 8, 60, 20, 14, '#9ADBFF');
}
