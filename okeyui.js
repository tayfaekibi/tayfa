// Okey ve 101 masası: ıstaka (sürükle-bırak, Seri diz / Çift diz), deste, gösterge, yan taşlar, 101'de masadaki perler.
// Kurallar: supabase/functions/_shared/okey.js — sunucu da aynısını kullanır.
import { sb, esc, svg, avatar, toast, openSheet, closeSheet, sheetHead, me, nameOf, ek } from './app.js';
import * as O from './supabase/functions/_shared/okey.js';
import * as Voice from './voice.js';
import { drawVoice } from './kingui.js';

const OU = { hand: [], gameId: null, slots: null, key: null, sel: new Set(), busy: false, fxShown: null, entered: null };
const ROW = 14, SLOTS = ROW * 2;
const posOf = (seat, mine) => ['bot', 'right', 'top', 'left'][(seat - mine + 4) % 4];

export async function loadRack(game) {
  if (!game.players.includes(me())) { OU.hand = []; return; }
  const seat = game.players.indexOf(me());
  const { data } = await sb.from('king_hands').select('cards').eq('game_id', game.id).eq('seat', seat).maybeSingle();
  OU.hand = data?.cards || [];
  OU.gameId = game.id;
}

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

// ------------------------------------------------------------------ masa
export function draw(game, box, call) {
  const st = game.state;
  const playing = game.players.includes(me());
  const mine = Math.max(0, game.players.indexOf(me()));
  const is101 = st.variant === '101';
  const GN = is101 ? '101' : 'Okey';
  if (st.phase === 'deal' || !st.okey) {
    box.innerHTML = `<div class="ok-table dealing"><div class="ok-mid"><span class="ok-deal">Taşlar dağıtılıyor…</span></div></div>${playing ? '<div id="g-chatbar"></div>' : ''}`;
    if (playing && !OU.dealKick) { OU.dealKick = true; call('deal').finally(() => { OU.dealKick = false; }); }
    return;
  }
  if (playing) syncRack(game);
  const myTurn = playing && game.status === 'active' && st.turn === mine;
  const canDraw = myTurn && st.phase === 'draw';
  const canAct = myTurn && st.phase === 'discard' && !OU.busy;
  const prev = (mine + 3) % 4;
  const sideTop = st.discards[prev].slice(-1)[0];
  const myTop = st.discards[mine].slice(-1)[0];
  const f = (u) => esc(nameOf(u).split(' ')[0]);

  const seat = (i) => {
    const u = game.players[i];
    const turn = game.status === 'active' && st.turn === i;
    const top = st.discards[i].slice(-1)[0];
    return `<div class="ok-seat ${posOf(i, mine)} ${turn ? 'turn' : ''}" data-vu="${u}" data-seat="${i}">
      <span class="ok-srow">${avatar(nameOf(u), u)}${top && posOf(i, mine) !== 'left' ? tileHtml(top, st.okey, 'xs ok-dis') : ''}</span><i class="k-vb" aria-hidden="true">${svg('headset')}</i>
      <b>${f(u)}</b><span>${is101 ? `${st.score[i]} ceza` : `${st.score[i]} puan`} · ${st.counts[i]} taş</span>${is101 && st.opened?.[i] ? `<em class="ok-opened">${st.opened[i] === 'pair' ? 'çift açtı' : 'açtı'}</em>` : ''}</div>`;
  };
  const melds = is101 ? (st.melds || []).map((m, k) => `<button class="ok-meld ${m.kind === 'pair' ? 'pair' : ''}" data-meld="${k}" ${canAct && OU.sel.size && st.opened?.[mine] === 'set' && m.kind !== 'pair' ? '' : 'disabled'}>
      <small>${f(game.players[m.by])}</small>${m.tiles.map((t) => tileHtml(t, st.okey, 'xs')).join('')}</button>`).join('') : '';

  const rackSum = () => {
    if (!is101) return '';
    const gs = rackGroups();
    const pairs = gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok).length;
    const sets = gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok);
    const v = sets.reduce((n, g) => n + O.meldInfo(g, st.okey).value, 0);
    if (st.opened?.[mine]) return st.opened[mine] === 'pair' ? `${pairs} çift hazır` : `${sets.length} per hazır`;
    return `Istakada: ${v}/101${pairs >= 3 ? ` · ${pairs} çift` : ''}`;
  };
  const sel = [...OU.sel].sort((a, b) => a - b);
  const one = sel.length === 1 ? OU.slots[sel[0]] : null;

  let actions = '';
  if (playing && game.status === 'active') {
    if (canDraw) actions = `<p class="ok-hint">Desteden çek ya da yandaki taşı al</p>`;
    else if (myTurn && st.phase === 'discard') {
      actions = `<div class="ok-acts">
        <button class="btn small primary" id="ok-throw" ${one && canAct ? '' : 'disabled'}>${one ? 'Bu taşı at' : 'Atmak için taş seç'}</button>
        ${!is101 ? `<button class="btn small ok-fin" id="ok-finish" ${one && canAct ? '' : 'disabled'}>Bitir</button>` : ''}
        ${is101 ? `<button class="btn small" id="ok-open" ${canAct ? '' : 'disabled'}>${st.opened?.[mine] ? 'Per koy' : 'Elimi aç'}</button>` : ''}
      </div>${is101 ? `<p class="ok-hint">${rackSum()}${st.opened?.[mine] === 'set' ? ' · işlemek için taş seç, masadaki pere dokun' : ''}</p>` : '<p class="ok-hint">Bitirmek için perlerini boşluklarla ayır, son taşı seç, "Bitir"e bas</p>'}`;
    } else actions = `<p class="ok-hint wait">Sıra ${esc(ek(f(game.players[st.turn]), 'de'))}${st.phase === 'draw' ? ' · taş çekiyor' : ''}</p>`;
  }

  let status = '';
  if (game.status === 'finished') {
    const order = [0, 1, 2, 3].sort((a, b) => (is101 ? st.score[a] - st.score[b] : st.score[b] - st.score[a]));
    status = `<div class="g-end"><span class="cup">${svg('trophy')}</span><h2>${game.winner === me() ? 'Kazandın!' : `${esc(nameOf(game.winner))} kazandı`}</h2>
      <p>${order.map((i) => `${f(game.players[i])} ${st.score[i]}`).join(' · ')}</p><button class="btn" id="ok-table-b">Puan tablosu</button></div>`;
  } else if (game.status === 'abandoned') status = '<div class="g-status">Masa kapatıldı</div>';

  box.innerHTML = `
    ${playing && game.status === 'active' ? '<div id="k-voice"></div>' : ''}
    <div class="ok-table ${is101 ? 'v101' : ''}">
      ${[0, 1, 2, 3].filter((i) => i !== mine || !playing).map(seat).join('')}
      <div class="ok-mid">
        <button class="ok-deck ${canDraw ? 'can' : ''}" id="ok-deck" ${canDraw ? '' : 'disabled'} aria-label="Desteden çek"><span>${st.deckCount}</span></button>
        <span class="ok-gos"><small>Gösterge</small>${tileHtml(st.gosterge, null)}</span>
        <span class="ok-gos"><small>Okey</small>${tileHtml(st.okey, st.okey)}</span>
      </div>
      ${playing ? `<button class="ok-side ${canDraw && sideTop ? 'can' : ''}" id="ok-side" ${canDraw && sideTop ? '' : 'disabled'} aria-label="Yandaki taşı al">${sideTop ? tileHtml(sideTop, st.okey) : '<span class="ot blank"></span>'}<small>Yan</small></button>
        <span class="ok-mine">${myTop ? tileHtml(myTop, st.okey) : '<span class="ot blank"></span>'}<small>Attığın</small></span>` : ''}
    </div>
    ${is101 && (st.melds || []).length ? `<div class="ok-melds">${melds}</div>` : ''}
    ${status}
    ${playing && game.status === 'active' ? `
    <div class="ok-rack ${OU.busy ? 'busy' : ''}" id="ok-rack">${OU.slots.map((t, i) => tileHtml(t, st.okey, `${OU.sel.has(i) ? 'sel' : ''} ${t && t === OU.fresh ? 'fresh' : ''}`, `data-slot="${i}"`)).join('')}</div>
    <div class="ok-tools"><button class="btn small" id="ok-runs">Seri diz</button><button class="btn small" id="ok-pairs">Çift diz</button>
      <span class="grow"></span><span class="ok-me"><b>Sen · ${st.score[mine]}</b>${is101 && st.opened?.[mine] ? ' · açtın' : ''}</span>
      <button class="btn small" id="ok-table-b">${svg('table')}</button></div>
    ${actions}` : ''}
    ${game.status === 'active' && !playing ? '<button class="btn block" id="ok-table-b">Puan tablosu</button>' : ''}
    ${playing ? '<div id="g-chatbar"></div>' : ''}`;
  OU.fresh = null;

  // ---- olaylar
  const run = async (action, extra, keep) => {
    if (OU.busy) return false;
    OU.busy = true;
    const ok = await call(action, extra);
    OU.busy = false;
    if (ok && !keep) OU.sel = new Set();
    return ok;
  };
  document.getElementById('ok-deck')?.addEventListener('click', () => canDraw && run('draw', { from: 'deck' }));
  document.getElementById('ok-side')?.addEventListener('click', () => {
    if (!canDraw || !sideTop) return;
    if (is101 && !st.opened?.[mine] && !confirm('Yandan aldığın taşı bu el açarken kullanmazsan 101 ceza yazılır. Alınsın mı?')) return;
    run('draw', { from: 'side' });
  });
  document.getElementById('ok-throw')?.addEventListener('click', () => { if (one) run('discard', { tile: one }); });
  document.getElementById('ok-finish')?.addEventListener('click', () => {
    if (!one) return;
    // atılacak taş (seçili yer) hariç ıstakadaki gruplar
    const gs = []; let cur = [];
    for (let i = 0; i < SLOTS; i++) {
      if (i === ROW && cur.length) { gs.push(cur); cur = []; }
      const t = i === sel[0] ? null : OU.slots[i];
      if (t) cur.push(t); else if (cur.length) { gs.push(cur); cur = []; }
    }
    if (cur.length) gs.push(cur);
    const nm = one === st.okey ? 'okey' : one === 'F' ? 'sahte okey' : `${O.COLOR_NAME[one[0]].toLocaleLowerCase('tr-TR')} ${O.numOf(one)}`;
    if (!confirm(`${nm} taşını atarak bitirmek istiyor musun?`)) return;
    run('discard', { tile: one, groups: gs });
  });
  document.getElementById('ok-open')?.addEventListener('click', () => {
    const gs = rackGroups();
    const pairsMode = st.opened?.[mine] === 'pair' || (!st.opened?.[mine] && gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok).length >= 5
      && gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok).reduce((n, g) => n + O.meldInfo(g, st.okey).value, 0) < 101);
    const melds = pairsMode ? gs.filter((g) => g.length === 2 && O.pairInfo(g, st.okey).ok) : gs.filter((g) => g.length >= 3 && O.meldInfo(g, st.okey).ok);
    if (!melds.length) { toast(pairsMode ? 'Istakada geçerli çift yok' : 'Istakada geçerli per yok. Perlerini boşluklarla ayırarak diz'); return; }
    run('open', { melds });
  });
  box.querySelectorAll('[data-meld]').forEach((b) => b.onclick = () => {
    if (!sel.length) return;
    const tiles = sel.map((i) => OU.slots[i]);
    run('add', { meld: +b.dataset.meld, tiles, where: 'end' });
  });
  document.getElementById('ok-runs')?.addEventListener('click', () => { arrangeRuns(game); draw(game, box, call); });
  document.getElementById('ok-pairs')?.addEventListener('click', () => { arrangePairs(game); draw(game, box, call); });
  box.querySelectorAll('#ok-table-b').forEach((b) => b.onclick = () => scoreSheet(game));
  bindRack(game, box, call);
  handFx(game);
  if (OU.entered !== game.id) {
    OU.entered = game.id;
    box.querySelectorAll('.ok-rack .ot:not(.blank)').forEach((t, i) => { t.style.animationDelay = `${i * 30}ms`; t.classList.add('deal'); });
  }
  if (playing && game.status === 'active') { Voice.watch(game.id, game.players, drawVoice); }
  drawVoice();
}

