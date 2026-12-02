// Batak kuralları: uygulama ve sunucu aynısını kullanır. Kart ve oynama kuralları King'in koz oyunuyla aynıdır.
// Türler: ihaleli (en yüksek ihaleyi veren kozu seçer) ya da koz maça (koz hep maça, herkes kaç el alacağını söyler).
// Tekli ya da eşli (karşılıklı oturanlar takım: 0-2 ve 1-3).
import * as K from './king.js';

export const MODES = { ihale: 'İhaleli', koz: 'Koz maça' };
export const HAND_OPTS = [8, 12];
export const minBid = (st) => (st.esli ? 7 : 5);
export const teamOf = (seat) => seat % 2;          // eşlide takım: 0 (0-2) ya da 1 (1-3)
export const partnerOf = (seat) => (seat + 2) % 4;
export const title = (st) => `${MODES[st.mode]} · ${st.esli ? 'Eşli' : 'Tekli'}`;

export function newState({ mode, esli, hands, dealer }) {
  const st = {
    kind: 'batak', mode: mode === 'koz' ? 'koz' : 'ihale', esli: !!esli, hands: HAND_OPTS.includes(+hands) ? +hands : 12,
    hand: 1, dealer, score: [0, 0, 0, 0], history: [],
  };
  startHand(st);
  return st;
}

// Yeni el: ihale (ya da söz) sırası dağıtanın solundan başlar
export function startHand(st) {
  const first = (st.dealer + 1) % 4;
  Object.assign(st, {
    phase: 'bid', bids: [null, null, null, null], passed: [false, false, false, false],
    bidTurn: first, highBid: 0, declarer: null, contract: null,
    turn: first, leader: first, trick: [], tricksDone: 0, tricksBy: [0, 0, 0, 0], broken: false,
    counts: [13, 13, 13, 13], lastTrick: null,
  });
}

// İhale / söz seçenekleri
export function bidOptions(st, seat) {
  if (st.phase !== 'bid' || st.bidTurn !== seat) return [];
  if (st.mode === 'koz') return Array.from({ length: 13 }, (_, i) => i + 1);
  const lo = Math.max(minBid(st), st.highBid + 1);
  const out = [];
  for (let b = lo; b <= 13; b++) out.push(b);
  return out;
}
// İhalede pas geçilebilir mi (herkes pas derse son kişi en az ihaleyi almak zorunda)
export function canPass(st, seat) {
  if (st.mode === 'koz') return false;
  const others = st.passed.filter((p, i) => p && i !== seat).length;
  return !(others === 3 && st.highBid === 0);
}

const nextActive = (st, s) => { for (let k = 1; k <= 4; k++) { const n = (s + k) % 4; if (!st.passed[n]) return n; } return s; };

export function applyBid(st, seat, bid) {
  if (st.phase !== 'bid' || st.bidTurn !== seat) throw new Error('Söz sırası sende değil');
  if (st.mode === 'koz') {
    const b = Number(bid);
    if (!Number.isInteger(b) || b < 1 || b > 13) throw new Error('1 ile 13 arası söyle');
    st.bids[seat] = b;
    if (st.bids.every((x) => x != null)) {
      st.phase = 'play'; st.contract = { type: 'koz', trump: 'S' };
      st.turn = st.leader = (st.dealer + 1) % 4;
    } else st.bidTurn = (seat + 1) % 4;
    return;
  }
  if (bid === 'pas' || bid == null) {
    if (!canPass(st, seat)) throw new Error('Herkes pas dedi, en az ihaleyi almak zorundasın');
    st.passed[seat] = true; st.bids[seat] = 'pas';
  } else {
    const b = Number(bid);
    if (!bidOptions(st, seat).includes(b)) throw new Error('Bu ihaleyi veremezsin');
    st.bids[seat] = b; st.highBid = b; st.declarer = seat;
  }
  const left = [0, 1, 2, 3].filter((i) => !st.passed[i]);
  if (st.highBid > 0 && left.length === 1) {
    st.phase = 'trump'; st.turn = st.declarer;
    return;
  }
  if (st.highBid === 13) { st.phase = 'trump'; st.turn = st.declarer; return; }
  st.bidTurn = nextActive(st, seat);
}

export function applyTrump(st, seat, suit) {
  if (st.phase !== 'trump' || st.declarer !== seat) throw new Error('Kozu ihaleyi alan seçer');
  if (!K.SUITS.includes(suit)) throw new Error('Koz rengini seç');
  st.contract = { type: 'koz', trump: suit };
  st.phase = 'play'; st.turn = st.leader = seat;
}

