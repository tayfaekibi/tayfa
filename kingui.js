// King masası (4 kişi). Kurallar: supabase/functions/_shared/king.js — sunucu da aynısını kullanır.
import { sb, S, esc, svg, avatar, toast, errText, openSheet, closeSheet, sheetHead, me, nameOf, ek } from './app.js';
import * as K from './supabase/functions/_shared/king.js';
import * as B from './supabase/functions/_shared/batak.js';
import { isBot } from './supabase/functions/_shared/botai.js';
import * as Voice from './voice.js';
import * as Radio from './radio.js';

const KU = { hand: [], gameId: null, sel: null, busy: false, pickType: null, pending: null };

export async function loadHand(game) {
  if (!game.players.includes(me())) { KU.hand = []; return; }
  const seat = game.players.indexOf(me());
  const { data } = await sb.from('king_hands').select('cards').eq('game_id', game.id).eq('seat', seat).maybeSingle();
  KU.hand = K.sortHand(data?.cards || []);
  KU.gameId = game.id;
}

const cardHtml = (c, cls = '', attr = '') => {
  const s = K.suitOf(c), red = s === 'H' || s === 'D';
  const r = K.RANK_TXT[K.rankOf(c)] || K.rankOf(c);
  return `<span class="kc ${red ? 'red' : ''} ${cls}" ${attr} aria-label="${esc(K.label(c))}"><b class="r">${r}</b><i class="s">${K.SUIT_SYM[s]}</i><i class="b">${K.SUIT_SYM[s]}</i></span>`;
};
const ctName = (c) => c ? (c.type === 'koz' ? `Koz · ${K.SUIT_NAME[c.trump]} ${K.SUIT_SYM[c.trump]}` : K.CONTRACTS[c.type].name) : '';

// Koltuklar: sen altta, senden sonra oynayan sağda, karşın üstte, solundaki solda (sıra sağdan döner)
const posOf = (seat, mine) => ['bot', 'right', 'top', 'left'][(seat - mine + 4) % 4];

// Elimdeki kart sayısı masadakiyle uyuşmuyorsa (yeni el dağıtılırken arada kalındıysa) eli yeniden al
let healT = null, healTries = 0;
function healHand(game, box, call) {
  if (healT) return;
  const wait = [300, 900, 2000, 4000][Math.min(healTries, 3)];
  healT = setTimeout(async () => {
    healT = null; healTries += 1;
    if (KU.busy || !box.isConnected) return;
    await loadHand(game);
    draw(game, box, call);
  }, wait);
}

