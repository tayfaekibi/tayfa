// Okey ve 101 kuralları: uygulama ve sunucu aynısını kullanır.
// Taş: renk harfi + sayı. R kırmızı, B siyah, U mavi, Y sarı; 1..13, her biri iki tane. "F": sahte okey (2 tane).
// Okey taşı: göstergenin rengi, bir üst sayısı (13'ün üstü 1). Okey her taşın yerine geçer (joker).
// Sahte okey, okey taşının kendisi gibi oynanır (normal taş).

export const COLORS = ['R', 'B', 'U', 'Y'];
export const COLOR_NAME = { R: 'Kırmızı', B: 'Siyah', U: 'Mavi', Y: 'Sarı' };
export const colorOf = (t) => t[0];
export const numOf = (t) => +t.slice(1);
export const okeyOf = (g) => colorOf(g) + ((numOf(g) % 13) + 1);

export function fullSet() {
  const s = [];
  for (const c of COLORS) for (let n = 1; n <= 13; n++) s.push(c + n, c + n);
  s.push('F', 'F');
  return s;
}
export function shuffle(a, rnd) {
  const d = [...a];
  for (let i = d.length - 1; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

// ------------------------------------------------------------------ per (seri / grup / çift)
// Grupta taşın gerçek kimliği: okey → joker (null), sahte okey → okey taşı
const real = (t, okey) => (t === okey ? null : t === 'F' ? okey : t);

// Verilen sırayla seri mi? (aynı renk, ardışık; 12-13-1 olur, 13-1-2 olmaz). Döner: { ok, value, start, color }
export function runInfo(tiles, okey) {
  if (tiles.length < 3 || tiles.length > 13) return { ok: false };
  const rs = tiles.map((t) => real(t, okey));
  const known = rs.map((r, i) => [r, i]).filter(([r]) => r);
  if (!known.length) return { ok: false };
  const color = colorOf(known[0][0]);
  if (known.some(([r]) => colorOf(r) !== color)) return { ok: false };
  // Başlangıç sayısını bul: ilk bilinen taşın konumundan
  const [r0, i0] = known[0];
  const tryStart = (s) => {
    if (s < 1 || s + tiles.length - 1 > 14) return null;
    for (const [r, i] of known) {
      const want = s + i; const n = numOf(r);
      if (!(n === want || (want === 14 && n === 1))) return null;
    }
    let v = 0;
    for (let k = 0; k < tiles.length; k++) { const n = s + k; v += n === 14 ? 11 : n; }
    return { ok: true, value: v, start: s, color };
  };
  return tryStart(numOf(r0) - i0) || (numOf(r0) === 1 ? tryStart(14 - i0) : null) || { ok: false };
}
// Grup: aynı sayı, farklı renkler, 3–4 taş
export function groupInfo(tiles, okey) {
  if (tiles.length < 3 || tiles.length > 4) return { ok: false };
  const rs = tiles.map((t) => real(t, okey)).filter(Boolean);
  if (!rs.length) return { ok: false };
  const n = numOf(rs[0]);
  if (rs.some((r) => numOf(r) !== n)) return { ok: false };
  if (new Set(rs.map(colorOf)).size !== rs.length) return { ok: false };
  return { ok: true, value: n * tiles.length, num: n };
}
export function pairInfo(tiles, okey) {
  if (tiles.length !== 2) return { ok: false };
  const [a, b] = tiles.map((t) => real(t, okey));
  if (!a || !b || a === b) {
    const v = a ? numOf(a) : b ? numOf(b) : 0;
    return { ok: true, value: v * 2 };
  }
  return { ok: false };
}
export function meldInfo(tiles, okey) {
  const r = runInfo(tiles, okey); if (r.ok) return { ...r, kind: 'run' };
  const g = groupInfo(tiles, okey); if (g.ok) return { ...g, kind: 'group' };
  return { ok: false };
}

// Eldeki taşlar başka bir çoklu kümenin içinde mi (aynı taştan ikişer tane olabilir)
export function takeFrom(hand, tiles) {
  const h = [...hand];
  for (const t of tiles) { const i = h.indexOf(t); if (i < 0) return null; h.splice(i, 1); }
  return h;
}

// ------------------------------------------------------------------ dizici (botlar ve "Seri diz" düğmesi)
// Elden en iyi perleri bulur. score: 'count' (kaç taş perde) ya da 'value' (101 için toplam değer)
export function bestMelds(hand, okey, score = 'count', limitMs = 120) {
  const jok = hand.filter((t) => t === okey).length;
  const cnt = new Map();
  for (const t of hand) { if (t === okey) continue; const r = real(t, okey); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const t0 = Date.now();
  let best = { s: -1, melds: [] };
  const keys = () => [...cnt.entries()].filter(([, c]) => c > 0).map(([k]) => k)
    .sort((a, b) => colorOf(a).localeCompare(colorOf(b)) || numOf(a) - numOf(b));
  const val = (m) => (score === 'value' ? m.value : m.tiles.length);
  const dfs = (j, melds, s, skipped) => {
    if (Date.now() - t0 > limitMs) return;
    const ks = keys().filter((k) => !skipped.has(k));
    // üst sınır: kalan taşların hepsi perlenirse
    const rest = ks.reduce((n, k) => n + cnt.get(k), 0) + j;
    const bound = s + (score === 'value' ? rest * 13 : rest);
    if (bound <= best.s) return;
    if (s > best.s) best = { s, melds: melds.map((m) => ({ ...m, tiles: [...m.tiles] })) };
    if (!ks.length) return;
    const k = ks[0], c = colorOf(k), n = numOf(k);
    // seriler: k'yı içeren, k'dan başlayan (küçük taşlar zaten işlendi ya da atlandı)
    for (let len = 3; len <= 13; len++) {
      const end = n + len - 1; if (end > 14) break;
      const need = []; let jj = j; let ok = true;
      for (let x = n; x <= end; x++) {
        const id = c + (x === 14 ? 1 : x);
        const used = need.filter((y) => y === id).length;
        if ((cnt.get(id) || 0) - used > 0 && !(x !== n && skipped.has(id))) need.push(id);
        else if (jj > 0) { need.push(null); jj--; } else { ok = false; break; }
      }
      if (!ok) break;
      need.forEach((id) => id && cnt.set(id, cnt.get(id) - 1));
      const tiles = need.map((id) => id || '*');
      let v = 0; for (let x = n; x <= end; x++) v += x === 14 ? 11 : x;
      const m = { kind: 'run', tiles, value: v };
      melds.push(m); dfs(jj, melds, s + val(m), skipped); melds.pop();
      need.forEach((id) => id && cnt.set(id, cnt.get(id) + 1));
    }
    // gruplar: aynı sayı, farklı renk
    const others = COLORS.filter((x) => x !== c && (cnt.get(x + n) || 0) > 0 && !skipped.has(x + n));
    const subsets = [[]];
    for (const o of others) for (const sub of subsets.slice()) subsets.push([...sub, o]);
    for (const sub of subsets) {
      for (let add = 0; add <= Math.min(j, 2); add++) {
        const size = 1 + sub.length + add;
        if (size < 3 || size > 4) continue;
        const ids = [k, ...sub.map((o) => o + n)];
        ids.forEach((id) => cnt.set(id, cnt.get(id) - 1));
        const m = { kind: 'group', tiles: [...ids, ...Array(add).fill('*')], value: n * size };
        melds.push(m); dfs(j - add, melds, s + val(m), skipped); melds.pop();
        ids.forEach((id) => cnt.set(id, cnt.get(id) + 1));
      }
    }
    // bu taşı kullanma
    const sk = new Set(skipped); sk.add(k);
    dfs(j, melds, s, sk);
  };
  dfs(jok, [], 0, new Set());
  return fixFakes(hand, best.melds, okey);
}
// Perlerdeki taşları eldeki gerçek taşlara eşle: '*' = okey (joker), okey kimliği = sahte okey
function fixFakes(hand, melds, okey) {
  const left = [...hand];
  const out = [];
  for (const m of melds) {
    const tiles = [];
    for (const t of m.tiles) {
      const i = left.indexOf(t === '*' ? okey : t === okey ? 'F' : t);
      if (i < 0) return { melds: out, rest: left };
      tiles.push(left[i]); left.splice(i, 1);
    }
    out.push({ ...m, tiles });
  }
  return { melds: out, rest: left };
}
// Çiftler: aynı taştan iki tane ya da okey + herhangi biri
export function bestPairs(hand, okey) {
  const left = [...hand];
  const pairs = [];
  const real0 = (t) => real(t, okey);
  for (let i = 0; i < left.length; i++) {
    const a = left[i]; if (a === okey) continue;
    const j = left.findIndex((b, y) => y > i && b !== okey && real0(b) === real0(a));
    if (j > 0) { pairs.push([a, left[j]]); left.splice(j, 1); left.splice(i, 1); i--; }
  }
  let jk = left.filter((t) => t === okey).length;
  const rest = left.filter((t) => t !== okey);
  rest.sort((a, b) => numOf(real0(b)) - numOf(real0(a)));
  while (jk > 0 && rest.length) { pairs.push([rest.shift(), okey]); jk--; }
  const remain = [...rest, ...Array(jk).fill(okey)];
  return { pairs, rest: remain };
}

// ------------------------------------------------------------------ okey: eli bitirme kontrolü
// groups: oyuncunun ıstakadaki dizilişi (boşluklarla ayrılmış taş grupları). 14 taşın hepsi geçerli per ya da 7 çift olmalı
export function checkFinish(tiles14, groups, okey) {
  const flat = groups.flat();
  if (flat.length !== 14 || !takeFrom(tiles14, flat) || takeFrom(tiles14, flat).length !== 0) return { ok: false, why: 'Taşlar elindekilerle uyuşmuyor' };
  if (groups.every((g) => g.length === 2)) {
    if (groups.length === 7 && groups.every((g) => pairInfo(g, okey).ok)) return { ok: true, pairs: true };
    return { ok: false, why: 'Çiftler geçerli değil' };
  }
  for (const g of groups) if (!meldInfo(g, okey).ok) return { ok: false, why: `${g.length} taşlık grup per değil` };
  return { ok: true, pairs: false };
}
// Sunucunun kendi araması: dizilişe bakmadan bitebilir mi
export function canFinish(tiles14, okey) {
  const b = bestMelds(tiles14, okey, 'count', 120);
  if (!b.rest.length) return { ok: true, pairs: false, groups: b.melds.map((m) => m.tiles) };
  const p = bestPairs(tiles14, okey);
  if (p.pairs.length === 7) return { ok: true, pairs: true, groups: p.pairs };
  return { ok: false };
}

// ------------------------------------------------------------------ puanlar
export const OKEY_START = [10, 20];
export const HANDS_101 = [5, 7];
export const tileValue = (t, okey) => (t === okey ? 101 : numOf(t === 'F' ? okey : t));

// 101'de el sonu cezaları: bitiren −101 (okeyle bitirirse −202); açmayan +202 (okeyle bitişte 404); açan elindeki taşlar (çiftle açtıysa iki katı)
export function score101(st, hands, finisher, okeyFinish) {
  const pts = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    if (i === finisher) { pts[i] = okeyFinish ? -202 : -101; continue; }
    if (!st.opened[i]) { pts[i] = finisher == null ? 101 : (okeyFinish ? 404 : 202); continue; }
    const sum = hands[i].reduce((n, t) => n + tileValue(t, st.okey), 0);
    pts[i] = (st.opened[i] === 'pair' ? 2 : 1) * sum * (okeyFinish ? 2 : 1);
  }
  return pts;
}

// ------------------------------------------------------------------ botlar
// Elin değeri: perlerdeki taşlar + ikili yakınlıklar
export function handPotential(hand, okey) {
  const b = bestMelds(hand, okey, 'count', 12);
  let v = (hand.length - b.rest.length) * 3;
  const rest = b.rest.filter((t) => t !== okey).map((t) => real(t, okey));
  for (let i = 0; i < rest.length; i++) for (let k = i + 1; k < rest.length; k++) {
    const a = rest[i], c = rest[k];
    if (colorOf(a) === colorOf(c) && Math.abs(numOf(a) - numOf(c)) <= 2) v += 1.2;
    else if (numOf(a) === numOf(c) && colorOf(a) !== colorOf(c)) v += 1.1;
  }
  v += hand.filter((t) => t === okey).length * 4;
  return v;
}
// Hangi taşı atmalı: atınca elin değeri en az düşen (okeyi atmaz)
export function botDiscard(hand, okey, avoid = []) {
  let best = null, bestV = -Infinity;
  const seen = new Set();
  for (const t of hand) {
    if (seen.has(t)) continue; seen.add(t);
    if (t === okey && hand.some((x) => x !== okey)) continue;
    const v = handPotential(takeFrom(hand, [t]), okey) - (avoid.includes(t) ? 5 : 0) + (t !== okey ? numOf(real(t, okey)) * 0.02 : 0);
    if (v > bestV) { bestV = v; best = t; }
  }
  return best || hand[hand.length - 1];
}
export function botTakeSide(hand, side, okey) {
  if (!side) return false;
  if (side === okey) return true;
  const withIt = handPotential([...hand, side], okey);
  const base = handPotential(hand, okey);
  return withIt - base >= 3;
}

// ------------------------------------------------------------------ oyun akışı (sunucu ve test)
// st.variant: 'okey' | '101'. hands: 4 el (dizi), deck: kalan deste
export const handSize = (st) => (st.variant === '101' ? 21 : 14);
export function dealHand(st, rnd) {
  const d = shuffle(fullSet(), rnd);
  const gi = d.findIndex((t) => t !== 'F');
  const gosterge = d.splice(gi, 1)[0];
  const starter = (st.dealer + 1) % 4;
  const n = handSize(st);
  const hands = [0, 1, 2, 3].map((i) => d.splice(0, n + (i === starter ? 1 : 0)));
  Object.assign(st, {
    phase: 'discard', turn: starter, gosterge, okey: okeyOf(gosterge),
    discards: [[], [], [], []], counts: hands.map((h) => h.length), deckCount: d.length,
    opened: [null, null, null, null], melds: [], side: null, last: null, drew: null,
  });
  return { hands, deck: d };
}
const cnt = (h, t) => h.filter((x) => x === t).length;

export function applyDraw(st, seat, hands, deck, from) {
  if (st.phase !== 'draw' || st.turn !== seat) throw new Error('Taş çekme sırası sende değil');
  let t;
  if (from === 'side') {
    const prev = (seat + 3) % 4;
    t = st.discards[prev].pop();
    if (!t) throw new Error('Yanda taş yok');
    if (st.variant === '101') st.side = { tile: t, have: cnt(hands[seat], t) + 1 };
  } else {
    if (!deck.length) throw new Error('Deste bitti');
    t = deck.pop();
  }
  hands[seat].push(t);
  st.counts[seat] = hands[seat].length; st.deckCount = deck.length;
  st.phase = 'discard';
  st.drew = { by: seat, from: from === 'side' ? 'side' : 'deck' };
  return t;
}

// 101: el açma ya da yeni per koyma
export function applyOpen(st, seat, hands, melds) {
  if (st.variant !== '101') throw new Error('Bu oyunda el açılmaz');
  if (st.phase !== 'discard' || st.turn !== seat) throw new Error('Sıra sende değil');
  if (!Array.isArray(melds) || !melds.length) throw new Error('Per seç');
  const flat = melds.flat();
  const rest = takeFrom(hands[seat], flat);
  if (!rest) throw new Error('Bu taşlar elinde yok');
  if (rest.length < 1) throw new Error('Atacak bir taşın kalmalı');
  const allPairs = melds.every((m) => m.length === 2);
  const kind = st.opened[seat] || (allPairs ? 'pair' : 'set');
  let total = 0;
  for (const m of melds) {
    if (kind === 'pair') {
      const p = pairInfo(m, st.okey); if (!p.ok) throw new Error('Çift geçerli değil'); total += 1;
    } else {
      const r = meldInfo(m, st.okey); if (!r.ok) throw new Error(`${m.length} taşlık per geçerli değil`); total += r.value;
    }
  }
  if (!st.opened[seat]) {
    if (kind === 'pair' && total < 5) throw new Error('Çiftle açmak için en az 5 çift gerekir');
    if (kind === 'set' && total < 101) throw new Error(`Açmak için 101 gerekir, şu an ${total}`);
    st.opened[seat] = kind;
  }
  for (const m of melds) st.melds.push({ by: seat, tiles: m, kind: kind === 'pair' ? 'pair' : meldInfo(m, st.okey).kind });
  hands[seat] = rest; st.counts[seat] = rest.length;
  return total;
}
// 101: masadaki bir pere taş işleme (sadece açmış oyuncu, çiftlere işlenmez)
export function applyAdd(st, seat, hands, idx, tiles, where) {
  if (st.variant !== '101') throw new Error('Bu oyunda işleme yok');
  if (st.phase !== 'discard' || st.turn !== seat) throw new Error('Sıra sende değil');
  if (!st.opened[seat]) throw new Error('İşlemek için önce elini açmalısın');
  if (st.opened[seat] === 'pair') throw new Error('Çiftle açan işleyemez');
  const m = st.melds[idx]; if (!m || m.kind === 'pair') throw new Error('Bu pere işlenmez');
  const rest = takeFrom(hands[seat], tiles);
  if (!rest || rest.length < 1) throw new Error('Atacak bir taşın kalmalı');
  const tryOrder = where === 'start' ? [[...tiles, ...m.tiles], [...m.tiles, ...tiles]] : [[...m.tiles, ...tiles], [...tiles, ...m.tiles]];
  const ok = tryOrder.find((o) => meldInfo(o, st.okey).ok);
  if (!ok) throw new Error('Bu taş bu pere uymuyor');
  m.tiles = ok;
  hands[seat] = rest; st.counts[seat] = rest.length;
}

// Taş at. Döner: { handDone, finisher, okeyFinish, pairs }
export function applyDiscard(st, seat, hands, deck, tile, groups) {
  if (st.phase !== 'discard' || st.turn !== seat) throw new Error('Taş atma sırası sende değil');
  const h = hands[seat];
  if (!h.includes(tile)) throw new Error('Bu taş elinde yok');
  st.penalty = st.penalty || [0, 0, 0, 0];
  let note = null;
  if (st.variant === '101' && st.side && cnt(h, st.side.tile) >= st.side.have) {
    st.penalty[seat] += 101; note = 'side';
  }
  st.side = null;
  if (groups && st.variant === 'okey') {
    const rest = takeFrom(h, [tile]);
    let chk = checkFinish(rest, groups, st.okey);
    if (!chk.ok) { const c = canFinish(rest, st.okey); if (c.ok) chk = c; }
    if (!chk.ok) throw new Error(chk.why || 'El bitmiyor');
    hands[seat] = rest; st.counts[seat] = rest.length;
    st.discards[seat].push(tile);
    return { handDone: true, finisher: seat, okeyFinish: tile === st.okey, pairs: !!chk.pairs, groups: chk.groups || groups };
  }
  hands[seat] = takeFrom(h, [tile]); st.counts[seat] = hands[seat].length;
  st.discards[seat].push(tile);
  st.last = { by: seat, tile, note };
  if (st.variant === '101' && hands[seat].length === 0) {
    if (!st.opened[seat]) throw new Error('Açmadan bitemezsin');
    return { handDone: true, finisher: seat, okeyFinish: tile === st.okey, pairs: st.opened[seat] === 'pair' };
  }
  if (!deck.length) return { handDone: true, finisher: null };
  st.turn = (seat + 1) % 4; st.phase = 'draw'; st.drew = null;
  return { handDone: false };
}

// El sonu puanı ve oyunun bitişi. Döner: { gameDone }
export function endHand(st, hands, res) {
  let pts;
  if (st.variant === 'okey') {
    pts = [0, 0, 0, 0];
    if (res.finisher != null) {
      const loss = 2 * (res.okeyFinish ? 2 : 1) * (res.pairs ? 2 : 1);
      for (let i = 0; i < 4; i++) if (i !== res.finisher) pts[i] = -loss;
    }
  } else {
    pts = score101(st, hands, res.finisher, res.okeyFinish);
    for (let i = 0; i < 4; i++) pts[i] += (st.penalty?.[i] || 0);
  }
  for (let i = 0; i < 4; i++) st.score[i] += pts[i];
  st.history.push({ hand: st.hand, finisher: res.finisher, okeyFinish: !!res.okeyFinish, pairs: !!res.pairs, pts, gosterge: st.gosterge });
  st.lastHand = { finisher: res.finisher, okeyFinish: !!res.okeyFinish, pairs: !!res.pairs, pts, hand: st.hand,
    shown: res.groups || null, at: new Date().toISOString() };
  st.penalty = [0, 0, 0, 0];
  const done = st.variant === 'okey' ? st.score.some((x) => x <= 0) : st.hand >= st.hands;
  if (done) { st.phase = 'done'; return { gameDone: true }; }
  st.hand += 1; st.dealer = (st.dealer + 1) % 4;
  return { gameDone: false };
}
// Kazanan: okeyde en yüksek puan, 101'de en düşük
export function winnerSeat(st) {
  const v = st.variant === 'okey' ? Math.max(...st.score) : Math.min(...st.score);
  return st.score.indexOf(v);
}

// Bot tek adım: { action, ...args }
export function botStep(st, seat, hand) {
  const okey = st.okey;
  if (st.phase === 'draw') {
    const side = st.discards[(seat + 3) % 4].slice(-1)[0];
    if (st.variant === 'okey') return { action: 'draw', from: botTakeSide(hand, side, okey) ? 'side' : 'deck' };
    // 101: yandakini ancak açabileceksem al
    if (side && (st.opened[seat] || bestMelds([...hand, side], okey, 'value', 80).melds.reduce((n, m) => n + m.value, 0) >= 101)
        && botTakeSide(hand, side, okey)) return { action: 'draw', from: 'side' };
    return { action: 'draw', from: 'deck' };
  }
  // atma aşaması
  if (st.variant === 'okey') {
    const pre = bestMelds(hand, okey, 'count', 80);
    const pairsN = bestPairs(hand, okey).pairs.length;
    if (pre.rest.length <= 1 || pairsN >= 7) for (const t of [...new Set(hand)].sort((a, b) => (a === okey) - (b === okey))) {
      const rest = takeFrom(hand, [t]);
      const c = canFinish(rest, okey);
      if (c.ok) return { action: 'discard', tile: t, groups: c.groups };
    }
    return { action: 'discard', tile: botDiscard(hand, okey) };
  }
  // 101: açabiliyorsam aç, açtıysam yeni per koy ve işle
  if (!st.opened[seat]) {
    const b = bestMelds(hand, okey, 'value', 150);
    const v = b.melds.reduce((n, m) => n + m.value, 0);
    if (v >= 101 && b.rest.length >= 1) return { action: 'open', melds: b.melds.map((m) => m.tiles) };
    const p = bestPairs(hand, okey);
    if (p.pairs.length >= 5 && p.rest.length >= 1) return { action: 'open', melds: p.pairs };
  } else if (st.opened[seat] === 'set') {
    const b = bestMelds(hand, okey, 'count', 80);
    if (b.melds.length && b.rest.length >= 1) return { action: 'open', melds: b.melds.map((m) => m.tiles) };
    for (let i = 0; i < st.melds.length; i++) {
      const m = st.melds[i]; if (m.kind === 'pair') continue;
      for (const t of new Set(hand)) {
        if (hand.length <= 1 || t === okey) continue;
        for (const where of ['end', 'start']) {
          const o = where === 'end' ? [...m.tiles, t] : [t, ...m.tiles];
          if (meldInfo(o, okey).ok) return { action: 'add', meld: i, tiles: [t], where };
        }
      }
    }
  }
  const avoid = st.side ? [st.side.tile] : [];
  // yandan aldığım taşı atmayayım (ceza zaten yazılır), işlenebilecek taşları da atma
  return { action: 'discard', tile: botDiscard(hand, okey, avoid) };
}