export const legalCards = (st, hand) => (st.phase === 'play' ? K.legalCards(st, hand) : []);

// El puanı: sözünü tutan aldığı el kadar artı, tutamayan sözü kadar eksi ("battı")
export function handPoints(st) {
  const t = st.tricksBy, pts = [0, 0, 0, 0];
  if (st.mode === 'ihale') {
    const d = st.declarer, bid = st.highBid;
    if (st.esli) {
      const team = teamOf(d);
      const got = t[d] + t[partnerOf(d)];
      for (let i = 0; i < 4; i++) {
        if (teamOf(i) === team) pts[i] = got >= bid ? got : -bid;
        else pts[i] = t[i] + t[partnerOf(i)];
      }
    } else {
      for (let i = 0; i < 4; i++) pts[i] = i === d ? (t[i] >= bid ? t[i] : -bid) : t[i];
    }
  } else if (st.esli) {
    for (let i = 0; i < 4; i++) {
      const bid = st.bids[i] + st.bids[partnerOf(i)], got = t[i] + t[partnerOf(i)];
      pts[i] = got >= bid ? got : -bid;
    }
  } else {
    for (let i = 0; i < 4; i++) pts[i] = t[i] >= st.bids[i] ? t[i] : -st.bids[i];
  }
  return pts;
}

// Kart oynandıktan sonra: { trickDone, winner, handDone, gameDone }
export function applyPlay(st, seat, card) {
  st.trick.push({ seat, card });
  st.counts[seat] -= 1;
  const trump = st.contract.trump;
  if (K.suitOf(card) === trump) st.broken = true;
  if (st.trick.length < 4) { st.turn = (seat + 1) % 4; return { trickDone: false }; }
  const winner = K.trickWinner(st.trick, trump);
  st.tricksDone += 1; st.tricksBy[winner] += 1;
  st.lastTrick = { cards: st.trick, winner };
  st.trick = []; st.leader = winner; st.turn = winner;
  if (st.tricksDone < 13) return { trickDone: true, winner };
  const pts = handPoints(st);
  for (let i = 0; i < 4; i++) st.score[i] += pts[i];
  st.history.push({ hand: st.hand, dealer: st.dealer, declarer: st.declarer, bid: st.mode === 'ihale' ? st.highBid : [...st.bids],
    trump, tricks: [...st.tricksBy], pts });
  if (st.hand >= st.hands) { st.phase = 'done'; return { trickDone: true, winner, handDone: true, gameDone: true }; }
  st.hand += 1; st.dealer = (st.dealer + 1) % 4;
  startHand(st);
  return { trickDone: true, winner, handDone: true };
}

// Kazanan koltuk (eşlide takımın ilk oyuncusu); eşitlikte ilk sıradaki
export function winnerSeat(st) {
  const best = Math.max(...st.score);
  return st.score.indexOf(best);
}

// Botlar: elin gücünü tahmin et
export function estimateTricks(hand, trump) {
  const S = K.SUITS;
  const cnt = (s) => hand.filter((x) => K.suitOf(x) === s).length;
  let n = 0;
  for (const s of S) {
    const c = cnt(s), has = (r) => hand.includes(s + r);
    if (has(14)) n += 1;
    if (has(13) && c >= 2) n += has(14) ? 0.9 : 0.6;
    if (has(12) && c >= 3) n += 0.35;
    if (s === trump) n += Math.max(0, c - 3) * 0.85 + (has(11) && c >= 4 ? 0.3 : 0);
    else if (trump && cnt(trump) >= 2 && c <= 1) n += (1 - c) * 0.6; // kısa renk: kozla keser
  }
  return n;
}
export function botBid(st, seat, hand) {
  if (st.mode === 'koz') return Math.max(1, Math.min(13, Math.round(estimateTricks(hand, 'S'))));
  let bestS = 'S', bestN = -1;
  for (const s of K.SUITS) { const n = estimateTricks(hand, s); if (n > bestN) { bestN = n; bestS = s; } }
  const want = Math.floor(bestN + (st.esli ? 2.4 : 0.2)); // eşlide ortağın katkısı
  const opts = bidOptions(st, seat);
  if (opts.length && want >= opts[0]) return opts[0];
  return canPass(st, seat) ? 'pas' : opts[0];
}
export function botTrump(hand) {
  let bestS = 'S', bestN = -1;
  for (const s of K.SUITS) { const n = estimateTricks(hand, s); if (n > bestN) { bestN = n; bestS = s; } }
  return bestS;
}