export function draw(game, box, call) {
  // Oynadığım kart sunucudan onay gelene kadar masada görünsün
  if (KU.pending && KU.pending.game === game.id && game.state.phase === 'play'
      && !game.state.trick.some((t) => t.card === KU.pending.card)
      && !(game.state.lastTrick?.cards || []).some((t) => t.card === KU.pending.card)) {
    const s0 = game.state; const counts = [...s0.counts]; counts[KU.pending.seat] = Math.max(0, counts[KU.pending.seat] - 1);
    game = { ...game, state: { ...s0, trick: [...s0.trick, { seat: KU.pending.seat, card: KU.pending.card }], counts, turn: (KU.pending.seat + 1) % 4 } };
  }
  if (KU.pending && (game.state.trick.some((t) => t.card === KU.pending.card) || (game.state.lastTrick?.cards || []).some((t) => t.card === KU.pending.card))) KU.pending = null;
  const st = game.state;
  const isB = st.kind === 'batak';
  const mine = Math.max(0, game.players.indexOf(me()));
  const playing = game.players.includes(me());
  const actor = isB ? (st.phase === 'bid' ? st.bidTurn : st.phase === 'trump' ? st.declarer : st.turn) : st.turn;
  const deciding = isB ? (st.phase === 'bid' || st.phase === 'trump') : st.phase === 'choose';
  if (playing && game.status === 'active' && !KU.busy) {
    if (st.counts[mine] !== KU.hand.length) healHand(game, box, call); else healTries = 0;
  }
  const myTurn = playing && game.status === 'active' && actor === mine;
  if (KU.gameId !== game.id) KU.sel = null;
  const synced = !playing || st.counts[mine] === KU.hand.length;
  const legal = myTurn && st.phase === 'play' && synced ? K.legalCards(st, KU.hand) : [];
  if (KU.sel && !legal.includes(KU.sel)) KU.sel = null;

  const seatBox = (i) => {
    const u = game.players[i];
    const turn = game.status === 'active' && actor === i;
    const tb = st.tricksBy?.[i] || 0, hp = st.handPts?.[i] || 0;
    if (isB) {
      const bid = st.bids?.[i];
      const mate = st.esli && playing && i === B.partnerOf(mine);
      const decl = st.mode === 'ihale' && st.declarer === i && st.phase !== 'bid';
      const note = st.phase === 'bid' ? (turn ? ' · düşünüyor' : bid === 'pas' ? ' · pas' : bid != null ? ` · ${bid}` : '') : '';
      const em = st.phase === 'play' ? `<em class="k-hp ${decl ? 'pos' : ''}">${tb} el${st.mode === 'koz' ? ` / ${bid}` : decl ? ` / ihale ${st.highBid}` : ''}</em>` : '';
      return `<div class="k-seat ${posOf(i, mine)} ${turn ? 'turn' : ''} ${mate ? 'mate' : ''}" data-vu="${u}" data-seat="${i}">${avatar(nameOf(u), u)}<i class="k-vb" aria-hidden="true">${svg('headset')}</i>${decl ? '<i class="k-mark hat">🎯</i>' : ''}
      <b>${esc(nameOf(u).split(' ')[0])}${mate ? ' · eşin' : ''}</b><span>Toplam ${st.score[i]}${note}</span>${em}</div>`;
    }
    const isCh = st.phase === 'choose' && st.chooser === i;
    const marks = st.phase === 'play' ? penaltyMarks(st.contract?.type, hp) : '';
    return `<div class="k-seat ${posOf(i, mine)} ${turn ? 'turn' : ''}" data-vu="${u}" data-seat="${i}">${avatar(nameOf(u), u)}<i class="k-vb" aria-hidden="true">${svg('headset')}</i>${marks}
      <b>${esc(nameOf(u).split(' ')[0])}</b><span>Toplam ${st.score[i]}${isCh ? ' · seçiyor' : ''}</span>
      ${st.phase === 'play' ? `<em class="k-hp ${hp < 0 ? 'neg' : hp > 0 ? 'pos' : ''}">${tb} el${hp ? ` · ${hp > 0 ? '+' : ''}${hp}` : ''}</em>` : ''}</div>`;
  };
  // Ortadaki kartlar: oynanan el, el bittiyse bir önceki el (kim aldı)
  let center = '';
  const showLast = !st.trick.length && st.lastTrick && st.phase === 'play' && st.tricksDone > 0;
  const tr = st.trick.length ? st.trick : (showLast ? st.lastTrick.cards : []);
  // Yeni düşen kart oyuncunun yerinden dönerek masaya gelsin
  if (KU.tossGame !== game.id) { KU.tossGame = game.id; KU.tossSeen = new Set(tr.map((t) => t.card)); }
  center = tr.map((t) => {
    const fresh = !showLast && !KU.tossSeen.has(t.card);
    KU.tossSeen.add(t.card);
    return cardHtml(t.card, `at-${posOf(t.seat, mine)} ${showLast ? 'old' : ''} ${fresh ? 'toss from-' + posOf(t.seat, mine) : ''}`);
  }).join('');
  if (KU.tossSeen.size > 60) KU.tossSeen = new Set(tr.map((t) => t.card));
  if (showLast) center += `<span class="k-took">${esc(nameOf(game.players[st.lastTrick.winner]).split(' ')[0])} aldı</span>`;

  let status = '';
  if (game.status === 'finished') {
    const order = [0, 1, 2, 3].sort((a, b) => st.score[b] - st.score[a]);
    const f = (i) => esc(nameOf(game.players[i]).split(' ')[0]);
    const teamWon = isB && st.esli && playing && st.score[mine] === Math.max(...st.score);
    status = `<div class="g-end"><span class="cup">${svg('crown')}</span><h2>${game.winner === me() || teamWon ? 'Kazandın!' : isB && st.esli ? `${f(B.winnerSeat(st))} ve ${f(B.partnerOf(B.winnerSeat(st)))} kazandı` : `${esc(nameOf(game.winner))} kazandı`}</h2>
      <p>${isB && st.esli ? `${f(0)}–${f(2)} ${st.score[0]} · ${f(1)}–${f(3)} ${st.score[1]}` : order.map((i) => `${f(i)} ${st.score[i]}`).join(' · ')}</p>
      <button class="btn" id="k-table">Puan tablosu</button></div>`;
  } else if (game.status === 'abandoned') {
    status = '<div class="g-status">Masa kapatıldı</div>';
  } else if (deciding) {
    status = ''; // seçim paneli masanın üstünde, herkes görür
  } else if (!playing) status = `<div class="g-status">Sıra ${esc(ek(nameOf(game.players[actor]), 'de'))}</div>`;

  const turnTxt = game.status !== 'active' || deciding || !myTurn ? ''
    : (st.trick.length ? `Sıra sende · ${K.SUIT_NAME[K.suitOf(st.trick[0].card)].toLocaleLowerCase('tr-TR')} istendi` : 'Sıra sende · elini aç');

  const banner = isB ? batakBanner(game, st) : st.contract ? `<div class="k-ct ${st.contract.type === 'koz' ? `koz ${['H', 'D'].includes(st.contract.trump) ? 'red' : ''}` : 'ceza'}"><span class="ic">${st.contract.type === 'koz' ? K.SUIT_SYM[st.contract.trump] : CT_IC[st.contract.type] || '👑'}</span>
      <span class="grow"><b>${ctName(st.contract)}</b><span>${st.contract.type === 'koz' ? 'Her el +50' : K.CONTRACTS[st.contract.type].short} · ${esc(nameOf(game.players[st.chooser]).split(' ')[0])} seçti</span></span>
      <span class="k-tr"><b>${st.tricksDone}</b>/13</span>${progBar(st.tricksDone / 13)}</div>`
    : game.status === 'active' ? `<div class="k-ct wait"><span class="ic">${svg('crown', 'class="ui-ic"')}</span><span class="grow"><b>King · ${st.hand}. el</b><span>${esc(nameOf(game.players[st.chooser]).split(' ')[0])} oyunu seçiyor</span></span><span class="k-tr"><b>${st.hand}</b>/20</span>${progBar((st.hand - 1) / 20)}</div>` : '';

  box.innerHTML = `
    ${playing && game.status === 'active' ? '<div id="k-voice"></div>' : ''}
    ${banner}
    <div class="k-table ${deciding && game.status === 'active' ? 'choosing' : ''}">
      ${[0, 1, 2, 3].filter((i) => i !== mine || !playing).map(seatBox).join('')}
      <div class="k-center">${center}</div>
      ${!isB && st.phase === 'play' && K.PEN_SHOW.includes(st.contract?.type) ? penPiles(game, st, mine, playing) : ''}
      ${deciding && game.status === 'active' ? (isB ? batakPanel(game, st, myTurn, mine) : choosePanel(game, st, myTurn)) : ''}
      ${turnTxt ? `<span class="k-turn ${myTurn ? 'me' : ''}">${turnTxt}</span>` : ''}
    </div>
    ${status}
    ${playing && KU.hand.length ? `<div class="k-hand ${KU.busy ? 'busy' : ''}">${KU.hand.map((c) => {
      const ok = legal.includes(c);
      return cardHtml(c, `${myTurn && st.phase === 'play' && !ok ? 'dim' : ''} ${KU.sel === c ? 'sel' : ''}`, `data-kc="${c}" role="button" tabindex="0"`);
    }).join('')}</div>` : ''}
    ${playing && game.status === 'active' ? meBar(game, st, mine, isB) : ''}
    ${game.status === 'active' && !playing ? '<button class="btn block" id="k-table">Puan tablosu</button>' : ''}
    ${playing || S.ctx?.role === 'admin' ? '<div id="g-chatbar"></div>' : ''}`;

  const doPlay = async (c) => {
    if (KU.busy) return;
    KU.busy = true; KU.sel = null;
    const guard = setTimeout(() => { if (KU.busy) { KU.busy = false; KU.pending = null; loadHand(game).then(() => draw(game, box, call)); } }, 16000);
    const prev = KU.hand; KU.hand = KU.hand.filter((x) => x !== c); // hemen elden çıkar
    // Kartı sunucu cevabını beklemeden masaya koy
    KU.pending = { game: game.id, seat: mine, card: c };
    draw(game, box, call);
    const ok = await call('play', { card: c });
    clearTimeout(guard);
    KU.busy = false;
    if (!ok) { KU.pending = null; KU.hand = prev; draw(game, box, call); }
    else setTimeout(() => { if (KU.pending?.card === c) KU.pending = null; }, 20000); // masa tazelenince kendiliğinden kalkar
  };
  box.querySelectorAll('[data-kc]').forEach((el) => el.onclick = () => {
    const c = el.dataset.kc;
    if (!legal.includes(c)) { if (myTurn && st.phase === 'play') toast('Bu kartı şimdi oynayamazsın'); return; }
    doPlay(c); // tek dokunuşla oyna
  });
  document.getElementById('k-play')?.addEventListener('click', () => KU.sel && doPlay(KU.sel));
  box.querySelectorAll('[data-ct]').forEach((b) => b.onclick = async () => {
    const t = b.dataset.ct; if (b.disabled) return;
    if (!confirm(`${st.hand}. el: ${K.CONTRACTS[t].name} seçilsin mi?`)) return;
    await call('choose', { type: t });
  });
  box.querySelectorAll('[data-koz]').forEach((b) => b.onclick = async () => {
    const s = b.dataset.koz; if (b.disabled) return;
    if (!confirm(`${st.hand}. el: Koz ${K.SUIT_NAME[s]} seçilsin mi?`)) return;
    await call('choose', { type: 'koz', trump: s });
  });
  box.querySelectorAll('[data-bid]').forEach((b) => b.onclick = async () => {
    const v = b.dataset.bid; if (b.disabled) return;
    box.querySelectorAll('[data-bid]').forEach((x) => { x.disabled = true; });
    if (!await call('bid', { bid: v === 'pas' ? 'pas' : +v })) box.querySelectorAll('[data-bid]').forEach((x) => { x.disabled = false; });
  });
  box.querySelectorAll('[data-trump]').forEach((b) => b.onclick = async () => {
    if (b.disabled) return;
    if (!confirm(`Koz ${K.SUIT_NAME[b.dataset.trump]} olsun mu?`)) return;
    await call('trump', { suit: b.dataset.trump });
  });
  box.querySelectorAll('#k-table').forEach((b) => b.onclick = () => (isB ? batakScore(game) : scoreSheet(game)));
  if (isB) batakFx(game); else { trickFx(game); chosenFx(game); }
  if (playing && game.status === 'active') {
    Voice.watch(game.id, game.players, drawVoice);
    Voice.setTreatHandler((p) => showTreat(game, p));
    box.querySelectorAll('[data-seat]').forEach((el) => {
      const u = game.players[+el.dataset.seat];
      if (u === me() || isBot(u)) return;
      let t = null;
      const start = () => { t = setTimeout(() => { t = null; navigator.vibrate?.(15); treatMenu(u); }, 450); };
      const cancel = () => { if (t) { clearTimeout(t); t = null; } };
      el.addEventListener('touchstart', start, { passive: true });
      el.addEventListener('touchend', cancel); el.addEventListener('touchmove', cancel, { passive: true });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); treatMenu(u); });
    });
  }
  drawVoice();
}

