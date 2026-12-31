// Oyunlar sekmesi ve tavla masası
import {
  sb, S, esc, svg, avatar, toast, errText, rpc, openSheet, closeSheet, sheetHead,
  me, nameOf, activeMembers, header, bindHeader, goMain, updateTabDots, route, ek, openCall, isAdmin,
} from './app.js';
import { ART } from './cizim.js';
import { HAND_TAUNTS, MATCH_TAUNTS, TAUNT_SECONDS, tauntText } from './supabase/functions/_shared/taunts.js';
import * as T from './supabase/functions/_shared/tavla.js';
import * as Sohbet from './sohbet.js';
import * as KU from './kingui.js';
import * as BK from './supabase/functions/_shared/batak.js';
import * as OKU from './okeyui.js';
import * as TBU from './tombalaui.js';
import * as Radio from './radio.js';
import * as Ses from './ses.js';
import * as Voice from './voice.js';
import { BOT_IDS, isBot } from './supabase/functions/_shared/botai.js';

const isCard = (k) => k === 'king' || k === 'batak';
const isTile = (k) => k === 'okey' || k === 'okey101';
const loadHandFor = (g) => (isTile(g.kind) ? OKU.loadRack(g) : isCard(g.kind) ? KU.loadHand(g) : Promise.resolve());
const FN = { king: 'king', batak: 'batak', okey: 'okey', okey101: 'okey', tavla: 'tavla' };
const GICON = { tavla: 'tavla', king: 'crown', batak: 'spade', okey: 'tile', okey101: 'tile', tombala: 'keg' };
const GNAME = { tavla: 'Tavla', king: 'King', batak: 'Batak', okey: 'Okey', okey101: '101', tombala: 'Tombala' };
export const gameName = (k) => GNAME[k] || 'Oyun';
// Yan çevirmeye izin verilen oyunlar: King, Batak, Okey, 101 (başka her yerde uygulama dik kalır)
export const rotateOk = () => !!(G.game && ['king', 'batak', 'okey', 'okey101'].includes(G.game.kind));
const G = { games: [], tours: [], tour: null, game: null, channel: null, done: [], sel: null, busy: false, view0: null, anim: null, animating: false, rollSeen: undefined };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Zar: beyaz, yuvarlak köşeli, noktalı
const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]] };
const pipsSvg = (n) => `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="20"/>${PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;
const dieSvg = (n, cls = '') => `<span class="die3 ${cls}" data-n="${n}" role="img" aria-label="Zar ${n}">${pipsSvg(n)}</span>`;
// Zar yuvarlanma: yarım saniye rastgele yüzler, sonra gelen sayı
function rollDice(root) {
  const ds = [...root.querySelectorAll('.die3.rolling')];
  if (!ds.length) return;
  Ses.dice();
  let k = 0;
  const t = setInterval(() => {
    ds.forEach((d) => { d.innerHTML = pipsSvg(1 + Math.floor(Math.random() * 6)); });
    if (++k >= 8) {
      clearInterval(t);
      ds.forEach((d) => { d.innerHTML = pipsSvg(+d.dataset.n); d.classList.remove('rolling'); d.classList.add('landed'); });
      navigator.vibrate?.(25);
    }
  }, 70);
}

// Rakibin hamlesini taşları kaydırarak göster
function anchorOf(el, top, after) {
  const r = el.getBoundingClientRect();
  const cks = el.querySelectorAll('.stack .ck');
  const last = cks[cks.length - 1];
  if (last) {
    const lr = last.getBoundingClientRect();
    const step = lr.height - 4;
    return { x: lr.left + lr.width / 2, y: lr.top + lr.height / 2 + (after ? (top ? step : -step) : 0), size: lr.width };
  }
  return { x: r.left + r.width / 2, y: top ? r.top + 16 : r.bottom - 16, size: 26 };
}
async function flyChecker(m, by, meIdx) {
  const board = document.querySelector('.board'); if (!board) return;
  const mineSide = by === meIdx; // alttaki oyuncu mu
  const barEl = mineSide ? board.querySelector('[data-pt="bar"]') : board.querySelector('.row .bar-col');
  const offEl = mineSide ? board.querySelector('[data-pt="off"]') : board.querySelector('.row .off-col');
  const src = m.from === 'bar' ? barEl : board.querySelector(`[data-pt="${m.from}"]`);
  const dst = m.to === 'off' ? offEl : board.querySelector(`[data-pt="${m.to}"]`);
  if (!src || !dst) return;
  const isTop = (el) => el.classList.contains('top') || (el.classList.contains('bar-col') && !mineSide) || (el.classList.contains('off-col') && !mineSide);
  const a = m.from === 'bar' ? (() => { const r = src.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: 26 }; })() : anchorOf(src, isTop(src), false);
  const b = m.to === 'off' ? (() => { const r = dst.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: 26 }; })() : anchorOf(dst, isTop(dst), true);
  const srcCks = src.querySelectorAll('.stack .ck, .bar-slot .ck');
  const hide = srcCks[srcCks.length - 1]; if (hide) hide.style.visibility = 'hidden';
  const ghost = document.createElement('span');
  ghost.className = `ck c${by} ghost`;
  Object.assign(ghost.style, { position: 'fixed', left: `${a.x - a.size / 2}px`, top: `${a.y - a.size / 2}px`, width: `${a.size}px`, height: `${a.size}px`, margin: 0, zIndex: 50 });
  document.body.appendChild(ghost);
  const anim = ghost.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${(b.x - a.x) / 2}px, ${(b.y - a.y) / 2}px) scale(1.25)`, offset: 0.5 },
    { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(1)` }], { duration: 380, easing: 'ease-in-out' });
  await anim.finished.catch(() => {});
  ghost.remove();
}
async function playOppAnim() {
  const A = G.anim; G.anim = null; if (!A) return;
  G.animating = true;
  let cur = A.start;
  try {
    for (const m of A.moves) {
      G.view0 = cur; drawGame();
      await sleep(60);
      const tv = m.to === 'off' ? 0 : cur.board[m.to]; // rakibin tek taşına gelen hamle kırar
      await flyChecker(m, A.by, A.meIdx);
      if (tv === (A.by === 0 ? -1 : 1)) Ses.hit(); else Ses.checker(m.to !== 'off' && tv * (A.by === 0 ? 1 : -1) >= 1);
      cur = T.applySequence(cur, A.by, [m]);
    }
    G.view0 = cur; drawGame(); await sleep(250);
  } catch (e) { console.warn(e); }
  G.view0 = null; G.animating = false; drawGame();
}

export async function loadMyTurns() {
  if (S.ctx.status !== 'active') return;
  const { data } = await sb.from('games').select('id, players, state, match_to').eq('group_id', S.ctx.group_id).eq('status', 'active').eq('turn', me())
    .order('updated_at', { ascending: false });
  S.myTurnGames = data?.length || 0;
  S.myTurnList = data || [];
}

// ------------------------------------------------------------------ sekme
export function tabView() {
  return `<div class="gm-fix">${header('Oyunlar')}<div id="games-top"></div></div><div id="games-body"><p class="sub">Yükleniyor…</p></div>`;
}

export async function mount() {
  bindHeader();
  // Üst kısım sabit, sadece maç listesi kendi kutusunda kayar
  document.getElementById('games-body')?.closest('.content')?.classList.add('games-page');
  try {
    const { data, error } = await sb.from('games').select('*').eq('group_id', S.ctx.group_id)
      .order('updated_at', { ascending: false }).limit(150);
    if (error) throw error;
    G.games = data || [];
    const tq = await sb.from('tournaments').select('*').eq('group_id', S.ctx.group_id).order('created_at', { ascending: false }).limit(10);
    G.tours = tq.data || [];
  } catch (e) { toast(errText(e)); }
  S.myTurnList = G.games.filter((g) => g.status === 'active' && g.turn === me());
  S.myTurnGames = S.myTurnList.length;
  updateTabDots();
  drawTab();
}

function drawTab() {
  const box = document.getElementById('games-body'); if (!box) return;
  const mineActive = G.games.filter((g) => g.status === 'active' && g.players.includes(me()));
  const othersActive = G.games.filter((g) => g.status === 'active' && !g.players.includes(me()));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  // Şampiyonlar: her alt oyun ayrı sayılır (hazır olanlar)
  const BEST = SUBGAMES.filter((x) => x.ready).map((x) => [x.k, x.n]);
  const best = BEST.map(([k, n]) => {
    const wins = {};
    G.games.filter((g) => g.kind === k && g.status === 'finished' && g.winner && !isBot(g.winner) && new Date(g.finished_at) >= monthStart
      && !(g.tournament_id && G.tours.some((t) => t.id === g.tournament_id && t.status === 'cancelled')))
      .forEach((g) => { wins[g.winner] = (wins[g.winner] || 0) + 1; });
    return { k, n, top: Object.entries(wins).sort((a, b) => b[1] - a[1]).slice(0, 3) };
  });
  const first = (u) => esc(niceName(u));
  const live = best;
  // Şampiyon tablosu: her oyun bir satır, 1., 2., 3. yan yana (altın, gümüş, bronz)
  const MONTH = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date()).toLocaleUpperCase('tr-TR');
  const GI = { tavla: ['🎲', 'tavla'], king: ['♛', 'king'], batak: ['♠', 'batak'], okey: ['7', 'okey'], okey101: ['101', 'okey101'], tombala: ['90', 'tombala'] };
  const place = (e, r) => e ? `<div class="cp m${r}"><span class="cp-av">${avatar(nameOf(e[0]), e[0])}<i>${r}</i></span><span class="cp-t"><b>${first(e[0])}</b><small>${e[1]}</small></span></div>` : '<div class="cp none">—</div>';
  const champRow = (c) => `<div class="cr"><div class="cg"><i class="cg-${GI[c.k][1]}">${GI[c.k][0]}</i>${c.n}</div>
    ${c.top.length ? [0, 1, 2].map((r) => place(c.top[r], r + 1)).join('') : '<div class="cp empty">Henüz maç yok</div>'}</div>`;
  const activeOf = (kinds) => G.games.filter((g) => g.status === 'active' && kinds.includes(g.kind)).length;
  const gameCols = CARDS.length === 4 ? 2 : 3;
  const gameCard = (c) => {
    const n = activeOf(c.kinds);
    return `<button class="gm-card g-${c.id}" data-card="${c.id}">
    <span class="gm-art">${CARD_ART[c.id]}</span><b>${c.n}</b><span class="small">${c.sub}</span>
    <span class="gm-go">${n ? `<i class="gm-live"></i>${n} aktif masa` : `Masa aç ${svg('chev')}`}</span></button>`;
  };
  const chip = (g) => {
    const myTurn = g.turn === me();
    const who = g.kind === 'tavla' ? `${first(g.players.find((p) => p !== me()) || g.players[1])} ile` : `${GNAME[g.kind]} · ${g.state?.hand || 1}. el`;
    return `<button class="m-chip ${myTurn ? 'my' : ''}" data-game="${g.id}"><span class="game-ic ${g.kind}">${svg(GICON[g.kind] || 'game')}</span>
      <span class="grow"><b>${who}</b><small>${myTurn ? 'Sıra sende' : 'Bekle'}</small></span></button>`;
  };
  const row = (g) => matchRow(g);
  const top = document.getElementById('games-top');
  if (top) {
    // Sadece bu ay maç oynanmış oyunlar görünür; hiç maç yoksa kutu gizli ("Sıra sende" ana sayfada)
    const played = best.filter((c) => c.top.length);
    top.innerHTML = `${played.length ? `<section class="champ2 sm"><div class="c2-h"><b>${svg('crown', 'class="ui-ic"')} <span>${MONTH}</span> ŞAMPİYONLARI</b><em>galibiyet</em></div>
      ${played.map(champRow).join('')}</section>` : ''}
      <div class="gm-grid c${gameCols}">${CARDS.map(gameCard).join('')}</div>`;
    top.querySelectorAll('[data-card]').forEach((b) => b.onclick = () => openCard(b.dataset.card));
    top.querySelectorAll('[data-game]').forEach((b) => b.onclick = () => openGame(b.dataset.game));
  }
  // Kayan liste: benim maçlarım (sırası bende olanlar önce), gruptaki diğer maçlar, son bitenler
  const mine = mineActive.slice().sort((a, b) => (b.turn === me()) - (a.turn === me()));
  const weekAgo = Date.now() - 7 * 864e5;
  const done = G.games.filter((g) => g.status === 'finished' && g.players.includes(me()) && new Date(g.finished_at).getTime() > weekAgo).slice(0, 4);
  const tours = G.tours.filter((t) => t.status === 'active' || (t.status === 'finished' && t.finished_at && new Date(t.finished_at).getTime() > weekAgo));
  box.innerHTML = `
    ${tours.length ? `<p class="gm-sec">TURNUVALAR</p>${tours.map(tourRow).join('')}` : ''}
    ${mine.length ? `<p class="gm-sec">MAÇLARIN</p>${mine.map(row).join('')}` : ''}
    ${othersActive.length ? `<p class="gm-sec">GRUPTAKİ DİĞER MAÇLAR</p>${othersActive.map(row).join('')}` : ''}
    ${done.length ? `<p class="gm-sec">SON BİTENLER</p>${done.map(doneRow).join('')}` : ''}
    ${!tours.length && !mine.length && !othersActive.length && !done.length ? `<div class="empty">${ART.game}<b>Şu an masa yok</b><span>Yukarıdan bir oyun seçip masa aç</span></div>` : ''}`;
  box.querySelectorAll('[data-game]').forEach((b) => b.onclick = () => openGame(b.dataset.game));
  box.querySelectorAll('[data-tour]').forEach((b) => b.onclick = () => openTournament(b.dataset.tour));
}

// ------------------------------------------------------------------ maç satırları (liste)
// Tamamı büyük harfle kaydedilmiş isimler listede düzgün yazılır: GÖREGEN → Göregen
const niceName = (u) => {
  const w = (nameOf(u) || '').split(' ')[0] || '';
  return w.length > 2 && w === w.toLocaleUpperCase('tr-TR') ? w[0] + w.slice(1).toLocaleLowerCase('tr-TR') : w;
};
const KIND_IC = (k) => k === 'okey101' ? '<b class="gi-101">101</b>' : svg(GICON[k] || 'game');
function whenShort(d) {
  const t = new Date(d), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(t)) / 864e5);
  const hm = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(t);
  void hm;
  return diff === 0 ? 'Bugün' : diff === 1 ? 'Dün' : new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' }).format(t);
}
function matchRow(g) {
  const st = g.state || {};
  const pi = g.players.indexOf(me());
  const mine = pi >= 0;
  const done = g.status === 'finished';
  const myTurn = !done && g.turn === me();
  const won = done && g.winner === me();
  // başlık ve ayrıntı
  let meta = '', prog = null;
  if (g.kind === 'tavla') {
    const sc = st.score || [0, 0];
    const a = mine ? sc[pi] : sc[0], b = mine ? sc[1 - pi] : sc[1];
    meta = `${g.match_to === 1 ? 'Tek el' : `${g.match_to} sayılık`} · <b class="mr-sc">${a}–${b}</b>`;
  } else if (g.kind === 'tombala') {
    meta = done ? '' : st.phase === 'lobby' ? 'Kartlar alınıyor' : `${st.hands > 1 ? `${st.hand}. el / ${st.hands} · ` : ''}${st.drawn?.length || 0} taş çıktı`;
    if (!done && st.phase !== 'lobby') prog = (st.drawn?.length || 0) / 90;
  } else {
    const total = g.kind === 'king' ? 20 : g.kind === 'okey' ? 0 : (st.hands || g.match_to || 0);
    meta = done ? '' : `${st.hand || 1}. el${total ? ` / ${total}` : ''}`;
    if (total && !done) prog = Math.min(1, ((st.hand || 1) - 1) / total);
  }
  if (done) meta = `${whenShort(g.finished_at)}${g.kind === 'tavla' ? ` · <b class="mr-sc">${(mine ? [st.score?.[pi], st.score?.[1 - pi]] : st.score || []).join('–')}</b>` : ''}`;
  const order = g.kind === 'tavla' && mine ? [g.players[1 - pi], me()] : g.kind === 'tombala' ? g.players.slice(0, 6) : g.players;
  const faces = order.map((u) => `<span class="mr-f ${!done && g.turn === u ? 'turn' : ''} ${done && g.winner === u ? 'win' : ''} ${done && g.winner && g.winner !== u ? 'lose' : ''}">${avatar(nameOf(u), u)}${done && g.winner === u ? `<i class="mr-crown">${svg('crown')}</i>` : ''}</span>`).join('');
  const names = g.players.filter((u) => u !== me()).map(niceName).join(', ');
  const state = done ? (won ? `<span class="mr-st win">${svg('trophy')}Kazandın</span>` : `<span class="mr-st end">Bitti</span>`)
    : myTurn ? '<span class="mr-st my">Sıra sende</span>'
      : g.kind === 'tombala' ? `<span class="mr-st live"><i></i>${st.phase === 'lobby' && !mine ? 'Katıl' : 'Canlı'}</span>` : mine ? '<span class="mr-st wait">Bekle</span>' : '<span class="mr-st live"><i></i>Canlı</span>';
  return `<button class="mrow ${myTurn ? 'my' : ''} ${done ? 'done' : ''}" data-game="${g.id}">
    <span class="game-ic ${g.kind}">${KIND_IC(g.kind)}</span>
    <span class="mr-mid">
      <span class="mr-t">${g.tournament_id ? svg('trophy', 'class="ui-ic t-ic"') : ''}<b>${GNAME[g.kind]}</b><span class="mr-n">${esc(names)}</span></span>
      <span class="mr-p"><span class="mr-fs">${faces}</span><span class="mr-meta">${meta}</span></span>
      ${prog != null ? `<span class="mr-bar"><i style="width:${Math.round(prog * 100)}%"></i></span>` : ''}
    </span>
    ${state}</button>`;
}
// Biten maç satırı
function doneRow(g) { return matchRow(g); }

// Oyun kartları: aynı masada oynanan oyunlar bir kartta, basınca seçenek
const SUBGAMES = [
  { k: 'tavla', n: 'Tavla', ready: true },
  { k: 'king', n: 'King', ready: true },
  { k: 'batak', n: 'Batak', ready: true },
  { k: 'okey', n: 'Okey', ready: true },
  { k: 'okey101', n: '101', ready: true },
  { k: 'tombala', n: 'Tombala', ready: true },
];
const CARDS = [
  { id: 'tavla', n: 'Tavla', sub: '2 kişi', kinds: ['tavla'] },
  { id: 'kart', n: 'King · Batak', sub: '4 kişi · iskambil', kinds: ['king', 'batak'] },
  { id: 'tas', n: 'Okey · 101', sub: '4 kişi · taş', kinds: ['okey', 'okey101'] },
  { id: 'tombala', n: 'Tombala', sub: '2–12 kişi · çinko', kinds: ['tombala'] },
];
const CARD_ART = {
  tombala: `<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="3" y="9" width="34" height="27" rx="3" fill="#FFF6E4" stroke="#C5392F" stroke-width="1.4"/>${[[0, 0], [2, 0], [3, 0], [1, 1], [2, 1], [0, 2], [3, 2]].map(([a, b]) => `<rect x="${6 + a * 7.3}" y="${12 + b * 7.6}" width="6" height="6" rx="1.2" fill="${b === 1 ? '#F2A33B' : '#EAD9B8'}"/>`).join('')}<circle cx="47" cy="26" r="13" fill="#C98F4E"/><circle cx="47" cy="24" r="12" fill="#EBC48A"/><circle cx="47" cy="24" r="9" fill="none" stroke="#A86B30" stroke-width=".9"/><text x="47" y="28.6" text-anchor="middle" font-size="12" font-weight="800" fill="#7A1F1B">90</text></svg>`,
  tavla: `<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="2" y="4" width="60" height="36" rx="5" fill="#C99A62"/><rect x="5" y="7" width="54" height="30" rx="3" fill="#E8CFA6"/>
    <path d="M7 7 l4 13 4-13z M17 7 l4 13 4-13z M39 7 l4 13 4-13z M49 7 l4 13 4-13z" fill="#7A4A26"/><path d="M12 37 l4-13 4 13z M22 37 l4-13 4 13z M44 37 l4-13 4 13z" fill="#FFF7EA"/>
    <rect x="31" y="7" width="2" height="30" fill="#7A4A26"/><circle cx="10.5" cy="11" r="3.2" fill="#fff" stroke="#8a6a4a" stroke-width=".8"/><circle cx="52.5" cy="33" r="3.2" fill="#5A3519"/></svg>`,
  kart: `<svg viewBox="0 0 64 44" aria-hidden="true"><g transform="rotate(-12 24 26)"><rect x="12" y="8" width="22" height="31" rx="3" fill="#fff" stroke="#1F5C3A" stroke-width="1.2"/><text x="16" y="19" font-size="9" font-weight="800" fill="#1A1410">K</text><path d="M23 26 c-3-4-7 0-3 4 l3 3 3-3 c4-4 0-8-3-4z" fill="#1A1410"/></g>
    <g transform="rotate(10 40 24)"><rect x="30" y="6" width="22" height="31" rx="3" fill="#fff" stroke="#1F5C3A" stroke-width="1.2"/><text x="34" y="17" font-size="9" font-weight="800" fill="#D63A2F">A</text><path d="M41 22 c-2-3-6-1-4 3 l4 5 4-5 c2-4-2-6-4-3z" fill="#D63A2F"/></g></svg>`,
  tas: `<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="4" y="30" width="56" height="9" rx="2" fill="#8B5A34"/>
    ${[['7', '#D63A2F', '7'], ['21', '#1A1410', '8'], ['35', '#1D6FB8', '9'], ['49', '#E0A31B', '★']].map(([x, c, t]) => `<rect x="${x}" y="8" width="12" height="20" rx="2.2" fill="#FFF8EC" stroke="#D9CDB8" stroke-width=".8"/><text x="${+x + 6}" y="21.5" text-anchor="middle" font-size="9" font-weight="800" fill="${c}">${t}</text>`).join('')}</svg>`,
};
// Aynı anda en fazla 2 oyun (botlu maçlar dahil); devam eden turnuva da 1 oyun sayılır (elenene kadar)
function busyCount(u = me()) {
  const free = G.games.filter((g) => g.status === 'active' && g.kind !== 'tombala' && !g.tournament_id && g.players.includes(u)).length;
  const tours = G.tours.filter((t) => t.status === 'active' && t.players.includes(u)).filter((t) => {
    if (t.format === 'lig') return true;
    const tg = G.games.filter((g) => g.tournament_id === t.id && g.players.includes(u));
    if (tg.some((g) => g.status === 'active')) return true;
    const semis = G.games.some((g) => g.tournament_id === t.id && g.t_round === 2);
    return !tg.some((g) => g.status === 'finished' && g.winner !== u && !(t.players.length === 6 && g.t_round === 1 && !semis));
  }).length;
  return free + tours;
}
function busyBlock() {
  if (busyCount() < 2) return false;
  toast('Zaten 2 oyunun var, biri bitince yeni oyun açabilirsin', 3500);
  return true;
}

function openCard(id) {
  if (id === 'tombala') return TBU.pick(openGame);
  if (busyBlock()) return;
  if (id === 'tavla') return pickOpponent();
  const subs = id === 'kart'
    ? [['king', 'King', '20 el · ceza ve koz', pickKing], ['batak', 'Batak', 'İhaleli ya da koz maça · tekli ya da eşli', pickBatak]]
    : [['okey', 'Okey', 'Klasik · gösterge ve okey taşı', () => pickOkey('okey')], ['okey101', '101', '101 ile açılır · işleme · ceza puanı', () => pickOkey('101')]];
  openSheet(`${sheetHead(id === 'kart' ? 'King · Batak' : 'Okey · 101')}
    ${subs.map(([k, n, d, fn]) => `<button class="choice ${fn ? '' : 'later'}" data-sub="${k}" ${fn ? '' : 'disabled'}><b>${n}${fn ? '' : ' <span class="pill">Yakında</span>'}</b><span>${d}</span></button>`).join('')}`, () => {
    document.querySelectorAll('[data-sub]').forEach((b) => b.onclick = () => {
      const f = subs.find((x) => x[0] === b.dataset.sub)?.[3]; if (f) f();
    });
  });
}

function pickOpponent() {
  const list = activeMembers().filter((m) => m.user_id !== me());
  let len = 5;
  try { len = +localStorage.getItem('tayfa-tavla-uzunluk') || 5; } catch (_) { /* */ }
  if (![1, 3, 5, 7].includes(len)) len = 5;
  openSheet(`${sheetHead('Kimle oynayacaksın?')}
    <div class="len-pick"><span>Maç uzunluğu</span><div class="seg len-seg" id="len-seg">${[[1, 'Tek el'], [3, '3 sayı'], [5, '5 sayı'], [7, '7 sayı']].map(([v, t]) => `<button data-len="${v}" class="${v === len ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <button class="call-open tour-open" id="tour-open"><span>${svg('trophy', 'class="ui-ic"')}</span><span class="grow"><b>Turnuva aç</b><small>3 kişi lig · 4, 6, 8 kişi eleme</small></span>${svg('chev')}</button>
    ${list.map((m) => `<button class="game-row" data-opp="${m.user_id}">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow name">${esc(m.display_name)}</div>${svg('chev')}</button>`).join('')}
    <button class="game-row" data-opp="${BOT_IDS[0]}">${avatar('Kaptan', BOT_IDS[0], 'lg')}<div class="grow"><div class="name">Kaptan</div><div class="small">Bot · zor oynar</div></div>${svg('chev')}</button>
`, () => {
    document.querySelectorAll('[data-len]').forEach((b) => b.onclick = () => {
      len = +b.dataset.len;
      try { localStorage.setItem('tayfa-tavla-uzunluk', String(len)); } catch (_) { /* */ }
      document.querySelectorAll('[data-len]').forEach((x) => x.classList.toggle('on', x === b));
    });
    document.getElementById('tour-open').onclick = () => pickTournament();
    document.querySelectorAll('[data-opp]').forEach((b) => b.onclick = async () => {
      try {
        const id = await rpc('create_game', { p_opponent: b.dataset.opp, p_kind: 'tavla', p_match_to: len });
        closeSheet(); openGame(id);
      } catch (e) { toast(errText(e)); }
    });
  });
}

// King için 3 kişi seç
function pickKing() {
  const list = activeMembers().filter((m) => m.user_id !== me());
  const picked = new Set();
  const draw = () => {
    const bots = 3 - picked.size;
    return `${sheetHead('King masası aç')}
    <p class="sub">En fazla 3 kişi seç. Boş kalan koltuklara bot oturur (Kaptan, Lodos, Poyraz).</p>
    ${list.map((m) => `<button class="game-row ${picked.has(m.user_id) ? 'picked-row' : ''}" data-kp="${m.user_id}">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow name">${esc(m.display_name)}</div>
      <span class="check ${picked.has(m.user_id) ? 'on' : ''}">${picked.has(m.user_id) ? svg('check') : ''}</span></button>`).join('')}
    <button class="btn primary block" id="kp-go">${bots ? `Masayı aç · ${picked.size ? `${picked.size} kişi + ` : ''}${bots} bot` : 'Masayı aç'}</button>`;
  };
  const bind = () => {
    document.querySelectorAll('[data-kp]').forEach((b) => b.onclick = () => {
      const u = b.dataset.kp;
      if (picked.has(u)) picked.delete(u); else if (picked.size < 3) picked.add(u);
      document.querySelector('.sheet').innerHTML = '<div class="grab"></div>' + draw(); bind();
    });
    document.getElementById('kp-go')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const id = await rpc('create_king', { p_others: [...picked] }); closeSheet(); openGame(id); }
      catch (err) { toast(errText(err)); e.target.disabled = false; }
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  };
  openSheet(draw(), bind);
}

// Batak masası: tür, tekli/eşli, el sayısı, en fazla 3 arkadaş (eşlide eşini seç), boş koltuğa bot
function pickBatak() {
  const list = activeMembers().filter((m) => m.user_id !== me());
  const o = { mode: 'ihale', esli: false, hands: 12, picked: new Set(), partner: null };
  const seg = (k, opts) => `<div class="seg3 two">${opts.map(([v, l]) => `<button data-o="${k}" data-v="${v}" class="${String(o[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const draw = () => {
    const bots = 3 - o.picked.size;
    const mates = [...o.picked];
    return `${sheetHead('Batak masası aç')}
    <p class="section-title" style="margin-top:0">Oyun</p>${seg('mode', [['ihale', 'İhaleli'], ['koz', 'Koz maça']])}
    <p class="section-title">Oynayış</p>${seg('esli', [[false, 'Tekli'], [true, 'Eşli']])}
    <p class="section-title">El sayısı</p>${seg('hands', [[8, '8 el'], [12, '12 el']])}
    <p class="section-title">Kimler oynasın? <small style="font-weight:500">(en fazla 3, boşa bot oturur)</small></p>
    ${list.map((m) => `<button class="game-row ${o.picked.has(m.user_id) ? 'picked-row' : ''}" data-bp="${m.user_id}">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow name">${esc(m.display_name)}</div>
      <span class="check ${o.picked.has(m.user_id) ? 'on' : ''}">${o.picked.has(m.user_id) ? svg('check') : ''}</span></button>`).join('')}
    ${o.esli ? `<p class="section-title">Eşin (karşında oturur)</p><div class="mate-row">${mates.map((u) => `<button class="mate-b ${o.partner === u ? 'on' : ''}" data-mate="${u}">${avatar(nameOf(u), u)}${esc(nameOf(u).split(' ')[0])}</button>`).join('')}
      <button class="mate-b ${o.partner ? '' : 'on'}" data-mate="">Bot</button></div>` : ''}
    <button class="btn primary block" id="bp-go">${bots ? `Masayı aç · ${o.picked.size ? `${o.picked.size} kişi + ` : ''}${bots} bot` : 'Masayı aç'}</button>`;
  };
  const bind = () => {
    document.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
      const k = b.dataset.o; const v = b.dataset.v;
      o[k] = k === 'esli' ? v === 'true' : k === 'hands' ? +v : v;
      redraw();
    });
    document.querySelectorAll('[data-bp]').forEach((b) => b.onclick = () => {
      const u = b.dataset.bp;
      if (o.picked.has(u)) { o.picked.delete(u); if (o.partner === u) o.partner = null; } else if (o.picked.size < 3) o.picked.add(u);
      redraw();
    });
    document.querySelectorAll('[data-mate]').forEach((b) => b.onclick = () => { o.partner = b.dataset.mate || null; redraw(); });
    document.getElementById('bp-go')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const id = await rpc('create_batak', { p_others: [...o.picked], p_partner: o.esli ? o.partner : null, p_mode: o.mode, p_esli: o.esli, p_hands: o.hands });
        closeSheet(); openGame(id);
      } catch (err) { toast(errText(err)); e.target.disabled = false; }
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  };
  const redraw = () => { const sh = document.querySelector('.sheet'); const y = sh?.scrollTop; sh.innerHTML = '<div class="grab"></div>' + draw(); sh.scrollTop = y; bind(); };
  openSheet(draw(), bind);
}

// Okey / 101 masası: en fazla 3 arkadaş, boş koltuğa bot
function pickOkey(variant) {
  const list = activeMembers().filter((m) => m.user_id !== me());
  const o = { opt: variant === '101' ? 5 : 20, picked: new Set() };
  const opts = variant === '101' ? [[5, '5 el'], [7, '7 el']] : [[10, 'Kısa · 10 puan'], [20, 'Klasik · 20 puan']];
  const draw = () => {
    const bots = 3 - o.picked.size;
    return `${sheetHead(variant === '101' ? '101 masası aç' : 'Okey masası aç')}
    <p class="section-title" style="margin-top:0">${variant === '101' ? 'El sayısı' : 'Başlangıç puanı'}</p>
    <div class="seg3 two">${opts.map(([v, l]) => `<button data-op="${v}" class="${o.opt === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="section-title">Kimler oynasın? <small style="font-weight:500">(en fazla 3, boşa bot oturur)</small></p>
    ${list.map((m) => `<button class="game-row ${o.picked.has(m.user_id) ? 'picked-row' : ''}" data-op-u="${m.user_id}">${avatar(m.display_name, m.user_id, 'lg')}<div class="grow name">${esc(m.display_name)}</div>
      <span class="check ${o.picked.has(m.user_id) ? 'on' : ''}">${o.picked.has(m.user_id) ? svg('check') : ''}</span></button>`).join('')}
    <button class="btn primary block" id="op-go">${bots ? `Masayı aç · ${o.picked.size ? `${o.picked.size} kişi + ` : ''}${bots} bot` : 'Masayı aç'}</button>`;
  };
  const bind = () => {
    document.querySelectorAll('[data-op]').forEach((b) => b.onclick = () => { o.opt = +b.dataset.op; redraw(); });
    document.querySelectorAll('[data-op-u]').forEach((b) => b.onclick = () => {
      const u = b.dataset.opU; if (o.picked.has(u)) o.picked.delete(u); else if (o.picked.size < 3) o.picked.add(u); redraw();
    });
    document.getElementById('op-go')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const id = await rpc('create_okey', { p_others: [...o.picked], p_variant: variant, p_opt: o.opt }); closeSheet(); openGame(id); }
      catch (err) { toast(errText(err)); e.target.disabled = false; }
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet);
  };
  const redraw = () => { const sh = document.querySelector('.sheet'); const y = sh?.scrollTop; sh.innerHTML = '<div class="grab"></div>' + draw(); sh.scrollTop = y; bind(); };
  openSheet(draw(), bind);
}

function openGame(id) {
  history.replaceState(null, '', '#oyun/' + id);
  route('#oyun/' + id);
}

// ------------------------------------------------------------------ tavla masası
export async function renderGame() {
  const $app = document.getElementById('app');
  $app.innerHTML = `<div class="screen enter"><main class="content no-tabs game-screen">
    <div class="g-top">
      <button class="icon-btn" id="g-back" aria-label="Oyunlara dön">${svg('back')}</button>
      <div class="grow" id="g-title"><h1>Tavla</h1></div>
      ${Ses.btnHtml('icon-btn')}
      <button class="icon-btn rd-top" id="g-radio" data-rd-ic aria-label="Radyo">${svg('radio')}</button>
      <button class="icon-btn chat-n-btn" id="g-gen" aria-label="Genel sohbet">${svg('chat')}</button>
      <button class="icon-btn" id="g-menu" aria-label="Oyun seçenekleri">${svg('dots')}</button>
    </div>
    <div id="g-body" style="display:flex;flex-direction:column;gap:12px"><p class="sub">Masa hazırlanıyor…</p></div></main></div>`;
  document.getElementById('g-back').onclick = () => goMain('game');
  document.getElementById('g-gen').onclick = () => route('#sohbet');
  document.getElementById('g-menu').onclick = gameMenu;
  Radio.paintAll();
  drawChatCount();
  G.rollSeen = undefined; G.view0 = null; G.anim = null; G.animating = false;
  startPresence(S.gameId);
  Radio.shareJoin(S.gameId);
  G.tour = null;
  await reloadGame();
  startPoll();
  if (G.game?.tournament_id) {
    const { data: t } = await sb.from('tournaments').select('*').eq('id', G.game.tournament_id).maybeSingle();
    G.tour = t || null; drawGame();
  }
  if (G.game) Sohbet.gameChatLoad(G.game, () => drawChatBar(), G.tour ? { tid: G.tour.id, players: G.tour.players } : null).then(drawChatBar).catch((e) => console.warn(e));
  if (G.channel) sb.removeChannel(G.channel);
  G.pres = [];
  G.channel = sb.channel('oyun-' + S.gameId, { config: { presence: { key: me() } } })
    .on('presence', { event: 'sync' }, () => {
      G.pres = Object.keys(G.channel?.presenceState?.() || {});
      drawWatch();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `game_id=eq.${S.gameId}` }, ({ new: m }) => Sohbet.gameChatIncoming(m))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'king_hands', filter: `game_id=eq.${S.gameId}` }, async () => {
      if (!isCard(G.game?.kind) && !isTile(G.game?.kind)) return;
      await loadHandFor(G.game); drawGame();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${S.gameId}` }, async ({ new: g }) => {
      if (g.kind !== 'tavla') {
        if ((isTile(g.kind) || g.kind === 'tombala') && G.game && older(g, G.game)) return; // geç gelen eski güncelleme
        if (g.kind === 'tombala') { applyTombala(g); return; }
        const newHand = G.game?.state?.hand !== g.state?.hand || G.game?.state?.phase === 'deal';
        G.game = g;
        if (newHand || isTile(g.kind)) await loadHandFor(g);
        drawGame(); return;
      }
      const turnChanged = G.game?.turn !== g.turn || JSON.stringify(G.game?.state?.dice) !== JSON.stringify(g.state?.dice);
      const prev = G.game?.state;
      const last = g.state?.last;
      const pIdx = g.players.indexOf(me());
      const meIdx = pIdx === -1 ? 0 : pIdx;
      if (prev && last && last.moves?.length && last.by !== pIdx && JSON.stringify(prev.last) !== JSON.stringify(last) && document.visibilityState === 'visible') {
        G.anim = { start: { board: prev.board, bar: prev.bar, off: prev.off }, moves: last.moves, by: last.by, meIdx };
      }
      G.game = g;
      if (turnChanged) { G.done = []; G.sel = null; }
      if (G.anim && !G.animating) playOppAnim(); else drawGame();
    }).subscribe((status) => { if (status === 'SUBSCRIBED') G.channel?.track?.({ at: Date.now() }).catch?.(() => {}); });
}
// Masadaki izleyiciler: 👁 isim (oynamayanlar); dokununca liste
function drawWatch() {
  let el = document.getElementById('g-watch');
  const vs = G.game ? (G.pres || []).filter((u) => u && !G.game.players.includes(u)) : [];
  if (!vs.length || S.view !== 'game') { el?.remove(); return; }
  // masanın sağ üst köşesi (tavla tahtası, kart masası, okey masası)
  const host = document.querySelector('#g-watch-slot, #g-body .k-table, .ol-screen') || document.body;
  if (!el || el.parentElement !== host) {
    el?.remove(); el = document.createElement('button'); el.id = 'g-watch'; el.className = 'g-watch' + (host === document.body ? ' floating' : ''); host.appendChild(el);
  }
  const first = (u) => esc((nameOf(u) || '').split(' ')[0]);
  const shown = vs.filter((u) => u !== me());
  const meWatching = vs.includes(me());
  const names = shown.slice(0, 2).map(first).join(', ') + (shown.length > 2 ? ` +${shown.length - 2}` : '');
  el.innerHTML = `${svg('eye')}<span>${shown.length ? `${names} izliyor` : 'İzliyorsun'}</span>`;
  el.classList.toggle('me-only', !shown.length && meWatching);
  el.onclick = () => openSheet(`${sheetHead('İzleyenler')}${vs.map((u) => `<div class="si-row">${avatar(nameOf(u), u)}<span class="grow">${esc(nameOf(u))}${u === me() ? ' <small>(sen)</small>' : ''}</span>${svg('eye', 'class="ui-ic"')}</div>`).join('')}`);
}
// Canlı bağlantı koparsa (iPhone arka plandan dönünce sık olur) oyunu düzenli olarak sunucudan tazele
let pollT = null;
async function pollGame() {
  if (S.view !== 'game' || !G.game || document.visibilityState !== 'visible' || G.animating) return;
  if (G.busy && Date.now() - (G.busyAt || 0) < 15000) return;
  const { data } = await sb.from('games').select('*').eq('id', G.game.id).maybeSingle();
  if (!data || data.updated_at === G.game.updated_at) return;
  const newHand = G.game.state?.hand !== data.state?.hand;
  const turnChanged = G.game.turn !== data.turn;
  G.game = data;
  if (turnChanged) { G.done = []; G.sel = null; }
  if (isCard(data.kind) || isTile(data.kind)) await loadHandFor(data); else if (newHand) { /* */ }
  drawGame();
}
function startPoll() { stopPoll(); pollT = setInterval(pollGame, 6000); }
function stopPoll() { if (pollT) { clearInterval(pollT); pollT = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.view === 'game') setTimeout(pollGame, 300); });

export function closeGame() {
  closeWinOv(); document.querySelector('.taunt-bubble')?.remove();
  Radio.shareLeave();
  OKU.leave(); TBU.leave();
  G.entered = null;
  stopPoll();
  KU.stopVoice();
  if (G.channel) { sb.removeChannel(G.channel); G.channel = null; }
  G.pres = []; document.getElementById('g-watch')?.remove();
  stopPresence();
  Sohbet.gameChatStop();
}
// Oyun ekranındayken genel sohbete gelen mesaj sayısı (bildirim yerine)
export function drawChatCount() {
  const b = document.getElementById('g-gen'); if (!b) return;
  const n = S.unreadCount || 0;
  b.querySelector('.n')?.remove();
  if (n) b.insertAdjacentHTML('beforeend', `<span class="n">${n > 99 ? '99+' : n}</span>`);
  b.setAttribute('aria-label', n ? `Genel sohbet, ${n} yeni mesaj` : 'Genel sohbet');
}

// Oyun ekranı açıkken sunucuya "buradayım" de: bu oyunla ilgili bildirim gelmesin
let presT = null;
function startPresence(id) {
  stopPresence(true);
  const beat = () => { if (document.visibilityState === 'visible' && S.view === 'game' && S.gameId === id) rpc('set_presence', { p_game: id }).catch(() => {}); };
  beat();
  presT = setInterval(() => { if (S.view !== 'game' || S.gameId !== id) return stopPresence(); beat(); }, 20000);
}
function stopPresence(silent) {
  if (presT) { clearInterval(presT); presT = null; }
  if (!silent) rpc('set_presence', { p_game: null }).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (S.view !== 'game') return;
  if (document.visibilityState === 'visible') startPresence(S.gameId);
  else stopPresence();
});

// Sürprizli zar: iki çiftten seçim (sadece seçen oyuncu görebilir)
async function loadPick() {
  if (!G.game || G.game.kind !== 'tavla') { G.pickOpts = null; return; }
  const { data } = await sb.from('tavla_secret').select('opts').eq('game_id', G.game.id).eq('user_id', me()).maybeSingle();
  G.pickOpts = data?.opts || null;
}
async function reloadGame() {
  const { data, error } = await sb.from('games').select('*').eq('id', S.gameId).maybeSingle();
  if (error || !data) { document.getElementById('g-body').innerHTML = '<p class="sub">Oyun bulunamadı.</p>'; return; }
  G.game = data; G.done = []; G.sel = null;
  if (isCard(data.kind) || isTile(data.kind)) await loadHandFor(data);
  else if (data.status === 'active' && data.turn === me() && !data.state?.dice?.length) await loadPick(); else G.pickOpts = null;
  drawGame();
}

// Tombala: sunucudan gelen yeni durum (kendi isteğim, canlı bağlantı ya da yoklama)
function applyTombala(n) {
  if (S.view !== 'game' || !G.game || n.id !== G.game.id || older(n, G.game)) return;
  const join = !G.game.players.includes(me()) && n.players.includes(me()); G.game = { ...G.game, ...n };
  if (join) Sohbet.gameChatLoad(G.game, () => drawChatBar()).then(drawChatBar).catch(() => {});
  drawGame();
}
const older = (a, b) => new Date(a.updated_at).getTime() < new Date(b.updated_at).getTime();
async function call(action, extra = {}) {
  // Önceki istek takılı kaldıysa (iPhone arka plana alınınca olabiliyor) 15 sn sonra kilidi aç
  if (G.busy && Date.now() - (G.busyAt || 0) < 15000) return false;
  G.busy = true; G.busyAt = Date.now(); drawGame();
  try {
    const req = sb.functions.invoke(FN[G.game.kind] || 'tavla', { body: { action, game_id: G.game.id, ...extra } });
    const late = new Promise((_, rej) => setTimeout(() => rej(new Error('Sunucu geç cevap verdi, masa yenileniyor')), 15000));
    const { data, error } = await Promise.race([req, late]);
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.hata) msg = j.hata; } catch (_) { /* */ }
      throw new Error(msg);
    }
    if (data?.hata) throw new Error(data.hata);
    if (data?.pick) await loadPick();
    G.busy = false;
    // Okey: yeni masa cevabın içinde gelir, ayrıca yüklemeye gerek yok (bu arada daha yenisi geldiyse o kalır)
    if (data?.game && isTile(G.game?.kind) && data.game.id === G.game.id) {
      if (!older(data.game, G.game)) { G.game = { ...G.game, ...data.game }; if (Array.isArray(data.hand)) OKU.setHand(G.game, data.hand); }
      if (G.snd?.sig.h === G.game.state.hand) G.snd = null;
      loadMyTurns().then(updateTabDots).catch(() => {});
      return true;
    }
    // Masayı arkadan tazele, oyuncuyu bekletme
    reloadGame().catch(() => {});
    loadMyTurns().then(updateTabDots).catch(() => {});
    return true;
  } catch (e) {
    G.busy = false; toast(errText(e));
    await reloadGame().catch(() => drawGame()); // masayı sunucudaki hâliyle eşitle
    return false;
  }
}

function gameMenu() {
  const g = G.game; if (!g) return;
  if (g.kind === 'tombala') {
    const canClose = g.status === 'active' && (g.created_by === me() || isAdmin());
    openSheet(`${sheetHead('Tombala')}${TBU.menuHtml(g)}
      <button class="btn block" id="k-m-score">Puan tablosu</button><button class="btn block" id="k-m-rules">Kurallar</button><button class="btn block" id="tb-m-gen">Genel sohbet</button>
      ${canClose ? '<button class="btn block danger" id="k-m-close">Masayı kapat</button>' : ''}<button class="btn block" data-close>Kapat</button>`, () => {
      TBU.menuBind(); document.getElementById('k-m-score').onclick = () => TBU.scoreSheet(G.game); document.getElementById('k-m-rules').onclick = () => TBU.rulesSheet(); document.getElementById('tb-m-gen').onclick = () => { closeSheet(); route('#sohbet'); };
      document.getElementById('k-m-close')?.addEventListener('click', () => { if (!confirm('Masa herkes için kapanacak ve oyun bitecek. Emin misin?')) return; closeSheet(); TBU.closeTable(); });
    });
    return;
  }
  if (g.kind !== 'tavla') {
    const canClose = g.status === 'active' && (g.created_by === me() || S.ctx.role === 'admin');
    const b = g.kind === 'batak', t = isTile(g.kind);
    openSheet(`${sheetHead(GNAME[g.kind])}
      <button class="btn block" id="k-m-score">Puan tablosu</button>
      <button class="btn block" id="k-m-rules">Kurallar</button>
      ${canClose ? '<button class="btn block danger" id="k-m-close">Masayı kapat</button>' : ''}
      <button class="btn block" data-close>Kapat</button>`, () => {
      document.getElementById('k-m-score').onclick = () => (t ? OKU.scoreSheet(g) : b ? KU.batakScore(g) : KU.scoreSheet(g));
      document.getElementById('k-m-rules').onclick = () => (t ? OKU.rulesSheet(g.kind === 'okey101') : b ? KU.batakRules() : KU.rulesSheet());
      document.getElementById('k-m-close')?.addEventListener('click', () => {
        if (!confirm('Masa herkes için kapanacak ve oyun bitecek. Emin misin?')) return;
        closeSheet(); call('close');
      });
    });
    return;
  }
  const playing = g.players.includes(me()) && g.status === 'active';
  openSheet(`${sheetHead('Tavla')}
    <p class="sub" style="line-height:1.5">Zarlar sunucuda atılır, hamleler kurallara göre kontrol edilir. Mars 2 sayı. Evde vurkaç yok: kendi evinde rakibi vuran taş o tur yerinden kalkamaz, evin dışında serbest. Eli kaybeden yeni ele başlar. Taş toplarken öndeki hep 2-1, rakibi hep 6-6 atsa bile sonuç değişmeyecekse el kendiliğinden biter.</p>
    ${playing ? `<button class="btn block" id="g-hand-resign">Bu eli bırak (pes)</button>
      <button class="btn block danger" id="g-resign">Maçı tamamen bırak</button>` : ''}
    <button class="btn block" data-close>Kapat</button>`, () => {
    document.getElementById('g-hand-resign')?.addEventListener('click', handResignSheet);
    document.getElementById('g-resign')?.addEventListener('click', () => {
      if (!confirm('Maçı bırakırsan rakibin maçı kazanır. Emin misin?')) return;
      closeSheet(); call('resign');
    });
  });
}

// beyazın bakışıyla: üst sıra soldan sağa 12..23, alt sıra soldan sağa 11..0
const TOP = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const BOTTOM = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];

// Bu el için pes: 1 puan ya da mars (2 puan); rakip onaylarsa el biter
function handResignSheet() {
  const opp = nameOf(G.game.players.find((x) => x !== me())).split(' ')[0];
  // Mars, hiç taş toplanmadıysa olur: bir taş bile topladıysam mars seçeneği sunulmaz
  const myOff = Number(G.game.state?.off?.[G.game.players.indexOf(me())] || 0);
  openSheet(`${sheetHead('Bu eli bırak')}
    <p class="sub" style="line-height:1.5">${esc(opp)} kabul ederse el biter ve puanı o alır. Reddederse oyun devam eder. Maçın geri kalanı sürer.</p>
    <button class="btn block" data-rp="1"><b>Normal pes</b> · ${esc(opp)} 1 puan alır</button>
    ${myOff > 0 ? '' : `<button class="btn block" data-rp="2"><b>Mars kabul</b> · ${esc(opp)} 2 puan alır</button>`}
    <button class="btn block" data-close>Vazgeç</button>`, () => {
    document.querySelectorAll('[data-rp]').forEach((b) => b.onclick = async () => {
      closeSheet();
      if (await call('offer_resign', { points: +b.dataset.rp })) toast(`Teklifin ${ek(opp, 'e')} gitti`);
    });
  });
}

function drawChatBar() {
  const ok = document.getElementById('ok-chat');
  if (ok) { const { unread: n, typing: ty } = Sohbet.gameChatSummary(); const b = ok.querySelector('b'); if (n) { if (b) b.textContent = n; else ok.insertAdjacentHTML('beforeend', `<b>${n}</b>`); } else b?.remove(); ok.classList.toggle('typing', !!ty); }
  const box = document.getElementById('g-chatbar'); if (!box || !G.game) return;
  if (!Sohbet.gameChatCan()) { box.innerHTML = ''; return; }
  const { last, unread, typing } = Sohbet.gameChatSummary();
  const g = G.game;
  const wait = g.status === 'active' && g.turn && g.turn !== me() && !isBot(g.turn) && g.players.includes(me()) ? Date.now() - new Date(g.updated_at).getTime() : 0;
  const canNudge = wait > 2 * 60 * 1000;
  box.innerHTML = `<div class="gc-row"><button class="gc-bar" id="g-chat">${svg('chat')}<span class="grow">${typing ? `<span class="gc-ty">${esc(typing)}<i class="tdots"><i></i><i></i><i></i></i></span>` : last ? esc(last) : g.tournament_id ? 'Turnuva sohbeti' : g.kind !== 'tavla' ? 'Masayla sohbet et' : 'Rakibinle sohbet et'}</span>${unread ? `<b class="gc-n">${unread}</b>` : ''}</button>
    <button class="gc-mute ${Sohbet.isTableMuted() ? 'off' : ''}" id="g-mute" aria-label="${Sohbet.isTableMuted() ? 'Masa mesajlarının sesini aç' : 'Masa mesajlarını sessize al'}">${svg(Sohbet.isTableMuted() ? 'bellOff' : 'bell')}</button>
    ${canNudge ? `<button class="nudge-btn" id="g-nudge" aria-label="${esc(nameOf(g.turn).split(' ')[0])} adlı oyuncuyu dürt">${svg('bell', 'class="ui-ic"')} Dürt</button>` : ''}</div>`;
  document.getElementById('g-chat').onclick = () => Sohbet.openGameChat(g);
  document.getElementById('g-mute').onclick = () => {
    const m = !Sohbet.isTableMuted(); Sohbet.setTableMuted(m);
    toast(m ? 'Sohbet sessiz' : 'Sohbet açık'); drawChatBar();
  };
  document.getElementById('g-nudge')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { await rpc('nudge_turn', { p_game: g.id }); toast(`${nameOf(g.turn).split(' ')[0]} dürtüldü 👉`); b.textContent = '✓ Dürtüldü'; }
    catch (er) { toast(errText(er)); b.disabled = false; }
  });
}
// Dürt tuşu süre dolunca kendiliğinden çıksın
setInterval(() => { if (S.view === 'game' && G.game && !document.querySelector('.sheet') && !document.getElementById('g-nudge')) drawChatBar(); }, 20000);

// Seçili taşın iki zarın toplamıyla (çiftte en uzağa) gidebileceği yerler. Ara nokta açık değilse gösterilmez.
function sumTargets(legal, done, sel) {
  const out = new Map(); // to → hamle dizisi
  const walk = (path, from) => {
    for (const m of T.nextSteps(legal, done.concat(path)).filter((x) => String(x.from) === String(from))) {
      const p2 = path.concat([m]);
      if (p2.length >= 2) {
        const k = String(m.to);
        if (!out.has(k) || out.get(k).length < p2.length) out.set(k, p2);
      }
      if (m.to !== 'off') walk(p2, m.to);
    }
  };
  walk([], sel);
  const res = [...out.entries()].map(([to, seq]) => ({ to, seq }));
  if (!res.length) return [];
  // çift zarda sadece en uzak noktayı göster (kafa karıştırmasın)
  const isDouble = G.game.state.dice.length === 4;
  if (isDouble) { const max = Math.max(...res.map((r) => r.seq.length)); return res.filter((r) => r.seq.length === max); }
  return res;
}

// Sıra botta ama bir süredir hareket yoksa (örn. masa yeni açıldı, bot başlıyor) sunucuya "bot oynasın" de
function kickBot(g) {
  if (!g || g.kind === 'tombala' || g.status !== 'active' || !g.players.includes(me())) return;
  const st = g.state;
  const who = g.kind === 'tavla' ? g.players[st.turn] : g.kind === 'king' ? g.players[st.phase === 'choose' ? st.chooser : st.turn] : g.turn;
  if (G.busy) return; // hamle yolda
  if (!isBot(who) && !(isTile(g.kind) && st.phase === 'deal')) return;
  const idle = Date.now() - new Date(g.updated_at).getTime();
  if (idle < 4000 || Date.now() - (G.kickAt || 0) < 12000) return;
  G.kickAt = Date.now();
  sb.functions.invoke(FN[g.kind] || 'tavla', { body: { action: 'bot', game_id: g.id } }).catch(() => {});
}
setInterval(() => { if (S.view === 'game' && G.game && document.visibilityState === 'visible') kickBot(G.game); }, 5000);

function drawGame() {
  if (G.drag?.on) { G.drag.redraw = true; return; } // taş sürüklenirken tahta yeniden çizilmez; bırakınca çizilir
  drawGame0(); drawWatch();
}
function drawGame0() {
  const box = document.getElementById('g-body'); const g = G.game;
  if (!box || !g) return;
  // 24 saati dolan maç kazanansız kapandı: ekrandan çık
  if (g.status === 'abandoned') {
    if (!G.goneShown) { G.goneShown = true; toast(g.kind === 'tombala' ? 'Tombala masası kapandı' : 'Bu maç 24 saati doldurduğu için kapandı', 3500); setTimeout(() => { G.goneShown = false; goMain('game'); }, 50); }
    return;
  }
  // Oyuncu masadayken radyo canlı ses satırında; izleyicide üst çubukta
  document.getElementById('g-radio')?.classList.toggle('hidden', g.players.includes(me()) && g.status === 'active');
  if (g.kind === 'tombala') {
    TBU.draw(g, box, { apply: applyTombala, home: () => goMain('game'), menu: gameMenu, chat: drawChatBar, confetti: confettiScreen, open: openGame });
    const fk = g.id + '|fin';
    if (g.status === 'finished' && !shownFx.has(fk)) { shownFx.add(fk); if (Date.now() - new Date(g.finished_at || 0).getTime() < 30000 && g.winner === me()) setTimeout(confettiScreen, 200); }
    return;
  }
  soundDiff(g);
  if (isTile(g.kind)) {
    const tt = document.getElementById('g-title'); const st = g.state;
    if (tt) tt.innerHTML = `<h1>${GNAME[g.kind]}</h1><p class="small">${st.hand}. el${st.variant === '101' ? ` / ${st.hands}` : ` · ${st.start} puanla`}</p>`;
    OKU.draw(g, box, call, { apply: (n) => { G.game = n; }, paint: () => { if (S.view === 'game' && G.game?.id === g.id) drawGame(); }, bind: () => {
      document.getElementById('ok-back')?.addEventListener('click', () => goMain('game'));
      document.getElementById('ok-back2')?.addEventListener('click', () => goMain('game'));
      document.getElementById('ok-menu')?.addEventListener('click', gameMenu);
    } });
    drawChatBar();
    Radio.paintTags();
    const fk = g.id + '|fin';
    if (g.status === 'finished' && !shownFx.has(fk)) { shownFx.add(fk); if (Date.now() - new Date(g.finished_at || 0).getTime() < 30000 && g.winner === me()) setTimeout(confettiScreen, 200); }
    return;
  }
  if (isCard(g.kind)) {
    const tt = document.getElementById('g-title');
    if (tt) tt.innerHTML = g.kind === 'batak' ? `<h1>Batak</h1><p class="small">${esc(BK.title(g.state))} · ${g.state.hand}. el / ${g.state.hands}</p>`
      : `<h1>King</h1><p class="small">${g.state.hand}. el / 20${g.state.contract ? '' : g.status === 'active' ? ' · seçim bekleniyor' : ''}</p>`;
    KU.draw(g, box, call);
    drawChatBar();
    Radio.paintTags();
    if (G.entered !== g.id) { G.entered = g.id; box.querySelectorAll('.k-hand .kc').forEach((c, i) => { c.style.animationDelay = `${i * 45}ms`; c.classList.add('deal'); }); }
    const fk = g.id + '|fin';
    if (g.status === 'finished' && !shownFx.has(fk)) { shownFx.add(fk); if (Date.now() - new Date(g.finished_at || 0).getTime() < 30000 && g.winner === me()) setTimeout(confettiScreen, 200); }
    return;
  }
  const st = g.state;
  const p = g.players.indexOf(me());            // -1: izleyici
  const view = p === -1 ? 0 : p;               // izleyici beyaz tarafından bakar
  const opp = g.players[view === 0 ? 1 : 0];
  const myTurn = g.status === 'active' && p >= 0 && st.turn === p;
  const rolled = myTurn && st.dice?.length > 0 && !G.view0;
  const tt = document.getElementById('g-title');
  if (tt) tt.innerHTML = `<h1>${p >= 0 ? `${esc(nameOf(opp))} ile tavla` : `${esc(nameOf(g.players[0]))} – ${esc(nameOf(g.players[1]))}`}</h1><p class="small">${g.tournament_id ? `${svg('trophy', 'class="ui-ic"')} ${G.tour ? tRound(G.tour.players.length, g.t_round) : 'Turnuva'} · ` : ''}${g.match_to === 1 ? 'Tek el' : `${g.match_to} sayılık maç · ${st.hand || 1}. el`}</p>`;

  let base = G.view0 || { board: st.board, bar: st.bar, off: st.off };
  // Yeni zar atıldıysa (kim atarsa atsın) yuvarlanma animasyonu
  const rk = st.dice?.length ? 'd' + g.updated_at : (st.last?.pass ? 'p' + g.updated_at : null);
  let animRoll = false;
  if (G.rollSeen === undefined) G.rollSeen = rk;
  else if (rk && rk !== G.rollSeen) { G.rollSeen = rk; animRoll = true; }
  const oppRolling = g.status === 'active' && st.dice?.length > 0 && st.turn !== p;
  let legal = null, next = [];
  if (rolled && !G.view0) {
    legal = T.legalSequences(base, p, st.dice);
    base = T.applySequence(base, p, G.done);
    next = T.nextSteps(legal, G.done);
  }
  const usedDice = G.done.map((m) => m.die);
  const fromSet = new Set(next.map((m) => String(m.from)));
  const targets = G.sel != null ? next.filter((m) => String(m.from) === String(G.sel)) : [];
  const targetSet = new Set(targets.map((m) => String(m.to)));
  const sums = G.sel != null && rolled ? sumTargets(legal, G.done, G.sel).filter((r) => !targetSet.has(r.to)) : [];
  const sumMap = new Map(sums.map((r) => [r.to, r]));
  const dieOf = (k) => { const m = targets.filter((x) => String(x.to) === k).sort((a, b) => a.die - b.die)[0]; return m ? m.die : ''; };
  const sumOf = (k) => sumMap.get(k)?.seq.reduce((n, m) => n + m.die, 0) || '';
  const lastTo = new Set((st.last?.moves || []).map((m) => String(m.to)));
  const complete = rolled && legal && G.done.length === legal.maxLen;
  // Toplama: bir taşın tek seçeneği toplamaksa dokunmak yeter; kalan bütün hamleler toplamaysa tek düğmeyle hepsi
  const onlyOff = (k) => { const t = next.filter((m) => String(m.from) === k); return t.length > 0 && t.every((m) => m.to === 'off'); };
  // Zarların tamamıyla taş toplanabiliyorsa (başka hamle de olsa) "Hepsini topla" çıkar
  const offPlan = rolled && legal ? T.offPlan(legal, G.done) : null;

  const vi = (i) => (view === 0 ? i : 23 - i);   // ekrandaki konum → gerçek nokta
  const point = (pos, top) => {
    const i = vi(pos);
    const v = base.board[i];
    const n = Math.abs(v);
    const color = v > 0 ? 0 : 1;
    const isFrom = myTurn && fromSet.has(String(i));
    const isTarget = targetSet.has(String(i));
    const isSum = sumMap.has(String(i));
    const sel = String(G.sel) === String(i);
    let checkers = '';
    for (let k = 0; k < Math.min(n, 5); k++) checkers += `<span class="ck c${color} ${sel && k === Math.min(n, 5) - 1 ? 'sel' : ''}"></span>`;
    if (n > 5) checkers += `<span class="ck-n">${n}</span>`;
    if (isTarget) checkers += `<span class="mk g">${dieOf(String(i))}</span>`;
    else if (isSum) checkers += `<span class="mk r">${sumOf(String(i))}</span>`;
    return `<button class="pt ${top ? 'top' : 'bot'} ${(pos % 2) ? 'odd' : 'even'} ${isFrom ? 'can' : ''} ${isTarget ? 'tgt' : ''} ${isSum ? 'tgt2' : ''} ${lastTo.has(String(i)) && !rolled ? 'last' : ''}" data-pt="${i}" aria-label="Nokta ${i + 1}${isTarget ? ', tek zarla gidilebilir' : isSum ? ', iki zar toplamıyla gidilebilir' : ''}">
      <span class="tri"></span><span class="stack">${checkers}</span></button>`;
  };
  const half = (arr, top) => `<div class="half">${arr.map((x) => point(x, top)).join('')}</div>`;
  const barStack = (who) => {
    const n = base.bar[who]; let h = '';
    for (let k = 0; k < Math.min(n, 4); k++) h += `<span class="ck c${who}"></span>`;
    if (n > 4) h += `<span class="ck-n">${n}</span>`;
    return h;
  };
  const meIdx = view, oppIdx = 1 - view;
  const barCan = myTurn && fromSet.has('bar');
  const offTgt = targetSet.has('off');
  const offSum = sumMap.has('off');
  const die = (n, used) => dieSvg(n, `${used ? 'used' : ''} ${animRoll ? 'rolling' : ''}`);
  const lastInfo = st.last ? (st.last.handResign ? `${esc(nameOf(g.players[st.last.by]))} önceki eli bıraktı${st.last.points === 2 ? ' (mars)' : ''}`
    : st.last.resign ? `${esc(nameOf(g.players[st.last.by]))} pes etti`
    : `${esc(nameOf(g.players[st.last.by]))} ${st.last.roll ? st.last.roll.join('-') + ' attı' : ''}${st.last.pass ? ', oynayamadı' : ''}`) : '';

  let status = '';
  if (g.status === 'finished') {
    const won = g.winner === me();
    const mine = p >= 0 ? st.score[p] : st.score[0], theirs = p >= 0 ? st.score[1 - p] : st.score[1];
    status = `<div class="g-end"><span class="cup">${svg('trophy')}</span>
      <h2>${p === -1 ? `${esc(nameOf(g.winner))} kazandı` : won ? 'Kazandın!' : `${esc(nameOf(g.winner))} kazandı`}</h2>
      <p>${p >= 0 ? `Skor ${mine}–${theirs}` : `Skor ${st.score[0]}–${st.score[1]}`} · ${st.hand || 1} el oynandı</p>
      ${st.endQuote ? `<blockquote class="end-quote">“${esc(st.endQuote.text)}”<cite>— ${esc(nameOf(st.endQuote.by))}</cite></blockquote>` : ''}
      ${g.tournament_id ? `<button class="btn primary" id="g-tour">${svg('trophy', 'class="ui-ic"')} Turnuvaya dön</button>`
        : p >= 0 ? `<button class="btn primary" id="g-again">${svg('again')}Rövanş</button>` : ''}
      <button class="btn" id="g-home">Oyunlara dön</button>
      ${p >= 0 && !g.tournament_id ? '<p style="font-size:12px">Rövanşa basınca rakibine davet gider</p>' : ''}</div>`;
  }
  else if (p === -1) status = `<div class="g-status">Sıra ${esc(ek(nameOf(g.players[st.turn]), 'de'))}</div>`;
  else if (!myTurn && oppRolling) status = `<div class="g-status">${esc(nameOf(opp))} ${st.roll ? st.roll.join('-') + ' attı, ' : ''}oynuyor…</div>`;
  else if (!myTurn && st.autoPass?.by === p) status = `<div class="g-status warn">Kırık taşın var, girecek yer yok · sıra ${esc(ek(nameOf(opp), 'e'))} geçti</div>`;
  else if (!myTurn) status = '';
  else if (!rolled && G.pickOpts) status = `<div class="pick-box"><b>🎁 İki çift geldi, birini seç</b>
      <div class="pick-row">${G.pickOpts.map((o, i) => `<button class="pick-opt" data-pick="${i}" ${G.busy ? 'disabled' : ''}>${o.map((d) => dieSvg(d, '')).join('')}</button>`).join('')}</div></div>`;
  else if (!rolled && st.autoPass && st.autoPass.by !== p) status = `<div class="g-status">${esc(ek(nameOf(opp), 'in'))} kırık taşı giremedi, sıra yine sende</div>
      <button class="btn primary block big" id="g-roll" ${G.busy || G.animating ? 'disabled' : ''}>${svg('dice')}Zar at</button>`;
  else if (!rolled) status = `<button class="btn primary block big" id="g-roll" ${G.busy || G.animating ? 'disabled' : ''}>${svg('dice')}Zar at</button>`;
  else status = `${offPlan && !complete ? `<button class="btn block off-all" id="g-offall" ${G.busy ? 'disabled' : ''}>Hepsini topla (${offPlan.length} taş)</button>` : ''}<div class="g-actions">
      <div class="dice">${(() => { const u = usedDice.slice(); return st.dice.map((d) => { const i = u.indexOf(d); if (i >= 0) { u.splice(i, 1); return die(d, true); } return die(d, false); }).join(''); })()}</div>
      <button class="btn small" id="g-undo" ${G.done.length ? '' : 'disabled'}>Geri al</button>
      <button class="btn small primary" id="g-send" ${complete && !G.busy ? '' : 'disabled'}>${complete ? 'Hamleyi gönder' : `${legal.maxLen - G.done.length} hamle kaldı`}</button>
    </div>`;

  // Pes teklifi
  const ro = g.status === 'active' ? st.resignOffer : null;
  let offerCard = '';
  if (ro && p >= 0) {
    const what = ro.points === 2 ? 'mars (2 puan)' : '1 puan';
    offerCard = ro.by === p
      ? `<div class="rs-card mine"><span>Pes teklifin bekleniyor · ${esc(ek(nameOf(opp).split(' ')[0], 'e'))} ${what}</span><button class="btn small" id="rs-cancel">Geri al</button></div>`
      : `<div class="rs-card"><b>${esc(nameOf(opp).split(' ')[0])} bu eli bırakmak istiyor</b><span>Kabul edersen el biter, sen ${what} alırsın.</span>
          <div class="rs-btns"><button class="btn small" id="rs-no">Reddet, oyna</button><button class="btn small primary" id="rs-yes">Kabul et</button></div></div>`;
  } else if (g.status === 'active' && st.resignRejected && st.resignRejected.by === p) {
    offerCard = `<div class="rs-card mine"><span>${esc(nameOf(opp).split(' ')[0])} pes teklifini reddetti, oyun sürüyor</span></div>`;
  }
  const turnAv = (idx) => g.status === 'active' && st.turn === idx ? 'turn' : '';
  box.innerHTML = `
    <div class="g-score">
      ${avatar(nameOf(opp), opp).replace('class="av ', `class="av ${turnAv(oppIdx)} `)}<span class="nm" data-vu="${opp}">${esc(nameOf(opp))}</span>
      <b>${st.score[oppIdx]} <i>–</i> ${st.score[meIdx]}</b>
      <span class="nm r">${p === -1 ? esc(nameOf(g.players[0])) : 'Sen'}</span>${avatar(nameOf(g.players[meIdx]), g.players[meIdx]).replace('class="av ', `class="av ${turnAv(meIdx)} `)}
    </div>
    ${p >= 0 && g.status === 'active' ? '<div id="k-voice" class="tv-voice"></div>' : ''}
    <div class="g-trow">${g.status === 'active' && p >= 0 && myTurn ? `<span class="g-turn">${rolled ? 'Taşını sürükle' : 'Sıra sende · zar at'}</span>` : ''}<span id="g-watch-slot"></span></div>
    <div class="board ${G.busy ? 'busy' : ''}">
      <div class="row">${half(TOP.slice(0, 6), true)}<div class="bar-col"><div class="bar-slot">${barStack(oppIdx)}</div></div>${half(TOP.slice(6), true)}
        <div class="off-col"><div class="off-slot">${base.off[oppIdx] ? `<span class="off-n c${oppIdx}">${base.off[oppIdx]}</span>` : ''}</div></div></div>
      <div class="mid">${rolled ? '' : oppRolling && st.roll ? `<span class="mid-dice big">${st.roll.map((d) => die(d)).join('')}</span>`
        : (st.last?.roll ? `<span class="mid-dice ${st.last.pass && animRoll ? 'big' : ''}">${st.last.roll.map((d) => dieSvg(d, st.last.pass && animRoll ? 'rolling' : '')).join('')}</span>` : '')}</div>
      <div class="row">${half(BOTTOM.slice(0, 6), false)}<button class="bar-col ${barCan ? 'can' : ''} ${String(G.sel) === 'bar' ? 'selbar' : ''}" data-pt="bar" aria-label="Kırık taşlar"><div class="bar-slot">${barStack(meIdx)}</div></button>${half(BOTTOM.slice(6), false)}
        <button class="off-col ${offTgt ? 'tgt' : offSum ? 'tgt2' : ''}" data-pt="off" aria-label="Taş topla"><div class="off-slot">${base.off[meIdx] ? `<span class="off-n c${meIdx}">${base.off[meIdx]}</span>` : ''}</div></button></div>
    </div>
    ${rolled && legal.maxLen > 0 ? '<div class="g-legend"><span><i class="g"></i>Yeşil: tek zar</span><span><i class="r"></i>Kırmızı: iki zar toplamı</span></div>' : ''}
    ${lastInfo && !rolled && !oppRolling && g.status === 'active' ? `<p class="small" style="text-align:center">${lastInfo}</p>` : ''}
    ${offerCard}
    ${status}
    ${myTurn && rolled && legal.maxLen === 0 ? '<p class="small" style="text-align:center">Oynanacak hamle yok.</p>' : ''}
    ${p >= 0 || isAdmin() ? '<div id="g-chatbar"></div>' : ''}`;
  drawChatBar();
  if (p >= 0 && g.status === 'active') Voice.watch(g.id, g.players, KU.drawVoice);
  KU.drawVoice();
  Radio.paintTags();
  if (animRoll) rollDice(box);
  enterFx(box, g);
  handFx(g, p);

  document.getElementById('rs-cancel')?.addEventListener('click', () => call('cancel_resign'));
  document.getElementById('rs-no')?.addEventListener('click', () => call('answer_resign', { accept: false }));
  document.getElementById('rs-yes')?.addEventListener('click', () => {
    G.done = []; G.sel = null; call('answer_resign', { accept: true });
  });
  document.getElementById('g-roll')?.addEventListener('click', () => call('roll'));
  box.querySelectorAll('[data-pick]').forEach((b) => b.onclick = async () => { const i = +b.dataset.pick; if (await call('pick', { i })) G.pickOpts = null; });
  document.getElementById('g-undo')?.addEventListener('click', () => { G.done.pop(); G.sel = null; drawGame(); });
  document.getElementById('g-send')?.addEventListener('click', () => call('move', { moves: G.done }));
  document.getElementById('g-home')?.addEventListener('click', () => goMain('game'));
  document.getElementById('g-tour')?.addEventListener('click', () => route('#turnuva/' + g.tournament_id));
  document.getElementById('g-again')?.addEventListener('click', rematch);
  if (!rolled || G.view0) return;
  document.getElementById('g-offall')?.addEventListener('click', () => {
    if (!offPlan) return;
    const done = G.done.concat(offPlan);
    const n0 = G.done.length;
    G.done = done; G.sel = null; drawGame(); localSnd(n0);
  });
  // Taş yalnız sürükleyerek oynanır. Dokunuş yalnız toplamada işe yarar: tek seçeneği toplamak olan taş dokununca toplanır.
  // Başka bir oynanabilir taşa dokunulursa taş hafifçe kıpırdar (sürüklenmesi gerektiğini gösterir).
  box.querySelectorAll('[data-pt]').forEach((el) => el.onclick = () => {
    if (Date.now() - (G.dragAt || 0) < 350) return; // sürüklemenin ardından gelen dokunuş sayılmaz
    const k = el.dataset.pt;
    if (!fromSet.has(k)) return;
    if (k !== 'bar' && onlyOff(k)) {
      const n0 = G.done.length;
      G.done.push(next.filter((m) => String(m.from) === k).sort((a, b) => a.die - b.die)[0]); G.sel = null;
      drawGame(); landFx('off'); localSnd(n0); return;
    }
    const ck = [...el.querySelectorAll('.ck')].pop();
    if (ck) { ck.classList.remove('ck-nudge'); void ck.offsetWidth; ck.classList.add('ck-nudge'); }
  });
  bindCheckerDrag(box, { g, legal, next, fromSet });
}
// Kendi hamlende taşın sesi: rakibin taşını kırdıysa çarpışma, değilse tok "tak"
function localSnd(n0) {
  const g = G.game, p = g ? g.players.indexOf(me()) : -1; if (p < 0) return;
  try {
    const st = g.state, s0 = { board: st.board, bar: st.bar, off: st.off };
    const a = T.applySequence(s0, p, G.done.slice(0, n0)), b = T.applySequence(s0, p, G.done);
    const last = G.done[G.done.length - 1], own = p === 0 ? 1 : -1;
    if (b.bar[1 - p] > a.bar[1 - p]) Ses.hit();
    else Ses.checker(!!last && last.to !== 'off' && a.board[last.to] * own >= 1); // kendi taşının üstüne
  } catch (_) { Ses.checker(); }
}
// Oyun durumu değişince sesler (kim oynarsa oynasın): kart atma, el toplama, dağıtma, okey taşı çekme/atma, sıra sende.
// Tavlanın zarı ve taşları kendi animasyonlarında çalar.
function soundDiff(g) {
  const st = g.state || {}, mine = g.status === 'active' && g.turn === me();
  let sig = {};
  if (isCard(g.kind)) sig = { h: st.hand, t: (st.trick || []).length, d: st.tricksDone || 0 };
  else if (isTile(g.kind)) sig = { h: st.hand, n: (st.discards || []).reduce((a, x) => a + (x?.length || 0), 0), ph: st.phase, tu: st.turn };
  const prev = G.snd; if (isTile(g.kind) && G.busy && prev?.id === g.id && prev.sig.h === sig.h) { G.snd = { id: g.id, sig, mine, at: g.updated_at }; return; } // kendi hamlemin sesi dokununca çaldı
  G.snd = { id: g.id, sig, mine, at: g.updated_at };
  if (!prev || prev.id !== g.id || prev.at === g.updated_at) return;
  const a = prev.sig;
  if (isCard(g.kind)) {
    if (sig.h !== a.h) Ses.deal();
    else if (sig.d > a.d) { Ses.card(); setTimeout(Ses.collect, 500); }
    else if (sig.t > a.t) for (let i = 0; i < Math.min(4, sig.t - a.t); i++) setTimeout(Ses.card, i * 160);
  } else if (isTile(g.kind)) {
    if (sig.h !== a.h) Ses.shuffle();
    else if (sig.n > a.n) Ses.tile();
    else if (a.ph === 'draw' && sig.ph === 'discard' && sig.tu === a.tu) Ses.tileDraw();
  }
  if (mine && !prev.mine) setTimeout(Ses.turn, g.kind === 'tavla' ? 900 : 500);
}
// Bırakılan / toplanan taşın yerine oturma hissi
function landFx(to) {
  const de = document.querySelector(`#g-body .board [data-pt="${to}"]`); if (!de) return;
  const c = to === 'off' ? de.querySelector('.off-n') : [...de.querySelectorAll('.ck')].pop();
  c?.classList.add('ck-land');
}
// Taşı sürükleyerek oynama. Taşa basılı tutup çekince taş parmağın biraz üstünde gelir, gidebileceği yerler
// (yeşil: tek zar, kırmızı: iki zarın toplamı) yanar; yanan bir yere bırakınca hamle yapılır, başka yere bırakınca taş geri döner.
// Sürükleme boyunca tahta yeniden çizilmez; yalnız parmaktaki taş hareket eder. Dokunarak seçme aynen çalışır.
function bindCheckerDrag(box, { g, legal, next, fromSet }) {
  const board = box.querySelector('.board'); if (!board) return;
  const LIFT = 30, TOL = 10;
  board.addEventListener('pointerdown', (e) => {
    if ((G.drag && Date.now() - G.drag.t < 8000) || G.busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.target.closest?.('[data-pt]'); if (!el || !board.contains(el)) return;
    const k = el.dataset.pt; if (!fromSet.has(k)) return;
    const ck = [...el.querySelectorAll('.ck')].pop(); if (!ck) return;
    const d = G.drag = { id: e.pointerId, k, el, ck, x0: e.clientX, y0: e.clientY, t: Date.now(), on: false, stamp: g.updated_at, hov: null, targets: [] };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
    // Telefon yan tutulurken sayfa ters yöne döndürülmüş durur (ekran dik görünsün diye). Parmağın ekran koordinatı
    // sayfanın kendi koordinatına çevrilir; "yukarı" da kullanıcının gördüğü yukarıdır.
    const hc = document.documentElement.classList, rot = hc.contains('rot-l') ? 'l' : hc.contains('rot-r') ? 'r' : '';
    const bw = document.body.offsetWidth, bh = document.body.offsetHeight;
    const toLocal = (X, Y) => (rot === 'l' ? { x: bw - Y, y: X } : rot === 'r' ? { x: Y, y: bh - X } : { x: X, y: Y });
    const toScreen = (x, y) => (rot === 'l' ? { x: y, y: bw - x } : rot === 'r' ? { x: bh - y, y: x } : { x, y });
    const place = (x, y) => { d.f.style.transform = `translate3d(${x - d.w / 2}px, ${y - d.h / 2}px, 0) scale(1.2)`; };
    const begin = () => {
      d.on = true;
      // önceki seçimin işaretleri silinir, bu taşın gidebileceği yerler yanar
      board.querySelectorAll('.tgt, .tgt2').forEach((x) => x.classList.remove('tgt', 'tgt2'));
      board.querySelectorAll('.mk').forEach((x) => x.remove());
      board.querySelectorAll('.ck.sel').forEach((x) => x.classList.remove('sel'));
      board.querySelector('.selbar')?.classList.remove('selbar');
      G.sel = null;
      const src = k === 'bar' ? 'bar' : +k, tset = new Map();
      next.filter((m) => String(m.from) === k).sort((a, b) => a.die - b.die).forEach((m) => { if (!tset.has(String(m.to))) tset.set(String(m.to), { seq: [m], label: m.die, cls: 'tgt', mk: 'g' }); });
      sumTargets(legal, G.done, src).forEach((r) => { if (!tset.has(String(r.to))) tset.set(String(r.to), { seq: r.seq, label: r.seq.reduce((n, m) => n + m.die, 0), cls: 'tgt2', mk: 'r' }); });
      for (const [to, t] of tset) {
        const te = board.querySelector(`[data-pt="${to}"]`); if (!te) continue;
        te.classList.add(t.cls);
        if (to !== 'off') te.querySelector('.stack')?.insertAdjacentHTML('beforeend', `<span class="mk ${t.mk}">${t.label}</span>`);
        d.targets.push({ to, seq: t.seq, el: te });
      }
      d.targets.forEach((t) => { t.r = t.el.getBoundingClientRect(); });
      const r = ck.getBoundingClientRect();
      d.w = r.width; d.h = r.height; d.r0 = r;
      const f = d.f = ck.cloneNode(false);
      f.classList.remove('sel'); f.classList.add('ck-drag');
      f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
      document.body.appendChild(f);
      ck.classList.add('ck-lift'); board.classList.add('dragging');
    };
    const hit = (x, y) => {
      let best = null, bd = 1e9;
      for (const t of d.targets) {
        const r = t.r; if (x < r.left - TOL || x > r.right + TOL || y < r.top - TOL || y > r.bottom + TOL) continue;
        const dist = Math.abs(x - (r.left + r.right) / 2); if (dist < bd) { bd = dist; best = t; }
      }
      return best;
    };
    const move = (ev) => {
      if (ev.pointerId !== d.id) return;
      if (!d.on) {
        if (Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 8) return;
        if (!d.el.isConnected) { stop(); G.drag = null; return; } // bu arada tahta yenilendi
        begin();
      }
      ev.preventDefault();
      const l = toLocal(ev.clientX, ev.clientY);
      place(l.x, l.y - LIFT);
      const sp = toScreen(l.x, l.y - LIFT), t = hit(sp.x, sp.y);
      if (t !== d.hov) { d.hov?.el.classList.remove('drop'); t?.el.classList.add('drop'); d.hov = t; }
    };
    const finish = (apply) => {
      stop();
      if (!d.on) { G.drag = null; return; } // kıpırdatmadan bırakıldı: normal dokunuş
      G.dragAt = Date.now();
      const t = apply ? d.hov : null, stale = G.game?.id !== g.id || G.game?.updated_at !== d.stamp; // bu arada oyun değiştiyse hamle sayılmaz
      if (t && !stale) {
        d.f.remove(); G.drag = null;
        const n0 = G.done.length;
        G.done.push(...t.seq); G.sel = null;
        drawGame(); landFx(t.to); localSnd(n0);
        return;
      }
      // geçersiz yere bırakıldı: taş yerine geri kayar
      d.hov?.el.classList.remove('drop');
      d.f.style.transition = 'transform .16s ease-out';
      const home = toLocal(d.r0.left + d.r0.width / 2, d.r0.top + d.r0.height / 2);
      d.f.style.transform = `translate3d(${home.x - d.w / 2}px, ${home.y - d.h / 2}px, 0) scale(1)`;
      setTimeout(() => { d.f.remove(); G.drag = null; G.sel = null; if (document.getElementById('g-body')) drawGame(); }, 170);
    };
    const up = (ev) => { if (ev.pointerId === d.id) finish(true); };
    const cancel = (ev) => { if (ev.pointerId === d.id) finish(false); };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  });
}

// ------------------------------------------------------------------ el / maç sonu: skor, konfeti, laf
const shownFx = new Set();
function confettiAt(x, y, n = 28) {
  const cols = ['#FF7A59', '#FFD27A', '#7BE08A', '#9CC3EA', '#FF7A9C', '#FFFFFF'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'k-conf'; c.style.background = cols[i % cols.length];
    c.style.left = `${x}px`; c.style.top = `${y}px`;
    document.body.appendChild(c);
    const a = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 120;
    c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist - 60}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
    { duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => c.remove()).catch(() => c.remove());
  }
}
export function confettiScreen() { Ses.win(); confettiAt(window.innerWidth / 2, window.innerHeight * 0.38, 40); }
function closeWinOv() { document.getElementById('win-ov')?.remove(); clearInterval(G.tauntT); }
function handFx(g, p) {
  const st = g.state; const lh = st.lastHand;
  if (!lh || lh.at == null) return;
  const key = `${g.id}|${lh.hand}|${lh.match ? 'm' : 'h'}`;
  const fresh = Date.now() - new Date(lh.at).getTime() < 25000;
  if (!shownFx.has(key)) {
    shownFx.add(key);
    if (fresh) showWinOv(g, p, lh);
    if (lh.taunt != null) shownFx.add(key + '|t'); // açılırken zaten atılmışsa balonu ekranda göster
    if (lh.taunt != null && fresh) setTimeout(() => tauntBubble(g, lh), 600);
    return;
  }
  if (lh.taunt != null && !shownFx.has(key + '|t')) {
    shownFx.add(key + '|t');
    if (document.getElementById('win-ov')?.dataset.key === key && lh.winner === p) closeWinOv();
    tauntBubble(g, lh);
  }
}
function showWinOv(g, p, lh) {
  closeWinOv();
  const st = g.state;
  const wu = g.players[lh.winner], won = lh.winner === p;
  const me0 = p >= 0 ? p : 0;
  const my = st.score[me0], their = st.score[1 - me0];
  const wName = nameOf(wu).split(' ')[0];
  const left = Math.max(0, TAUNT_SECONDS - (Date.now() - new Date(lh.at).getTime()) / 1000);
  const canTaunt = won && lh.taunt == null && left > 1 && p >= 0;
  const loser = nameOf(g.players[1 - lh.winner]).split(' ')[0];
  const list = lh.match ? MATCH_TAUNTS : HAND_TAUNTS;
  const title = lh.match ? (won ? 'Maçı kazandın! 🏆' : `${esc(wName)} maçı kazandı`) : (won ? 'Eli aldın! 🎉' : `El ${esc(ek(wName, 'in'))}`);
  const sub = lh.how === 'kesin' ? `Kesin kazandı · zarlar ne gelirse gelsin sonuç değişmiyordu${lh.points === 2 ? ' · mars, 2 puan' : ''}` : lh.how === 'pes' ? (lh.points === 2 ? 'Pes · mars kabul' : 'Rakip eli bıraktı') : lh.points === 2 ? 'Mars! 2 puan' : '1 puan';
  const ov = document.createElement('div');
  ov.className = `win-ov ${won ? 'won' : 'lost'} ${lh.match ? 'match' : ''}`; ov.id = 'win-ov'; ov.dataset.key = `${g.id}|${lh.hand}|${lh.match ? 'm' : 'h'}`;
  ov.innerHTML = `<div class="win-card">
    <span class="win-k">${lh.match ? 'MAÇ BİTTİ' : `${lh.hand}. EL BİTTİ`}</span>
    <h2>${title}</h2><p class="win-sub">${sub}</p>
    <div class="win-score"><span><small>${p >= 0 ? 'Sen' : esc(nameOf(g.players[0]).split(' ')[0])}</small><b>${my}</b></span><i>–</i><span><small>${esc(nameOf(g.players[1 - me0]).split(' ')[0])}</small><b>${their}</b></span></div>
    ${canTaunt ? `<p class="win-ask">Bir laf at 😏 <span id="taunt-left">${Math.ceil(left)}</span> sn</p><div class="taunt-bar"><i style="animation-duration:${left}s"></i></div>
      <div class="taunts">${list.map((t, i) => `<button class="taunt" data-taunt="${i}">${esc(t.replace('{isim}', loser))}</button>`).join('')}</div>
      <button class="link-btn" id="taunt-skip">Laf atmadan geç</button>`
      : won || p < 0 ? '' : '<p class="win-ask soft">Rakip laf seçebilir…</p>'}
  </div>`;
  document.body.appendChild(ov);
  if (won) { navigator.vibrate?.(40); setTimeout(confettiScreen, 150); }
  ov.addEventListener('click', (e) => { if (e.target === ov && !canTaunt) closeWinOv(); });
  ov.querySelector('#taunt-skip')?.addEventListener('click', closeWinOv);
  ov.querySelectorAll('[data-taunt]').forEach((b) => b.onclick = async () => {
    ov.querySelectorAll('[data-taunt]').forEach((x) => { x.disabled = true; });
    b.classList.add('on');
    const ok = await call('taunt', { i: +b.dataset.taunt });
    if (ok) closeWinOv(); else ov.querySelectorAll('[data-taunt]').forEach((x) => { x.disabled = false; });
  });
  clearInterval(G.tauntT);
  if (canTaunt) {
    G.tauntT = setInterval(() => {
      const l = Math.max(0, TAUNT_SECONDS - (Date.now() - new Date(lh.at).getTime()) / 1000);
      const el = document.getElementById('taunt-left'); if (el) el.textContent = Math.ceil(l);
      if (l <= 0) closeWinOv();
    }, 500);
  } else setTimeout(() => { if (document.getElementById('win-ov') === ov) closeWinOv(); }, won ? 3800 : 5500);
}
function tauntBubble(g, lh) {
  const loser = nameOf(g.players[1 - lh.winner]).split(' ')[0];
  const text = tauntText(lh.match, lh.taunt, loser); if (!text) return;
  const host = document.querySelector('.board') || document.getElementById('g-body'); if (!host) return;
  document.querySelector('.taunt-bubble')?.remove();
  const r = host.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'taunt-bubble' + (lh.match ? ' match' : '');
  d.innerHTML = `<b>“${esc(text)}”</b><span>— ${esc(nameOf(g.players[lh.winner]).split(' ')[0])}</span>`;
  d.style.top = `${Math.max(70, r.top + r.height / 2)}px`;
  document.body.appendChild(d);
  navigator.vibrate?.(20);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, 5200);
}
// Masaya giriş: taşlar (ilk açılışta) sırayla yerine düşer
function enterFx(box, g) {
  if (G.entered === g.id) return;
  G.entered = g.id;
  const cks = box.querySelectorAll('.board .ck');
  cks.forEach((c, i) => { c.style.animationDelay = `${Math.min(i, 30) * 22}ms`; c.classList.add('drop'); });
  setTimeout(() => cks.forEach((c) => { c.classList.remove('drop'); c.style.animationDelay = ''; }), 1400);
}

// Rövanş: aynı rakiple, aynı uzunlukta yeni maç
async function rematch() {
  const g = G.game; if (!g) return;
  if (busyBlock()) return;
  const opp = g.players.find((u) => u !== me());
  const btn = document.getElementById('g-again'); if (btn) btn.disabled = true;
  try {
    const id = await rpc('create_game', { p_opponent: opp, p_kind: 'tavla', p_match_to: g.match_to });
    openGame(id);
    toast('Rövanş başladı, rakibine haber gitti');
  } catch (e) {
    const { data } = await sb.from('games').select('id').eq('status', 'active').contains('players', [me(), opp]).limit(1);
    if (data?.[0]) { openGame(data[0].id); return; }
    toast(errText(e)); if (btn) btn.disabled = false;
  }
}

// ================================================================== tavla turnuvası
// 3 kişi lig; 4, 6, 8 kişi eleme (6 kişide ilk turdan sonra en iyi kaybeden yarı finale çıkar)
const LAST_R = { 4: 2, 6: 3, 8: 3 };
const ROUND_N = { 4: [2, 1], 6: [3, 2, 1], 8: [4, 2, 1] };
export function tRound(n, r) {
  if (n === 3) return `${r}. tur`;
  const last = LAST_R[n] || 3;
  if (r === last) return 'Final';
  if (r === last - 1) return 'Yarı final';
  return n === 8 && r === 1 ? 'Çeyrek final' : 'İlk tur';
}
const lenText = (m) => (m === 1 ? 'tek el' : `${m} sayılık maçlar`);
const tGames = (t, list = G.games) => list.filter((g) => g.tournament_id === t.id);

function tourRow(t) {
  const n = t.players.length;
  const gs = tGames(t);
  let sub;
  if (t.status === 'cancelled') sub = 'Kapatıldı';
  else if (t.status === 'finished') sub = `Şampiyon: ${esc(nameOf(t.winner))}`;
  else if (t.format === 'lig') sub = `Lig · ${gs.filter((g) => g.status === 'finished').length}/3 maç bitti`;
  else {
    const r = Math.max(1, ...gs.map((g) => g.t_round || 1));
    sub = `Eleme · ${tRound(n, r)}`;
  }
  const myTurn = gs.some((g) => g.status === 'active' && g.turn === me());
  const inIt = t.players.includes(me());
  return `<button class="game-row t-row ${t.status !== 'active' ? 'done' : ''}" data-tour="${t.id}"><span class="game-ic tour">${svg('trophy', 'class="ui-ic"')}</span>
    <div class="grow"><div class="name">Tavla turnuvası · ${n} kişi</div><div class="small">${sub}</div></div>
    <span class="pill" style="${myTurn ? 'background:var(--accent);color:#fff' : ''}">${myTurn ? 'Sıra sende' : t.status === 'cancelled' ? 'Kapatıldı' : t.status === 'finished' ? 'Bitti' : inIt ? 'Devam' : 'İzle'}</span></button>`;
}

function pickTournament() {
  let len = 5;
  try { len = +localStorage.getItem('tayfa-tavla-uzunluk') || 5; } catch (_) { /* */ }
  if (![1, 3, 5, 7].includes(len)) len = 5;
  const list = activeMembers().filter((m) => !isBot(m.user_id)).sort((a, b) => (b.user_id === me()) - (a.user_id === me()));
  const sel = new Set([me()]);
  const info = () => {
    const n = sel.size;
    if (n < 3) return ['', `En az 3 kişi seç · şu an ${n}`];
    if (n === 5 || n === 7) return ['', `${n} kişiyle turnuva açılamaz, bir kişi ekle ya da çıkar`];
    if (n > 8) return ['', 'En fazla 8 kişi'];
    return ['ok', {
      3: 'Lig · herkes herkesle (3 maç) · galibiyet 2 puan',
      4: 'Eleme · yarı final ve final (3 maç)',
      6: 'Eleme · ilk tur, en iyi kaybedenle yarı final, final (6 maç)',
      8: 'Eleme · çeyrek final, yarı final, final (7 maç)',
    }[n]];
  };
  openSheet(`${sheetHead('Tavla turnuvası')}
    <div class="len-pick"><span>Maç uzunluğu</span><div class="seg len-seg">${[[1, 'Tek el'], [3, '3 sayı'], [5, '5 sayı'], [7, '7 sayı']].map(([v, t]) => `<button data-len="${v}" class="${v === len ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <p class="gm-sec" style="margin:4px 0 6px">KATILANLAR</p>
    <div class="t-pick">${list.map((m) => `<button class="t-pp ${sel.has(m.user_id) ? 'on' : ''}" data-tp="${m.user_id}" ${m.user_id === me() ? 'disabled' : ''}>
      ${avatar(m.display_name, m.user_id)}<span class="grow">${esc(m.display_name)}${m.user_id === me() ? ' <small>(sen)</small>' : ''}</span><i class="t-ck">${svg('check')}</i></button>`).join('')}</div>
    <div class="t-info" id="t-info"></div>
    <button class="btn primary block big" id="t-go">Turnuvayı başlat</button>`, () => {
    const paint = () => {
      const [ok, txt] = info();
      const el = document.getElementById('t-info'); el.textContent = txt; el.classList.toggle('bad', !ok);
      document.getElementById('t-go').disabled = !ok;
      document.getElementById('t-go').textContent = ok ? `${sel.size} kişiyle başlat` : 'Turnuvayı başlat';
    };
    document.querySelectorAll('[data-len]').forEach((b) => b.onclick = () => {
      len = +b.dataset.len;
      try { localStorage.setItem('tayfa-tavla-uzunluk', String(len)); } catch (_) { /* */ }
      document.querySelectorAll('[data-len]').forEach((x) => x.classList.toggle('on', x === b));
    });
    document.querySelectorAll('[data-tp]').forEach((b) => b.onclick = () => {
      const u = b.dataset.tp; if (sel.has(u)) sel.delete(u); else sel.add(u);
      b.classList.toggle('on', sel.has(u)); paint();
    });
    document.getElementById('t-go').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        const id = await rpc('create_tournament', { p_players: [...sel], p_match_to: len });
        toast('Turnuva başladı, herkese haber gitti 🏆', 3000);
        if (S.view === 'main' && S.tab === 'game') mount();
        openTournament(id);
      } catch (er) { toast(errText(er)); paint(); }
    };
    paint();
  });
}

// Turnuva sayfası: lig tablosu ya da eleme ağacı, maçlar (dokununca izle/oyna), sohbet
const TV = { id: null, ch: null };
export async function openTournament(id) {
  let t, gs;
  const load = async () => {
    const [a, b] = await Promise.all([
      sb.from('tournaments').select('*').eq('id', id).maybeSingle(),
      sb.from('games').select('*').eq('tournament_id', id).order('t_round').order('t_slot'),
    ]);
    t = a.data; gs = b.data || [];
  };
  try { await load(); } catch (e) { toast(errText(e)); return; }
  if (!t) { toast('Turnuva bulunamadı'); return; }
  if (t.status === 'cancelled') { toast('Bu turnuva kapatıldı', 3000); return; }
  const n = t.players.length;
  const first = (u) => esc(nameOf(u).split(' ')[0]);
  const scoreOf = (g) => g.state?.score || [0, 0];
  const match = (g, tag = {}) => {
    const sc = scoreOf(g);
    const mine = g.players.includes(me());
    const myTurn = g.status === 'active' && g.turn === me();
    const side = (i) => `<span class="tm-p ${g.status === 'finished' ? (g.winner === g.players[i] ? 'w' : 'l') : ''}">${avatar(nameOf(g.players[i]), g.players[i])}<b>${first(g.players[i])}</b>${tag[g.players[i]] ? `<em>${tag[g.players[i]]}</em>` : ''}</span>`;
    const st = g.status === 'abandoned' ? 'Yarıda kaldı' : g.status === 'finished' ? 'Bitti' : myTurn ? 'Sıra sende' : mine ? 'Oynanıyor' : 'İzle';
    return `<button class="tm ${myTurn ? 'my' : ''}" data-tg="${g.id}">${side(0)}<span class="tm-s"><b>${sc[0]}–${sc[1]}</b><small>${st}</small></span>${side(1)}</button>`;
  };
  const wait = (txt) => `<div class="tm wait"><span>${txt}</span></div>`;
  const draw = () => {
    let body = '';
    if (t.format === 'lig') {
      const rows = t.players.map((u) => {
        let pl = 0, w = 0, av = 0;
        gs.filter((g) => g.status === 'finished' && g.players.includes(u)).forEach((g) => {
          const i = g.players.indexOf(u), sc = scoreOf(g);
          pl++; if (g.winner === u) w++; av += (sc[i] || 0) - (sc[1 - i] || 0);
        });
        return { u, pl, w, av, pts: w * 2 };
      }).sort((a, b) => b.pts - a.pts || b.av - a.av);
      body = `<div class="t-table"><div class="tt-h"><span>Oyuncu</span><span>O</span><span>G</span><span>Av</span><span>P</span></div>
        ${rows.map((r, i) => `<div class="tt-r ${t.winner === r.u ? 'champ' : ''}"><span class="tt-n"><i>${i + 1}</i>${avatar(nameOf(r.u), r.u)}<b>${first(r.u)}</b></span><span>${r.pl}</span><span>${r.w}</span><span>${r.av > 0 ? '+' : ''}${r.av}</span><span><b>${r.pts}</b></span></div>`).join('')}</div>
        <p class="t-note">Galibiyet 2 puan · eşitlikte averaj, sonra ikili maç</p>
        ${[1, 2, 3].map((r) => { const g = gs.find((x) => x.t_round === r); const bye = g ? t.players.find((u) => !g.players.includes(u)) : t.players[3 - r];
          return `<p class="gm-sec">${r}. TUR${bye ? ` <small>· ${first(bye)} bay</small>` : ''}</p>${g ? match(g) : wait(t.status === 'active' ? 'Önceki maç bitince açılır' : 'Oynanmadı')}`; }).join('')}
        ${t.status === 'active' ? '<p class="t-note">Maçlar sırayla oynanır</p>' : ''}`;
    } else {
      const bl = t.state?.best_loser;
      body = (ROUND_N[n] || []).map((cnt, ri) => {
        const r = ri + 1;
        const list = Array.from({ length: cnt }, (_, s) => gs.find((g) => g.t_round === r && g.t_slot === s));
        const note = n === 6 && r === 1 ? '<p class="t-note">3 kazanan ve en az farkla kaybeden yarı finale çıkar</p>' : '';
        return `<p class="gm-sec">${tRound(n, r).toLocaleUpperCase('tr-TR')}</p>${note}${list.map((g) => (g ? match(g, bl && r === 2 ? { [bl]: 'en iyi kaybeden' } : {}) : wait(r === LAST_R[n] ? 'Finalistler bekleniyor' : 'Kazananlar bekleniyor'))).join('')}`;
      }).join('');
    }
    const champ = t.status === 'finished' && t.winner ? `<div class="t-champ"><span class="tc-cup">${svg('trophy', 'class="ui-ic"')}</span>${avatar(nameOf(t.winner), t.winner, 'lg')}<div><small>ŞAMPİYON</small><b>${esc(nameOf(t.winner))}</b></div></div>` : '';
    const inIt = t.players.includes(me());
    return `<div id="tour-${t.id}"></div>${sheetHead('Tavla turnuvası')}
      <p class="small t-sub">${n} kişi · ${t.format === 'lig' ? 'Lig' : 'Eleme'} · ${lenText(t.match_to)} · ${t.status === 'cancelled' ? 'kapatıldı' : t.status === 'finished' ? 'bitti' : 'devam ediyor'}</p>
      ${t.status === 'cancelled' ? `<div class="t-closed">Bu turnuva ${esc(nameOf(t.created_by))} tarafından kapatıldı · şampiyon yok</div>` : ''}
      ${champ}
      ${inIt || isAdmin() ? `<button class="gc-bar t-chat" id="t-chat">${svg('chat')}<span class="grow">Turnuva sohbeti</span><small>sadece katılanlar</small></button>` : '<p class="t-note">Maçlara dokunarak izleyebilirsin · sohbet katılanlara özel</p>'}
      ${body}
      ${t.status === 'active' && t.created_by === me() ? '<button class="btn block t-cancel" id="t-cancel">Turnuvayı kapat</button>' : ''}`;
  };
  const bind = () => {
    document.querySelectorAll('[data-tg]').forEach((b) => b.onclick = () => route('#oyun/' + b.dataset.tg));
    document.getElementById('t-chat')?.addEventListener('click', () => Sohbet.openTournamentChat(t).catch((e) => toast(errText(e))));
    document.getElementById('t-cancel')?.addEventListener('click', async (e) => {
      if (!confirm('Turnuvayı kapatmak istediğine emin misin? Devam eden maçlar kazanansız biter, şampiyon çıkmaz.')) return;
      const btn = e.currentTarget; btn.disabled = true;
      try {
        await rpc('cancel_tournament', { p_tid: t.id });
        toast('Turnuva kapatıldı');
        closeSheet();
        if (S.view === 'main' && S.tab === 'game') mount();
      } catch (er) { toast(errText(er)); btn.disabled = false; }
    });
  };
  openSheet(draw(), bind);
  const fk = 'tour|' + t.id;
  if (t.status === 'finished' && t.winner === me() && !shownFx.has(fk)) {
    shownFx.add(fk);
    try { if (!localStorage.getItem('tayfa-turnuva-kupa-' + t.id)) { localStorage.setItem('tayfa-turnuva-kupa-' + t.id, '1'); setTimeout(confettiScreen, 250); } } catch (_) { /* */ }
  }
  // Açıkken canlı güncellensin
  if (TV.ch) sb.removeChannel(TV.ch);
  TV.id = id;
  let timer = null;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const sh = document.querySelector('.sheet');
      if (!document.getElementById('tour-' + id) || !sh) { if (TV.ch) sb.removeChannel(TV.ch); TV.ch = null; return; }
      await load().catch(() => {});
      const y = sh.scrollTop; sh.innerHTML = '<div class="grab"></div>' + draw(); sh.scrollTop = y;
      sh.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet); bind();
    }, 300);
  };
  TV.ch = sb.channel('turnuva-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `tournament_id=eq.${id}` }, refresh)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tournaments', filter: `id=eq.${id}` }, refresh)
    .subscribe();
}
