// Hızlı oyun: ana sayfada, alt menünün sağ üstündeki hareketli düğme. Yılan ya da Tuğla kırma;
// seçilince kelime kutusunun altından alt menünün üstüne kadar olan aralıkta hemen başlar.
// Oyun sırasında o aralıktaki kartlar ve düğme gizlenir, bildirim açılmaz. Grup rekoru sunucuda tutulur (044).
// Bütün etkin üyelerde görünür.
import { S, esc, avatar, toast, rpc, me, nameOf, activeMembers, faceUrl } from './app.js';

// Düğmenin içinde iki küçük çizim var; dakikada bir yer değiştirirler (bir tuğla kırma, bir yılan). Saate bağlıdır:
// ana sayfa yeniden çizilse de baştan başlamaz.
const ICON_BRICK = `<svg class="qg-i qg-ia" viewBox="0 0 30 30" aria-hidden="true"><g fill="#FFD27A"><rect x="3" y="4" width="7" height="4" rx="1"/><rect class="qg-b1" x="11.5" y="4" width="7" height="4" rx="1"/><rect x="20" y="4" width="7" height="4" rx="1"/></g>
  <g fill="#E8855F"><rect class="qg-b2" x="3" y="9.5" width="7" height="4" rx="1"/><rect x="11.5" y="9.5" width="7" height="4" rx="1"/><rect x="20" y="9.5" width="7" height="4" rx="1"/></g>
  <circle class="qg-ball" cx="15" cy="22" r="2.2" fill="#fff"/><rect class="qg-pad" x="9" y="25.5" width="12" height="2.6" rx="1.3" fill="#fff"/></svg>`;
const ICON_SNAKE = `<svg class="qg-i qg-ib" viewBox="0 0 30 30" aria-hidden="true"><path class="qg-sn" d="M4 22c5 0 5-8 10-8s5 8 10 8M4 22c5 0 5-8 10-8" fill="none" stroke="#7BE08A" stroke-width="4" stroke-linecap="round" stroke-dasharray="26 18"/><circle class="qg-fd" cx="23" cy="8" r="2.6" fill="#FF7A59"/></svg>`;
const iconHtml = () => `<span class="qg-ic" style="--qd:-${(Date.now() / 1000 % 120).toFixed(1)}s">${ICON_BRICK}${ICON_SNAKE}</span>`;
const GAMES = { yilan: ['🐍', 'Yılan', 'Kaydırarak yönlendir'], tugla: ['🧱', 'Tuğla kırma', 'Raketi sürükle'] };
const Q = { rec: null, recAt: 0, mode: null, el: null, raf: 0, stop: null, score: 0, beat: 0, paused: false, over: false };

const allowed = () => S.ctx.status === 'active';
const onHome = () => S.view === 'main' && S.tab === 'home';
const rotated = () => /\brot-[lr]\b/.test(document.documentElement.className);
export const isPlaying = () => !!Q.mode;