// İkram: oyuncunun üstüne basılı tutunca
const TREATS = { cay: ['☕', 'Çay'], viski: ['🥃', 'Viski'], ayran: ['🥛', 'Ayran'], su: ['🧊', 'Soğuk su'] };
function treatMenu(u) {
  const first = esc(nameOf(u).split(' ')[0]);
  openSheet(`${sheetHead(`${first} için ikram`)}
    <div class="treats">${Object.entries(TREATS).map(([k, [e, n]]) => `<button class="treat" data-tr="${k}"><span>${e}</span>${n}</button>`).join('')}</div>`, () => {
    document.querySelectorAll('[data-tr]').forEach((b) => b.onclick = () => { closeSheet(); Voice.sendTreat(u, b.dataset.tr); });
  });
}
function showTreat(game, p) {
  const tr = TREATS[p.kind]; if (!tr) return;
  const to = document.querySelector(`.k-seat[data-vu="${p.to}"]`) || (p.to === me() ? document.querySelector('.k-me') : null);
  const from = document.querySelector(`.k-seat[data-vu="${p.from}"]`) || (p.from === me() ? document.querySelector('.k-me') : null);
  const fromName = nameOf(p.from).split(' ')[0], toName = nameOf(p.to).split(' ')[0];
  if (p.to === me() && p.from !== me()) toast(`${fromName} sana ${tr[1].toLocaleLowerCase('tr-TR')} ısmarladı ${tr[0]}`, 3500);
  if (!to) return;
  const b = to.getBoundingClientRect();
  const a = from ? from.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight - 120, width: 0, height: 0 };
  const el = document.createElement('span');
  el.className = 'treat-fly'; el.textContent = tr[0];
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2, bx = b.left + b.width / 2, by = b.top + 10;
  Object.assign(el.style, { left: `${ax - 18}px`, top: `${ay - 18}px` });
  document.body.appendChild(el);
  el.animate([{ transform: 'translate(0,0) scale(.6)', opacity: 0.4 }, { transform: `translate(${(bx - ax) / 2}px, ${(by - ay) / 2 - 60}px) scale(1.4)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${bx - ax}px, ${by - ay}px) scale(1)`, opacity: 1 }], { duration: 900, easing: 'ease-in-out', fill: 'forwards' })
    .finished.then(() => {
      el.remove();
      const tag = document.createElement('span');
      tag.className = 'treat-tag'; tag.innerHTML = `<b>${tr[0]}</b>${esc(fromName)}`;
      to.appendChild(tag);
      setTimeout(() => tag.remove(), 8000);
    }).catch(() => el.remove());
  if (p.from === me()) toast(`${toName} için ${tr[1].toLocaleLowerCase('tr-TR')} gönderildi ${tr[0]}`, 2000);
}

