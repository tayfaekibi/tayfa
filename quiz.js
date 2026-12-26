// Günün sorusu: tarih/coğrafya, günde 1 soru, 30 saniye, bir kere
import { S, esc, svg, avatar, toast, errText, rpc, nameOf, me, render, activeMembers, titlesStale } from './app.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const SECS = 30;
const Q = { data: null, day: null, busy: false, rows: null, rowsDay: null, unwatch: null };
// Soru açıkken uygulamadan çıkılırsa (başka uygulama, ana ekran) soru yanar: çıkış anında sunucuya bildirilir.
// Telefon uygulamayı hemen dondurabildiği için istek "keepalive" ile gider; ayrıca iz telefonda tutulur ve
// geri dönünce (ya da uygulama yeniden açılınca) cevap "uygulamadan çıktı" olarak gönderilir.
const LEFT_KEY = (day) => `tayfa-qz-left-${day}`;
const leftMark = (day) => { try { return localStorage.getItem(LEFT_KEY(day)) === '1'; } catch (_) { return false; } };
function leftBeacon() {
  try {
    const tok = S.session?.access_token; if (!tok) return;
    fetch(`${SUPABASE_URL}/rest/v1/rpc/quiz_answer`, { method: 'POST', keepalive: true,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_choice: null, p_left: true }) }).catch(() => {});
  } catch (_) { /* */ }
}
const todayTR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

// Beyin ikonu açılışta beklemesin: günün durumu (cevaplandı mı, doğru mu) telefonda saklanır, ana sayfayla birlikte çizilir
const stKey = () => `tayfa-qz-st-${S.ctx?.group_id || ''}-${me() || ''}`;
const stOf = (d) => (d.answered ? (d.correct ? 'ok' : 'bad') : 'new');
function setData(d) {
  Q.data = d; Q.day = d?.day || null; Q.at = todayTR();
  try { if (d) localStorage.setItem(stKey(), JSON.stringify({ day: Q.at, s: stOf(d) })); else localStorage.removeItem(stKey()); } catch (_) { /* */ }
}
// 'new' | 'ok' | 'bad'; 'wait': bugünün durumu henüz bilinmiyor; '': bugün soru yok
function chipState() {
  const day = todayTR();
  if (Q.at === day) return Q.data ? stOf(Q.data) : '';
  try { const c = JSON.parse(localStorage.getItem(stKey()) || 'null'); if (c && c.day === day && ['new', 'ok', 'bad'].includes(c.s)) return c.s; } catch (_) { /* */ }
  return 'wait';
}
// Bütün sayfayı değil yalnız ikonu tazeler
function paintChip() {
  const box = document.querySelector('.h3-meta'); if (!box) return;
  const old = document.getElementById('quiz-chip'), html = chipHtml();
  if (old && old.dataset.s === chipState()) return;
  old?.remove(); if (html) { box.insertAdjacentHTML('beforeend', html); bindQuizCard(box); }
}
let qReq = null, qTry = 0, qT = 0;
export function loadQuiz() {
  if (qReq) return qReq;
  clearTimeout(qT);
  const key = stKey();
  qReq = Promise.race([rpc('quiz_today'), new Promise((_, no) => setTimeout(() => no(new Error('zaman')), 12000))]).then((d) => {
    qTry = 0;
    if (key !== stKey()) return;
    // Yoldayken soru cevaplandıysa eski cevap onu ezmesin
    if (!(Q.data?.answered && d && !d.answered && Q.data.day === d.day)) setData(d);
    paintChip();
  }).catch(() => { if (qTry < 4) qT = setTimeout(loadQuiz, [1500, 3000, 6000, 12000][qTry++]); else qTry = 0; }).finally(() => { qReq = null; });
  return qReq;
}

