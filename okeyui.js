// Okey ve 101 masası: ıstaka (sürükle-bırak, Seri diz / Çift diz), deste, gösterge, yan taşlar, 101'de masadaki perler.
// Kurallar: supabase/functions/_shared/okey.js — sunucu da aynısını kullanır.
import { sb, esc, svg, avatar, toast, openSheet, closeSheet, sheetHead, me, nameOf, ek } from './app.js';
import * as O from './supabase/functions/_shared/okey.js';
import * as Voice from './voice.js';
import { drawVoice } from './kingui.js';
import * as Radio from './radio.js';
import * as Ses from './ses.js';
import * as Sohbet from './sohbet.js';

const OU = { hand: [], gameId: null, slots: null, key: null, sel: new Set(), busy: false, fxShown: null, entered: null, want: null };
const ROW = 15, SLOTS = ROW * 2;
const PCOL = ['#7CC7FF', '#FFC15E', '#FF9CC4', '#B9A4FF']; // 101 masasında oyuncu renkleri (koltuk sırasıyla)
const posOf = (seat, mine) => ['bot', 'right', 'top', 'left'][(seat - mine + 4) % 4];

export async function loadRack(game) {
  if (!game.players.includes(me())) { OU.hand = []; return; }
  const seat = game.players.indexOf(me());
  const { data } = await sb.from('king_hands').select('cards').eq('game_id', game.id).eq('seat', seat).maybeSingle();
  const cards = data?.cards || [], n = game.state?.counts?.[seat];
  // El kaydı masadan bir an geride olabilir: taş sayısı tutmuyorsa elimizdeki (doğru sayıdaki) ıstakayı koru
  if (OU.gameId === game.id && cards.length !== n && OU.hand.length === n) return;
  OU.hand = cards;
  OU.gameId = game.id;
}

export function setHand(game, cards) { OU.hand = cards; OU.gameId = game.id; }

