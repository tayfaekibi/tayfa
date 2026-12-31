// Tayfa yıl özeti: Aralık sonundan Ocak başına kadar ana sayfada, dokunarak geçilen tam ekran kartlar
import { S, esc, svg, avatar, toast, errText, rpc, me, nameOf, gsuf } from './app.js';
import { thumbUrls } from './anilar.js';
import { isBot } from './supabase/functions/_shared/botai.js';

const TZ = 'Europe/Istanbul';
function today() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()).split('-').map(Number);
  return { y: p[0], m: p[1], d: p[2] };
}
// Özetin gösterileceği yıl (20 Aralık – 10 Ocak arası), yoksa null
export function summaryYear() {
  const t = today();
  if (t.m === 12 && t.d >= 20) return t.y;
  if (t.m === 1 && t.d <= 10) return t.y - 1;
  return null;
}
const seenKey = (y) => `tayfa-ozet-${y}-${me()}${gsuf()}`;
export function summaryCard() {
  const y = summaryYear(); if (!y) return '';
  let seen = false; try { seen = !!localStorage.getItem(seenKey(y)); } catch (_) { /* */ }
  return `<button class="yr-card" id="yr-open"><span class="yr-spark">✨</span><span class="grow"><small>${seen ? 'YENİDEN İZLE' : 'YENİ'}</small><b>Tayfa ${y} özeti</b><span>Bir yılda neler yaptık? Dokun, izle</span></span><span class="yr-go">${svg('chev')}</span></button>`;
}
export function bindSummaryCard(root) {
  root.querySelector('#yr-open')?.addEventListener('click', () => openSummary(summaryYear()));
}

const first = (u) => esc(nameOf(u).split(' ')[0]);
const top = (obj) => {
  const e = Object.entries(obj || {}).filter(([u, n]) => !isBot(u) && n > 0).sort((a, b) => b[1] - a[1]);
  return e[0] ? { u: e[0][0], n: e[0][1], second: e[1] } : null;
};
const GNAME = { tavla: 'Tavla', king: 'King', batak: 'Batak', okey: 'Okey', okey101: '101', tombala: 'Tombala' };

export async function openSummary(year) {
  if (!year) return;
  let d;
  try { d = await rpc('year_summary', { p_year: year }); } catch (e) { toast(errText(e)); return; }
  const slides = [];
  slides.push(`<div class="yr-s intro"><div class="yr-logo">⛵</div><h1>Tayfa ${year}</h1><p>Birlikte geçen bir yılın özeti</p><small>Devam etmek için dokun</small></div>`);
  const at = top(d.attend);
  if (d.events > 0) slides.push(`<div class="yr-s"><span class="yr-k">ETKİNLİKLER</span><b class="yr-big">${d.events}</b><p>kez buluştuk</p>
    ${at ? `<div class="yr-who">${avatar(nameOf(at.u), at.u, 'lg')}<span><b>${first(at.u)}</b> en çok gelen oldu · ${at.n} etkinlik</span></div>` : ''}</div>`);
  if (d.photos > 0) {
    let img = '';
    if (d.top_photo?.thumb) { try { const url = await thumbUrls([d.top_photo.thumb]); img = `<div class="yr-ph nosave" style="background-image:url('${url(d.top_photo.thumb)}')"><span>❤️ ${d.top_photo.likes}</span></div>`; } catch (_) { /* */ } }
    slides.push(`<div class="yr-s"><span class="yr-k">ANILAR</span><b class="yr-big">${d.photos}</b><p>fotoğraf${d.albums ? ` · ${d.albums} albüm` : ''}</p>${img ? `${img}<small>Yılın en çok beğenilen fotoğrafı</small>` : ''}</div>`);
  }
  const games = d.games || {};
  const total = Object.values(games).reduce((n, g) => n + (g.n || 0), 0);
  if (total > 0) {
    const rows = Object.entries(games).map(([k, g]) => { const t = top(g.wins); return t ? `<div class="yr-row">${avatar(nameOf(t.u), t.u)}<span class="grow"><b>${GNAME[k] || k} şampiyonu</b><small>${first(t.u)} · ${t.n} galibiyet</small></span><span class="yr-cup">🏆</span></div>` : ''; }).join('');
    slides.push(`<div class="yr-s"><span class="yr-k">OYUNLAR</span><b class="yr-big">${total}</b><p>maç oynandı</p><div class="yr-list">${rows}</div></div>`);
  }
  const qz = top(d.quiz);
  if (qz) slides.push(`<div class="yr-s"><span class="yr-k">GÜNÜN SORUSU</span><div class="yr-who big">${avatar(nameOf(qz.u), qz.u, 'lg')}<span><b>${first(qz.u)}</b></span></div><p>Yılın bilgesi · <b>${qz.n}</b> doğru cevap 🧠</p>${qz.second ? `<small>Onu ${first(qz.second[0])} izledi (${qz.second[1]})</small>` : ''}</div>`);
  const ch = top(d.chat);
  if (ch) slides.push(`<div class="yr-s"><span class="yr-k">SOHBET</span><div class="yr-who big">${avatar(nameOf(ch.u), ch.u, 'lg')}<span><b>${first(ch.u)}</b></span></div><p>Son bir ayın en çok yazanı · <b>${ch.n}</b> mesaj 💬</p></div>`);
  // Senin yılın
  const mine = me();
  const myWins = Object.values(games).reduce((n, g) => n + (g.wins?.[mine] || 0), 0);
  const myPlayed = d.played?.[mine] || 0;
  const bits = [
    [d.attend?.[mine] || 0, 'etkinliğe geldin'], [myPlayed, 'maç oynadın'], [myWins, 'maç kazandın'], [d.quiz?.[mine] || 0, 'soruyu bildin'],
  ].filter(([n]) => n > 0);
  if (bits.length) slides.push(`<div class="yr-s"><span class="yr-k">SENİN YILIN</span><div class="yr-grid">${bits.map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div></div>`);
  slides.push(`<div class="yr-s intro"><div class="yr-logo">🎉</div><h1>${year + 1}'de de beraber</h1><p>Nice buluşmalara, nice maçlara</p><button class="btn" id="yr-x2">Kapat</button></div>`);

  let i = 0;
  const ov = document.createElement('div');
  ov.className = 'yr-ov'; ov.id = 'yr';
  document.body.appendChild(ov);
  try { localStorage.setItem(seenKey(year), '1'); } catch (_) { /* */ }
  let t = null;
  const close = () => { clearTimeout(t); ov.remove(); };
  const draw = () => {
    ov.innerHTML = `<div class="yr-bars">${slides.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="yr-x" aria-label="Kapat">${svg('x')}</button>
      <div class="yr-stage s${i % 4}">${slides[i]}</div>`;
    ov.querySelector('.yr-x').onclick = (e) => { e.stopPropagation(); close(); };
    ov.querySelector('#yr-x2')?.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    clearTimeout(t);
    if (i < slides.length - 1) t = setTimeout(() => { i++; draw(); }, 7000);
  };
  ov.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    const left = e.clientX < window.innerWidth * 0.33;
    if (left) { if (i > 0) { i--; draw(); } } else if (i < slides.length - 1) { i++; draw(); } else close();
  });
  draw();
}