export function quizCard() {
  const d = Q.data;
  if (!d) return '';
  const done = d.answered;
  const sub = !done ? `${esc(d.cat)} · 4 şık · ${SECS} saniye`
    : d.correct ? 'Doğru bildin ✓ · Sonuçları gör' : d.choice == null ? 'Süre doldu · Sonuçları gör' : 'Yanlış · Doğrusunu ve sonuçları gör';
  return `<button class="quiz-card ${done ? (d.correct ? 'ok' : 'bad') : ''}" id="quiz-open">
    <span class="qz-ic">${svg(done ? (d.correct ? 'check' : 'x') : 'bulb')}</span>
    <span class="grow"><small>GÜNÜN SORUSU</small><b>${done ? 'Bugünkü soruyu cevapladın' : 'Bugünün sorusu seni bekliyor'}</b><span>${sub}</span></span>
    <span class="go">${done ? 'Gör' : 'Başla'}</span></button>`;
}

// Ana sayfada kişi satırının sağındaki yuvarlak düğme. Durum çerçevede: bekliyorsa beyaz halka atar, doğruysa yeşil, yanlışsa kırmızı
export function chipHtml() {
  const st = chipState();
  if (!st) return '';
  const lab = { ok: ', doğru cevapladın', bad: ', yanlış cevapladın', new: ', cevap bekliyor', wait: '' }[st];
  return `<button class="qz-chip ${st}" id="quiz-chip" data-s="${st}" aria-label="Günün sorusu${lab}">
    <span>🧠</span><b>Soru</b>${st === 'ok' || st === 'bad' ? `<i class="qz-mark">${st === 'ok' ? '✓' : '✗'}</i>` : st === 'new' ? '<i class="qz-dot"></i>' : ''}</button>`;
}

export function bindQuizCard(root) {
  root.querySelector('#quiz-chip')?.addEventListener('click', () => openQuiz());
  root.querySelector('#quiz-open')?.addEventListener('click', () => openQuiz());
}

// Tam ekran: arkası kapanana kadar kullanılamaz
export async function openQuiz() {
  if (document.getElementById('quiz')) return;
  const ov = document.createElement('div');
  ov.id = 'quiz'; ov.className = 'quiz-ov';
  ov.innerHTML = '<div class="quiz-box"></div>';
  const box = ov.firstElementChild;
  const close = () => { clearInterval(Q.timer); Q.unwatch?.(); ov.remove(); document.body.classList.remove('quiz-open'); render(); };
  ov.addEventListener('click', (e) => { if (e.target === ov) e.stopPropagation(); });
  let acted = false; // Başla'ya basıldıysa arkadan gelen eski bilgi ekranı geri almasın
  const show = (d) => {
    if (!d) { box.innerHTML = `<p class="qz-load">Bugün soru yok.</p><button class="btn block" id="qz-close">Kapat</button>`; box.querySelector('#qz-close').onclick = close; return; }
    if (d.answered) { drawResult(ov, d, close); return; }
    if (d.opened_at) { drawQuestion(ov, d, close); return; }
    // Başlamadan önce uyar: açınca süre başlar
    box.innerHTML = `${head(d, close)}
      <div class="qz-start"><div class="qz-big">${svg('bulb')}</div>
      <b>${esc(d.cat)} sorusu</b><p>Başla'ya basınca soru açılır ve <b>${SECS} saniye</b> içinde cevaplaman gerekir. Tek hakkın var.</p>
      <button class="btn primary block" id="qz-go">Başla</button></div>`;
    bindHead(ov, close);
    box.querySelector('#qz-go').onclick = async (e) => {
      e.target.disabled = true; acted = true;
      try { d.opened_at = await rpc('quiz_open'); d.now = new Date().toISOString(); setData(d); drawQuestion(ov, d, close); }
      catch (er) { toast(errText(er)); e.target.disabled = false; acted = false; }
    };
  };
  const sig = (d) => (d ? `${d.day}|${!!d.answered}|${d.opened_at || ''}|${d.choice ?? ''}` : '');
  // Pencere tek seferde, tam boyunda açılsın: soru zaten eldeyse onunla çizilir, sunucuya arkadan sorulur.
  // (Süresi işlemeye başlamış soru hariç: kalan süre için sunucu saati gerekir.)
  const cached = Q.data && Q.data.day === todayTR() ? Q.data : null;
  const instant = !!cached && (cached.answered || !cached.opened_at);
  if (instant) show(cached); else box.innerHTML = '<p class="qz-load">Soru yükleniyor…</p>';
  document.body.appendChild(ov);
  document.body.classList.add('quiz-open');
  const before = sig(cached);
  try {
    const d = await rpc('quiz_today');
    if (!ov.isConnected) { if (!acted) { setData(d); } return; }
    if (acted) return;
    setData(d);
    if (!instant || sig(d) !== before) show(d);
  } catch (e) { if (!instant && ov.isConnected) { toast(errText(e)); close(); } }
}