// ------------------------------------------------------------------ ıstaka düzeni (bu cihazda saklanır)
const rackKey = (g) => `tayfa-istaka-${g.id}-${g.state.hand}`;
function saveRack() { try { localStorage.setItem(OU.key, JSON.stringify(OU.slots)); } catch (_) { /* */ } }
function syncRack(g) {
  const key = rackKey(g);
  if (OU.key !== key) {
    OU.key = key; OU.sel = new Set();
    try { OU.slots = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { OU.slots = null; }
    if (!Array.isArray(OU.slots) || OU.slots.length !== SLOTS) OU.slots = null;
    // eski ellerin kayıtlarını temizle
    try { Object.keys(localStorage).filter((k) => k.startsWith(`tayfa-istaka-${g.id}-`) && k !== key).forEach((k) => localStorage.removeItem(k)); } catch (_) { /* */ }
  }
  if (!OU.slots) { OU.slots = Array(SLOTS).fill(null); arrangeRuns(g, true); return; }
  // sunucudaki elle eşitle: olmayanları çıkar, yenileri boş yerlere koy (sondan)
  const need = [...OU.hand];
  OU.slots = OU.slots.map((t) => { if (!t) return null; const i = need.indexOf(t); if (i < 0) return null; need.splice(i, 1); return t; });
  for (const t of need) {
    if (OU.want != null && !OU.slots[OU.want]) { OU.slots[OU.want] = t; OU.fresh = t; OU.want = null; continue; }
    let i = OU.slots.lastIndexOf(null);
    if (i < 0) i = OU.slots.indexOf(null);
    if (i >= 0) { OU.slots[i] = t; OU.fresh = t; }
  }
  for (const k of [...OU.sel]) if (!OU.slots[k]) OU.sel.delete(k);
  saveRack();
}
function placeGroups(groups, rest) {
  const s = Array(SLOTS).fill(null);
  let i = 0;
  const put = (arr) => {
    // grup satıra sığmıyorsa alt satıra geç
    if (i < ROW && i + arr.length > ROW) i = ROW;
    for (const t of arr) { if (i < SLOTS) s[i++] = t; }
    i++; // boşluk
  };
  groups.forEach(put);
  const r = [...rest].sort((a, b) => (a === 'F') - (b === 'F') || a[0].localeCompare(b[0]) || O.numOf(a) - O.numOf(b));
  for (const t of r) { while (i < SLOTS && s[i]) i++; if (i >= SLOTS) i = s.indexOf(null); s[i] = t; i++; }
  OU.slots = s; OU.sel = new Set(); saveRack();
}
function arrangeRuns(g, silent) {
  const b = O.bestMelds(OU.hand, g.state.okey, g.state.variant === '101' ? 'value' : 'count', 150);
  placeGroups(b.melds.map((m) => m.tiles), b.rest);
  if (!silent) toast(b.melds.length ? `${b.melds.length} per dizildi` : 'Per bulunamadı, renklere göre dizildi');
}
function arrangePairs(g) {
  const p = O.bestPairs(OU.hand, g.state.okey);
  placeGroups(p.pairs, p.rest);
  toast(`${p.pairs.length} çift dizildi`);
}
// Istakadaki gruplar (boşluk ve satır sonu ayırır)
// 101 per masası: yan oyuncuların arasına oturur, taşlar kaydırma gerekmeyecek kadar küçülür
function fitBoard(box) {
  const b = box.querySelector('.ol-board'), scr = box.querySelector('.ol-screen');
  if (!b || !scr) return;
  const sr = scr.getBoundingClientRect();
  const L = box.querySelector('.ol-seat.left'), R = box.querySelector('.ol-seat.right'), M = box.querySelector('.ol-mid');
  if (M && R) M.style.right = `${Math.round(sr.right - R.getBoundingClientRect().left + 4)}px`; // deste sütunu sağ oyuncuya yaslanır
  const lx = (L ? L.getBoundingClientRect().right : sr.left + 8) - sr.left + 8;
  let rx = sr.right - 8;
  if (M) rx = Math.min(rx, M.getBoundingClientRect().left - 6);
  if (R) rx = Math.min(rx, R.getBoundingClientRect().left - 6);
  b.style.left = `${Math.round(lx)}px`; b.style.right = `${Math.round(sr.right - rx)}px`;
  const ls = [...b.querySelectorAll('.ob-l')];
  const fits = () => ls.every((l) => l.scrollHeight <= l.clientHeight + 1 && l.scrollWidth <= l.clientWidth + 1);
  let px = 27;
  b.classList.remove('xt');
  const shrink = (min) => { for (; px >= min; px--) { b.style.setProperty('--mt', `${px}px`); if (fits()) return true; } return false; };
  // Küçük ekranda çok kalabalık masa: önce boşluklar ve adlar daralır, yine sığmazsa taşlar biraz daha küçülür
  if (!shrink(13)) { b.classList.add('xt'); px = 15; if (!shrink(9)) px = 9; }
  b.classList.toggle('tight', px < 17);
}

function rackGroups() {
  const out = []; let cur = [];
  for (let i = 0; i < SLOTS; i++) {
    if (i === ROW && cur.length) { out.push(cur); cur = []; }
    const t = OU.slots[i];
    if (t) cur.push(t); else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

// ------------------------------------------------------------------ taş çizimi
const tileHtml = (t, okey, cls = '', attr = '') => {
  if (!t) return `<span class="ot blank ${cls}" ${attr}></span>`;
  const isJ = t === okey;
  if (t === 'F') return `<span class="ot fake ${cls}" ${attr} aria-label="Sahte okey"><b>✿</b></span>`;
  const n = O.numOf(t);
  return `<span class="ot c${t[0]} ${isJ ? 'joker' : ''} ${cls}" ${attr} aria-label="${O.COLOR_NAME[t[0]]} ${n}${isJ ? ', okey' : ''}"><b>${n}</b><i></i></span>`;
};

// ------------------------------------------------------------------ masa (yatay, tek ekran)
export function draw(game, box, call, hooks = {}) {
  // Taş sürüklenirken masa yeniden çizilirse sürüklenen taş kopar ve donar: güncellemeyi bırakışa kadar beklet
  OU.live = game;
  if (OU.dragging) { OU.pending = [game, box, call, hooks]; return; }
  OU.pending = null;
  const st = game.state;
  const playing = game.players.includes(me());
  const mine = Math.max(0, game.players.indexOf(me()));
  const is101 = st.variant === '101';
  document.body.classList.add('okey-mode');
  const f = (u) => esc(nameOf(u).split(' ')[0]);
  const top = `<div class="ol-bar l"><button class="ol-ib" id="ok-back" aria-label="Oyunlara dön">${svg('back')}</button><div id="k-voice" class="ol-voice"></div></div>
    <div class="ol-title"><span class="ol-pill">${is101 ? '101' : 'OKEY'} · ${st.hand}. el${is101 ? ` / ${st.hands}` : ''}</span>${is101 ? '' : `<span class="ol-pill">Başlangıç <b>${st.start}</b></span>`}</div>
    <div class="ol-bar r">${Ses.btnHtml('ol-ib')}<button class="ol-ib" id="ok-table-b" aria-label="Puan tablosu">${svg('table')}</button><button class="ol-ib" id="ok-menu" aria-label="Oyun seçenekleri">${svg('dots')}</button></div>`;
  const rotate = `<div class="ol-rotate"><div class="ol-phone"></div><b>Telefonu yan çevir</b><span>Okey ve 101 yatay oynanır</span><button class="btn" id="ok-back2">Oyunlara dön</button></div>`;
  if (st.phase === 'deal' || !st.okey) {
    box.innerHTML = `<div class="ol-screen">${rotate}<div class="ol-felt"></div>${top}<div class="ol-mid"><span class="ok-deal">Taşlar dağıtılıyor…</span></div></div>`;
    hooks.bind?.();
    if (playing && !OU.dealKick) { OU.dealKick = true; call('deal').finally(() => { OU.dealKick = false; }); }
    return;
  }
  if (playing) syncRack(game);
  const myTurn = playing && game.status === 'active' && st.turn === mine;
  const canDraw = myTurn && st.phase === 'draw' && !OU.busy;
  const canAct = myTurn && st.phase === 'discard' && !OU.busy;
  const prev = (mine + 3) % 4;
  const sideTop = st.discards[prev].slice(-1)[0];
  const myTop = st.discards[mine].slice(-1)[0];

  const seat = (i) => {
    const u = game.players[i];
    const turn = game.status === 'active' && st.turn === i;
    const pos = posOf(i, mine);
    const dis = st.discards[i].slice(-1)[0];
    return `<div class="ol-seat ${pos} ${turn ? 'turn' : ''} ${is101 && st.opened?.[i] ? 'opened' : ''}" style="--pc:${PCOL[i]}" data-vu="${u}" data-seat="${i}">
      <span class="ol-avw">${avatar(nameOf(u), u)}<em>${st.counts[i]}</em></span><i class="k-vb" aria-hidden="true">${svg('headset')}</i>
      <span class="ol-nm"><b>${f(u)}</b><small>${st.score[i]} ${is101 ? 'ceza' : 'puan'}${is101 && st.opened?.[i] ? ` · ${st.opened[i] === 'pair' ? 'çift açtı' : 'açtı'}` : ''}</small></span>
      ${dis && pos !== 'left' ? `<span class="ol-dis">${tileHtml(dis, st.okey, 'xs')}</span>` : ''}</div>`;
  };
  // 101: ortada geniş per masası — solda seriler, sağda çiftler (üstünde kim kaç çift açtı)
  // Perler sahibine göre kümelenir: her küme oyuncunun renginde, başında adı yazar
  const who = (i) => (playing && i === mine ? 'Sen' : f(game.players[i]));
  const mh = (m) => `<span class="ol-meld ${m.kind === 'pair' ? 'pair' : ''}" data-meld="${m.k}">${m.tiles.map((t) => tileHtml(t, st.okey, 'xs')).join('')}</span>`;
  const allM = (st.melds || []).map((m, k) => ({ ...m, k }));
  const byOwner = (a, b) => a.by - b.by || a.k - b.k;
  const runsM = allM.filter((m) => m.kind !== 'pair').sort(byOwner), pairsM = allM.filter((m) => m.kind === 'pair').sort(byOwner);
  const own = (ms) => [0, 1, 2, 3].map((i) => [i, ms.filter((m) => m.by === i)]).filter(([, l]) => l.length)
    .map(([i, l]) => `<div class="ob-own" style="--pc:${PCOL[i]}"><small>${who(i)}</small>${l.map(mh).join('')}</div>`).join('');
  const pairCnt = [0, 1, 2, 3].map((i) => [i, pairsM.filter((m) => m.by === i).length]).filter(([, n]) => n);
  const tc = (ms) => ms.reduce((n, m) => n + m.tiles.length + 1, 0);
  const melds = is101 ? `<div class="ol-board">
      <div class="ob-half" style="flex-grow:${Math.max(6, tc(runsM))}"><div class="ob-h"><b>SERİLER</b><span class="ob-t">${st.hand}. el / ${st.hands}</span></div><div class="ob-l">${own(runsM) || '<em>Açılan seri yok</em>'}</div></div>
      <div class="ob-half pr" style="flex-grow:${Math.max(6, tc(pairsM))}"><div class="ob-h"><b>ÇİFTLER</b>${pairCnt.map(([i, n]) => `<span class="ob-c">${who(i)} <b>${n}</b></span>`).join('')}</div><div class="ob-l">${own(pairsM) || '<em>Açılan çift yok</em>'}</div></div>
    </div>` : '';
  // Biri elini açınca üstte kısa duyuru: "Poyraz 5 çift açtı" / "Kaptan 104 ile açtı"
  if (is101) {
    const key = `${game.id}:${st.hand}`, prevO = OU.openSeen?.key === key ? OU.openSeen.o : null;
    const now = [0, 1, 2, 3].map((i) => st.opened?.[i] || null);
    if (prevO) now.forEach((o, i) => {
      if (o && !prevO[i] && i !== mine) {
        const mine2 = allM.filter((m) => m.by === i);
        const txt = o === 'pair' ? `${f(game.players[i])}, ${mine2.length} çift açtı` : `${f(game.players[i])}, ${mine2.reduce((n, m) => n + (O.meldInfo(m.tiles, st.okey).value || 0), 0)} ile açtı`;
        OU.news = { txt, until: Date.now() + 4500 };
      }
    });
    OU.openSeen = { key, o: now };
  }
  const news = OU.news && OU.news.until > Date.now() ? `<div class="ol-news">${OU.news.txt}</div>` : '';
  const rackSum = () => {
    const gs = rackGroups();
    const pairs = gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok).length;
    const sets = gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok);
    const v = sets.reduce((n, g) => n + O.meldInfo(g, st.okey).value, 0);
    if (st.opened?.[mine]) return st.opened[mine] === 'pair' ? `${pairs} çift hazır` : `${sets.length} per hazır`;
    return v >= 101 || pairs >= 5 ? '<b>açabilirsin</b>' : '';
  };
  // Elde toplam: herkes yalnız kendi ıstakasını görür (okey sayılmaz, sahte okey okeyin sayısı)
  const handSum = () => OU.slots.reduce((n, t) => n + (!t || t === st.okey ? 0 : t === 'F' ? O.numOf(st.okey) : O.numOf(t)), 0);
  const perSum = () => rackGroups().filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok).reduce((n, g) => n + O.meldInfo(g, st.okey).value, 0);
  const sumHtml = () => `<em class="ol-sum">Elde <b>${handSum()}</b>${is101 && !st.opened?.[mine] ? ` · Per <b>${perSum()}</b>` : ''}</em>`;
  let hint = '';
  if (playing && game.status === 'active' && myTurn) {
    const hp = '<span class="hp">Sıra sende · </span>'; // dar ekranda yer açmak için gizlenir
    hint = canDraw ? `${hp}<b>desteden çek ya da yandakini al</b>`
      : is101 ? `${hp}<b>taşı at</b>${(() => { const r = rackSum(); return r ? ` · ${r}` : ''; })()}` : `${hp}<b>bir taş at</b>`;
  }
  const { unread } = Sohbet.gameChatSummary();
  const muted = Sohbet.isTableMuted();

  let end = '';
  if (game.status === 'finished') {
    const order = [0, 1, 2, 3].sort((a, b) => (is101 ? st.score[a] - st.score[b] : st.score[b] - st.score[a]));
    end = `<div class="ol-end"><span class="cup">${svg('trophy')}</span><h2>${game.winner === me() ? 'Kazandın!' : `${esc(nameOf(game.winner))} kazandı`}</h2>
      <p>${order.map((i) => `${f(game.players[i])} ${st.score[i]}`).join(' · ')}</p><button class="btn" id="ok-table-c">Puan tablosu</button></div>`;
  } else if (game.status === 'abandoned') end = '<div class="ol-end"><h2>Masa kapatıldı</h2></div>';

  box.innerHTML = `<div class="ol-screen ${is101 ? 'v101' : ''}">${rotate}
    <div class="ol-felt"></div>${top}
    ${[0, 1, 2, 3].filter((i) => i !== mine || !playing).map(seat).join('')}
    <div class="ol-spot" data-bubble-spot></div>
    <div class="ol-mid">
      <button class="ol-deck ${canDraw ? 'can' : ''} ${canAct && !is101 ? 'fin' : ''}" id="ok-deck" aria-label="Deste"><span></span><span></span><span></span><em>${st.deckCount - (OU.hold != null && st.phase === 'draw' && myTurn ? 1 : 0)}</em></button>
      <span class="ol-lab">${tileHtml(st.gosterge, null)}<small>GÖSTERGE</small></span>
      <span class="ol-lab">${tileHtml(st.okey, st.okey)}<small>OKEY</small></span>
    </div>
    ${melds}${news}
    <div class="ol-chat"><button class="ol-cb" id="ok-chat" aria-label="Masa sohbeti">${svg('chat')}${unread ? `<b>${unread}</b>` : ''}</button>
      <button class="ol-cb sm ${muted ? 'off' : ''}" id="ok-mute" aria-label="${muted ? 'Masa mesajlarının sesini aç' : 'Masa mesajlarını sessize al'}">${svg(muted ? 'bellOff' : 'bell')}</button></div>
    ${playing ? `<div class="ol-strip">
      <div class="ol-side ${canDraw && sideTop ? 'can' : ''}" id="ok-side" aria-label="Solundaki oyuncunun attığı taş">${sideTop ? tileHtml(sideTop, st.okey, '', 'data-side="1"') : tileHtml(null)}</div>
      <div class="ol-me">${avatar(nameOf(me()), me())}<span>Sen · <b>${st.score[mine]}</b>${is101 && st.opened?.[mine] ? ' · açtın' : ''}</span>${game.status === 'active' ? sumHtml() : ''}</div>
      <div class="ol-hint-w">${hint ? `<div class="ol-hint">${hint}</div>` : ''}</div>
      <button class="ol-drop ${canAct ? 'can' : ''}" id="ok-drop" aria-label="Taş at: taşı buraya sürükle">${myTop ? tileHtml(myTop, st.okey) : tileHtml(null)}</button>
    </div>` : ''}
    ${end}
    ${playing && game.status === 'active' ? `<div class="ol-bottom">
      <button class="ol-sb" id="ok-runs">${svg('cards')}Seri diz</button>
      <div class="ol-rack ${OU.busy ? 'busy' : ''}" id="ok-rack">${OU.slots.map((t, i) => !t && OU.hold === i ? `<span class="ot back" data-slot="${i}" aria-label="Taş geliyor"></span>` : tileHtml(t, st.okey, `${OU.sel.has(i) ? 'sel' : ''} ${t && t === OU.fresh ? 'fresh' : ''}`, `data-slot="${i}"`)).join('')}</div>
      <div class="ol-col">${is101 ? `<button class="ol-sb mini ${canAct ? 'hot' : ''}" id="ok-open">${st.opened?.[mine] ? 'Per koy' : 'Elimi aç'}</button>` : ''}<button class="ol-sb" id="ok-pairs">${svg('cards')}Çift diz</button></div>
    </div>` : ''}
  </div>`;
  OU.fresh = null;
  fitBoard(box);
  if (!OU.fitBound) { OU.fitBound = true; addEventListener('resize', () => { const b = document.querySelector('.ol-screen'); if (b) fitBoard(b.parentElement); }); }
  const redraw = () => draw(OU.live?.id === game.id ? OU.live : game, box, call, hooks);

  // ---- olaylar
  // Hamle ekranda hemen uygulanır (kurallar sunucuyla aynı dosyadan), cevap arkadan gelir; sunucu reddederse masa eski hâline döner
  const run = async (action, extra, slot = null) => {
    if (OU.busy) return false;
    OU.busy = true; OU.busyKind = action;
    const cur = OU.live?.id === game.id ? OU.live : game;
    if (slot != null) OU.want = slot;
    if (action === 'draw' && extra.from === 'deck') {
      const free = OU.want != null && !OU.slots[OU.want] ? OU.want : OU.slots.lastIndexOf(null);
      OU.hold = OU.want = free; Ses.tileDraw();
    } else {
      try {
        const s2 = JSON.parse(JSON.stringify(cur.state)), hs = [[], [], [], []], deck = Array(s2.deckCount).fill('x');
        hs[mine] = [...OU.hand];
        if (action === 'draw') { O.applyDraw(s2, mine, hs, deck, 'side'); Ses.tileDraw(); }
        else if (action === 'discard') { O.applyDiscard(s2, mine, hs, deck, extra.tile, extra.groups || null); Ses.tile(); }
        else if (action === 'open') O.applyOpen(s2, mine, hs, extra.melds);
        else if (action === 'add') O.applyAdd(s2, mine, hs, extra.meld, extra.tiles, extra.where);
        OU.hand = hs[mine]; OU.sel = new Set();
        hooks.apply?.({ ...cur, state: s2, turn: cur.players[s2.turn] });
      } catch (_) { /* kural hatası: açıklamasını sunucu verir */ }
    }
    let ok = false;
    try { ok = await call(action, extra); } finally { OU.busy = false; OU.hold = null; OU.want = null; }
    if (ok) OU.sel = new Set();
    const q = OU.queued; OU.queued = null;
    hooks.paint?.();
    // Taş gelirken atılmak istenen taş varsa şimdi at
    if (ok && action === 'draw' && q && OU.hand.includes(q)) OU.discard?.(q);
    return ok;
  };
  OU.discard = (t) => {
    const g = OU.live?.id === game.id ? OU.live : game;
    if (g.status !== 'active' || g.state.turn !== mine || !t) return;
    if (OU.busy) { if (OU.busyKind === 'draw') OU.queued = t; return; }
    if (g.state.phase === 'discard') run('discard', { tile: t }, OU.slots.indexOf(t));
  };
  const sel = () => [...OU.sel].sort((a, b) => a - b);
  const groupsWithout = (slot) => {
    const gs = []; let cur = [];
    for (let i = 0; i < SLOTS; i++) {
      if (i === ROW && cur.length) { gs.push(cur); cur = []; }
      const t = i === slot ? null : OU.slots[i];
      if (t) cur.push(t); else if (cur.length) { gs.push(cur); cur = []; }
    }
    if (cur.length) gs.push(cur);
    return gs;
  };
  const tileName = (t) => (t === st.okey ? 'okey' : t === 'F' ? 'sahte okey' : `${O.COLOR_NAME[t[0]].toLocaleLowerCase('tr-TR')} ${O.numOf(t)}`);
  const act = {
    discard: (slot) => { if (playing) OU.discard(OU.slots[slot]); },
    deck: (slot) => { if (canDraw) run('draw', { from: 'deck' }, slot); },
    finish: (slot) => {
      const t = OU.slots[slot]; if (!canAct || !t || is101) return;
      if (!confirm(`${tileName(t)} taşını desteye koyup bitirmek istiyor musun?`)) return;
      run('discard', { tile: t, groups: groupsWithout(slot) });
    },
    add: (slots, k) => {
      if (!canAct || !is101 || st.opened?.[mine] !== 'set') return;
      run('add', { meld: +k, tiles: slots.map((i) => OU.slots[i]), where: 'end' });
    },
    side: (slot) => { if (!canDraw || !sideTop) return; if (is101 && !st.opened?.[mine] && !confirm('Yandan aldığın taşı bu el açarken kullanmazsan 101 ceza yazılır. Alınsın mı?')) return; run('draw', { from: 'side' }, slot); },
  };
  document.getElementById('ok-deck')?.addEventListener('click', () => {
    if (canDraw) { act.deck(null); return; }
    const s1 = sel(); if (s1.length === 1 && canAct && !is101) act.finish(s1[0]);
  });
  document.getElementById('ok-drop')?.addEventListener('click', () => { const s1 = sel(); if (s1.length === 1) act.discard(s1[0]); else if (canAct) toast('Atmak istediğin taşı buraya sürükle'); });
  box.querySelectorAll('[data-meld]').forEach((b) => b.onclick = () => { const s1 = sel(); if (s1.length) act.add(s1, b.dataset.meld); });
  document.getElementById('ok-open')?.addEventListener('click', () => {
    const gs = rackGroups();
    const pairsMode = st.opened?.[mine] === 'pair' || (!st.opened?.[mine] && gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok).length >= 5
      && gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok).reduce((n, g) => n + O.meldInfo(g, st.okey).value, 0) < 101);
    const ms = pairsMode ? gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok) : gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok);
    if (!ms.length) { toast(pairsMode ? 'Istakada geçerli çift yok' : 'Istakada geçerli per yok. Perlerini boşluklarla ayırarak diz'); return; }
    run('open', { melds: ms });
  });
  document.getElementById('ok-runs')?.addEventListener('click', () => { arrangeRuns(game); redraw(); });
  document.getElementById('ok-pairs')?.addEventListener('click', () => { arrangePairs(game); redraw(); });
  box.querySelectorAll('#ok-table-b, #ok-table-c').forEach((b) => b.onclick = () => scoreSheet(game));
  document.getElementById('ok-chat')?.addEventListener('click', () => Sohbet.openGameChat(game));
  document.getElementById('ok-mute')?.addEventListener('click', () => {
    const m = !Sohbet.isTableMuted(); Sohbet.setTableMuted(m);
    toast(m ? 'Sohbet sessiz' : 'Sohbet açık');
    redraw();
  });
  bindDrag(game, box, act, redraw, { canDraw, sideTop });
  if (!OU.refit) { OU.refit = true; addEventListener('tayfa-refit', () => { const b = document.querySelector('.ol-screen'); if (b) fitBoard(b.parentElement); }); }
  hooks.bind?.();
  handFx(game);
  if (OU.entered !== game.id) {
    OU.entered = game.id;
    box.querySelectorAll('.ol-rack .ot:not(.blank)').forEach((t, i) => { t.style.animationDelay = `${i * 25}ms`; t.classList.add('deal'); });
  }
  if (playing && game.status === 'active') { Voice.watch(game.id, game.players, drawVoice); }
  drawVoice();
}
export function leave() { document.body.classList.remove('okey-mode'); }