// Canlı ses: tek düğmeyle katıl, seste olanlar koltuklarda kulaklıkla görünür, konuşan parlar
export function drawVoice() {
  const el = document.getElementById('k-voice');
  if (!el) return;
  const v = Voice.state();
  document.querySelectorAll('[data-vu]').forEach((s) => {
    const u = s.dataset.vu;
    s.classList.toggle('in-voice', v.inVoice.includes(u));
    s.classList.toggle('speaking', v.speaking.has(u));
    s.classList.toggle('v-fail', v.failed.has(u));
  });
  if (!el) return;
  const others = v.inVoice.filter((u) => u !== me());
  const names = others.map((u) => esc(nameOf(u).split(' ')[0])).join(', ');
  // Küçük canlı ses düğmesi ve yanında radyo
  if (!v.joined) {
    el.innerHTML = `<div class="k-vrow"><button class="k-vjoin sm" id="kv-join">${svg('headset')}<span><b>Sese katıl</b>${others.length ? `<small>${names} seste</small>` : ''}</span></button>${Radio.pillHtml()}</div>`;
    document.getElementById('kv-join').onclick = () => Voice.join();
  } else {
    el.innerHTML = `<div class="k-vrow"><div class="k-von sm ${v.speaking.has(me()) ? 'speaking' : ''}"><span class="dot"></span><span class="grow"><b>Seste</b><small>${others.length ? names : 'bekleniyor…'}</small></span>
      <button class="k-vbtn ${v.muted ? 'off' : ''}" id="kv-mute" aria-label="${v.muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}">${svg(v.muted ? 'micOff' : 'mic')}</button>
      <button class="k-vbtn leave" id="kv-leave" aria-label="Sesten ayrıl">${svg('phoneOff')}</button></div>${Radio.pillHtml()}</div>`;
    document.getElementById('kv-mute').onclick = () => Voice.toggleMute();
    document.getElementById('kv-leave').onclick = () => Voice.leave();
  }
  Radio.bindAll();
}
export function stopVoice() { Voice.stopAll(); }

export function scoreSheet(game) {
  const st = game.state;
  const first = (u) => esc(nameOf(u).split(' ')[0]);
  const rows = st.history.map((h) => `<tr><td>${h.hand}</td><td class="l">${h.type === 'koz' ? `Koz ${K.SUIT_SYM[h.trump]}` : K.CONTRACTS[h.type].name}<small>${first(game.players[h.chooser])}</small></td>${h.pts.map((p) => `<td class="${p < 0 ? 'neg' : p > 0 ? 'pos' : ''}">${p || '·'}</td>`).join('')}</tr>`).join('');
  const left = (i) => `${K.CEZA_PER_PLAYER - st.picks[i].ceza}C ${K.KOZ_PER_PLAYER - st.picks[i].koz}K`;
  openSheet(`${sheetHead('Puan tablosu')}
    <div class="k-score"><table><thead><tr><th>El</th><th class="l">Oyun</th>${game.players.map((u) => `<th>${first(u)}</th>`).join('')}</tr></thead>
      <tbody>${rows || `<tr><td colspan="6" class="l" style="padding:14px 6px;color:var(--sub)">Henüz biten el yok</td></tr>`}</tbody>
      <tfoot><tr><td></td><td class="l">Toplam</td>${st.score.map((s) => `<td><b>${s}</b></td>`).join('')}</tr>
      <tr><td></td><td class="l"><small>Kalan seçim</small></td>${[0, 1, 2, 3].map((i) => `<td><small>${left(i)}</small></td>`).join('')}</tr></tfoot></table></div>
    <p class="small">C: ceza, K: koz. Her ceza oyunda en fazla 2 kez oynanır.</p>
    <button class="btn block" id="k-rules">Kurallar</button>`, () => {
    document.getElementById('k-rules').onclick = rulesSheet;
  });
}