function head(d, close) {
  return `<div class="qz-head"><span><small>GÜNÜN SORUSU</small><b>${esc(new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(d.day + 'T12:00:00')))}</b></span>
    <button class="icon-btn" id="qz-x" aria-label="Kapat">${svg('x')}</button></div>`;
}
function bindHead(ov, close) { ov.querySelector('#qz-x').onclick = close; }

function drawQuestion(ov, d, close) {
  // Sunucu saatine göre kalan süre (telefon saati yanlış olsa da)
  const skew = Date.now() - new Date(d.now || Date.now()).getTime();
  const end = new Date(d.opened_at).getTime() + SECS * 1000 + skew;
  ov.querySelector('.quiz-box').innerHTML = `${head(d, close)}
    <div class="qz-timer"><i id="qz-bar"></i><span id="qz-left">${SECS}</span></div>
    <span class="qz-cat">${esc(d.cat)}</span>
    <h2 class="qz-q">${esc(d.q)}</h2>
    <div class="qz-opts">${d.opts.map((o, i) => `<button class="qz-opt" data-i="${i}"><i>${'ABCD'[i]}</i><span>${esc(o)}</span></button>`).join('')}</div>`;
  bindHead(ov, close);
  const bar = ov.querySelector('#qz-bar'), left = ov.querySelector('#qz-left');
  // Android'de "daire içine alarak ara" gibi üstte açılan pencereler uygulamayı arka plana atmaz, yalnız odağı alır:
  // soru açıkken odak giderse soru o anda yanar. (iPhone'da yok; orada çıkış zaten aşağıdaki visibilitychange ile yakalanır)
  const android = /android/i.test(navigator.userAgent);
  let focused = document.hasFocus();
  const onBlur = () => {
    if (!android || Q.busy || !ov.isConnected) return;
    try { localStorage.setItem(LEFT_KEY(d.day), '1'); } catch (_) { /* */ }
    leftBeacon(); send(null, true);
  };
  const tick = () => {
    if (document.hasFocus()) focused = true; else if (focused && android) { onBlur(); return; } // olay hiç gelmezse diye
    const ms = Math.max(0, end - Date.now());
    bar.style.transform = `scaleX(${ms / (SECS * 1000)})`;
    left.textContent = Math.ceil(ms / 1000);
    bar.classList.toggle('low', ms < 10000);
    if (ms <= 0) { clearInterval(Q.timer); send(null); }
  };
  const send = async (i, left = false) => {
    if (Q.busy) return; Q.busy = true;
    clearInterval(Q.timer); Q.unwatch?.();
    ov.querySelectorAll('.qz-opt').forEach((b) => { b.disabled = true; if (+b.dataset.i === i) b.classList.add('picked'); });
    try {
      const r = await rpc('quiz_answer', { p_choice: i, p_left: left });
      Object.assign(d, { answered: true, choice: r.choice, correct: r.correct, ans: r.ans, info: r.info, left: !!r.left });
      try { localStorage.removeItem(LEFT_KEY(d.day)); } catch (_) { /* */ }
      setData(d);
      titlesStale(); // ayın entelektüeli değişmiş olabilir: ana sayfaya dönünce yeniden sorulur
      navigator.vibrate?.(r.correct ? 30 : [40, 60, 40]);
      drawResult(ov, d, close, true);
    } catch (e) { toast(errText(e)); close(); }
    Q.busy = false;
  };
  ov.querySelectorAll('.qz-opt').forEach((b) => b.onclick = () => send(+b.dataset.i));
  // Daha önce bu soruda uygulamadan çıkılmışsa (uygulama kapatılıp açıldıysa da) soru hemen yanar
  if (leftMark(d.day)) { send(null, true); return; }
  const onHide = () => {
    if (!document.hidden || Q.busy || !ov.isConnected) return;
    try { localStorage.setItem(LEFT_KEY(d.day), '1'); } catch (_) { /* */ }
    leftBeacon(); clearInterval(Q.timer);
  };
  const onShow = () => { if (!document.hidden && leftMark(d.day) && !Q.busy && ov.isConnected) send(null, true); };
  document.addEventListener('visibilitychange', onHide); document.addEventListener('visibilitychange', onShow);
  window.addEventListener('pagehide', onHide); window.addEventListener('blur', onBlur);
  Q.unwatch = () => { document.removeEventListener('visibilitychange', onHide); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('pagehide', onHide); window.removeEventListener('blur', onBlur); Q.unwatch = null; };
  tick(); Q.timer = setInterval(tick, 200);
}