// Sürükle-bırak: ıstakada yer değiştir (elle dizme), atma alanına at, desteye koyup bitir, pere işle, yan taşı ıstakaya al.
// Dokunma: taşı seç; seçiliyken boş yere dokununca oraya taşı.
function bindDrag(game, box, act, redraw, ctx) {
  const scr = box.querySelector('.ol-screen'); if (!scr) return;
  let d = null;
  // Atma alanı, deste ve masadaki perler için taşın herhangi bir noktasının değmesi yeter (parmak ıstakanın
  // üstündeyken hariç: ıstakada dizerken yanlışlıkla atılmasın). Istakadaki yerler parmağın altına göre bulunur.
  const hit = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const overlapTarget = (x, y) => {
    const g = d?.ghost?.getBoundingClientRect(); if (!g) return null;
    const rack = scr.querySelector('#ok-rack')?.getBoundingClientRect();
    if (rack && x >= rack.left && x <= rack.right && y >= rack.top && y <= rack.bottom) return null;
    const drop = scr.querySelector('#ok-drop'), deck = scr.querySelector('#ok-deck');
    if (drop && hit(g, drop.getBoundingClientRect())) return { kind: 'drop', el: drop };
    if (deck && hit(g, deck.getBoundingClientRect())) return { kind: 'deck', el: deck };
    let best = null, area = 0;
    scr.querySelectorAll('[data-meld]').forEach((m) => {
      const r = m.getBoundingClientRect(); if (!hit(g, r)) return;
      const a = (Math.min(g.right, r.right) - Math.max(g.left, r.left)) * (Math.min(g.bottom, r.bottom) - Math.max(g.top, r.top));
      if (a > area) { area = a; best = { kind: 'meld', k: m.dataset.meld, el: m }; }
    });
    return best;
  };
  const targetAt = (x, y) => {
    if (d?.src === 'slot') { const o = overlapTarget(x, y); if (o) return o; }
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const slot = el.closest('[data-slot]'); if (slot) return { kind: 'slot', i: +slot.dataset.slot, el: slot };
    if (el.closest('#ok-drop')) return { kind: 'drop', el: el.closest('#ok-drop') };
    if (el.closest('#ok-deck')) return { kind: 'deck', el: el.closest('#ok-deck') };
    const m = el.closest('[data-meld]'); if (m) return { kind: 'meld', k: m.dataset.meld, el: m };
    return null;
  };
  // Desteden / yandan çekilen taş: ıstakaya değmesi yeter. Boş yere bırakılırsa oraya, dolu yere bırakılırsa en yakın boşluğa oturur
  const drawSlot = (x, y) => {
    const rk = scr.querySelector('#ok-rack'), g = d?.ghost?.getBoundingClientRect(); if (!rk || !g || !hit(g, rk.getBoundingClientRect())) return null;
    let best = null, bd = Infinity;
    rk.querySelectorAll('[data-slot]').forEach((s) => {
      if (OU.slots[+s.dataset.slot]) return;
      const r = s.getBoundingClientRect(), q = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (q < bd) { bd = q; best = s; }
    });
    return best ? { kind: 'slot', i: +best.dataset.slot, el: best } : null;
  };
  scr.addEventListener('pointerdown', (e) => {
    const slot = e.target.closest('[data-slot]');
    const side = e.target.closest('[data-side]');
    if (slot && OU.slots[+slot.dataset.slot]) d = { src: 'slot', i: +slot.dataset.slot, el: slot };
    else if (side && ctx.canDraw) d = { src: 'side', el: side };
    else if (ctx.canDraw && e.target.closest('#ok-deck')) d = { src: 'deck', el: e.target.closest('#ok-deck') };
    else return;
    Object.assign(d, { x: e.clientX, y: e.clientY, moved: false });
    try { scr.setPointerCapture(e.pointerId); } catch (_) { /* */ }
  });
  scr.addEventListener('pointermove', (e) => {
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 8) return;
    e.preventDefault();
    if (!d.moved) {
      d.moved = true; OU.dragging = true;
      const r = d.el.getBoundingClientRect();
      if (d.src === 'deck') { d.ghost = document.createElement('span'); d.ghost.className = 'ot back'; } else d.ghost = d.el.cloneNode(true);
      d.ghost.classList.add('ghost', 'ok-ghost'); d.ghost.classList.remove('sel');
      const gw = d.src === 'deck' ? 44 : r.width; // deste düğmesi taştan geniş olabilir
      Object.assign(d.ghost.style, { position: 'fixed', left: `${r.left + (r.width - gw) / 2}px`, top: `${r.top}px`, width: `${gw}px`, height: `${r.height}px`, zIndex: 90, pointerEvents: 'none', margin: 0 });
      document.body.appendChild(d.ghost);
      if (d.src !== 'deck') d.el.style.opacity = '.25';
    }
    d.ghost.style.transform = `translate(${dx}px, ${dy - 10}px) rotate(${Math.max(-12, Math.min(12, dx / 20))}deg) scale(1.12)`;
    scr.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    const t = d.src === 'slot' ? targetAt(e.clientX, e.clientY) : drawSlot(e.clientX, e.clientY);
    if (t && !(t.kind === 'slot' && d.src === 'slot' && t.i === d.i)) t.el.classList.add('over');
  });
  const finish = (e) => {
    if (!d) return;
    const tEnd = !d.moved ? null : d.src === 'slot' ? targetAt(e.clientX, e.clientY) : drawSlot(e.clientX, e.clientY); // hayalet taş silinmeden önce
    const g = d; d = null;
    g.ghost?.remove(); dragEnd();
    scr.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    if (!g.moved) {
      if (g.src === 'side') { act.side(null); return; }
      if (g.src === 'deck') { act.deck(null); return; }
      // dokunma: seç / bırak
      const multi = game.state.variant === '101';
      if (OU.sel.has(g.i)) OU.sel.delete(g.i); else { if (!multi) OU.sel = new Set(); OU.sel.add(g.i); }
      redraw(); return;
    }
    const t = tEnd;
    if (g.src !== 'slot') {
      if (t) act[g.src](t.i); else redraw();
      return;
    }
    if (!t) { redraw(); return; }
    if (t.kind === 'drop') { act.discard(g.i); redraw(); return; }
    if (t.kind === 'deck') { act.finish(g.i); redraw(); return; }
    if (t.kind === 'meld') { act.add(OU.sel.has(g.i) ? [...OU.sel] : [g.i], t.k); redraw(); return; }
    if (t.kind === 'slot' && t.i !== g.i) moveTile(g.i, t.i);
    redraw();
  };
  scr.addEventListener('pointerup', finish);
  scr.addEventListener('pointercancel', () => { if (d) { d.ghost?.remove(); d = null; dragEnd(); redraw(); } });
  // seçiliyken boş yere dokununca oraya taşı (elle dizme)
  scr.querySelectorAll('.ol-rack .ot.blank').forEach((el) => el.addEventListener('click', () => {
    const s1 = [...OU.sel].sort((a, b) => a - b);
    if (!s1.length) return;
    const to = +el.dataset.slot;
    if (s1.length === 1) moveTile(s1[0], to);
    else { // birden çok seçiliyse sırayla yan yana koy
      const tiles = s1.map((i) => OU.slots[i]); s1.forEach((i) => { OU.slots[i] = null; });
      let k = to; for (const t of tiles) { while (k < SLOTS && OU.slots[k]) k++; if (k >= SLOTS) k = OU.slots.indexOf(null); OU.slots[k] = t; k++; }
      saveRack();
    }
    OU.sel = new Set(); redraw();
  }));
}
// Sürükleme bitti: bekletilen masa güncellemesi varsa şimdi çiz (bırakılan hamle önce uygulanır)
function dragEnd() {
  OU.dragging = false;
  if (OU.pending) { const p = OU.pending; OU.pending = null; setTimeout(() => { if (!OU.dragging) draw(OU.live?.id === p[0].id ? OU.live : p[0], ...p.slice(1)); }, 0); }
}
// Güvenlik: ekranda asılı kalmış taş kopyası olursa parmak kalkınca temizle, soluk kalan taşı düzelt
window.addEventListener('pointerup', () => setTimeout(() => {
  if (OU.dragging) dragEnd(); // bırakış taşa ulaşmadıysa sürüklemeyi kapat, bekleyen güncellemeyi çiz
  document.querySelectorAll('.ok-ghost').forEach((g) => g.remove());
  document.querySelectorAll('.ol-rack .ot[style*="opacity"]').forEach((t) => { t.style.opacity = ''; });
}, 60), true);
window.addEventListener('pointercancel', () => setTimeout(() => {
  if (OU.dragging) dragEnd();
  document.querySelectorAll('.ok-ghost').forEach((g) => g.remove());
}, 60), true);
// Taşı başka yere koy: boşsa oraya, doluysa aynı satırda kaydırarak araya sok
function moveTile(from, to) {
  const s = OU.slots; const t = s[from];
  if (!t || from === to) return;
  if (!s[to]) { s[to] = t; s[from] = null; }
  else {
    const row = (x) => Math.floor(x / ROW);
    s[from] = null;
    let gap = -1;
    for (let k = to; k < (row(to) + 1) * ROW; k++) if (!s[k]) { gap = k; break; }
    if (gap >= 0) { for (let k = gap; k > to; k--) s[k] = s[k - 1]; s[to] = t; }
    else {
      for (let k = to; k >= row(to) * ROW; k--) if (!s[k]) { gap = k; break; }
      if (gap >= 0) { for (let k = gap; k < to; k++) s[k] = s[k + 1]; s[to] = t; }
      else { s[from] = s[to]; s[to] = t; }
    }
  }
  OU.sel = new Set(); saveRack();
  navigator.vibrate?.(10);
}