// ---- düğme ve seçim penceresi
export function mountFab() {
  if (!allowed() || !onHome()) return;
  const scr = document.querySelector('#app > .screen'); if (!scr || scr.querySelector('#qg-fab')) return;
  const b = document.createElement('button');
  b.id = 'qg-fab'; b.className = 'qg-fab'; b.setAttribute('aria-label', 'Hızlı oyun'); b.innerHTML = iconHtml();
  scr.appendChild(b);
  b.onclick = (e) => { e.stopPropagation(); togglePicker(); };
  loadRecords();
}
function loadRecords(force) {
  if (!force && Date.now() - Q.recAt < 60000) return Promise.resolve(Q.rec);
  Q.recAt = Date.now();
  return rpc('quick_records').then((r) => { Q.rec = r || {}; drawPicker(); drawHud(); return Q.rec; }).catch(() => Q.rec);
}
const recHtml = (g) => {
  const r = Q.rec?.[g];
  if (!r || !r.user_id) return '<span class="qg-rec none">Rekor yok<br>ilk sen kır</span>';
  return `<span class="qg-rec"><small>REKOR</small><span>${avatar(nameOf(r.user_id), r.user_id)}<b>${r.score}</b></span></span>`;
};
function drawPicker() {
  const p = document.getElementById('qg-pick'); if (!p) return;
  p.innerHTML = Object.entries(GAMES).map(([k, [e, t, d]]) => `<button data-qg="${k}"><em>${e}</em><span class="g"><b>${t}</b><span>${d}</span></span>${recHtml(k)}</button>`).join('');
  p.querySelectorAll('[data-qg]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); start(b.dataset.qg); });
}
function closePicker() { document.getElementById('qg-pick')?.remove(); document.removeEventListener('pointerdown', outside, true); }
function outside(e) { if (!e.target.closest?.('#qg-pick, #qg-fab')) closePicker(); }
function togglePicker() {
  if (document.getElementById('qg-pick')) { closePicker(); return; }
  const scr = document.querySelector('#app > .screen'); if (!scr) return;
  const p = document.createElement('div'); p.id = 'qg-pick'; p.className = 'qg-pick';
  scr.appendChild(p); drawPicker();
  document.addEventListener('pointerdown', outside, true);
  loadRecords(true);
}

// ---- oyun alanı
function start(mode) {
  closePicker();
  if (rotated()) { toast('Oynamak için telefonu dik tut'); return; }
  const card = document.getElementById('word-card') || document.querySelector('.home-top');
  const bar = document.querySelector('#app .tabbar');
  const app = document.getElementById('app');
  if (!card || !bar) return;
  if (app) app.scrollTop = 0;
  window.scrollTo(0, 0);
  const top = Math.round(card.getBoundingClientRect().bottom + 10), bottom = Math.round(window.innerHeight - bar.getBoundingClientRect().top + 8);
  if (window.innerHeight - top - bottom < 220) { toast('Bu ekranda oyun için yer yok'); return; }
  end(true);
  const sh = Q.shield = document.createElement('div'); sh.id = 'qg-shield'; sh.className = 'qg-shield';
  document.body.appendChild(sh);
  const el = Q.el = document.createElement('div');
  el.id = 'qg'; el.className = 'qg-play'; el.style.top = `${top}px`; el.style.bottom = `${bottom}px`;
  el.innerHTML = `<div class="qg-hud"><span class="qg-sc">Puan <b id="qg-sc">0</b></span><span class="qg-hr" id="qg-hr"></span><span class="grow"></span><button id="qg-x" aria-label="Oyunu kapat">✕</button></div>
    <canvas id="qg-cv"></canvas><div class="qg-ov" id="qg-ov"></div>`;
  document.body.appendChild(el);
  document.body.classList.add('qg-on');
  el.querySelector('#qg-x').onclick = () => close();
  Q.mode = mode; Q.score = 0; Q.over = false; Q.paused = false;
  drawHud();
  rpc('quick_start', { p_game: mode }).catch(() => {});
  beat(); clearInterval(Q.beat); Q.beat = setInterval(beat, 20000);
  document.addEventListener('visibilitychange', onVis);
  Q.w0 = window.innerWidth; window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize);
  run();
}
// Oyun açıkken sunucu telefona bildirim göndermez (kaçanlar zil kutusunda birikir)
function beat() { if (Q.mode && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: 'hizli' }).catch(() => {}); }
// Telefon yan çevrilirse ya da ekran boyutu değişirse alan artık doğru yerde değildir: oyun kapanır
function onResize() { if (Q.mode) setTimeout(() => { if (Q.mode && (rotated() || Math.abs(window.innerWidth - Q.w0) > 40)) close(); }, 400); }
function onVis() { if (document.hidden && Q.mode && !Q.over) pause(); }
function drawHud() {
  const h = document.getElementById('qg-hr'); if (!h || !Q.mode) return;
  const r = Q.rec?.[Q.mode];
  h.innerHTML = r && r.user_id ? `<small>REKOR</small>${avatar(nameOf(r.user_id), r.user_id)}<b>${r.score}</b>` : '<small>REKOR YOK</small>';
}
function setScore(v) { Q.score = v; const s = document.getElementById('qg-sc'); if (s) s.textContent = v; }
function overlay(html) { const o = document.getElementById('qg-ov'); if (!o) return null; o.innerHTML = html; o.classList.add('on'); return o; }
function pause() {
  if (Q.paused || Q.over) return; Q.paused = true;
  const o = overlay('<h3>Duraklatıldı</h3><div><button class="p" id="qg-go">Devam et</button><button class="s" id="qg-cl">Kapat</button></div>');
  if (o) { o.querySelector('#qg-go').onclick = () => { o.classList.remove('on'); Q.paused = false; Q.resume?.(); }; o.querySelector('#qg-cl').onclick = () => close(); }
}
function gameOver() {
  if (Q.over) return; Q.over = true;
  cancelAnimationFrame(Q.raf); Q.raf = 0;
  const mode = Q.mode, score = Q.score, old = Q.rec?.[mode]?.score || 0, mine = Q.rec?.['my_' + mode] || 0;
  const nr = score > old ? '<span class="nr">Yeni rekor! 🎉</span>' : score > mine && score > 0 ? '<span class="nr">Kendi en iyin</span>' : '';
  const o = overlay(`<h3>Oyun bitti</h3><p><b>${score}</b> puan</p>${nr}<div><button class="p" id="qg-again">Tekrar</button><button class="s" id="qg-cl">Kapat</button></div>`);
  if (o) { o.querySelector('#qg-again').onclick = () => start(mode); o.querySelector('#qg-cl').onclick = () => close(); }
  navigator.vibrate?.(score > old ? [30, 50, 30] : 25);
  if (score > 0) rpc('quick_score', { p_game: mode, p_score: score }).then((r) => { if (r) { Q.rec = r; Q.recAt = Date.now(); drawHud(); } }).catch(() => {});
}
function end(silent) {
  cancelAnimationFrame(Q.raf); Q.raf = 0;
  try { Q.stop?.(); } catch (_) { /* */ } Q.stop = null; Q.resume = null;
  clearInterval(Q.beat); Q.beat = 0;
  document.removeEventListener('visibilitychange', onVis);
  window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize);
  Q.el?.remove(); Q.el = null; Q.shield?.remove(); Q.shield = null;
  const was = Q.mode; Q.mode = null;
  document.body.classList.remove('qg-on');
  if (was && !silent) rpc('set_presence_place', { p_place: null }).catch(() => {});
}
export function close() { closePicker(); end(false); }
// Ana sayfadan çıkıldıysa (başka sekme, oyun ekranı…) ya da telefon yan çevrildiyse oyun kapanır
export function sync() {
  if (Q.mode && (!onHome() || rotated())) close();
  if (!onHome()) closePicker();
}