// Istaka: dokununca seç, basılı tutup sürükleyince taşı başka yere taşı
function bindRack(game, box, call) {
  const rack = document.getElementById('ok-rack'); if (!rack) return;
  let drag = null;
  const slotAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-slot]');
    return el && rack.contains(el) ? +el.dataset.slot : null;
  };
  rack.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-slot]'); if (!el) return;
    const i = +el.dataset.slot; if (!OU.slots[i]) return;
    drag = { i, x: e.clientX, y: e.clientY, moved: false, el, ghost: null };
    el.setPointerCapture?.(e.pointerId);
  });
  rack.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    if (!drag.moved) {
      drag.moved = true;
      const r = drag.el.getBoundingClientRect();
      drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('ghost');
      Object.assign(drag.ghost.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, zIndex: 80, pointerEvents: 'none' });
      document.body.appendChild(drag.ghost);
      drag.el.style.opacity = '.25'; drag.r = r;
    }
    drag.ghost.style.transform = `translate(${dx}px, ${dy - 14}px) scale(1.12)`;
    rack.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    const k = slotAt(e.clientX, e.clientY);
    if (k != null) rack.querySelector(`[data-slot="${k}"]`)?.classList.add('over');
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    d.ghost?.remove();
    if (!d.moved) {
      // dokunma: seç / seçimi kaldır (101'de birden çok seçilebilir)
      const multi = game.state.variant === '101';
      if (OU.sel.has(d.i)) OU.sel.delete(d.i);
      else { if (!multi) OU.sel = new Set(); OU.sel.add(d.i); }
      draw(game, box, call); return;
    }
    const k = slotAt(e.clientX, e.clientY);
    if (k == null || k === d.i) { draw(game, box, call); return; }
    // boşsa oraya koy, doluysa yer değiştir
    const t = OU.slots[d.i];
    if (!OU.slots[k]) { OU.slots[k] = t; OU.slots[d.i] = null; }
    else {
      // dolu yere bırakınca: aradaki taşları kaydır (sıra bozulmasın)
      const s = OU.slots; const row = (x) => Math.floor(x / ROW);
      if (row(k) === row(d.i)) {
        s.splice(d.i, 1); s.splice(k, 0, t);
      } else {
        const gap = s.indexOf(null, k);
        if (gap >= 0 && row(gap) === row(k)) { s.splice(gap, 1); s.splice(k, 0, t); s[d.i] = null; if (s.length !== SLOTS) s.length = SLOTS; }
        else { const o = s[k]; s[k] = t; s[d.i] = o; }
      }
    }
    OU.sel = new Set(); saveRack();
    navigator.vibrate?.(10);
    draw(game, box, call);
  };
  rack.addEventListener('pointerup', end);
  rack.addEventListener('pointercancel', () => { if (drag) { drag.ghost?.remove(); drag = null; draw(game, box, call); } });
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