// El sonu: kim bitirdi, puanlar, bitirenin ıstakası
function handFx(game) {
  const st = game.state; const lh = st.lastHand;
  if (!lh) return;
  const key = `${game.id}|${lh.hand}`;
  if (OU.fxShown === key) return;
  OU.fxShown = key;
  if (Date.now() - new Date(lh.at).getTime() > 20000) return;
  const is101 = st.variant === '101';
  const f = (i) => esc(nameOf(game.players[i]).split(' ')[0]);
  const fin = lh.finisher;
  const won = fin != null && game.players[fin] === me();
  const title = fin == null ? 'Deste bitti' : won ? 'Bitirdin! 🎉' : `${f(fin)} bitirdi`;
  const sub = fin == null ? 'Kimse bitiremedi' : [lh.okeyFinish ? 'okey atarak' : '', lh.pairs ? 'çiftten' : ''].filter(Boolean).join(', ') || 'normal bitiş';
  document.getElementById('win-ov')?.remove();
  const ov = document.createElement('div');
  ov.className = `win-ov ${won ? 'won' : ''}`; ov.id = 'win-ov';
  ov.innerHTML = `<div class="win-card"><span class="win-k">${lh.hand}. EL BİTTİ</span><h2>${title}</h2><p class="win-sub">${sub}</p>
    ${lh.shown ? `<div class="ok-shown">${lh.shown.map((g) => `<span>${g.map((t) => tileHtml(t, null, 'xs')).join('')}</span>`).join('')}</div>` : ''}
    <div class="ok-pts">${game.players.map((u, i) => `<span><small>${f(i)}</small><b class="${lh.pts[i] < 0 ? (is101 ? 'good' : 'bad') : lh.pts[i] > 0 ? (is101 ? 'bad' : 'good') : ''}">${lh.pts[i] > 0 ? '+' : ''}${lh.pts[i]}</b></span>`).join('')}</div>
    <button class="btn" id="ok-ov-x">Devam</button></div>`;
  document.body.appendChild(ov);
  if (won) { navigator.vibrate?.(40); import('./oyunlar.js').then((m) => m.confettiScreen?.()).catch(() => {}); }
  const close = () => ov.remove();
  ov.querySelector('#ok-ov-x').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  setTimeout(close, 9000);
}