export function rulesSheet() {
  openSheet(`${sheetHead('King kuralları')}
    <div class="sub" style="line-height:1.55;display:flex;flex-direction:column;gap:8px">
      <p>4 kişi, 20 el. Her elde sırası gelen oyuncu oyunu seçer ve ilk kartı o açar. Her oyuncu 5 kez seçer: 3 ceza, 2 koz. Her ceza oyunda en fazla 2 kez oynanır.</p>
      <p><b>Cezalar:</b> El almaz (her el −50), Kupa almaz (her kupa −30), Erkek almaz (her papaz ve vale −60), Kız almaz (her kız −100), Rıfkı (kupa papazı −320), Son iki (son iki el, her biri −180).</p>
      <p><b>Koz:</b> Seçen koz rengini belirler, alınan her el +50.</p>
      <p><b>Oynama:</b> İstenen rengi atmak zorunlu. Kozda renk yoksa koz atmak, mümkünse yükseltmek zorunlu. Cezalarda renk yoksa cezalı kartı (kupa, kız, erkek, kupa papazı) atmak zorunlu. Kupa almaz ve rıfkıda kupa, kozda koz, ilk kez atılana kadar açılamaz (elde sadece o yoksa).</p>
      <p>Bütün cezalı kartlar çıkınca el erken biter. 20 el sonunda en yüksek puan kazanır.</p>
    </div><button class="btn block" data-close>Kapat</button>`);
}

export function resetSel() { KU.sel = null; KU.pickType = null; }

// ================================================================== komik efektler
// Ceza yiyenin üstünde el boyunca kalan işaretler (puandan çıkarılır, herkes aynı şeyi görür)
// Kız / erkek / kupa almazda alınan ceza kartları: her oyuncunun önünde küçük, açık kartlar.
// Yanlardakilerde adın altında (7'den fazlaysa iki sıra), karşıdakinde resminin sağında, sende masanın altında.
// Yeni gelen kart, ortadan o oyuncuya doğru kayarak yerine oturur.
function penPiles(game, st, mine, playing) {
  const by = st.penBy || [[], [], [], []];
  const key = game.id + '|' + st.hand;
  if (KU.penKey !== key) { KU.penKey = key; KU.penSeen = by.map((a) => a.length); }
  const mini = (c, fresh) => {
    const s = K.suitOf(c), r = K.rankOf(c), red = s === 'H' || s === 'D';
    const rn = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || r;
    return `<span class="k-pc ${red ? 'red' : ''} ${fresh ? 'fresh' : ''}">${rn}<i>${K.SUIT_SYM[s]}</i></span>`;
  };
  const out = [];
  for (let i = 0; i < 4; i++) {
    const cards = by[i] || []; if (!cards.length) continue;
    const p0 = posOf(i, mine), pos = p0 === 'bot' ? 'me' : p0, seen = KU.penSeen[i] || 0;
    const html = cards.map((c, k) => mini(c, k >= seen)).join('');
    const rows = (pos === 'left' || pos === 'right') && cards.length > 7
      ? `<span class="k-prow">${cards.slice(0, 7).map((c, k) => mini(c, k >= seen)).join('')}</span><span class="k-prow">${cards.slice(7).map((c, k) => mini(c, k + 7 >= seen)).join('')}</span>`
      : `<span class="k-prow">${html}</span>`;
    out.push(`<div class="k-pen at-${pos}" aria-label="${esc(nameOf(game.players[i]).split(' ')[0])}: ${cards.length} ceza kartı">${pos === 'me' ? `<em>${playing && i === mine ? 'Senin aldıkların' : esc(nameOf(game.players[i]).split(' ')[0])}</em>` : ''}${rows}</div>`);
  }
  KU.penSeen = by.map((a) => a.length);
  return out.join('');
}
function penaltyMarks(type, hp) {
  if (!type || hp >= 0) return '';
  const pos = ['m1', 'm2', 'm3', 'm4'];
  if (type === 'kiz') { const n = Math.min(4, Math.round(-hp / 100)); return pos.slice(0, n).map((p) => `<i class="k-mark ${p}">💋</i>`).join(''); }
  if (type === 'erkek') return '<i class="k-mark face">🥸</i>';
  if (type === 'kupa') { const n = Math.min(3, Math.ceil(-hp / 90)); return pos.slice(0, n).map((p) => `<i class="k-mark ${p}">💔</i>`).join(''); }
  if (type === 'rifki') return '<i class="k-mark hat">🤴</i>';
  if (type === 'el') return '<i class="k-mark face">🫠</i>';
  if (type === 'soniki') return '<i class="k-mark face">😵</i>';
  return '';
}
const BRAG = ['Topla bakalım! 😎', 'Ustaya saygı 🫡', 'Kolay oldu 😌', 'Sıradaki? 🤷'];
const GRUMPY = ['😤', '🙄', '😒', '🤨'];
const LAUGH = ['😂', '🤭', '😆', '🤣'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function seatEl(uid) {
  return uid === me() ? document.querySelector('.k-me') : document.querySelector(`.k-seat[data-vu="${uid}"]`);
}
function avatarEl(uid) { const s = seatEl(uid); return s?.querySelector('.av') || s; }
function floatAt(el, html, cls, ms = 2600) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'k-fx ' + cls; d.innerHTML = html;
  d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top}px`;
  document.body.appendChild(d);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 300); }, ms);
}
function confetti(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const cols = ['#FF7A59', '#FFD27A', '#7BE08A', '#9CC3EA', '#FF7A9C'];
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('i');
    c.className = 'k-conf'; c.style.background = cols[i % cols.length];
    c.style.left = `${r.left + r.width / 2}px`; c.style.top = `${r.top + r.height / 2}px`;
    document.body.appendChild(c);
    const a = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 70;
    c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist - 30}px) rotate(${Math.random() * 540}deg)`, opacity: 0 }],
    { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => c.remove()).catch(() => c.remove());
  }
}
// Tur (13 kart) bitince bir kez: koz turunda en çok el alan şov yapar, cezada en çok yiyen rezil olur
const SHAME = {
  kiz: ['💋', 'kızları kaptı!'], erkek: ['🥸', 'erkekleri topladı!'], kupa: ['💔', 'kupaları yedi!'],
  rifki: ['🤴', 'rıfkıyı yedi!'], el: ['🫠', 'en çok eli aldı!'], soniki: ['😵', 'son ikiyi yedi!'],
};
function trickFx(game) {
  const st = game.state;
  const key = `${game.id}|${st.history?.length || 0}`;
  if (KU.fxGame !== game.id) { KU.fxGame = game.id; KU.fxKey = key; return; } // ekran ilk açılınca oynatma
  if (KU.fxKey === key) return;
  KU.fxKey = key;
  const h = st.history?.[st.history.length - 1]; if (!h?.pts) return;
  const first = (u) => esc(nameOf(u).split(' ')[0]);
  setTimeout(() => {
    if (h.type === 'koz') {
      const top = Math.max(...h.pts); if (top <= 0) return;
      const win = game.players.filter((u, i) => h.pts[i] === top);
      win.forEach((u) => { floatAt(avatarEl(u), '👑', 'crown', 3200); confetti(avatarEl(u)); });
      floatAt(seatEl(win[0]), `${win.map(first).join(', ')} · ${top / 50} el! ${esc(pick(BRAG))}`, 'brag', 3400);
      game.players.filter((u) => !win.includes(u)).forEach((u) => floatAt(avatarEl(u), pick(GRUMPY), 'react', 2800));
      if (win.includes(me())) navigator.vibrate?.(40);
      return;
    }
    const low = Math.min(...h.pts); if (low >= 0) return;
    const gag = SHAME[h.type] || ['🫠', 'ceza yedi!'];
    const lost = game.players.filter((u, i) => h.pts[i] === low);
    lost.forEach((u) => floatAt(avatarEl(u), gag[0], 'gag', 3200));
    floatAt(seatEl(lost[0]), `${lost.map(first).join(', ')} ${gag[1]} ${low}`, 'shame', 3400);
    game.players.filter((u) => !lost.includes(u)).forEach((u) => floatAt(avatarEl(u), pick(LAUGH), 'react', 2800));
    if (lost.includes(me())) navigator.vibrate?.([30, 40, 30]);
  }, 450);
}

