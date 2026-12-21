// Tavla kuralları — hem uygulama (tarayıcı) hem sunucu (Edge Function) aynı dosyayı kullanır.
// Taş dizisi: board[0..23]. Beyaz (oyuncu 0) pozitif sayı, siyah (oyuncu 1) negatif sayı.
// Beyaz 23 → 0 yönünde ilerler (evi 0..5), siyah 0 → 23 yönünde ilerler (evi 18..23).

export const CHECKERS = 15;

export function newBoard() {
  const b = new Array(24).fill(0);
  b[23] = 2; b[12] = 5; b[7] = 3; b[5] = 5;        // beyaz
  b[0] = -2; b[11] = -5; b[16] = -3; b[18] = -5;   // siyah
  return { board: b, bar: [0, 0], off: [0, 0] };
}

const sign = (p) => (p === 0 ? 1 : -1);
const own = (pos, p, s) => s.board[pos] * sign(p) > 0;
const count = (pos, p, s) => Math.max(0, s.board[pos] * sign(p));
const oppCount = (pos, p, s) => Math.max(0, -s.board[pos] * sign(p));
const isHome = (pos, p) => (p === 0 ? pos >= 0 && pos <= 5 : pos >= 18 && pos <= 23);

export function cloneBoard(s) {
  return { board: s.board.slice(), bar: s.bar.slice(), off: s.off.slice() };
}

export function allHome(s, p) {
  if (s.bar[p] > 0) return false;
  for (let i = 0; i < 24; i++) if (own(i, p, s) && !isHome(i, p)) return false;
  return true;
}

// Tek zarla yapılabilecek hamleler: {from, to, die} — from: 'bar' ya da 0..23, to: 0..23 ya da 'off'
export function singleMoves(s, p, die) {
  const out = [];
  if (s.bar[p] > 0) {
    const to = p === 0 ? 24 - die : die - 1;
    if (oppCount(to, p, s) < 2) out.push({ from: 'bar', to, die });
    return out;
  }
  const home = allHome(s, p);
  for (let from = 0; from < 24; from++) {
    if (!own(from, p, s)) continue;
    const to = p === 0 ? from - die : from + die;
    if (to >= 0 && to <= 23) {
      if (oppCount(to, p, s) < 2) out.push({ from, to, die });
    } else if (home) {
      const exact = p === 0 ? to === -1 : to === 24;
      if (exact) out.push({ from, to: 'off', die });
      else {
        // Fazla gelen zarla toplama: daha geride taş yoksa
        let farther = false;
        if (p === 0) { for (let i = from + 1; i <= 5; i++) if (own(i, p, s)) { farther = true; break; } }
        else { for (let i = 18; i < from; i++) if (own(i, p, s)) { farther = true; break; } }
        if (!farther) out.push({ from, to: 'off', die });
      }
    }
  }
  return out;
}

export function applyMove(s, p, m) {
  const n = cloneBoard(s);
  const sg = sign(p);
  if (m.from === 'bar') n.bar[p]--; else n.board[m.from] -= sg;
  if (m.to === 'off') n.off[p]++;
  else {
    if (oppCount(m.to, p, n) === 1) { n.board[m.to] = 0; n.bar[1 - p]++; }
    n.board[m.to] += sg;
  }
  return n;
}

const moveKey = (m) => `${m.from}>${m.to}:${m.die}`;
const seqKey = (seq) => seq.map(moveKey).join(',');

// Zarların tamamı (ya da mümkün olan en fazlası) kullanılarak yapılabilecek bütün hamle dizileri.
// Evde vurkaç yok: kendi evinde (son 6 hane) rakibi vuran taş o tur yerinden kalkamaz. Evin dışında vurkaç serbest.
export function legalSequences(s, p, dice) {
  const all = [];
  let maxLen = 0;
  const seen = new Set();
  (function walk(state, remaining, seq, hitAt) {
    let moved = false;
    const tried = new Set();
    for (let i = 0; i < remaining.length; i++) {
      const d = remaining[i];
      if (tried.has(d)) continue;
      tried.add(d);
      const rest = remaining.slice(0, i).concat(remaining.slice(i + 1));
      for (const m of singleMoves(state, p, d)) {
        if (m.from !== 'bar' && hitAt.has(m.from)) continue;
        moved = true;
        const hit = m.to !== 'off' && isHome(m.to, p) && oppCount(m.to, p, state) === 1;
        const nextHit = hit ? new Set(hitAt).add(m.to) : hitAt;
        walk(applyMove(state, p, m), rest, seq.concat([m]), nextHit);
      }
    }
    if (!moved) {
      const k = seqKey(seq);
      if (!seen.has(k)) { seen.add(k); all.push(seq); if (seq.length > maxLen) maxLen = seq.length; }
    }
  })(s, dice.slice(), [], new Set());
  let res = all.filter((q) => q.length === maxLen);
  // Sadece bir zar oynanabiliyorsa ve zarlar farklıysa büyük zar oynanmalı
  if (maxLen === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const big = Math.max(dice[0], dice[1]);
    if (res.some((q) => q[0].die === big)) res = res.filter((q) => q[0].die === big);
  }
  return { sequences: res, maxLen };
}

// İstemci için: şu ana kadar yapılan adımlarla uyumlu sonraki adımlar
export function nextSteps(legal, done) {
  const prefix = seqKey(done);
  const out = new Map();
  for (const q of legal.sequences) {
    if (q.length <= done.length) continue;
    if (seqKey(q.slice(0, done.length)) !== prefix) continue;
    const m = q[done.length];
    out.set(moveKey(m), m);
  }
  return [...out.values()];
}