// Kişinin fotoğrafından küçük yuvarlak: bir kez hazırlanır, oyun her karede yalnız bu hazır kopyayı çizer (yavaşlatmaz).
// Fotoğrafı yoksa (ya da yüklenene kadar) renkli zeminde baş harfi görünür.
const SP_COL = ['#B5533A', '#3F6C8E', '#5E7A55', '#8A5FA8', '#B08A2E', '#2F7F7A'];
function sprite(uid, px) {
  const k = 2, c = document.createElement('canvas'); c.width = c.height = Math.round(px * k);
  const x = c.getContext('2d'); x.scale(k, k);
  let h = 0; for (const ch of String(uid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  x.fillStyle = SP_COL[h % SP_COL.length]; x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.fill();
  x.fillStyle = '#FFF'; x.font = `700 ${Math.round(px * .5)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(String(nameOf(uid) || '?').trim().charAt(0).toLocaleUpperCase('tr-TR'), px / 2, px / 2 + px * .04);
  const u = faceUrl(uid);
  if (u) { const im = new Image(); im.onload = () => { try { x.clearRect(0, 0, px, px); x.save(); x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.clip(); x.drawImage(im, 0, 0, px, px); x.restore(); } catch (_) { /* */ } }; im.src = u; }
  return c;
}
// Yuvarlağı ince beyaz kenarıyla çizer
function face(cx, sp, x, y, d) { cx.drawImage(sp, x - d / 2, y - d / 2, d, d); cx.strokeStyle = 'rgba(255,255,255,.95)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(x, y, d / 2, 0, 7); cx.stroke(); }
export const debugState = () => Q.dbg || null; // deneme için: oyunun o anki durumu
function run() {
  const cv = document.getElementById('qg-cv'), el = Q.el; if (!cv || !el) return;
  const W = el.clientWidth, H = el.clientHeight - 32, dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const guard = () => { if (!document.getElementById('word-card') && !document.querySelector('.home-top')) { close(); return false; } return !!Q.mode; };
  // Dokunma: iPhone yukarı-aşağı kaydırmayı "sayfa kaydırma" sanıp oyundan geri alıyordu. Bu yüzden dokunuşlar
  // doğrudan (pasif olmayan) dokunma olaylarıyla alınır ve tarayıcıya bırakılmaz. Fare için işaretçi olayları kullanılır.
  const In = { down: null, move: null, up: null };
  const at = (c) => { const r = cv.getBoundingClientRect(); return { x: c.clientX - r.left, y: c.clientY - r.top }; };
  let tid = null;
  // (dokunma listesi "for…of" ile gezilmez: iPhone'un tarayıcısı bunu desteklemeyebiliyor ve sürükleme hiç algılanmıyordu)
  const find = (list) => { for (let i = 0; i < list.length; i++) if (list[i].identifier === tid) return list[i]; return null; };
  const tStart = (e) => {
    if (e.target.closest && e.target.closest('button')) return; // ✕, Tekrar, Kapat normal dokunuşla çalışır
    if (e.cancelable) e.preventDefault();
    if (tid != null && e.touches.length > 1) return;
    const t = e.changedTouches[0]; tid = t.identifier; In.down?.(at(t));
  };
  const tMove = (e) => { if (e.cancelable) e.preventDefault(); const t = find(e.changedTouches); if (t) In.move?.(at(t)); };
  const tEnd = (e) => { const t = find(e.changedTouches); if (t || e.touches.length === 0) { tid = null; In.up?.(t ? at(t) : null); } };
  // oyun alanı ve onu çevreleyen kalkan: ekranın neresinde sürüklenirse sürüklensin oyuna gider
  for (const host of [el, Q.shield]) {
    if (!host) continue;
    host.addEventListener('touchstart', tStart, { passive: false });
    host.addEventListener('touchmove', tMove, { passive: false });
    host.addEventListener('touchend', tEnd); host.addEventListener('touchcancel', tEnd);
  }
  let mdown = false;
  const pDown = (e) => { if (e.pointerType === 'touch' || (e.target.closest && e.target.closest('button'))) return; mdown = true; In.down?.(at(e)); };
  const pMove = (e) => { if (e.pointerType === 'touch' || !mdown) return; In.move?.(at(e)); };
  const pUp = (e) => { if (e.pointerType === 'touch' || !mdown) return; mdown = false; In.up?.(at(e)); };
  for (const host of [el, Q.shield]) { if (!host) continue; host.addEventListener('pointerdown', pDown); host.addEventListener('pointermove', pMove); host.addEventListener('pointerup', pUp); host.addEventListener('pointercancel', pUp); }
  (Q.mode === 'yilan' ? snake : brick)(cv, cx, W, H, In, guard);
}

// ---- Yılan: ızgarada adım adım ilerler, adımlar arası kaydırılarak çizilir (akıcı görünür)
function snake(cv, cx, W, H, In, guard) {
  const C = Math.max(16, Math.min(22, Math.floor(W / 18))), cols = Math.floor(W / C), rows = Math.floor(H / C), ox = (W - cols * C) / 2, oy = (H - rows * C) / 2;
  const rnd = (n) => Math.floor(Math.random() * n);
  let s = [{ x: 6, y: Math.floor(rows / 2) }, { x: 5, y: Math.floor(rows / 2) }, { x: 4, y: Math.floor(rows / 2) }], prev = s.map((q) => ({ ...q }));
  let d = { x: 1, y: 0 }, queue = [], stepMs = 150, acc = 0, last = 0, eaten = 0;
  // Baş: oynayanın fotoğrafı. Yemler: sırayla gruptaki diğer kullanıcılar (bitince baştan)
  const HD = Math.round(C * 1.4), FD = Math.round(C * 1.2);
  const headSp = sprite(me(), HD);
  const others = activeMembers().filter((m) => m.user_id !== me()).sort((a, b) => a.display_name.localeCompare(b.display_name, 'tr')).map((m) => sprite(m.user_id, FD));
  let fi = -1;
  // Engeller: 15 saniyede bir, rastgele bir yerde diğer kullanıcılardan birinin büyük fotoğrafı (3 × 3 kare) belirir.
  // 2 saniyede yavaşça koyulaşır ve o sürede zararsızdır; tam belirince çarpan yanar. Aynı anda en çok 4 engel:
  // beşincisi gelirken en eskisi silinir. Yılanın üstüne, başının yakınına, yemin ve yön tuşlarının üstüne çıkmaz.
  const OB = 3, OB_EVERY = 15000, OB_IN = 2000, OB_OUT = 900, OB_MAX = 4;
  const otherIds = activeMembers().filter((m) => m.user_id !== me()).sort((a, b) => a.display_name.localeCompare(b.display_name, 'tr')).map((m) => m.user_id);
  const obSp = otherIds.map((u) => sprite(u, OB * C - 4));
  let obs = [], oi = 0, gt = 0, nextOb = OB_EVERY;
  const padCells = Math.ceil(150 / C); // sağ alt köşedeki yön tuşlarının kapladığı alan
  const inPad = (x, y) => x >= cols - padCells && y >= rows - padCells;
  const inOb = (x, y, solidOnly) => obs.some((o) => !o.out && (!solidOnly || gt - o.t >= OB_IN) && x >= o.x && x < o.x + OB && y >= o.y && y < o.y + OB);
  const spawnOb = () => {
    for (let k = 0; k < 80; k++) {
      const x = rnd(cols - OB + 1), y = rnd(rows - OB + 1), h = s[0];
      const near = (qx, qy, m) => qx >= x - m && qx < x + OB + m && qy >= y - m && qy < y + OB + m;
      if (near(h.x, h.y, 4) || near(f.x, f.y, 1) || s.some((q) => near(q.x, q.y, 0))) continue;
      if (inPad(x + OB - 1, y + OB - 1) || obs.some((o) => !o.out && Math.abs(o.x - x) < OB + 1 && Math.abs(o.y - y) < OB + 1)) continue;
      obs.push({ x, y, t: gt, sp: obSp.length ? obSp[oi++ % obSp.length] : null });
      const live = obs.filter((o) => !o.out);
      if (live.length > OB_MAX) { live[0].out = gt; }
      return;
    }
  };
  const food = () => { let p, n = 0; do { p = { x: rnd(cols), y: rnd(rows) }; } while (++n < 400 && (s.some((q) => q.x === p.x && q.y === p.y) || inOb(p.x, p.y) || inPad(p.x, p.y))); fi++; return p; };
  let f = food();
  const turn = (x, y) => { const l = queue.length ? queue[queue.length - 1] : d; if ((x === -l.x && y === -l.y) || (x === l.x && y === l.y) || queue.length > 2) return; queue.push({ x, y }); };
  const step = () => {
    if (queue.length) d = queue.shift();
    // Kenara çarpınca oyun bitmez: yılan karşı kenardan çıkar. Kendine ya da engele çarparsa biter.
    const h = { x: (s[0].x + d.x + cols) % cols, y: (s[0].y + d.y + rows) % rows };
    if (s.slice(0, -1).some((q) => q.x === h.x && q.y === h.y) || inOb(h.x, h.y, true)) return false;
    prev = s.map((q) => ({ ...q }));
    s.unshift(h);
    if (h.x === f.x && h.y === f.y) { eaten++; setScore(Q.score + 10); f = food(); prev.push({ ...prev[prev.length - 1] }); if (eaten % 5 === 0) stepMs = Math.max(90, stepMs - 8); navigator.vibrate?.(8); }
    else s.pop();
    return true;
  };
  // Kenardan geçiş: parça kısa yoldan (kenarın dışına doğru) kayar; taşan kısmı karşı kenarda da çizilir, alan dışı kırpılır
  const wrapD = (v, n) => (v > n / 2 ? v - n : v < -n / 2 ? v + n : v);
  const lerp = (a, b, t) => ({ x: a.x + wrapD(b.x - a.x, cols) * t, y: a.y + wrapD(b.y - a.y, rows) * t });
  const ghosts = (x, y) => { const xs = [x], ys = [y]; if (x < 0) xs.push(x + cols); else if (x > cols - 1) xs.push(x - cols); if (y < 0) ys.push(y + rows); else if (y > rows - 1) ys.push(y - rows); const o = []; for (const gx of xs) for (const gy of ys) o.push([gx, gy]); return o; };
  const draw = (t) => {
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = 'rgba(255,255,255,.035)';
    for (let i = 0; i < cols; i++) for (let j = (i % 2); j < rows; j += 2) cx.fillRect(ox + i * C, oy + j * C, C, C);
    cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = 1; cx.strokeRect(ox + .5, oy + .5, cols * C - 1, rows * C - 1);
    for (const o of obs) { // engel: belirirken soluk ve kesik çizgili (uyarı), tam belirince kırmızı kenarlı
      const age = gt - o.t, a = o.out ? Math.max(0, 1 - (gt - o.out) / OB_OUT) : Math.min(1, age / OB_IN), solid = !o.out && age >= OB_IN;
      const mx = ox + (o.x + OB / 2) * C, my = oy + (o.y + OB / 2) * C, d = OB * C - 4;
      cx.globalAlpha = solid ? 1 : .12 + a * .6;
      if (o.sp) cx.drawImage(o.sp, mx - d / 2, my - d / 2, d, d); else { cx.fillStyle = '#7A2E2E'; cx.beginPath(); cx.arc(mx, my, d / 2, 0, 7); cx.fill(); }
      cx.globalAlpha = solid ? 1 : .35 + a * .5;
      cx.strokeStyle = solid ? '#FF5A5F' : '#FFD27A'; cx.lineWidth = solid ? 3 : 2; cx.setLineDash(solid ? [] : [5, 5]);
      cx.beginPath(); cx.arc(mx, my, d / 2, 0, 7); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
    }
    const fx = ox + f.x * C + C / 2, fy = oy + f.y * C + C / 2;
    if (others.length) face(cx, others[fi % others.length], fx, fy, FD);
    else { cx.fillStyle = '#FF7A59'; cx.beginPath(); cx.arc(fx, fy, C * .34, 0, 7); cx.fill(); }
    cx.save(); cx.beginPath(); cx.rect(ox, oy, cols * C, rows * C); cx.clip();
    cx.fillStyle = '#7BE08A';
    for (let i = s.length - 1; i >= 1; i--) {
      const a = prev[i] || s[i], b = s[i], p = lerp(a, b, t);
      for (const [x, y] of ghosts(p.x, p.y)) { cx.beginPath(); cx.arc(ox + x * C + C / 2, oy + y * C + C / 2, C * .43, 0, 7); cx.fill(); }
    }
    { const a = prev[0] || s[0], b = s[0], p = lerp(a, b, t); for (const [x, y] of ghosts(p.x, p.y)) face(cx, headSp, ox + x * C + C / 2, oy + y * C + C / 2, HD); cx.restore(); Q.dbg = { hx: ox + b.x * C + C / 2, hy: oy + b.y * C + C / 2, fx, fy, n: s.length, foods: others.length, fi, gt, C, ox, oy, cols, rows, obs: obs.map((o) => ({ x: o.x, y: o.y, solid: !o.out && gt - o.t >= OB_IN, out: !!o.out, age: Math.round(gt - o.t) })) }; }
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const el = Math.min(100, now - last); acc += el; last = now; gt += el;
    if (gt >= nextOb) { nextOb += OB_EVERY; spawnOb(); }
    if (obs.length && obs[0].out && gt - obs[0].out > OB_OUT) obs.shift();
    while (acc >= stepMs) { acc -= stepMs; if (!step()) { draw(1); gameOver(); return; } }
    draw(acc / stepMs);
    Q.raf = requestAnimationFrame(loop);
  };
  // Yönlendirme iki yolla: parmağı kaydırmak, ya da yılanın başına göre bir tarafa dokunmak (üstüne: yukarı, soluna: sola…)
  let o = null, swiped = false;
  In.down = (p) => { o = p; swiped = false; };
  In.move = (p) => { if (!o) return; const dx = p.x - o.x, dy = p.y - o.y; if (Math.hypot(dx, dy) < 12) return; swiped = true; if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1); o = p; };
  In.up = (p) => {
    const q = p || o;
    if (!swiped && q) {
      const hx = ox + s[0].x * C + C / 2, hy = oy + s[0].y * C + C / 2, dx = q.x - hx, dy = q.y - hy;
      // yılan yatay gidiyorsa yukarı/aşağı, dikey gidiyorsa sağa/sola döner (gittiği yöne ya da tersine dokunmak bir şey yapmaz)
      const l = queue.length ? queue[queue.length - 1] : d;
      if (l.x !== 0) { if (Math.abs(dy) > 6) turn(0, dy > 0 ? 1 : -1); } else if (Math.abs(dx) > 6) turn(dx > 0 ? 1 : -1, 0);
    }
    o = null;
  };
  const key = (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); turn(m[0], m[1]); } };
  window.addEventListener('keydown', key);
  // Yön tuşları (sağ alt köşe): yarı saydam, yılan altından geçerken görünür. Kaydırma ve dokunarak dönme de çalışır.
  const pad = document.createElement('div'); pad.className = 'qg-dp';
  pad.innerHTML = [['u', 0, -1, 'Yukarı'], ['l', -1, 0, 'Sol'], ['r', 1, 0, 'Sağ'], ['d', 0, 1, 'Aşağı']].map(([k, x, y, t]) => `<button class="qg-k qg-k${k}" data-x="${x}" data-y="${y}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('');
  Q.el.appendChild(pad);
  // Tuşlar oyun karesinin (çizgili ızgaranın) içinde kalır: ızgaranın sağ ve alt kenarından 10 px içeride
  { const er = Q.el.getBoundingClientRect(), cr = cv.getBoundingClientRect(), IN = 10;
    pad.style.right = Math.round(er.right - cr.right + ox + IN) + 'px'; pad.style.bottom = Math.round(er.bottom - cr.bottom + oy + IN) + 'px'; }
  pad.querySelectorAll('button').forEach((b) => {
    const go = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); turn(+b.dataset.x, +b.dataset.y); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); };
    b.addEventListener('touchstart', go, { passive: false });
    b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') go(e); });
  });
  Q.stop = () => { window.removeEventListener('keydown', key); pad.remove(); };
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  draw(1); Q.raf = requestAnimationFrame(loop);
}