// ================================================================== oyun seçim paneli (herkes görür)
function choosePanel(game, st, myTurn) {
  const ch = K.choicesFor(st, st.chooser);
  const p = st.picks[st.chooser];
  const who = esc(nameOf(game.players[st.chooser]).split(' ')[0]);
  const tile = (t) => {
    const ok = ch.includes(t), left = K.CEZA_TIMES - (st.used[t] || 0);
    return `<button class="kc-t ${ok ? '' : 'off'} ${left <= 0 ? 'gone' : ''}" data-ct="${t}" ${myTurn && ok ? '' : 'disabled'}>
      <b>${K.CONTRACTS[t].name}</b>${left > 0 && left < K.CEZA_TIMES ? `<small>${left} kaldı</small>` : ''}</button>`;
  };
  const kozOk = ch.includes('koz');
  const suits = ['D', 'C', 'H', 'S'];
  const note = myTurn
    ? `Kalan hakların: ${K.CEZA_PER_PLAYER - p.ceza} ceza, ${K.KOZ_PER_PLAYER - p.koz} koz${st.hand < K.KOZ_FROM_HAND ? ' · koz 5. elden itibaren' : ''}`
    : st.hand < K.KOZ_FROM_HAND ? 'İlk 4 elde koz seçilemez' : `${who}: ${K.CEZA_PER_PLAYER - p.ceza} ceza, ${K.KOZ_PER_PLAYER - p.koz} koz hakkı`;
  return `<div class="k-choose ${myTurn ? 'mine' : ''}">
    <div class="kc-h"><b>Oyun seçimi · ${st.hand}. el</b><span>${myTurn ? 'Sen seçiyorsun' : `${who} seçiyor…`}</span></div>
    <div class="kc-grid">${K.CEZA.map(tile).join('')}</div>
    <div class="kc-suits ${kozOk ? '' : 'off'}">${suits.map((s) => `<button class="kc-s ${s === 'H' || s === 'D' ? 'red' : ''}" data-koz="${s}" ${myTurn && kozOk ? '' : 'disabled'} aria-label="Koz ${K.SUIT_NAME[s]}">${K.SUIT_SYM[s]}</button>`).join('')}</div>
    <p class="kc-note">${note}</p>
  </div>`;
}
// Seçilen oyun herkeste bir anlığına parlasın
function chosenFx(game) {
  const st = game.state;
  const key = `${game.id}|${st.hand}|${st.phase}`;
  const prev = KU.ctKey; KU.ctKey = key;
  if (!prev || prev.split('|')[0] !== game.id) return;
  if (st.phase !== 'play' || !st.contract || st.tricksDone > 0 || st.trick.length > 1) return;
  if (prev !== `${game.id}|${st.hand}|choose`) return;
  const tb = document.querySelector('.k-table'); if (!tb) return;
  const d = document.createElement('div');
  d.className = 'kc-flash' + (st.contract.type === 'koz' && ['H', 'D'].includes(st.contract.trump) ? ' red' : '');
  d.innerHTML = `<b>${esc(ctName(st.contract))}</b><span>${esc(nameOf(game.players[st.chooser]).split(' ')[0])} seçti</span>`;
  tb.appendChild(d);
  setTimeout(() => d.remove(), 1800);
}