// Kalan zarların hepsiyle taş toplanabiliyorsa o adımlar, yoksa null
export function offPlan(legal, done) {
  const prefix = seqKey(done);
  const q = legal.sequences.find((x) => x.length > done.length && seqKey(x.slice(0, done.length)) === prefix && x.slice(done.length).every((m) => m.to === 'off'));
  return q ? q.slice(done.length) : null;
}

export function isLegalSequence(legal, seq) {
  const k = seqKey(seq);
  return legal.sequences.some((q) => seqKey(q) === k);
}

export function applySequence(s, p, seq) {
  return seq.reduce((st, m) => applyMove(st, p, m), s);
}

// El bitti mi? Kazanılan puan: 1, rakip hiç taş toplamamışsa mars = 2
export function handResult(s, p) {
  if (s.off[p] < CHECKERS) return null;
  return { winner: p, points: s.off[1 - p] === 0 ? 2 : 1 };
}

export function rollToDice(a, b) {
  return a === b ? [a, a, a, a] : [a, b];
}

export function pipCount(s, p) {
  let n = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) {
    const c = count(i, p, s);
    if (c) n += c * (p === 0 ? i + 1 : 24 - i);
  }
  return n;
}

// Kırık taşı var ve rakibin evindeki 6 hanenin hepsi kapalı mı? (hangi zar gelse giremez)
export function entryBlocked(s, p) {
  if (!s.bar?.[p]) return false;
  for (let d = 1; d <= 6; d++) if (singleMoves(s, p, d).length) return false;
  return true;
}

// ---- Kesin kazanan: taşlar artık karşılaşmıyorsa ve öndeki hep 2-1 (en kötü), rakibi hep 6-6 (en iyi) atsa bile sonuç aynıysa
// Uzaklık dizisi: d[k] = çıkışa k hane kalan taş sayısı (1..24)
function distances(s, p) {
  const d = new Array(25).fill(0);
  for (let i = 0; i < 24; i++) d[p === 0 ? i + 1 : 24 - i] += count(i, p, s);
  return d;
}
function noContact(s) {
  if (s.bar[0] || s.bar[1]) return false;
  let hi0 = -1, lo1 = 24;
  for (let i = 0; i < 24; i++) { if (s.board[i] > 0) hi0 = i; if (s.board[i] < 0 && lo1 === 24) lo1 = i; }
  return hi0 < lo1;
}
// Taşları eve sokmak için gereken 6'lık zar sayısı
const sixesHome = (d) => d.reduce((n, c, k) => n + (k > 6 ? c * Math.ceil((k - 6) / 6) : 0), 0);
// Hep 6-6 atarsa kaç turda biter (bundan hızlısı olamaz)
const fastest = (d) => Math.ceil((sixesHome(d) + d.reduce((a, b) => a + b, 0)) / 4);
// Hep 2-1 atarsa (iyi oynayarak) kaç turda biter; cap'i aşarsa Infinity
function slowest(d0, cap) {
  const memo = new Map(); let nodes = 0;
  const step1 = (d, die) => {
    const out = []; let far = 24; while (far > 0 && !d[far]) far--;
    for (let k = 1; k <= far; k++) {
      if (!d[k]) continue;
      if (k > die) { const n = d.slice(); n[k]--; n[k - die]++; out.push(n); }
      else if (far <= 6 && (k === die || k === far)) { const n = d.slice(); n[k]--; out.push(n); }
    }
    return out;
  };
  const go = (d, left) => {
    let pips = 0, cnt = 0; for (let k = 1; k < 25; k++) { pips += d[k] * k; cnt += d[k]; }
    if (!cnt) return 0;
    if (left <= 0 || pips > left * 3 || cnt > left * 2 || ++nodes > 6000) return Infinity;
    const key = d.join() + '|' + left; if (memo.has(key)) return memo.get(key);
    let best = Infinity; const seen = new Set();
    for (const [a, b] of [[2, 1], [1, 2]]) for (const x of step1(d, a)) {
      const ys = step1(x, b); if (!ys.length) ys.push(x);
      for (const y of ys) { const ky = y.join(); if (seen.has(ky)) continue; seen.add(ky); best = Math.min(best, 1 + go(y, left - 1)); if (best <= 1) break; }
    }
    memo.set(key, best); return best;
  };
  return go(d0, cap);
}
// turn: sıradaki oyuncu (zar atılmadan önce). Döner: { winner, points } ya da null (sonuç ya da puan hâlâ değişebilir)
export function certainResult(s, turn) {
  if (!noContact(s)) return null;
  for (const w of [0, 1]) {
    const o = 1 - w, dw = distances(s, w), dop = distances(s, o);
    // Sıra öndekindeyse n. turunda bitirdiğinde rakip n-1 tur oynamış olur; sıra rakipteyse n tur
    const lag = turn === w ? 1 : 0;
    const cap = fastest(dop) - 1 + lag;
    const n = slowest(dw, cap);
    if (n > cap) continue;
    if (s.off[o] > 0) return { winner: w, points: 1 };
    // Mars kesin mi: rakip en iyi zarla bile bir taş toplayamıyor mu? Belli değilse oyun sürer
    if (Math.ceil((sixesHome(dop) + 1) / 4) > n - lag) return { winner: w, points: 2 };
    return null;
  }
  return null;
}