export function scoreSheet(game) {
  const st = game.state; const is101 = st.variant === '101';
  const f = (u) => esc(nameOf(u).split(' ')[0]);
  const rows = (st.history || []).map((h) => `<tr><td>${h.hand}</td><td class="l">${h.finisher == null ? 'Deste bitti' : `${f(game.players[h.finisher])} bitirdi`}${h.okeyFinish ? '<small>okeyle</small>' : h.pairs ? '<small>çiftten</small>' : ''}</td>
    ${h.pts.map((p) => `<td class="${(is101 ? p > 0 : p < 0) ? 'neg' : p !== 0 ? 'pos' : ''}">${p > 0 ? '+' : ''}${p || '·'}</td>`).join('')}</tr>`).join('');
  openSheet(`${sheetHead('Puan tablosu')}
    <p class="small" style="margin-top:-6px">${is101 ? `101 · ${st.hands} el · en az cezası olan kazanır` : `Okey · herkes ${st.start} puanla başlar, puanı biten olunca oyun biter`}</p>
    <div class="k-score"><table><thead><tr><th>El</th><th class="l">Sonuç</th>${game.players.map((u) => `<th>${f(u)}</th>`).join('')}</tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="l" style="padding:14px 6px;color:var(--sub)">Henüz biten el yok</td></tr>'}</tbody>
      <tfoot><tr><td></td><td class="l">Toplam</td>${st.score.map((s) => `<td><b>${s}</b></td>`).join('')}</tr></tfoot></table></div>
    <button class="btn block" id="ok-rules">Kurallar</button>`, () => { document.getElementById('ok-rules').onclick = () => rulesSheet(is101); });
}