// ================================================================== Batak
function batakBanner(game, st) {
  const f = (i) => esc(nameOf(game.players[i]).split(' ')[0]);
  if (st.phase === 'play' && st.contract) {
    const t = st.contract.trump;
    const sub = st.mode === 'ihale' ? `${f(st.declarer)} ${st.highBid} ile aldı${st.esli ? ` · ${f(B.partnerOf(st.declarer))} ile` : ''}` : `Sözler: ${st.bids.join(' · ')}`;
    return `<div class="k-ct batak ${t === 'H' || t === 'D' ? 'red' : ''}"><span class="ic">${K.SUIT_SYM[t]}</span>
      <span class="grow"><b>${st.mode === 'koz' ? B.title(st) : `Koz ${K.SUIT_NAME[t]} · ${B.title(st)}`}</b><span>${sub}</span></span><span class="k-tr"><b>${st.tricksDone}</b>/13</span>${progBar(st.tricksDone / 13)}</div>`;
  }
  return `<div class="k-ct batak wait"><span class="ic">♠</span><span class="grow"><b>${B.title(st)}</b><span>${st.phase === 'trump' ? `${f(st.declarer)} kozu seçiyor` : st.mode === 'koz' ? 'Sözler söyleniyor' : 'İhale veriliyor'} · dağıtan ${f(st.dealer)}</span></span><span class="k-tr"><b>${st.hand}</b>/${st.hands}</span>${progBar((st.hand - 1) / st.hands)}</div>`;
}
function batakPanel(game, st, myTurn, mine) {
  const f = (i) => esc(nameOf(game.players[i]).split(' ')[0]);
  if (st.phase === 'trump') {
    return `<div class="k-choose ${myTurn ? 'mine' : ''}"><div class="kc-h"><b>Koz seçimi</b><span>${myTurn ? `${st.highBid} ile ihale senin` : `${f(st.declarer)} kozu seçiyor…`}</span></div>
      <div class="kc-suits">${['S', 'H', 'D', 'C'].map((s) => `<button class="kc-s ${s === 'H' || s === 'D' ? 'red' : ''}" data-trump="${s}" ${myTurn ? '' : 'disabled'} aria-label="Koz ${K.SUIT_NAME[s]}">${K.SUIT_SYM[s]}</button>`).join('')}</div>
      <p class="kc-note">${myTurn ? 'Kozu seç, ilk kartı sen açacaksın' : `İhale: ${st.highBid}`}</p></div>`;
  }
  const opts = myTurn ? B.bidOptions(st, mine) : [];
  const log = [0, 1, 2, 3].map((k) => (st.bidTurn + k) % 4).filter((i) => st.bids[i] != null)
    .map((i) => `<span class="bd-chip ${st.bids[i] === 'pas' ? 'pas' : ''}">${f(i)} ${st.bids[i] === 'pas' ? 'pas' : st.bids[i]}</span>`).join('');
  const head = st.mode === 'koz' ? 'Söz · kaç el alacaksın?' : `İhale${st.highBid ? ` · en yüksek ${st.highBid} (${f(st.declarer)})` : ''}`;
  return `<div class="k-choose ${myTurn ? 'mine' : ''}"><div class="kc-h"><b>${head}</b><span>${myTurn ? 'Sıra sende' : `${f(st.bidTurn)} düşünüyor…`}</span></div>
    ${log ? `<div class="bd-log">${log}</div>` : ''}
    ${myTurn ? `<div class="bd-grid">${opts.map((b) => `<button class="bd-b" data-bid="${b}">${b}</button>`).join('')}
      ${st.mode === 'ihale' && B.canPass(st, mine) ? '<button class="bd-b pas" data-bid="pas">Pas</button>' : ''}</div>
      <p class="kc-note">${st.mode === 'koz' ? 'Koz hep maça. Sözünü tutarsan aldığın kadar artı, tutamazsan sözün kadar eksi.' : `En az ${B.minBid(st)}. İhaleyi alan kozu seçer ve ilk kartı açar.`}</p>` : ''}
  </div>`;
}
export function batakScore(game) {
  const st = game.state;
  const f = (i) => esc(nameOf(game.players[i]).split(' ')[0]);
  const cols = st.esli ? [[0, `${f(0)}–${f(2)}`], [1, `${f(1)}–${f(3)}`]] : [0, 1, 2, 3].map((i) => [i, f(i)]);
  const rows = st.history.map((h) => {
    const what = st.mode === 'ihale' ? `${f(h.declarer)} ${h.bid} ${K.SUIT_SYM[h.trump]}` : 'Koz ♠';
    return `<tr><td>${h.hand}</td><td class="l">${what}${st.mode === 'koz' ? `<small>Söz ${h.bid.join('·')}</small>` : `<small>${h.pts[h.declarer] < 0 ? 'battı' : 'tuttu'}</small>`}</td>
      ${cols.map(([i]) => `<td class="${h.pts[i] < 0 ? 'neg' : h.pts[i] > 0 ? 'pos' : ''}">${h.pts[i] || '·'}<small>${st.esli ? h.tricks[i] + h.tricks[B.partnerOf(i)] : h.tricks[i]} el</small></td>`).join('')}</tr>`;
  }).join('');
  openSheet(`${sheetHead('Puan tablosu')}
    <p class="small" style="margin-top:-6px">${B.title(st)} · ${st.hands} el</p>
    <div class="k-score"><table><thead><tr><th>El</th><th class="l">Oyun</th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead>
      <tbody>${rows || `<tr><td colspan="6" class="l" style="padding:14px 6px;color:var(--sub)">Henüz biten el yok</td></tr>`}</tbody>
      <tfoot><tr><td></td><td class="l">Toplam</td>${cols.map(([i]) => `<td><b>${st.score[i]}</b></td>`).join('')}</tr></tfoot></table></div>
    <button class="btn block" id="b-rules">Kurallar</button>`, () => { document.getElementById('b-rules').onclick = batakRules; });
}
export function batakRules() {
  openSheet(`${sheetHead('Batak kuralları')}
    <div class="sub" style="line-height:1.55;display:flex;flex-direction:column;gap:8px">
      <p><b>İhaleli:</b> Dağıtanın solundan başlayarak ihale verilir (tekli en az 5, eşli en az 7) ya da pas denir. En yüksek ihaleyi veren kozu seçer ve ilk kartı açar. Herkes pas derse son kişi en az ihaleyi almak zorundadır.</p>
      <p><b>Koz maça:</b> Koz hep maçadır. Herkes sırayla kaç el alacağını söyler (1–13), dağıtanın solundaki ilk kartı açar.</p>
      <p><b>Eşli:</b> Karşılıklı oturanlar takımdır, eller ve sözler birlikte sayılır.</p>
      <p><b>Oynama:</b> İstenen rengi atmak ve mümkünse yükseltmek zorunlu. Renk yoksa koz atmak, masada koz varsa mümkünse üstüne çıkmak zorunlu. Koz, ilk kez atılana kadar açılamaz (elde sadece koz yoksa).</p>
      <p><b>Puan:</b> Sözünü (ihalesini) tutan aldığı el kadar artı yazar, tutamayan sözü kadar eksi yazar ("battı"). İhaleli oyunda diğerleri aldıkları el kadar artı yazar. Son elde en yüksek puan kazanır.</p>
    </div><button class="btn block" data-close>Kapat</button>`);
}
// El bitince: ihale battıysa ya da tuttuysa masada göster
function batakFx(game) {
  const st = game.state;
  const key = `${game.id}|${st.history?.length || 0}`;
  if (KU.bfxGame !== game.id) { KU.bfxGame = game.id; KU.bfxKey = key; return; }
  if (KU.bfxKey === key) return;
  KU.bfxKey = key;
  const h = st.history?.[st.history.length - 1]; if (!h) return;
  const f = (u) => esc(nameOf(u).split(' ')[0]);
  setTimeout(() => {
    const fell = [0, 1, 2, 3].filter((i) => h.pts[i] < 0 && (!st.esli || i < 2 || h.pts[i - 2] >= 0));
    if (fell.length) {
      fell.forEach((i) => floatAt(avatarEl(game.players[i]), '💥', 'gag', 3200));
      floatAt(seatEl(game.players[fell[0]]), `${fell.map((i) => f(game.players[i])).join(', ')} battı! ${h.pts[fell[0]]}`, 'shame', 3400);
      game.players.forEach((u, i) => { if (!fell.includes(i) && h.pts[i] >= 0) floatAt(avatarEl(u), pick(LAUGH), 'react', 2800); });
      if (fell.some((i) => game.players[i] === me() || (st.esli && game.players[B.partnerOf(i)] === me()))) navigator.vibrate?.([30, 40, 30]);
      return;
    }
    const top = Math.max(...h.pts);
    const win = game.players.filter((u, i) => h.pts[i] === top);
    win.forEach((u) => { floatAt(avatarEl(u), '👑', 'crown', 3200); confetti(avatarEl(u)); });
    floatAt(seatEl(win[0]), `${win.map(f).join(', ')} tuttu! +${top} ${esc(pick(BRAG))}`, 'brag', 3400);
  }, 450);
}