// Kimin ne cevapladığı. Liste henüz gelmediyse aynı yükseklikte bekleme satırları çizilir; pencere sonradan büyümez.
function whoHtml(rows) {
  if (!rows) {
    const ms = activeMembers();
    return `<p class="qz-sum">Sonuçlar yükleniyor…</p>${ms.map((m) => `<div class="qz-p">${avatar(m.display_name, m.user_id)}<b>${esc(String(m.display_name).split(' ')[0])}${m.user_id === me() ? ' (sen)' : ''}</b><span class="wait">…</span></div>`).join('')}`;
  }
  const pick = (r) => r.choice == null ? 'boş' : 'ABCD'[r.choice];
  const order = (r) => (r.answered ? (r.correct ? 0 : 1) : 2);
  const list = rows.slice().sort((a, b) => order(a) - order(b));
  const ok = list.filter((r) => r.correct).length, ans = list.filter((r) => r.answered).length;
  return `<p class="qz-sum">${ans} kişi cevapladı · ${ok} doğru</p>
    ${list.map((r) => `<div class="qz-p">${avatar(nameOf(r.user_id), r.user_id)}<b>${esc(nameOf(r.user_id).split(' ')[0])}${r.user_id === me() ? ' (sen)' : ''}</b>
      <span class="${r.answered ? (r.correct ? 'ok' : 'bad') : 'wait'}">${r.answered ? (r.correct ? `✓ Doğru` : r.left_app ? '⚠️ Uygulamadan çıktı' : `✗ ${pick(r)}`) : 'Henüz cevaplamadı'}</span></div>`).join('')}`;
}

async function drawResult(ov, d, close, fresh) {
  const verdict = d.correct ? '<b class="qz-v ok">Doğru! 🎉</b>' : d.left ? '<b class="qz-v bad">Uygulamadan çıktın ⚠️</b><p>Soru açıkken başka bir ekran açıldığı için yanlış sayıldı.</p>' : d.choice == null ? '<b class="qz-v bad">Süre doldu ⏱️</b>' : '<b class="qz-v bad">Yanlış 😕</b>';
  ov.querySelector('.quiz-box').innerHTML = `${head(d, close)}
    <span class="qz-cat">${esc(d.cat)}</span>
    <h2 class="qz-q">${esc(d.q)}</h2>
    <div class="qz-opts">${d.opts.map((o, i) => `<div class="qz-opt ${i === d.ans ? 'right' : i === d.choice ? 'wrong' : 'dim'}"><i>${'ABCD'[i]}</i><span>${esc(o)}</span></div>`).join('')}</div>
    <div class="qz-res ${fresh ? 'pop' : ''}">${verdict}${d.info ? `<p>${esc(d.info)}</p>` : ''}</div>
    <div class="qz-who" id="qz-who">${whoHtml(Q.rowsDay === d.day && Q.rows ? Q.rows : null)}</div>
    <button class="btn block" id="qz-done">Kapat</button>`;
  bindHead(ov, close);
  ov.querySelector('#qz-done').onclick = close;
  try {
    const rows = (await rpc('quiz_results')) || [];
    Q.rows = rows; Q.rowsDay = d.day;
    const who = ov.querySelector('#qz-who'); if (who) who.innerHTML = whoHtml(rows);
  } catch (_) { const who = ov.querySelector('#qz-who'); if (who && !(Q.rowsDay === d.day && Q.rows)) who.innerHTML = ''; }
}