// ---- Tuğla kırma: hareket saniyeye göre hesaplanır (60 ve 120 Hz ekranda aynı hız), top küçük adımlarla ilerler.
// Her 6 tuğlada bir kapsül düşer: yeşil (+) raketi %25 büyütür, kırmızı (−) %25 küçültür (kırmızı biraz daha sık); etki 12 sn sürer.
// Top zamanla hızlanır: her 10 saniyede %5,5, en fazla başlangıcın 1,6 katı. Topun içinde oynayanın fotoğrafı var.
function brick(cv, cx, W, H, In, guard) {
  const pw0 = Math.round(W * .1584), ph = 9, py = H - 26, r = 9, cols = 7, rowsN = 5, gap = 5, bw = (W - 20 - gap * (cols - 1)) / cols, bh = 14;
  const COL = ['#FFD27A', '#F2A65A', '#E8855F', '#7BE08A', '#9CC3EA'];
  const sp0 = Math.max(322, H * .768), spMax = sp0 * 1.6, FX_MS = 12000;
  const ballSp = sprite(me(), r * 2), PITCH = bh + gap;
  let pf = 1, pw = pw0, fxLeft = 0, fxKind = 0; // pf: raket katsayısı (0,5 … 1,5); pw: çizilen genişlik (yumuşak geçer)
  let px = W / 2, bx = W / 2, by = py - 40, sp = sp0, vx = sp * .45, vy = -sp * .89, bricks = [], caps = [], broken = 0, last = 0, held = true, tick = 0;
  // Tuğlalar sabit durmaz: yavaşça aşağı iner (bir sıra boyu yaklaşık 8 sn), üstten yeni sıra gelir. Raket hizasına inen olursa oyun biter.
  let topY = 16, rowNo = 0, fall = 0, lowY = 0;
  const row = (y) => { const c = COL[rowNo++ % COL.length]; for (let i = 0; i < cols; i++) bricks.push({ x: 10 + i * (bw + gap), y, c, a: 1 }); };
  const build = () => { bricks = []; topY = 16; for (let j = rowsN - 1; j >= 0; j--) row(16 + j * PITCH); };
  build();
  const setSpeed = (n) => { sp = Math.min(spMax, n); const k = Math.hypot(vx, vy) || 1; vx = vx / k * sp; vy = vy / k * sp; };
  const clampPx = () => { px = Math.max(pw / 2, Math.min(W - pw / 2, px)); };
  const rr = (x, y, w, h, q) => { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, q); else cx.rect(x, y, w, h); cx.fill(); };
  const draw = () => {
    cx.clearRect(0, 0, W, H);
    for (const b of bricks) { if (!b.a) continue; cx.fillStyle = b.c; rr(b.x, b.y, bw, bh, 4); }
    for (const c of caps) { // kapsül: yeşil + (büyütür) / kırmızı − (küçültür)
      cx.fillStyle = c.k > 0 ? '#2FBF71' : '#E5484D'; rr(c.x - 13, c.y - 7, 26, 14, 7);
      cx.fillStyle = '#FFF'; cx.fillRect(c.x - 5, c.y - 1.2, 10, 2.4); if (c.k > 0) cx.fillRect(c.x - 1.2, c.y - 5, 2.4, 10);
    }
    cx.fillStyle = fxLeft > 0 ? (fxKind > 0 ? '#BFF5D0' : '#FFC9C9') : '#FFF'; rr(px - pw / 2, py, pw, ph, 4.5);
    if (fxLeft > 0) { cx.fillStyle = fxKind > 0 ? '#2FBF71' : '#E5484D'; rr(px - pw / 2, py + ph + 3, pw * (fxLeft / FX_MS), 2.5, 1.2); } // etkinin kalan süresi
    face(cx, ballSp, bx, by, r * 2);
    if (held) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.font = '600 13px system-ui, sans-serif'; cx.textAlign = 'center'; cx.fillText('Başlamak için dokun', W / 2, H * .6); }
  };
  const sub = (dt) => {
    bx += vx * dt; by += vy * dt;
    if (bx < r) { bx = r; vx = Math.abs(vx); } if (bx > W - r) { bx = W - r; vx = -Math.abs(vx); } if (by < r) { by = r; vy = Math.abs(vy); }
    if (vy > 0 && by + r >= py && by + r <= py + ph + 8 && bx >= px - pw / 2 - r && bx <= px + pw / 2 + r) {
      const k = Math.max(-1, Math.min(1, (bx - px) / (pw / 2)));
      vx = k * sp * .86; vy = -Math.sqrt(Math.max(sp * sp * .2, sp * sp - vx * vx)); by = py - r;
    }
    for (const b of bricks) {
      if (!b.a || bx + r <= b.x || bx - r >= b.x + bw || by + r <= b.y || by - r >= b.y + bh) continue;
      b.a = 0; setScore(Q.score + 10); broken++;
      if (broken % 6 === 0) caps.push({ x: b.x + bw / 2, y: b.y + bh / 2, k: Math.random() < .4 ? 1 : -1 });
      // hangi yüzden çarptıysa o eksende seker
      const ovx = Math.min(bx + r - b.x, b.x + bw - (bx - r)), ovy = Math.min(by + r - b.y, b.y + bh - (by - r));
      if (ovx < ovy) vx = -vx; else vy = -vy;
      break;
    }
    if (!bricks.some((b) => b.a)) { build(); setSpeed(sp * 1.08); navigator.vibrate?.(20); }
  };
  const loop = (now) => {
    if (!guard()) return;
    if (Q.paused) { last = 0; return; }
    if (!last) last = now;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    pw += (pw0 * pf - pw) * Math.min(1, dt * 10); clampPx();
    if (held) { bx = px; by = py - r - 1; }
    else {
      const n = Math.max(1, Math.ceil(dt * sp / 4)); for (let i = 0; i < n; i++) sub(dt / n);
      tick += dt; if (tick >= 10) { tick -= 10; setSpeed(sp * 1.055); }
      // iniş: başta saniyede 2,4 piksel, oyun uzadıkça azıcık hızlanır (en çok 2 katı)
      fall += dt; const dv = 2.4 * Math.min(2, 1 + fall / 120) * dt;
      topY += dv; let low = 0;
      for (const b of bricks) { b.y += dv; if (b.a && b.y + bh > low) low = b.y + bh; }
      lowY = low;
      if (topY >= 16 + PITCH) { topY -= PITCH; bricks = bricks.filter((b) => b.a); row(topY); }
      if (low >= py - 2) { draw(); gameOver(); return; }
      if (fxLeft > 0) { fxLeft -= dt * 1000; if (fxLeft <= 0) { fxLeft = 0; pf = 1; } }
      for (let i = caps.length - 1; i >= 0; i--) {
        const c = caps[i]; c.y += 150 * dt;
        if (c.y + 7 >= py && c.y - 7 <= py + ph && Math.abs(c.x - px) <= pw / 2 + 13) { pf = Math.max(.5, Math.min(1.5, pf + .25 * c.k)); fxLeft = FX_MS; fxKind = pf === 1 ? 0 : (pf > 1 ? 1 : -1); if (!fxKind) fxLeft = 0; navigator.vibrate?.(c.k > 0 ? 12 : [20, 30, 20]); caps.splice(i, 1); }
        else if (c.y > H + 10) caps.splice(i, 1);
      }
    }
    Q.dbg = { topY, low: lowY, n: bricks.length, bx, by, px, pw, pf, sp, sp0, caps: caps.map((c) => ({ x: c.x, y: c.y, k: c.k })), held, W, H, py };
    draw();
    if (by > H + 14) { gameOver(); return; }
    Q.raf = requestAnimationFrame(loop);
  };
  // Raket parmağın altına atlamaz: parmak ne kadar kayarsa o kadar kayar (ekranın neresinden sürüklenirse sürüklensin)
  let lx = null;
  In.down = (p) => { lx = p.x; if (held) { held = false; vx = (Math.random() < .5 ? -1 : 1) * sp * .45; vy = -sp * .89; } };
  In.move = (p) => { if (lx == null) { lx = p.x; return; } px += (p.x - lx) * 1.15; lx = p.x; clampPx(); };
  In.up = () => { lx = null; };
  const key = (e) => { if (e.key === 'ArrowLeft') { px -= 26; clampPx(); e.preventDefault(); } if (e.key === 'ArrowRight') { px += 26; clampPx(); e.preventDefault(); } if (e.key === ' ' && held) { held = false; e.preventDefault(); } };
  window.addEventListener('keydown', key);
  Q.stop = () => { window.removeEventListener('keydown', key); };
  Q.resume = () => { last = 0; Q.raf = requestAnimationFrame(loop); };
  Q.raf = requestAnimationFrame(loop);
}