export function rulesSheet(is101) {
  openSheet(`${sheetHead(is101 ? '101 kuralları' : 'Okey kuralları')}
    <div class="sub" style="line-height:1.55;display:flex;flex-direction:column;gap:8px">
      <p><b>Taşlar:</b> 4 renk, 1–13, her biri iki tane ve 2 sahte okey (✿). Göstergenin bir üstü okeydir (13'ün üstü 1) ve her taşın yerine geçer. Sahte okey, okey taşının yerine kullanılır.</p>
      <p><b>Per:</b> Aynı renkte en az 3 ardışık taş (12-13-1 olur) ya da aynı sayıda farklı renkte 3–4 taş.</p>
      <p><b>Sıra:</b> Desteden ya da solundakinin attığı taşı al, sonra bir taş at.</p>
      ${is101
        ? `<p><b>101:</b> Herkese 21 taş (başlayana 22). El açmak için perlerinin toplamı en az 101 olmalı ya da en az 5 çift açılır. Açtıktan sonra yeni per koyabilir, masadaki perlere taş işleyebilirsin (çiftle açan işleyemez).</p>
          <p><b>Yandan alma:</b> Yandan aldığın taşı o el kullanmazsan 101 ceza yazılır.</p>
          <p><b>Puan:</b> Bitiren −101 (okey atarak −202). Açmayan +202 (okeyle bitişte 404), açan elinde kalan taşların toplamı kadar (çiftle açan iki katı). Deste biterse açmayanlar +101 yazar. Son elde en az cezası olan kazanır.</p>`
        : `<p><b>Bitirme:</b> 14 taşını perlere ya da 7 çifte dizip 15. taşı atarak bitirirsin. Istakada perleri boşlukla ayır, atılacak taşı seç ve "Bitir"e bas.</p>
          <p><b>Puan:</b> Herkes başta 10 ya da 20 puanla başlar. Biri bitirince diğerleri 2 puan kaybeder; okey atarak ya da çiftten bitirirse 4, ikisi birden 8. Puanı ilk biten olunca oyun biter, en çok puanı kalan kazanır.</p>`}
    </div><button class="btn block" data-close>Kapat</button>`);
}