// ================================================================== oyun başlığı ve oyuncu çubuğu
const CT_IC = { el: '✋', kupa: '♥', erkek: '🤵', kiz: '👸', rifki: '🤴', soniki: '⏳' };
const progBar = (p) => `<i class="k-prog"><b style="width:${Math.round(Math.max(0, Math.min(1, p)) * 100)}%"></b></i>`;
function meBar(game, st, mine, isB) {
  const tb = st.tricksBy?.[mine] || 0;
  const chip = (txt, cls = '') => `<span class="km-c ${cls}">${txt}</span>`;
  let chips = '';
  if (isB) {
    if (st.phase === 'play') {
      chips += chip(`<b>${tb}</b> el`);
      const bid = st.mode === 'koz' ? st.bids[mine] : st.declarer === mine ? st.highBid : null;
      if (st.esli) {
        const team = tb + st.tricksBy[B.partnerOf(mine)];
        const tbid = st.mode === 'koz' ? st.bids[mine] + st.bids[B.partnerOf(mine)] : B.teamOf(st.declarer) === B.teamOf(mine) ? st.highBid : null;
        chips += chip(`eşinle <b>${team}</b>${tbid ? `/${tbid}` : ''}`, tbid && team >= tbid ? 'ok' : '');
      } else if (bid) chips += chip(`${st.mode === 'koz' ? 'söz' : 'ihale'} <b>${bid}</b>`, tb >= bid ? 'ok' : '');
    } else chips += chip(`${st.hand}. el / ${st.hands}`);
  } else if (st.phase === 'play') {
    const hp = st.handPts?.[mine] || 0;
    chips += chip(`<b>${tb}</b> el`) + chip(`<b>${hp > 0 ? '+' : ''}${hp}</b> puan`, hp > 0 ? 'ok' : hp < 0 ? 'bad' : '');
  } else chips += chip(`${st.hand}. el / 20`);
  const total = st.score[mine];
  return `<div class="k-me ${isB ? 'batak' : ''}">${avatar(nameOf(me()), me())}
    <div class="km-main"><small>SEN · TOPLAM</small><b class="${total < 0 ? 'neg' : ''}">${total}</b></div>
    <div class="km-chips">${chips}</div>
    <button class="km-btn" id="k-table" aria-label="Puan tablosu">${svg('table')}<span>Puanlar</span></button></div>`;
}
