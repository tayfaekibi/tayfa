// Sohbet: uçtan uca şifreli grup sohbeti, sesli mesajlar, tepkiler, yanıtlar
import {
  sb, S, esc, svg, avatar, toast, errText, rpc, fmt, openSheet, closeSheet, sheetHead,
  isAdmin, me, nameOf, activeMembers, header, bindHeader, route, updateTabDots, loadData, render, whoPop, whoList, gsuf, multiGroup,
} from './app.js';
import * as Anilar from './anilar.js';
import { isBot } from './supabase/functions/_shared/botai.js';
import * as E from './e2e.js';
import { ART } from './cizim.js';

const C = {
  list: [],            // mesaj satırları (eskiden yeniye)
  plain: new Map(),    // id → { t } | { mime, dur } | { err }
  keys: new Map(),     // id → mesaj anahtarı (ses çözmek için)
  reactions: [],
  reads: [],
  replyTo: null,
  devices: null, devicesAt: 0,
  channel: null,
  typing: new Map(),
  mounted: false,
  editing: null,       // düzenlenen mesajın id'si
  outbox: [],          // internet yokken yazılan mesajlar (bu cihazda bekler)
};
let dev = null;

const MAX_VOICE_MS = 120000;
const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '🙏'];
// Tam emoji listesi (uygulamanın içinde, ek yükleme yok)
const EMOJI_CATS = [
  ['Yüzler', '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖 😺 😹 😻 🙈 🙉 🙊'],
  ['Eller', '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🦾 🫶 👀 👁️ 👅 👄 🧠 🫡 🫠 🤷 🤦 🙋 🙆 🙅 💁 🙇 🕺 💃 🏃 🚶'],
  ['Kalpler', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💋 💌 💯 💢 💥 💫 💦 💨 🕳️ 💬 💭 💤'],
  ['Yiyecek', '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🥔 🥕 🌽 🌶️ 🥒 🥦 🧄 🧅 🍄 🥜 🍞 🥐 🥖 🧀 🥚 🍳 🥞 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🌮 🌯 🥙 🧆 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍰 🎂 🧁 🍮 🍭 🍬 🍫 🍿 🍩 🍪 ☕ 🍵 🧃 🥤 🧋 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🧊'],
  ['Aktivite', '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥅 🏒 🏑 🏏 ⛳ 🏹 🎣 🥊 🥋 ⛸️ 🎿 🏂 🏋️ 🤸 🚴 🏊 🧗 🏆 🥇 🥈 🥉 🏅 🎖️ 🎗️ 🎫 🎟️ 🎪 🎭 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🎷 🎺 🎸 🎻 🎲 ♟️ 🎯 🎳 🎮 🎰 🧩 🎉 🎊 🎈 🎁 🎀 🪅'],
  ['Yerler', '🚗 🚕 🚙 🚌 🏎️ 🚓 🚑 🚒 🚚 🚜 🏍️ 🛵 🚲 🛴 ✈️ 🚀 🛳️ ⛵ 🚤 🚂 🚇 🏠 🏡 🏢 🏥 🏦 🏨 🏫 ⛪ 🕌 🏰 🏟️ 🗼 🌉 🏖️ 🏝️ ⛰️ 🏔️ 🏕️ 🌋 🗺️ 🌍 🌙 ⭐ 🌟 ☀️ 🌤️ ⛅ 🌧️ ⛈️ 🌩️ ❄️ ☃️ ⛄ 🌈 🌊 🔥 🌸 🌹 🌻 🌲 🍀 🍁 🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦅 🦉 🐴 🦄 🐝 🦋 🐢 🐍 🐙 🐬 🐳 🦈'],
  ['Nesneler', '📱 💻 ⌨️ 🖥️ 📷 📸 🎥 📺 📻 ⏰ ⌛ 💡 🔦 🕯️ 💸 💵 💰 💳 💎 ⚖️ 🔧 🔨 🛠️ ⚙️ 🧲 🔫 💣 🔪 🛡️ 🚬 🔮 💊 💉 🩹 🧻 🧼 🛁 🚿 🔑 🗝️ 🚪 🛋️ 🛏️ 🧸 🎒 👓 🕶️ 👔 👕 👖 🧣 🧤 🧥 👗 👟 👠 👑 🎩 🧢 💄 💍 📚 📖 ✏️ 📝 📌 📎 ✂️ 📦 📫 📅 📈 📉 📊'],
  ['Semboller', '✅ ☑️ ✔️ ❌ ❎ ➕ ➖ ❓ ❗ ‼️ ⁉️ 💲 ♻️ ⚠️ 🚫 ⛔ 🔞 📵 🆗 🆕 🆒 🆓 🔝 🔜 🔙 ▶️ ⏸️ ⏹️ ⏺️ ⏩ ⏪ 🔀 🔁 🔂 🔊 🔇 🔔 🔕 📣 🏁 🚩 🏳️ 🏴 🇹🇷 ⭕ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟩 🟦 ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ 🔢 #️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 🔟 💤 ♾️ 〰️ ➰ ©️ ®️ ™️'],
];
const EMO_REC = 'tayfa-emoji-son', EMO_CNT = 'tayfa-emoji-sayac';
function emoRecent() { try { return JSON.parse(localStorage.getItem(EMO_REC) || '[]'); } catch (_) { return []; } }
function emoUsed(e) {
  try {
    const r = [e, ...emoRecent().filter((x) => x !== e)].slice(0, 24); localStorage.setItem(EMO_REC, JSON.stringify(r));
    const c = JSON.parse(localStorage.getItem(EMO_CNT) || '{}'); c[e] = (c[e] || 0) + 1; localStorage.setItem(EMO_CNT, JSON.stringify(c));
  } catch (_) { /* */ }
}
// Hızlı sıra: en çok kullandıkların önce, kalan yerler varsayılanlarla dolar (8 emoji)
function quickEmojis() {
  let c = {}; try { c = JSON.parse(localStorage.getItem(EMO_CNT) || '{}'); } catch (_) { /* */ }
  const top = Object.entries(c).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 4);
  return [...new Set([...top, ...EMOJIS])].slice(0, 8);
}
function emojiPicker(onPick, current) {
  let tab = emoRecent().length ? -1 : 0;
  const draw = () => {
    const list = tab === -1 ? emoRecent() : EMOJI_CATS[tab][1].split(' ');
    return `${sheetHead('Emoji seç')}
      <div class="ep-tabs">${emoRecent().length ? `<button data-et="-1" class="${tab === -1 ? 'on' : ''}">Son</button>` : ''}${EMOJI_CATS.map(([n], i) => `<button data-et="${i}" class="${tab === i ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="ep-grid">${list.map((e) => `<button data-ep="${e}" class="${current === e ? 'on' : ''}">${e}</button>`).join('')}</div>`;
  };
  const bind = () => {
    const sh = document.querySelector('.sheet');
    sh.querySelectorAll('[data-et]').forEach((b) => b.onclick = () => { tab = +b.dataset.et; sh.innerHTML = '<div class="grab"></div>' + draw(); sh.querySelectorAll('[data-close]').forEach((x) => x.onclick = closeSheet); bind(); });
    sh.querySelectorAll('[data-ep]').forEach((b) => b.onclick = () => { closeSheet(); emoUsed(b.dataset.ep); onPick(b.dataset.ep); });
    sh.querySelector('.ep-tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  };
  openSheet(draw(), bind);
}
// İfade kümesinin yaklaşık genişliği: saat yazısı kümenin soluna kayar, altında kalmaz
const rxWidth = (groups) => { const n = Object.keys(groups).length, c = Object.values(groups).filter((x) => x > 1).length; return 2 + n * 21 + Math.max(0, n - 1) * 3 + c * 3; };
// İfade konulduktan 1 dakika sonra kilitlenir: değiştirilemez, kaldırılamaz (sunucu da aynı kuralı uygular).
const RX_LOCK_MS = 60000;
const rxLocked = (r) => !!r && Date.now() - new Date(r.created_at || 0).getTime() > RX_LOCK_MS;
async function setReaction(id, emo) {
  const mine = C.reactions.find((r) => r.message_id === id && r.user_id === me());
  if (rxLocked(mine)) { toast('İfade bir dakika geçince değiştirilemez'); return; }
  const val = mine?.emoji === emo ? null : emo;
  const before = C.reactions;
  C.reactions = C.reactions.filter((r) => !(r.message_id === id && r.user_id === me()));
  if (val) C.reactions.push({ message_id: id, user_id: me(), emoji: val, created_at: mine?.created_at || new Date().toISOString() });
  drawList(false);
  try { await rpc('react', { p_message: id, p_emoji: val }); saveCache(); } catch (e) { C.reactions = before; drawList(false); toast(errText(e)); }
}
function reactWho(id) {
  const rs = C.reactions.filter((r) => r.message_id === id); if (!rs.length) return;
  openSheet(`${sheetHead('Tepkiler')}${rs.map((r) => `<div class="si-row">${avatar(nameOf(r.user_id), r.user_id)}<span class="grow">${esc(nameOf(r.user_id))}</span><span class="rw-e">${r.emoji}</span></div>`).join('')}`);
}

// ------------------------------------------------------------------ okunmamış nokta
export async function loadUnread() {
  if (S.ctx.status !== 'active') return;
  const mine = await sb.from('chat_reads').select('last_read_at').eq('group_id', S.ctx.group_id).eq('user_id', me()).maybeSingle();
  const since = mine.data?.last_read_at || new Date(Date.now() - 30 * 864e5).toISOString();
  const { count } = await sb.from('messages').select('id', { count: 'exact', head: true })
    .eq('group_id', S.ctx.group_id).is('game_id', null).is('tournament_id', null).neq('kind', 'system').neq('sender', me()).gt('created_at', since);
  S.unreadCount = count || 0;
  S.unreadChat = S.unreadCount > 0;
  if (S.unreadCount) {
    const { data } = await sb.from('messages').select('sender').eq('group_id', S.ctx.group_id).is('game_id', null).is('tournament_id', null)
      .neq('kind', 'system').neq('sender', me()).gt('created_at', since).order('created_at', { ascending: false }).limit(20);
    S.unreadFrom = [...new Set((data || []).map((x) => x.sender))];
  } else S.unreadFrom = [];
  updateTabDots();
}

// ------------------------------------------------------------------ ekran
export function tabView() {
  return `<div class="chat-wrap">
    <div class="chat-head">${header('Sohbet', '')}
      <div class="chat-sub"><span class="e2e-line">${svg('lock')}Uçtan uca şifreli</span>${myMember()?.chat_muted ? `<span class="mute-pill">${svg('muted')}Sessizde</span>` : ''}
        <span class="grow"></span>
        <button class="chat-tool" id="chat-search" aria-label="Sohbette ara">${svg('search')}<span>Ara</span></button>
        <button class="chat-tool ${myMember()?.chat_muted ? 'on' : ''}" id="chat-mute" aria-label="${myMember()?.chat_muted ? 'Sohbet sessizde, ayarı aç' : 'Sohbeti sessize al'}">${svg(myMember()?.chat_muted ? 'muted' : 'sound')}</button>
      </div></div>
    <button class="pin-bar" id="pin-bar" aria-label="Sabitlenmiş mesaja git"></button>
    <div class="chat-list" id="chat-list"><p class="sub" style="text-align:center;padding:40px 0">Mesajlar yükleniyor…</p></div>
    <div class="chat-typing" id="chat-typing"></div>
    <div class="composer" id="composer">
      <div id="reply-bar"></div>
      <div id="mention-bar" class="mention-bar"></div>
      <div class="composer-row">
        <label class="hidden" for="msg-in">Mesaj</label>
        <button class="round-btn ghost snap-btn att-btn" id="snap-btn" aria-label="Ekle: anlık, konum, anket">${svg('plus')}</button>
        <input type="file" id="snap-file" accept="image/*" class="hidden">
        <textarea id="msg-in" rows="1" maxlength="2000" placeholder="Mesaj yaz, @ ile birini çağır"></textarea>
        <button class="round-btn" id="send-btn" aria-label="Sesli mesaj için basılı tut">${svg('mic')}</button>
      </div>
      <div class="rec-bar hidden" id="rec-bar"><span class="rec-dot"></span><span id="rec-time">0:00</span><span class="grow small" style="color:var(--sub)">Bırakınca gider · iptal için yukarı kaydır</span></div>
    </div>
  </div>`;
}

const myMember = () => S.members.find((m) => m.user_id === me());

// Sohbeti sessize al: aç/kapa + sessizdeyken bahsedilince bildir
function muteSheet() {
  const m = myMember() || {};
  const draw = () => {
    const muted = !!m.chat_muted, men = m.chat_mute_mentions !== false;
    return `${sheetHead('Sohbeti sessize al')}
      <label class="sw-row" for="mu-on"><span class="grow"><b>Sessize al</b><span>Genel sohbetten bildirim gelmez, Sohbet sekmesinde sayı görünür</span></span>
        <span class="switch"><input type="checkbox" id="mu-on" ${muted ? 'checked' : ''}><i></i></span></label>
      <label class="sw-row ${muted ? '' : 'off'}" for="mu-men"><span class="grow"><b>Benden bahsedilince yine bildir</b><span>@adın yazılınca ya da mesajına yanıt verilince</span></span>
        <span class="switch"><input type="checkbox" id="mu-men" ${men ? 'checked' : ''} ${muted ? '' : 'disabled'}><i></i></span></label>
      <p class="small">Bu ayar sadece genel sohbet içindir. Etkinlik, onay ve oyun bildirimleri gelmeye devam eder.</p>`;
  };
  const save = async () => {
    try { await rpc('set_chat_mute', { p_muted: !!m.chat_muted, p_mentions: m.chat_mute_mentions !== false }); }
    catch (e) { toast(errText(e)); }
  };
  const bind = () => {
    document.getElementById('mu-on').onchange = async (e) => {
      m.chat_muted = e.target.checked; await save();
      document.querySelector('.sheet').innerHTML = '<div class="grab"></div>' + draw(); bind();
      const b = document.getElementById('chat-mute');
      if (b) { b.classList.toggle('on', m.chat_muted); b.innerHTML = svg(m.chat_muted ? 'muted' : 'sound'); }
      toast(m.chat_muted ? 'Sohbet sessize alındı' : 'Sohbet bildirimleri açık');
    };
    document.getElementById('mu-men').onchange = async (e) => { m.chat_mute_mentions = e.target.checked; await save(); };
    document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => { closeSheet(); if (S.view === 'main' && S.tab === 'chat') render(); });
  };
  openSheet(draw(), bind);
}

export async function mount() {
  C.mounted = true;
  bindHeader();
  document.getElementById('chat-mute')?.addEventListener('click', muteSheet);
  document.getElementById('chat-search')?.addEventListener('click', openSearch);
  if (!chatPresT) startChatPresence();
  bindComposer();
  fitViewport();
  loadOutbox(); C.editing = null;
  try {
    if (!C.list.length) await loadCache();          // telefonda saklanan son mesajlar: anında görünür
    if (C.list.length) { drawList(true); bindOlder(); C.drawnOnce = true; }
    dev = await E.ensureDevice(me(), rpc);
    subscribe();
    await refreshLatest();                           // sunucudan son 30 mesaj (yeni, düzenlenen, silinen)
    if (!C.mounted) return;
    drawList(!C.drawnOnce || nearBottom()); C.drawnOnce = true;
    bindOlder();
    markRead();
    loadPin();
    flushOutbox();
  } catch (e) {
    const l = document.getElementById('chat-list');
    if (l) l.innerHTML = `<p class="sub" style="text-align:center;padding:40px 16px">${esc(errText(e))}</p>`;
  }
}

// Sohbet açıkken sunucuya haber ver (bu sırada genel sohbetten telefon bildirimi gelmesin)
let chatPresT = null;
function chatBeat() { if (C.mounted && document.visibilityState === 'visible') rpc('set_presence_place', { p_place: multiGroup() ? 'sohbet:' + S.ctx.group_id : 'sohbet' }).catch(() => {}); }
function startChatPresence() {
  stopChatPresence(true);
  chatBeat();
  chatPresT = setInterval(chatBeat, 20000);
}
function stopChatPresence(silent) {
  if (chatPresT) { clearInterval(chatPresT); chatPresT = null; }
  if (!silent) rpc('set_presence', { p_game: null }).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (!C.mounted) return;
  if (document.visibilityState === 'visible') startChatPresence(); else stopChatPresence();
});

export function unmount() {
  if (!C.mounted) return;
  C.mounted = false;
  stopChatPresence(S.view === 'game'); // oyuna geçiliyorsa oyun ekranı kendi bilgisini gönderir
  if (C.channel) { sb.removeChannel(C.channel); C.channel = null; }
}

// iPhone klavyesi açılınca yazma alanı klavyenin üstünde kalsın
// Klavye açılınca iPhone sayfayı yukarı kaydırıyor; sohbeti görünen alana (klavyenin üstüne) oturt
function onVV() {
  const vv = window.visualViewport; if (!vv) return;
  // Klavye sadece bir yazı kutusu odaktayken açık sayılır (yakınlaştırma ya da eski değer yanıltmasın)
  const ae = document.activeElement;
  const typing = !!ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(ae.type)));
  const open = typing && (vv.scale || 1) <= 1.05 && window.innerHeight - vv.height > 120;
  const was = document.body.classList.contains('kb-open');
  const r = document.documentElement.style;
  r.setProperty('--vvt', vv.offsetTop + 'px');
  r.setProperty('--vvh', vv.height + 'px');
  r.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
  document.body.classList.toggle('kb-open', open);
  if (open && !was) {
    const l = document.getElementById('chat-list') || document.getElementById('gc-list');
    if (l) requestAnimationFrame(() => { l.scrollTop = l.scrollHeight; });
  }
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', onVV);
  window.visualViewport.addEventListener('scroll', onVV);
}
document.addEventListener('focusout', () => setTimeout(onVV, 50));
document.addEventListener('focusin', () => setTimeout(onVV, 50));
function fitViewport() { onVV(); }

// ------------------------------------------------------------------ veri
// ------------------------------------------------------------------ hızlı yükleme
// Sohbet son 30 mesajla açılır; yukarı kaydırdıkça 30'ar eski mesaj gelir.
// Son 100 mesaj telefonda bu cihaza özel anahtarla şifreli saklanır (uygulama açılınca anında görünür).
const PAGE = 30;
C.hasMore = true; C.loadingOlder = false; C.drawnOnce = false; C.loadP = null;
async function fetchPage(before, limit = PAGE) {
  const data = await rpc('chat_page', { p_device: dev.id, p_before: before || null, p_limit: limit });
  return (data || []).reverse();
}
async function sideData(ids) {
  const [r, rd] = await Promise.all([
    ids.length ? sb.from('message_reactions').select('*').in('message_id', ids) : { data: [] },
    sb.from('chat_reads').select('*').eq('group_id', S.ctx.group_id),
    loadSnapViews().catch(() => {}),
  ]);
  await loadVotes(C.list.filter((m) => ids.includes(m.id)));
  return [r.data || [], rd.data || []];
}
// Son sayfayı çek ve elimizdekiyle birleştir (yeni gelenler eklenir, düzenlenenler yenilenir, silinenler çıkar)
function refreshLatest() {
  if (C.loadP) return C.loadP;
  C.loadP = (async () => {
    const rows = await fetchPage(null, PAGE);
    const oldest = rows[0]?.created_at;
    const ids = new Set(rows.map((m) => m.id));
    // bu aralıkta olup sunucuda artık olmayanlar silinmiş
    let list = C.list.filter((m) => m._out || !oldest || m.created_at < oldest || ids.has(m.id));
    const byId = new Map(list.map((m) => [m.id, m]));
    for (const m of rows) {
      const old = byId.get(m.id);
      if (old && old.ciphertext !== m.ciphertext) C.plain.delete(m.id);
      byId.set(m.id, old ? { ...old, ...m } : m);
    }
    list = [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
    if (C.list.length === 0 && rows.length < PAGE) C.hasMore = false;
    await Promise.all(rows.map((m) => decrypt(byId.get(m.id))));
    // telefonda saklanan ses/anlık mesajların çalma anahtarı (sayfa dışındakiler)
    await Promise.all(list.filter((m) => (m.kind === 'voice' || m.kind === 'snap') && !C.keys.has(m.id)).map(decrypt));
    C.list = list;
    const [re, rd] = await sideData(C.list.map((m) => m.id));
    C.reactions = re; C.reads = rd;
    cleanSnaps();
    saveCache();
  })().finally(() => { C.loadP = null; });
  return C.loadP;
}
// Yukarı kaydırınca eski mesajlar
async function loadOlder() {
  if (C.loadingOlder || !C.hasMore || !C.list.length || !dev) return;
  const l = document.getElementById('chat-list'); if (!l) return;
  C.loadingOlder = true; l.classList.add('loading-older');
  try {
    const rows = await fetchPage(C.list[0].created_at, PAGE);
    if (rows.length < PAGE) C.hasMore = false;
    const fresh = rows.filter((m) => !C.list.some((x) => x.id === m.id));
    await Promise.all(fresh.map(decrypt));
    if (fresh.length) {
      const r = await sb.from('message_reactions').select('*').in('message_id', fresh.map((m) => m.id));
      C.reactions = C.reactions.concat(r.data || []);
      await loadVotes(fresh);
      const h = l.scrollHeight, y = l.scrollTop;
      C.list = fresh.concat(C.list);
      drawList(false);
      l.scrollTop = y + (l.scrollHeight - h);       // okunan yer sabit kalsın
    }
  } catch (e) { console.warn(e); } finally { C.loadingOlder = false; l.classList.remove('loading-older'); }
}
function bindOlder() {
  const l = document.getElementById('chat-list');
  if (!l || l._older) return;
  l._older = true;
  l.addEventListener('scroll', () => { if (l.scrollTop < 400) loadOlder(); }, { passive: true });
}
// Uygulama açılınca arka planda hazırla (Sohbet sekmesine geçince beklemeden açılsın)
export async function prefetch() {
  try {
    if (C.list.length || !S.ctx?.group_id) return;
    await loadCache();
    dev = dev || await E.ensureDevice(me(), rpc);
    await refreshLatest();
  } catch (e) { console.warn('sohbet ön yükleme', e); }
}

// --- telefonda şifreli saklama (IndexedDB, bu cihaza özel, dışarı alınamaz anahtar)
const CACHE_N = 100;
function cdb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('tayfa-sohbet', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('c');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function cget(k) { const db = await cdb(); return new Promise((res) => { const q = db.transaction('c').objectStore('c').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); }
async function cput(k, v) { const db = await cdb(); return new Promise((res) => { const t = db.transaction('c', 'readwrite'); t.objectStore('c').put(v, k); t.oncomplete = res; t.onerror = res; }); }
async function cacheKey() {
  let k = await cget('key');
  if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await cput('key', k); }
  return k;
}
const cacheId = () => `${me()}|${S.ctx.group_id}`;
async function loadCache() {
  try {
    const rec = await cget(cacheId()); if (!rec) return;
    const key = await cacheKey();
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, rec.data);
    const o = JSON.parse(new TextDecoder().decode(pt));
    if (C.list.length) return;
    C.list = o.list || []; C.reactions = o.reactions || []; C.reads = o.reads || []; C.votes = o.votes || [];
    (o.plain || []).forEach(([id, v]) => { if (!C.plain.has(id)) C.plain.set(id, v); });
  } catch (e) { console.warn('sohbet önbelleği okunamadı', e); }
}
let saveT = null;
function saveCache() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try {
      const list = C.list.filter((m) => !m._out).slice(-CACHE_N);
      const ids = new Set(list.map((m) => m.id));
      const o = { list, reactions: C.reactions.filter((r) => ids.has(r.message_id)), reads: C.reads, votes: (C.votes || []).filter((v) => ids.has(v.message_id)),
        plain: list.filter((m) => C.plain.has(m.id) && !C.plain.get(m.id)?.err).map((m) => [m.id, C.plain.get(m.id)]) };
      const key = await cacheKey(); const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(o)));
      await cput(cacheId(), { iv, data });
    } catch (e) { console.warn('sohbet önbelleği yazılamadı', e); }
  }, 800);
}
export async function clearCache() { try { const db = await cdb(); db.transaction('c', 'readwrite').objectStore('c').clear(); } catch (_) { /* */ } }

// ------------------------------------------------------------------ sohbette arama (şifreli: telefonda çözülmüş mesajlarda aranır)
const SR = { older: [], done: false, q: '' };
const fold = (t) => (t || '').toLocaleLowerCase('tr-TR').replace(/[ıi̇]/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a');
function srText(m) { const p = C.plain.get(m.id) || {}; return m.kind === 'text' ? p.t || '' : m.kind === 'poll' ? p.poll?.q || '' : m.kind === 'location' ? p.loc?.name || '' : ''; }
function srSnippet(t, q) {
  const f = fold(t), i = f.indexOf(fold(q));
  if (i < 0) return esc(t.slice(0, 120));
  const a = Math.max(0, i - 40), b = Math.min(t.length, i + q.length + 70);
  return (a ? '…' : '') + esc(t.slice(a, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length, b)) + (b < t.length ? '…' : '');
}
async function loadOlderBatch() {
  const oldest = (SR.older[0] || C.list[0]);
  if (!oldest || SR.done) { SR.done = true; return 0; }
  const rows = await fetchPage(oldest.created_at, 300);
  if (rows.length < 300) SR.done = true;
  await Promise.all(rows.map(decrypt));
  SR.older = rows.concat(SR.older);
  return rows.length;
}
function openSearch() {
  openSheet(`${sheetHead('Sohbette ara')}
    <div class="sr-box">${svg('search')}<input class="input" id="sr-in" type="search" placeholder="Kelime yaz" autocomplete="off" enterkeyhint="search" value="${esc(SR.q)}"></div>
    <div id="sr-res"></div>`, () => {
    const inp = document.getElementById('sr-in');
    let tm = null;
    inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { SR.q = inp.value.trim(); drawSearch(); }, 150); });
    setTimeout(() => inp.focus(), 250);
    drawSearch();
  });
}
function drawSearch() {
  const box = document.getElementById('sr-res'); if (!box) return;
  const q = SR.q;
  if (q.length < 2) { box.innerHTML = '<p class="small sr-hint">En az 2 harf yaz. Arama telefonunda yapılır, mesajlar şifreli kalır.</p>'; return; }
  const fq = fold(q);
  const all = SR.older.concat(C.list).filter((m) => srText(m) && fold(srText(m)).includes(fq)).reverse();
  const more = !SR.done ? `<button class="btn block sr-more" id="sr-more">Daha eski mesajlarda ara</button>` : (SR.older.length ? '<p class="small sr-hint">Tüm mesajlar tarandı</p>' : '');
  box.innerHTML = (all.length ? `<p class="si-h">${all.length} sonuç</p>` + all.slice(0, 80).map((m) => `<button class="sr-row" data-sr="${m.id}">${avatar(nameOf(m.sender), m.sender)}
      <span class="grow"><span class="sr-top"><b>${esc(nameOf(m.sender))}</b><small>${fmt.short(new Date(m.created_at))}</small></span><span class="sr-t">${srSnippet(srText(m), q)}</span></span></button>`).join('')
    : `<p class="small sr-hint">“${esc(q)}” bulunamadı${SR.done ? '' : ' (son mesajlarda)'}</p>`) + more;
  box.querySelectorAll('[data-sr]').forEach((b) => b.onclick = () => jumpToMsg(b.dataset.sr));
  document.getElementById('sr-more')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Aranıyor…';
    try {
      let n = 0, tries = 0;
      do { n = await loadOlderBatch(); tries++; } while (!SR.done && tries < 4
        && !SR.older.some((m) => fold(srText(m)).includes(fold(SR.q))));
      drawSearch();
    } catch (er) { toast(errText(er)); btn.disabled = false; btn.textContent = 'Daha eski mesajlarda ara'; }
  });
}
async function jumpToMsg(id) {
  if (!C.list.some((m) => m.id === id)) {
    const i = SR.older.findIndex((m) => m.id === id);
    if (i < 0) return;
    const add = SR.older.slice(i); SR.older = SR.older.slice(0, i);
    C.list = add.concat(C.list);
    try {
      const r = await sb.from('message_reactions').select('*').in('message_id', add.map((m) => m.id));
      C.reactions = C.reactions.concat(r.data || []);
    } catch (_) { /* */ }
    drawList(false);
  }
  closeSheet();
  setTimeout(() => {
    const row = document.querySelector(`[data-msg="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.add('sr-hit'); setTimeout(() => row.classList.remove('sr-hit'), 2200);
  }, 280);
}

// ------------------------------------------------------------------ konum ve anket
const kindText = (m) => {
  const p = C.plain.get(m.id) || {};
  return m.kind === 'voice' ? '🎤 Sesli mesaj' : m.kind === 'snap' ? '📸 Anlık' : m.kind === 'location' ? `📍 ${p.loc?.name || 'Konum'}`
    : m.kind === 'poll' ? `📊 ${p.poll?.q || 'Anket'}` : '';
};
C.votes = [];
async function loadVotes(rows) {
  const want = rows.filter((m) => m && m.kind === 'poll').map((m) => m.id);
  if (!want.length) return;
  const { data } = await sb.from('poll_votes').select('message_id, user_id, opt').in('message_id', want);
  C.votes = (C.votes || []).filter((v) => !want.includes(v.message_id)).concat(data || []);
}
async function sendSealed(kind, plain, extra = {}) {
  const devs = await groupDevices();
  const s = await E.seal(E.enc(plain), devs);
  const row = { group_id: S.ctx.group_id, sender: me(), kind, iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys,
    reply_to: C.replyTo, mentions: [], ...extra };
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) throw error;
  C.plain.set(data.id, plain); C.keys.set(data.id, s.msgKey);
  if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
  C.replyTo = null; drawReply(); drawList(true); saveCache();
  return data;
}
function openAttach() {
  openSheet(`${sheetHead('Gönder')}<div class="att-grid">
    <button data-att="snap"><span style="background:#D65A31">${svg('camera')}</span>Anlık</button>
    <button data-att="loc"><span style="background:#1D9E75">${svg('pin')}</span>Konum</button>
    <button data-att="poll"><span style="background:#534AB7">${svg('poll')}</span>Anket</button></div>`, () => {
    document.querySelector('[data-att=snap]').onclick = () => { const sf = document.getElementById('snap-file'); closeSheet(); sf.value = ''; sf.click(); };
    document.querySelector('[data-att=loc]').onclick = () => { closeSheet(); setTimeout(locationFlow, 280); };
    document.querySelector('[data-att=poll]').onclick = () => pollSheet();
  });
}

// --- konum
async function placeName(lat, lng) {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=tr&lat=${lat}&lon=${lng}`, { signal: ctl.signal });
    clearTimeout(t);
    const j = await r.json(); const a = j.address || {};
    const name = j.name || a.amenity || a.shop || a.tourism || a.leisure || a.road || a.neighbourhood || a.suburb || a.village || a.town || '';
    const sub = [a.suburb || a.neighbourhood || a.village, a.town || a.city || a.county].filter((x, i, arr) => x && x !== name && arr.indexOf(x) === i).join(', ');
    return { name: name || 'Seçilen konum', sub };
  } catch (_) { return { name: 'Seçilen konum', sub: '' }; }
}
function locationFlow() {
  Anilar.pickLocation({ lat: null }, async ({ lat, lng }) => {
    setTimeout(() => locConfirm(lat, lng), 320);
  }, { title: 'Konum gönder', ok: 'Devam', autoHere: true });
}
async function locConfirm(lat, lng) {
  openSheet(`${sheetHead('Konum gönder')}
    <div class="loc-card prev">${mapBox(lat, lng)}</div>
    <div class="field" style="margin-top:12px"><label for="loc-name">Yer adı</label><input class="input" id="loc-name" maxlength="80" placeholder="Yer adı aranıyor…"></div>
    <button class="btn primary block big" id="loc-go">Gönder</button>`, async () => {
    paintMaps(document.querySelector('.sheet'));
    const inp = document.getElementById('loc-name');
    let sub = '';
    placeName(lat, lng).then((x) => { if (!inp.value) inp.value = x.name; sub = x.sub; inp.placeholder = 'Yer adı'; });
    document.getElementById('loc-go').onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      try { await sendSealed('location', { loc: { lat, lng, name: inp.value.trim() || 'Konum', sub } }); closeSheet(); }
      catch (er) { toast('Gönderilemedi: ' + errText(er)); btn.disabled = false; }
    };
  });
}
// Mini harita: sadece ekranda görününce karolar yüklenir (sohbet açılışını yavaşlatmaz)
const mapBox = (lat, lng) => `<div class="lmap" data-lat="${lat}" data-lng="${lng}"><span class="lpin">${svg('pin')}</span></div>`;
function paintMap(el) {
  if (el.dataset.done) return; el.dataset.done = '1';
  const lat = +el.dataset.lat, lng = +el.dataset.lng, z = 15, T = 256;
  const W = el.clientWidth || 240, H = el.clientHeight || 110;
  const n = 2 ** z, wx = ((lng + 180) / 360) * T * n;
  const r = (lat * Math.PI) / 180, wy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * T * n;
  const x0 = wx - W / 2, y0 = wy - H / 2;
  let html = '';
  for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + W) / T); tx++) {
    for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + H) / T); ty++) {
      html += `<img alt="" loading="lazy" style="left:${Math.round(tx * T - x0)}px;top:${Math.round(ty * T - y0)}px" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${ty}/${tx}">`;
    }
  }
  el.insertAdjacentHTML('afterbegin', html);
  el.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => im.remove()));
}
const mapIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { paintMap(e.target); mapIO.unobserve(e.target); }
}), { rootMargin: '200px' }) : null;
function paintMaps(root) {
  root?.querySelectorAll('.lmap:not([data-done])').forEach((el) => (mapIO ? mapIO.observe(el) : paintMap(el)));
}
function locBody(m, p) {
  const l = p.loc; if (!l) return '<div class="msg-text">📍 Konum</div>';
  const q = encodeURIComponent(l.name || 'Konum');
  return `<div class="loc-card">${mapBox(l.lat, l.lng)}
    <div class="loc-i"><b>${esc(l.name || 'Konum')}</b>${l.sub ? `<small>${esc(l.sub)}</small>` : ''}</div>
    <div class="loc-b"><a href="https://maps.apple.com/?daddr=${l.lat},${l.lng}&dirflg=d" target="_blank" rel="noopener">${svg('route')}Yol tarifi</a><a href="https://maps.apple.com/?ll=${l.lat},${l.lng}&q=${q}" target="_blank" rel="noopener">${svg('map')}Haritada aç</a></div></div>`;
}

// --- anket
function pollSheet() {
  const st = { opts: ['', ''], multi: false, ends: 0 };
  const endsAt = (k) => {
    if (!k) return null;
    if (k === 1) return new Date(Date.now() + 3600e3);
    if (k === 3) return new Date(Date.now() + 864e5);
    const d = new Date(); d.setHours(23, 59, 0, 0); return d <= new Date() ? new Date(Date.now() + 3600e3) : d;
  };
  const draw = () => `${sheetHead('Anket aç')}
    <div class="field"><label for="pl-q">Soru</label><input class="input" id="pl-q" maxlength="140" placeholder="Cumartesi nereye gidelim?"></div>
    <p class="section-title" style="margin:6px 0 6px">Seçenekler</p>
    <div id="pl-opts">${st.opts.map((o, i) => `<div class="pl-opt"><input class="input" data-po="${i}" maxlength="60" placeholder="${i + 1}. seçenek" value="${esc(o)}">${st.opts.length > 2 ? `<button class="icon-btn" data-pdel="${i}" aria-label="Seçeneği sil">${svg('x')}</button>` : ''}</div>`).join('')}</div>
    ${st.opts.length < 6 ? `<button class="btn block pl-add" id="pl-add">${svg('plus', 'class="ui-ic"')} Seçenek ekle</button>` : ''}
    <label class="pl-tg"><span>Birden fazla seçilebilir</span><input type="checkbox" id="pl-multi" ${st.multi ? 'checked' : ''}><i></i></label>
    <p class="section-title" style="margin:10px 0 6px">Bitiş</p>
    <div class="seg pl-ends">${[[0, 'Süresiz'], [1, '1 saat'], [2, 'Bu akşam'], [3, '1 gün']].map(([v, t]) => `<button data-pe="${v}" class="${st.ends === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <button class="btn primary block big" id="pl-go" style="margin-top:14px">Anketi gönder</button>`;
  const bind = () => {
    const sync = () => { document.querySelectorAll('[data-po]').forEach((x) => { st.opts[+x.dataset.po] = x.value; }); st.multi = document.getElementById('pl-multi').checked; };
    const redraw = () => { const q = document.getElementById('pl-q').value; sync(); const sh = document.querySelector('.sheet'); sh.innerHTML = '<div class="grab"></div>' + draw(); document.getElementById('pl-q').value = q; sh.querySelectorAll('[data-close]').forEach((b) => b.onclick = closeSheet); bind(); };
    document.getElementById('pl-add')?.addEventListener('click', () => { sync(); st.opts.push(''); redraw(); document.querySelector(`[data-po="${st.opts.length - 1}"]`)?.focus(); });
    document.querySelectorAll('[data-pdel]').forEach((b) => b.onclick = () => { sync(); st.opts.splice(+b.dataset.pdel, 1); redraw(); });
    document.querySelectorAll('[data-pe]').forEach((b) => b.onclick = () => { st.ends = +b.dataset.pe; document.querySelectorAll('[data-pe]').forEach((x) => x.classList.toggle('on', x === b)); });
    document.getElementById('pl-go').onclick = async (e) => {
      sync();
      const q = document.getElementById('pl-q').value.trim();
      const opts = st.opts.map((o) => o.trim()).filter(Boolean);
      if (!q) { toast('Soruyu yaz'); return; }
      if (opts.length < 2) { toast('En az 2 seçenek yaz'); return; }
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const ends = endsAt(st.ends);
        await sendSealed('poll', { poll: { q, opts } }, { poll_n: opts.length, poll_multi: st.multi, poll_ends: ends ? ends.toISOString() : null });
        closeSheet();
      } catch (er) { toast('Gönderilemedi: ' + errText(er)); btn.disabled = false; }
    };
  };
  openSheet(draw(), bind);
}
const pollClosed = (m) => !!m.poll_closed_at || (m.poll_ends && new Date(m.poll_ends) <= new Date());
function leftText(d) {
  const ms = new Date(d) - Date.now(); if (ms <= 0) return 'bitti';
  const h = Math.floor(ms / 3600e3), mn = Math.floor((ms % 3600e3) / 60e3);
  return h >= 24 ? `${Math.round(h / 24)} gün kaldı` : h ? `${h} sa ${mn} dk kaldı` : `${Math.max(1, mn)} dk kaldı`;
}
function pollBody(m, p) {
  const pl = p.poll; if (!pl) return '<div class="msg-text">📊 Anket</div>';
  const vs = (C.votes || []).filter((v) => v.message_id === m.id);
  const voters = new Set(vs.map((v) => v.user_id));
  const counts = pl.opts.map((_, i) => vs.filter((v) => v.opt === i).length);
  const max = Math.max(0, ...counts);
  const closed = pollClosed(m);
  const total = activeMembers().filter((x) => !isBot(x.user_id)).length;
  const meta = closed ? 'Anket bitti' : `${m.poll_multi ? 'Birden fazla seçilebilir' : 'Tek seçim'}${m.poll_ends ? ' · ' + leftText(m.poll_ends) : ''}`;
  return `<div class="poll" data-poll="${m.id}">
    <b class="pq">${esc(pl.q)}</b><span class="pm">${svg('poll')}${meta}</span>
    ${pl.opts.map((o, i) => {
      const mine = vs.some((v) => v.opt === i && v.user_id === me());
      const pct = voters.size ? Math.round((counts[i] / voters.size) * 100) : 0;
      const who = vs.filter((v) => v.opt === i).slice(0, 3).map((v) => avatar(nameOf(v.user_id), v.user_id)).join('');
      return `<button class="po ${mine ? 'on' : ''} ${closed && counts[i] === max && max ? 'win' : ''}" data-po="${i}" ${closed ? 'disabled' : ''}>
        <span class="po-r"><i class="po-c ${m.poll_multi ? 'sq' : ''}">${mine ? svg('check') : ''}</i><span class="po-t">${esc(o)}</span><span class="po-w">${who}</span><b>${counts[i]}</b></span>
        <span class="po-bar"><i style="width:${pct}%"></i></span></button>`;
    }).join('')}
    <div class="pf"><button class="pf-who" data-pwho="${m.id}">${voters.size}/${total} kişi oy verdi</button>${!closed && m.sender === me() ? `<button class="pf-end" data-pend="${m.id}">Bitir</button>` : ''}</div>
  </div>`;
}
async function votePoll(id, opt) {
  const m = C.list.find((x) => x.id === id); if (!m || pollClosed(m)) return;
  const cur = (C.votes || []).filter((v) => v.message_id === id && v.user_id === me()).map((v) => v.opt);
  let next;
  if (m.poll_multi) next = cur.includes(opt) ? cur.filter((x) => x !== opt) : cur.concat(opt);
  else next = cur.length === 1 && cur[0] === opt ? [] : [opt];
  const before = C.votes;
  C.votes = C.votes.filter((v) => !(v.message_id === id && v.user_id === me())).concat(next.map((o) => ({ message_id: id, user_id: me(), opt: o })));
  drawList(false); navigator.vibrate?.(8);
  try { await rpc('vote_poll', { p_msg: id, p_opts: next }); saveCache(); }
  catch (e) { C.votes = before; drawList(false); toast(errText(e)); }
}
function pollWho(id) {
  const m = C.list.find((x) => x.id === id); const pl = C.plain.get(id)?.poll; if (!m || !pl) return;
  const vs = (C.votes || []).filter((v) => v.message_id === id);
  const voted = new Set(vs.map((v) => v.user_id));
  const not = activeMembers().filter((x) => !isBot(x.user_id) && !voted.has(x.user_id));
  openSheet(`${sheetHead('Oylar')}<p class="pq" style="margin:-4px 0 10px">${esc(pl.q)}</p>
    ${pl.opts.map((o, i) => { const us = vs.filter((v) => v.opt === i); return `<p class="si-h">${esc(o)} · ${us.length}</p>${us.map((v) => `<div class="si-row">${avatar(nameOf(v.user_id), v.user_id)}<span class="grow">${esc(nameOf(v.user_id))}</span></div>`).join('') || '<p class="small si-empty">Oy yok</p>'}`; }).join('')}
    ${not.length ? `<p class="si-h">Oy vermedi · ${not.length}</p>${not.map((x) => `<div class="si-row dim">${avatar(x.display_name, x.user_id)}<span class="grow">${esc(x.display_name)}</span></div>`).join('')}` : ''}`);
}

async function decrypt(m) {
  if (!m || m.kind === 'system') return;
  if (C.plain.has(m.id) && !C.plain.get(m.id)?.err && ((m.kind !== 'voice' && m.kind !== 'snap') || C.keys.has(m.id))) return;
  if (!dev) return;
  try {
    const r = await E.open(m, dev);
    if (!r) { C.plain.set(m.id, { err: 'locked' }); return; }
    C.plain.set(m.id, E.dec(r.bytes));
    C.keys.set(m.id, r.key);
  } catch (e) { C.plain.set(m.id, { err: 'bad' }); }
}

async function devicesFor(userIds) {
  const { data, error } = await sb.from('devices').select('id, user_id, public_key').in('user_id', userIds);
  if (error) throw error;
  const list = data || [];
  if (!list.some((d) => d.id === dev.id)) list.push({ id: dev.id, user_id: me(), public_key: dev.pub });
  return list;
}

async function groupDevices() {
  if (C.devices && Date.now() - C.devicesAt < 60000) return C.devices;
  const ids = activeMembers().map((m) => m.user_id);
  const { data, error } = await sb.from('devices').select('id, user_id, public_key').in('user_id', ids);
  if (error) throw error;
  C.devices = data || []; C.devicesAt = Date.now();
  if (!C.devices.some((d) => d.id === dev.id)) C.devices.push({ id: dev.id, user_id: me(), public_key: dev.pub });
  return C.devices;
}

function subscribe() {
  if (C.channel) sb.removeChannel(C.channel);
  C.channel = sb.channel('sohbet-' + S.ctx.group_id, { config: { broadcast: { self: false } } })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${S.ctx.group_id}` }, async ({ new: m }) => {
      if (m.game_id || m.tournament_id) { gameChatIncoming(m); return; }
      if (C.list.some((x) => x.id === m.id)) return;
      await decrypt(m);
      C.list.push(m);
      C.typing.delete(m.sender);
      drawList(nearBottom()); drawTyping(); saveCache();
      if (document.visibilityState === 'visible') markRead();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'snap_views' }, async () => { await loadSnapViews(); drawList(false); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `group_id=eq.${S.ctx.group_id}` }, async ({ new: m }) => {
      const i = C.list.findIndex((x) => x.id === m.id); if (i < 0) return;
      const changed = m.ciphertext && m.ciphertext !== C.list[i].ciphertext;
      C.list[i] = { ...C.list[i], ...m };
      if (changed) { C.plain.delete(m.id); await decrypt(C.list[i]); }
      drawList(false);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old }) => {
      C.list = C.list.filter((x) => x.id !== old.id); drawList(false);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, async () => {
      const ids = C.list.map((m) => m.id);
      if (!ids.length) return;
      const r = await sb.from('message_reactions').select('*').in('message_id', ids);
      C.reactions = r.data || []; drawList(false);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, async () => {
      await loadVotes(C.list); drawList(false);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads' }, async () => {
      const rd = await sb.from('chat_reads').select('*').eq('group_id', S.ctx.group_id);
      C.reads = rd.data || []; drawList(false);
    })
    .on('broadcast', { event: 'pin' }, () => loadPin())
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!payload?.uid || payload.uid === me()) return;
      C.typing.set(payload.uid, Date.now()); drawTyping();
      setTimeout(drawTyping, 3200);
    })
    .subscribe();
}

let readT;
function markRead() {
  clearTimeout(readT);
  readT = setTimeout(async () => {
    try { await rpc('mark_read'); S.unreadChat = false; S.unreadCount = 0; updateTabDots(); } catch (_) { /* */ }
  }, 600);
}

// ------------------------------------------------------------------ çizim
const nearBottom = () => { const l = document.getElementById('chat-list'); return !l || l.scrollHeight - l.scrollTop - l.clientHeight < 140; };
const dayKey = (d) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Europe/Istanbul' }).format(d);

function drawList(scroll) {
  const l = document.getElementById('chat-list');
  if (!l) return;
  if (!C.list.length) {
    l.innerHTML = `<div class="empty" style="padding:60px 20px">${ART.chat}<b style="color:var(--ink)">Sohbet şifreli</b>
      <span>Mesajlar telefonlarınızda şifrelenir; sunucuda kimse okuyamaz. İlk mesajı sen yaz.</span></div>`;
    return;
  }
  let html = ''; let lastDay = '';
  const myLast = [...C.list].reverse().find((m) => m.sender === me() && m.kind !== 'system');
  // Aynı kişinin art arda (5 dk içinde) mesajları gruplanır: isim ilkinde, yuvarlak ve saat sonuncusunda
  const same = (a, b) => a && b && a.kind !== 'system' && b.kind !== 'system' && a.sender === b.sender
    && dayKey(new Date(a.created_at)) === dayKey(new Date(b.created_at))
    && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 5 * 60 * 1000;
  C.list.forEach((m, i) => {
    const d = new Date(m.created_at);
    const dk = dayKey(d);
    if (dk !== lastDay) { html += `<div class="day-sep"><span>${esc(dk)}</span></div>`; lastDay = dk; }
    html += m.kind === 'system' ? systemCard(m) : bubble(m, m === myLast, { first: !same(C.list[i - 1], m), last: !same(m, C.list[i + 1]) });
  });
  html += C.outbox.map((o) => `<div class="msg mine g-first g-last pending" data-out="${o.id}"><div class="msg-col">
      <div class="bubble"><div class="msg-text">${linkify(esc(o.text))}</div></div>
      <span class="msg-time">${svg('clock', 'style="width:12px;height:12px;vertical-align:-2px"')} Bekliyor · internet gelince gidecek</span></div></div>`).join('');
  l.innerHTML = html;
  bindList(l);
  l.querySelectorAll('[data-out]').forEach((el) => el.onclick = () => {
    if (!confirm('Bu mesaj gönderilmesin mi?')) return;
    C.outbox = C.outbox.filter((o) => o.id !== el.dataset.out); saveOutbox(); drawList(false);
  });
  if (scroll) l.scrollTop = l.scrollHeight;
}

function systemCard(m) {
  const p = m.payload || {};
  if (p.type === 'event') {
    const mine = S.rsvps?.find((r) => r.event_id === p.event_id && r.user_id === me())?.answer;
    return `<div class="sys-card"><span class="sys-k">YENİ ETKİNLİK</span>
      <div class="sys-row"><div><b>${esc(p.title)}</b><div class="small">${esc(fmt.short(new Date(p.starts_at)))}${p.place ? ' · ' + esc(p.place) : ''}</div></div>
      ${mine === 'yes' ? '<span class="small" style="color:var(--ok);font-weight:700">✓ Geliyorsun</span>'
        : `<button class="btn small primary" data-sys-rsvp="${p.event_id}">Geliyorum</button>`}</div></div>`;
  }
  if (p.type === 'album') {
    const n = +p.count || 0;
    const th = (p.thumbs || []).slice(0, 4);
    // Eski kartlarda küçük resim kayıtlı değil: yer tutucu koy, resimleri sonradan albümden bul
    const k = th.length || Math.min(Math.max(n, 1), 4);
    const tiles = Array.from({ length: k }, (_, i) => `<button class="sys-ph nosave" data-sys-ph="${m.id}" data-i="${i}" ${th[i] ? `data-th="${esc(th[i])}"` : 'data-old="1"'} aria-label="Fotoğraf ${i + 1}">${i === 3 && n > 4 ? `<b>+${n - 3}</b>` : ''}</button>`).join('');
    return `<div class="sys-card"><div class="sys-row">${svg('img')}<span style="flex:1">${p.loose ? `${n} yeni fotoğraf eklendi` : `<b>${esc(p.title)}</b> albümüne ${n} fotoğraf eklendi`}</span></div>
      <div class="sys-phs n${k}">${tiles}</div>
      ${p.loose ? '' : `<button class="link-btn" data-sys-album="${p.album_id}">Albüme git ${svg('chev')}</button>`}</div>`;
  }
  if (p.type === 'game') {
    return `<div class="sys-card"><div class="sys-row">${svg('trophy')}<span style="flex:1">${esc(p.text)}</span></div></div>`;
  }
  return '';
}

function bubble(m, isMyLast, grp = { first: true, last: true }) {
  const mine = m.sender === me();
  const p = C.plain.get(m.id) || {};
  const time = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(m.created_at));
  let body;
  if (p.err === 'locked') body = `<span class="locked">${svg('lock')}Bu mesaj, bu cihaz kaydedilmeden önce gönderilmiş.</span>`;
  else if (p.err) body = `<span class="locked">${svg('lock')}Mesaj çözülemedi.</span>`;
  else if (m.kind === 'snap') body = snapBody(m);
  else if (m.kind === 'location') body = locBody(m, p);
  else if (m.kind === 'poll') body = pollBody(m, p);
  else if (m.kind === 'voice') body = `<div class="voice" data-voice="${m.id}"><button class="voice-play" aria-label="Oynat">${svg('play')}</button>
      <div class="voice-bar"><i></i></div><span class="voice-t">${fmtDur(m.duration_ms)}</span><button class="voice-speed" aria-label="Hız">${voiceSpeed()}</button></div>`;
  else body = `<div class="msg-text">${linkify(esc(p.t || ''))}</div>`;
  let quote = '';
  if (m.reply_to) {
    const q = C.list.find((x) => x.id === m.reply_to);
    const qp = q ? C.plain.get(q.id) : null;
    const qt = !q ? 'Silinmiş mesaj' : kindText(q) || (qp?.t ? qp.t.slice(0, 90) : '🔒');
    quote = `<div class="quote"><b>${esc(q ? nameOf(q.sender) : '')}</b>${esc(qt)}</div>`;
  }
  const rs = C.reactions.filter((r) => r.message_id === m.id);
  const groups = {};
  rs.forEach((r) => { groups[r.emoji] = (groups[r.emoji] || 0) + 1; });
  const rx = Object.keys(groups).length ? `<div class="rx" data-rxm="${m.id}">${Object.entries(groups).map(([e, n]) => ((on) => `<span data-rx="${e}" class="${on ? 'on' : ''}">${e}${n > 1 ? `<b>${n}</b>` : ''}</span>`)(rs.some((r) => r.user_id === me() && r.emoji === e))).join('')}</div>` : '';
  let seen = '';
  const nRead = mine ? C.reads.filter((r) => r.user_id !== me() && new Date(r.last_read_at) >= new Date(m.created_at)).length : 0;
  if (mine && isMyLast) seen = nRead ? `${nRead} kişi gördü` : 'gönderildi';
  const edited = m.edited_at ? 'düzenlendi · ' : '';
  const tick = mine ? `<i class="tk ${nRead ? 'read' : ''}">${nRead ? '✓✓' : '✓'}</i>` : '';
  const stamp = `<span class="in-time">${edited}${time}${tick}</span>`;
  const card = m.kind === 'location' || m.kind === 'poll';
  return `<div class="msg ${mine ? 'mine' : ''} ${grp.first ? 'g-first' : 'g-cont'} ${grp.last ? 'g-last' : 'g-more'}" data-msg="${m.id}">
    ${mine ? '' : grp.last ? avatar(nameOf(m.sender), m.sender) : '<span class="av-sp"></span>'}
    <div class="msg-col">
      ${mine || !grp.first ? '' : `<span class="msg-name">${esc(nameOf(m.sender).split(' ')[0])}</span>`}
      <div class="b-wrap ${rx ? 'has-rx' : ''}"${rx ? ` style="--rxw:${rxWidth(groups)}px"` : ''}><div class="bubble ${card ? 'b-card' : ''} ${m.kind === 'voice' ? 'b-voice' : ''}">${quote}${body}${card ? `<div class="card-time">${stamp}</div>` : stamp}</div>${rx}</div>
      ${seen ? `<span class="msg-time seen-t">${seen}</span>` : ''}
    </div></div>`;
}
const voiceSpeed = () => { try { return localStorage.getItem('tayfa-ses-hizi') || '1x'; } catch (_) { return '1x'; } };
const fmtDur = (ms) => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const linkify = (h) => h.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
  .replace(/@([\wçğıöşüÇĞİÖŞÜ]+)/g, '<b class="mention">@$1</b>');

function startReply(id) {
  C.replyTo = id; drawReply();
  document.getElementById('msg-in')?.focus();
}
function bindList(l) {
  paintMaps(l);
  l.querySelectorAll('[data-poll] [data-po]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); votePoll(b.closest('[data-poll]').dataset.poll, +b.dataset.po); });
  l.querySelectorAll('[data-pwho]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); pollWho(b.dataset.pwho); });
  l.querySelectorAll('[data-pend]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    if (!confirm('Anket bitirilsin mi? Bundan sonra oy verilemez.')) return;
    try { await rpc('close_poll', { p_msg: b.dataset.pend }); const m = C.list.find((x) => x.id === b.dataset.pend); if (m) m.poll_closed_at = new Date().toISOString(); drawList(false); }
    catch (er) { toast(errText(er)); }
  });
  l.querySelectorAll('[data-msg]').forEach((el) => {
    let t = null, x0 = null, y0 = 0, dx = 0, swiping = false, ic = null;
    const cancel = () => { if (t) { clearTimeout(t); t = null; } };
    el.addEventListener('touchstart', (e) => {
      const p = e.touches[0];
      x0 = p.clientX < 24 ? null : p.clientX; y0 = p.clientY; dx = 0; swiping = false; // kenardan kaydırma = geri
      t = setTimeout(() => { t = null; if (!swiping) msgMenu(el.dataset.msg); }, 450);
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      const p = e.touches[0];
      if (Math.abs(p.clientY - y0) > 8 || Math.abs(p.clientX - (x0 ?? p.clientX)) > 8) cancel();
      if (x0 == null) return;
      dx = p.clientX - x0;
      if (!swiping && Math.abs(p.clientY - y0) > 14) { x0 = null; return; }
      if (Math.abs(dx) > 6 && e.cancelable) e.preventDefault(); // sadece mesaj kaysın, ekran yerinde kalsın
      if (dx > 10) {
        if (!swiping) { swiping = true; el.classList.add('swiping'); ic = document.createElement('span'); ic.className = 'swipe-ic'; ic.innerHTML = svg('reply'); el.prepend(ic); }
        const d = Math.min(70, dx);
        el.style.transform = `translateX(${d}px)`;
        ic.style.opacity = String(Math.min(1, d / 55));
      } else if (dx < -10 && el.classList.contains('mine')) { // kendi mesajı sola: kimler gördü
        if (!swiping) { swiping = true; el.classList.add('swiping'); ic = document.createElement('span'); ic.className = 'swipe-ic seen-ic'; ic.innerHTML = svg('eye'); el.append(ic); }
        const d = Math.min(70, -dx);
        el.style.transform = `translateX(${-d}px)`;
        ic.style.opacity = String(Math.min(1, d / 55));
      }
    }, { passive: false });
    const end = () => {
      cancel();
      if (swiping) {
        el.classList.remove('swiping'); el.style.transform = ''; ic?.remove(); ic = null;
        if (dx >= 55) { navigator.vibrate?.(10); startReply(el.dataset.msg); }
        else if (dx <= -55 && el.classList.contains('mine')) { navigator.vibrate?.(10); seenInfo(el.dataset.msg); }
      }
      x0 = null; swiping = false;
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); msgMenu(el.dataset.msg); });
  });
  l.querySelectorAll('[data-voice]').forEach((el) => bindVoice(el));
  l.querySelectorAll('[data-snap]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); openSnap(b.dataset.snap); });
  l.querySelectorAll('[data-msg] .rx').forEach((b) => b.onclick = (e) => {
    e.stopPropagation(); showWho(b, C.reactions.filter((r) => r.message_id === b.closest('[data-msg]').dataset.msg));
  });
  l.querySelectorAll('[data-sys-rsvp]').forEach((b) => b.onclick = async () => {
    try { await rpc('set_rsvp', { p_event: b.dataset.sysRsvp, p_answer: 'yes' }); await loadData(); drawList(false); toast('Katılımın kaydedildi'); }
    catch (e) { toast(errText(e)); }
  });
  l.querySelectorAll('[data-sys-album]').forEach((b) => b.onclick = () => route('#album/' + b.dataset.sysAlbum));
  l.querySelectorAll('[data-sys-ph]').forEach((b) => b.onclick = () => {
    const m = C.list.find((x) => x.id === b.dataset.sysPh); const p = m?.payload || {};
    Anilar.openNew({ ids: p.photos, album: p.album_id, count: p.count, ts: p.ts, start: +b.dataset.i || 0 });
  });
  // Eski fotoğraf kartları: yükleme anına kadarki son fotoğrafları bul
  const olds = [...new Set([...l.querySelectorAll('[data-old]')].map((b) => b.dataset.sysPh))];
  olds.forEach(async (mid) => {
    const m = C.list.find((x) => x.id === mid); const p = m?.payload; if (!p || p._loading) return;
    p._loading = true;
    try {
      const until = new Date(new Date(m.created_at).getTime() + 2 * 60000).toISOString();
      const r = await sb.from('photos').select('id, thumb_path').eq('album_id', p.album_id).lte('created_at', until)
        .order('created_at', { ascending: false }).limit(Math.min(+p.count || 4, 24));
      const list = (r.data || []).reverse();
      if (!list.length) return;
      p.photos = list.map((x) => x.id); p.thumbs = list.slice(0, 4).map((x) => x.thumb_path);
      const url = await Anilar.thumbUrls(p.thumbs);
      document.querySelectorAll(`[data-sys-ph="${mid}"][data-old]`).forEach((b) => {
        const t = p.thumbs[+b.dataset.i];
        if (t) { b.dataset.th = t; b.style.backgroundImage = `url('${url(t)}')`; b.removeAttribute('data-old'); }
      });
    } catch (_) { /* */ }
  });
  const ths = [...l.querySelectorAll('[data-th]')].filter((b) => !b.style.backgroundImage);
  if (ths.length) Anilar.thumbUrls(ths.map((b) => b.dataset.th)).then((url) => ths.forEach((b) => { b.style.backgroundImage = `url('${url(b.dataset.th)}')`; })).catch(() => {});
}

function drawTyping() {
  const el = document.getElementById('chat-typing'); if (!el) return;
  const now = Date.now();
  const who = [...C.typing.entries()].filter(([, t]) => now - t < 3000).map(([u]) => nameOf(u));
  el.textContent = who.length ? `${who.join(', ')} yazıyor…` : '';
}

// ------------------------------------------------------------------ sabitlenmiş mesaj
C.pin = null;
async function loadPin() {
  try {
    const r = await rpc('chat_pin');
    const id = r?.message || null;
    if (!id) { C.pin = null; drawPin(); return; }
    let m = C.list.find((x) => x.id === id);
    if (!m) {
      const q = await sb.from('messages').select('*').eq('id', id).maybeSingle();
      m = q.data;
      if (m) await decrypt(m);
    }
    C.pin = m ? { m, by: r.by } : null;
  } catch (e) { console.warn(e); C.pin = null; }
  drawPin();
}
function drawPin() {
  const el = document.getElementById('pin-bar'); if (!el) return;
  if (!C.pin) { el.innerHTML = ''; return; }
  const m = C.pin.m; const p = C.plain.get(m.id) || {};
  const t = kindText(m) || p.t || '🔒 Şifreli mesaj';
  el.innerHTML = `<span class="ic">${svg('pinIt')}</span><span class="grow"><small>SABİT MESAJ · ${esc(nameOf(m.sender))}</small><span class="t">${esc(t)}</span></span>`;
  el.onclick = () => {
    const row = document.querySelector(`[data-msg="${m.id}"]`);
    if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.querySelector('.bubble')?.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 500 }); }
    else toast('Bu mesaj eski mesajlar arasında');
  };
}
async function setPin(id) {
  try {
    await rpc('pin_message', { p_message: id });
    C.channel?.send({ type: 'broadcast', event: 'pin', payload: {} });
    await loadPin();
    toast(id ? 'Mesaj sabitlendi' : 'Sabitleme kaldırıldı');
  } catch (e) { toast(errText(e)); }
}

// ------------------------------------------------------------------ mesaj menüsü
function msgMenu(id) {
  const m = C.list.find((x) => x.id === id); if (!m) return;
  const p = C.plain.get(id) || {};
  const myR = C.reactions.find((r) => r.message_id === id && r.user_id === me())?.emoji;
  const who = C.reactions.filter((r) => r.message_id === id).map((r) => `${r.emoji} ${esc(nameOf(r.user_id))}`).join(' · ');
  const lock = rxLocked(C.reactions.find((r) => r.message_id === id && r.user_id === me()));
  openSheet(`${lock ? `<p class="small rx-lock">${svg('lock')}İfaden ${myR} kilitlendi · bir dakika geçince değiştirilemez</p>`
    : `<div class="emoji-row">${quickEmojis().map((e) => `<button class="${myR === e ? 'on' : ''}" data-emo="${e}">${e}</button>`).join('')}<button class="emo-more" id="emo-more" aria-label="Daha fazla emoji">${svg('plus')}</button></div>`}
    ${who ? `<p class="small" style="text-align:center">${who}</p>` : ''}
    <button class="btn block" id="mm-reply">${svg('reply')}Yanıtla</button>
    <button class="btn block" id="mm-pin">${svg('pinIt')}${C.pin?.m?.id === id ? 'Sabitlemeyi kaldır' : 'Sabitle'}</button>
    ${p.t ? `<button class="btn block" id="mm-copy">${svg('copy')}Kopyala</button>` : ''}
    ${canEdit(m) ? `<button class="btn block" id="mm-edit">${svg('edit')}Düzenle <small style="font-weight:500;color:var(--sub)">· ${editLeft(m)} dk içinde, bir kez</small></button>` : ''}
    ${m.sender === me() || isAdmin() ? `<button class="btn block danger" id="mm-del">${svg('trash')}Herkesten sil</button>` : ''}`, () => {
    document.querySelectorAll('[data-emo]').forEach((b) => b.onclick = () => { closeSheet(); emoUsed(b.dataset.emo); setReaction(id, b.dataset.emo); });
    document.getElementById('emo-more')?.addEventListener('click', () => emojiPicker((e) => setReaction(id, e), myR));
    document.getElementById('mm-reply').onclick = () => { closeSheet(); startReply(id); };
    document.getElementById('mm-pin').onclick = () => { closeSheet(); setPin(C.pin?.m?.id === id ? null : id); };
    document.getElementById('mm-edit')?.addEventListener('click', () => { closeSheet(); startEdit(id); });
    document.getElementById('mm-copy')?.addEventListener('click', async () => { closeSheet(); try { await navigator.clipboard.writeText(p.t); toast('Kopyalandı'); } catch (_) { /* */ } });
    document.getElementById('mm-del')?.addEventListener('click', async () => {
      closeSheet();
      try {
        const path = await rpc('delete_message', { p_message: id });
        if (path) await sb.storage.from('chat').remove([path]);
        C.list = C.list.filter((x) => x.id !== id); drawList(false);
      } catch (e) { toast(errText(e)); }
    });
  });
}

// Düzenleme: kendi yazı mesajın, 5 dk içinde, bir kez
const EDIT_MS = 5 * 60 * 1000;
function canEdit(m) {
  return m && m.sender === me() && m.kind === 'text' && !m.game_id && !m.edited_at && C.plain.get(m.id)?.t
    && Date.now() - new Date(m.created_at).getTime() < EDIT_MS;
}
const editLeft = (m) => Math.max(1, Math.ceil((EDIT_MS - (Date.now() - new Date(m.created_at).getTime())) / 60000));
function startEdit(id) {
  const m = C.list.find((x) => x.id === id); if (!canEdit(m)) { toast('Bu mesaj artık düzenlenemez'); return; }
  C.editing = id; C.replyTo = null;
  const inp = document.getElementById('msg-in'); if (!inp) return;
  inp.value = C.plain.get(id).t; inp.dispatchEvent(new Event('input'));
  drawReply(); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
}
async function saveEdit(text) {
  const id = C.editing; const m = C.list.find((x) => x.id === id);
  C.editing = null; drawReply();
  if (!m) return;
  if (text === C.plain.get(id)?.t) return; // değişmedi
  if (!canEdit(m)) { toast('Düzenleme süresi doldu'); return; }
  const devs = await groupDevices();
  const s = await E.seal(E.enc({ t: text }), devs);
  await rpc('edit_message', { p_message: id, p_iv: s.iv, p_ciphertext: s.ciphertext, p_epk: s.epk, p_keys: s.keys, p_mentions: mentionsIn(text) });
  C.plain.set(id, { t: text }); C.keys.set(id, s.msgKey);
  Object.assign(m, { iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys, edited_at: new Date().toISOString() });
  drawList(false);
}

function drawReply() {
  const el = document.getElementById('reply-bar'); if (!el) return;
  if (C.editing) {
    el.innerHTML = `<div class="reply-bar edit">${svg('edit', 'style="width:16px;height:16px;color:var(--accent);flex-shrink:0"')}<div style="flex:1;min-width:0"><b>Mesajı düzenliyorsun</b><span>Bir kez düzenlenebilir, herkes "düzenlendi" görür</span></div>
      <button class="icon-btn" style="width:34px;height:34px;border:none" id="reply-x" aria-label="Düzenlemeyi iptal et">${svg('x')}</button></div>`;
    document.getElementById('reply-x').onclick = () => {
      C.editing = null; drawReply();
      const inp = document.getElementById('msg-in'); if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input')); }
    };
    return;
  }
  if (!C.replyTo) { el.innerHTML = ''; return; }
  const q = C.list.find((x) => x.id === C.replyTo); const qp = q && C.plain.get(q.id);
  el.innerHTML = `<div class="reply-bar">${svg('reply', 'style="width:16px;height:16px;color:var(--accent);flex-shrink:0"')}<div style="flex:1;min-width:0"><b>Yanıtlanıyor: ${esc(q?.sender === me() ? 'kendi mesajın' : nameOf(q?.sender))}</b>
    <span>${esc((q && kindText(q)) || (qp?.t || '').slice(0, 80))}</span></div>
    <button class="icon-btn" style="width:34px;height:34px;border:none" id="reply-x" aria-label="Yanıtı iptal et">${svg('x')}</button></div>`;
  document.getElementById('reply-x').onclick = () => { C.replyTo = null; drawReply(); };
}

// ------------------------------------------------------------------ yazma ve gönderme
let typingSent = 0;
function bindComposer() {
  const sf = document.getElementById('snap-file');
  document.getElementById('snap-btn').onclick = () => openAttach();
  sf.onchange = () => { const f = sf.files?.[0]; if (f) snapPreview(f); };
  const inp = document.getElementById('msg-in');
  const btn = document.getElementById('send-btn');
  if (!inp) return;
  const setBtn = () => {
    const has = inp.value.trim().length > 0;
    btn.innerHTML = svg(has ? 'send' : 'mic');
    btn.setAttribute('aria-label', has ? 'Gönder' : 'Sesli mesaj için basılı tut');
    btn.classList.toggle('send', has);
  };
  inp.addEventListener('input', () => {
    inp.style.height = 'auto'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px';
    setBtn(); drawMentions(inp);
    if (Date.now() - typingSent > 2000 && C.channel) {
      typingSent = Date.now();
      C.channel.send({ type: 'broadcast', event: 'typing', payload: { uid: me() } });
    }
  });
  inp.addEventListener('focus', () => setTimeout(() => { const l = document.getElementById('chat-list'); if (l) l.scrollTop = l.scrollHeight; }, 300));
  btn.addEventListener('click', () => { if (inp.value.trim()) sendText(); });
  bindRecorder(btn, () => !inp.value.trim());
}

function drawMentions(inp) {
  const bar = document.getElementById('mention-bar');
  const m = inp.value.slice(0, inp.selectionStart).match(/@([\wçğıöşüÇĞİÖŞÜ]*)$/);
  if (!m) { bar.innerHTML = ''; return; }
  const q = m[1].toLocaleLowerCase('tr-TR');
  const list = activeMembers().filter((x) => x.user_id !== me() && x.display_name.toLocaleLowerCase('tr-TR').startsWith(q));
  bar.innerHTML = list.map((x) => `<button data-men="${esc(x.display_name)}">${avatar(x.display_name, x.user_id)}${esc(x.display_name)}</button>`).join('');
  bar.querySelectorAll('[data-men]').forEach((b) => b.onclick = () => {
    const pos = inp.selectionStart;
    const before = inp.value.slice(0, pos).replace(/@([\wçğıöşüÇĞİÖŞÜ]*)$/, '@' + b.dataset.men.split(' ')[0] + ' ');
    inp.value = before + inp.value.slice(pos);
    inp.focus(); inp.setSelectionRange(before.length, before.length);
    bar.innerHTML = ''; inp.dispatchEvent(new Event('input'));
  });
}

function mentionsIn(text) {
  return activeMembers().filter((x) => x.user_id !== me() && new RegExp('@' + x.display_name.split(' ')[0] + '(?![\\wçğıöşü])', 'i').test(text)).map((x) => x.user_id);
}

async function sendText() {
  const inp = document.getElementById('msg-in');
  const text = inp.value.trim(); if (!text) return;
  inp.value = ''; inp.dispatchEvent(new Event('input'));
  if (C.editing) {
    try { await saveEdit(text); } catch (e) { toast('Düzenlenemedi: ' + errText(e)); }
    return;
  }
  if (!navigator.onLine) { queueOut(text); return; }
  try {
    const devs = await groupDevices();
    const s = await E.seal(E.enc({ t: text }), devs);
    const row = { group_id: S.ctx.group_id, sender: me(), kind: 'text', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys,
      reply_to: C.replyTo, mentions: mentionsIn(text) };
    const { data, error } = await sb.from('messages').insert(row).select().single();
    if (error) throw error;
    C.plain.set(data.id, { t: text }); C.keys.set(data.id, s.msgKey);
    if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
    C.replyTo = null; drawReply(); drawList(true);
  } catch (e) {
    if (isNetErr(e)) { queueOut(text); return; }
    inp.value = text; inp.dispatchEvent(new Event('input')); toast('Gönderilemedi: ' + errText(e));
  }
}

// ------------------------------------------------------------------ internet yokken yazılanlar: bağlantı gelince sırayla gider
const isNetErr = (e) => !navigator.onLine || /fetch|network|abort|load failed|timeout|geç cevap/i.test(String(e?.message || e));
const outKey = () => 'tayfa-giden-' + me() + gsuf();
function saveOutbox() { try { localStorage.setItem(outKey(), JSON.stringify(C.outbox)); } catch (_) { /* */ } }
function loadOutbox() { try { C.outbox = JSON.parse(localStorage.getItem(outKey()) || '[]'); } catch (_) { C.outbox = []; } }
function queueOut(text) {
  C.outbox.push({ id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, replyTo: C.replyTo, mentions: mentionsIn(text) });
  saveOutbox(); C.replyTo = null; drawReply(); drawList(true);
  toast('İnternet yok, mesaj bağlantı gelince gönderilecek');
}
let flushing = false;
async function flushOutbox() {
  if (flushing || !C.outbox.length || !navigator.onLine || !dev) return;
  flushing = true;
  try {
    while (C.outbox.length) {
      const o = C.outbox[0];
      const devs = await groupDevices();
      const s = await E.seal(E.enc({ t: o.text }), devs);
      const row = { group_id: S.ctx.group_id, sender: me(), kind: 'text', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys,
        reply_to: o.replyTo || null, mentions: o.mentions || [] };
      const { data, error } = await sb.from('messages').insert(row).select().single();
      if (error) throw error;
      C.plain.set(data.id, { t: o.text }); C.keys.set(data.id, s.msgKey);
      C.outbox.shift(); saveOutbox();
      if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
      drawList(true);
    }
  } catch (e) { console.warn('bekleyen mesaj gönderilemedi', e); }
  flushing = false;
}
window.addEventListener('online', () => setTimeout(flushOutbox, 800));
setInterval(() => { if (C.mounted && C.outbox.length) flushOutbox(); }, 20000);

// ------------------------------------------------------------------ sesli mesaj
let recEndedAt = 0;
// Güvenlik ağı: kayıt yapılmıyorken "kayıt" kilidi kalırsa (dokunmalar engellenir, yazılamaz) hemen aç
function unstickRecording() {
  if (document.body.classList.contains('recording') && !document.querySelector('.round-btn.rec')) {
    if (!unstickRecording.since) unstickRecording.since = Date.now();
    if (Date.now() - unstickRecording.since > 1200) {
      document.body.classList.remove('recording');
      document.querySelectorAll('.round-btn.armed').forEach((b) => b.classList.remove('armed'));
      unstickRecording.since = 0;
    }
  } else unstickRecording.since = 0;
}
setInterval(unstickRecording, 500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { document.body.classList.remove('recording'); } });
// Kayıt bittikten hemen sonra gelen sahte dokunmaları yut
document.addEventListener('click', (e) => {
  if (Date.now() - recEndedAt < 600 && !e.target.closest?.('.voice-play, textarea, input')) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener('touchstart', (e) => {
  if (e.target.closest?.('textarea, input') && document.body.classList.contains('recording') && !document.querySelector('.round-btn.rec')) {
    document.body.classList.remove('recording');
  }
}, { capture: true, passive: true });
function bindRecorder(btn, canRecord, onDone = sendVoice) {
  let rec = null, chunks = [], t0 = 0, timer = null, y0 = 0, cancelled = false, stream = null, pressed = false;
  const bar = () => document.getElementById('rec-bar');
  const endUi = (recorded) => {
    bar()?.classList.add('hidden');
    btn.classList.remove('rec', 'armed');
    if (recorded) recEndedAt = Date.now();
    setTimeout(() => document.body.classList.remove('recording'), 450); // parmağı kaldırınca altta kalana dokunulmuş sayılmasın
  };
  const stop = (send) => {
    if (!rec) { if (btn.classList.contains('armed')) endUi(); return; } // kayıt hiç başlamadıysa (ör. Gönder) dokunma
    cancelled = !send;
    clearInterval(timer);
    try { rec.stop(); } catch (_) { /* */ }
    endUi(true);
  };
  // iPhone: uzun basışta metin seçme / büyüteç / menü çıkmasın
  btn.addEventListener('touchstart', (e) => { if (canRecord()) e.preventDefault(); }, { passive: false });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('pointerdown', async (e) => {
    if (!canRecord()) return;
    e.preventDefault();
    pressed = true;
    btn.classList.add('armed');
    try { btn.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    document.body.classList.add('recording');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Bu cihazda ses kaydı desteklenmiyor'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (_) { pressed = false; endUi(); toast('Mikrofon izni verilmedi'); return; }
    if (!pressed) { stream.getTracks().forEach((t) => t.stop()); endUi(); toast('Sesli mesaj için basılı tut'); return; }
    // Önce iPhone'un da çalabildiği MP4 (AAC)
    const mime = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'].find((x) => MediaRecorder.isTypeSupported?.(x)) || '';
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    chunks = []; cancelled = false; t0 = Date.now(); y0 = e.clientY;
    rec.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const dur = Date.now() - t0;
      const type = (rec.mimeType || mime || 'audio/mp4').split(';')[0];
      rec = null;
      if (cancelled || dur < 700) { if (!cancelled) toast('Kaydetmek için basılı tut'); return; }
      voicePreview(btn, new Blob(chunks, { type }), Math.min(dur, MAX_VOICE_MS), onDone);
    };
    rec.start(); // tek parça kayıt (parçalı kayıt iPhone'da çalınamayabiliyor)
    btn.classList.add('rec');
    bar()?.classList.remove('hidden');
    timer = setInterval(() => {
      const ms = Date.now() - t0;
      const el = document.getElementById('rec-time'); if (el) el.textContent = fmtDur(ms);
      if (ms >= MAX_VOICE_MS) stop(true);
    }, 200);
    try { btn.setPointerCapture(e.pointerId); } catch (_) { /* */ }
  });
  btn.addEventListener('pointermove', (e) => { if (rec && y0 - e.clientY > 80) { stop(false); toast('Kayıt iptal edildi'); } });
  btn.addEventListener('pointerup', () => { if (!pressed) return; pressed = false; stop(true); });
  btn.addEventListener('pointercancel', () => { if (!pressed) return; pressed = false; stop(false); });
}

// Kayıt bitince hemen gitmez: yazma satırının üstünde önizleme çıkar (Dinle · süre · Sil · Gönder)
function voicePreview(btn, blob, dur, onDone) {
  document.getElementById('voice-prev')?.remove();
  // Yazma satırı yeniden çizilse de önizleme yerinde kalır; sohbet tamamen kapanınca kapanır
  const main = !!btn.closest('#composer'), listId = main ? 'chat-list' : 'gc-list';
  const rowNow = () => (document.body.contains(btn) ? btn.closest('.composer-row')
    : document.querySelector(main ? '#composer .composer-row' : '.sheet .composer-row'));
  const r = (rowNow() || btn.parentElement).getBoundingClientRect();
  const url = URL.createObjectURL(blob), audio = new Audio(url);
  const el = document.createElement('div'); el.id = 'voice-prev'; el.className = 'voice-prev';
  Object.assign(el.style, { left: `${r.left}px`, top: `${r.top + r.height / 2 - 25}px`, width: `${r.width}px` });
  el.innerHTML = `<button class="vp-b vp-del" aria-label="Kaydı sil">${svg('trash')}</button>
    <button class="vp-b vp-play" aria-label="Dinle">${svg('play')}</button>
    <span class="vp-bar"><i></i></span><span class="vp-t">${fmtDur(dur)}</span>
    <button class="vp-send" aria-label="Sesli mesajı gönder">${svg('send')}<span>Gönder</span></button>`;
  document.body.appendChild(el);
  const play = el.querySelector('.vp-play'), fill = el.querySelector('.vp-bar i'), tEl = el.querySelector('.vp-t');
  let done = false, watch = 0;
  const close = () => {
    if (done) return; done = true; clearInterval(watch);
    try { audio.pause(); } catch (_) { /* */ }
    URL.revokeObjectURL(url); el.remove();
  };
  // sohbetten çıkılırsa / pencere kapanırsa önizleme de kapanır (gönderilmez)
  watch = setInterval(() => {
    const row = rowNow();
    if (!row || !document.getElementById(listId)) { close(); return; }
    const q = row.getBoundingClientRect(); if (!q.width) return;
    Object.assign(el.style, { left: `${q.left}px`, top: `${q.top + q.height / 2 - 25}px`, width: `${q.width}px` });
  }, 300);
  audio.ontimeupdate = () => {
    const total = (isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : dur);
    fill.style.width = `${Math.min(100, (audio.currentTime * 1000 / total) * 100)}%`;
    tEl.textContent = fmtDur(audio.currentTime * 1000);
  };
  audio.onended = () => { play.innerHTML = svg('play'); fill.style.width = '0%'; tEl.textContent = fmtDur(dur); };
  play.onclick = () => {
    if (audio.paused) { audio.play().then(() => { play.innerHTML = svg('pause'); }).catch(() => toast('Kayıt çalınamadı')); }
    else { audio.pause(); play.innerHTML = svg('play'); }
  };
  el.querySelector('.vp-del').onclick = () => { close(); toast('Kayıt silindi'); };
  el.querySelector('.vp-send').onclick = () => { if (done) return; close(); onDone(blob, dur); };
}

async function sendVoice(blob, dur) {
  toast('Sesli mesaj gönderiliyor…', 1500);
  try {
    const devs = await groupDevices();
    const s = await E.seal(E.enc({ mime: blob.type, dur }), devs);
    const audio = await E.encBytes(s.msgKey, new Uint8Array(await blob.arrayBuffer()));
    const path = `${S.ctx.group_id}/${me()}/${crypto.randomUUID()}.bin`;
    const up = await sb.storage.from('chat').upload(path, new Blob([audio.data], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
    if (up.error) throw up.error;
    const row = { group_id: S.ctx.group_id, sender: me(), kind: 'voice', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys,
      audio_path: path, audio_iv: audio.iv, duration_ms: dur, reply_to: C.replyTo, mentions: [] };
    const { data, error } = await sb.from('messages').insert(row).select().single();
    if (error) throw error;
    C.plain.set(data.id, { mime: blob.type, dur }); C.keys.set(data.id, s.msgKey);
    voiceCache.set(data.id, URL.createObjectURL(blob));
    if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
    C.replyTo = null; drawReply(); drawList(true);
  } catch (e) { toast('Sesli mesaj gönderilemedi: ' + errText(e)); }
}

const voiceCache = new Map();
let playing = null;
function bindVoice(el) {
  const id = el.dataset.voice;
  const m = C.list.find((x) => x.id === id) || GC.list.find((x) => x.id === id);
  const playBtn = el.querySelector('.voice-play'), speedBtn = el.querySelector('.voice-speed'), bar = el.querySelector('.voice-bar i');
  speedBtn.onclick = (e) => {
    e.stopPropagation();
    const next = { '1x': '1.5x', '1.5x': '2x', '2x': '1x' }[speedBtn.textContent];
    speedBtn.textContent = next;
    try { localStorage.setItem('tayfa-ses-hizi', next); } catch (_) { /* */ }
    if (playing?.id === id) playing.audio.playbackRate = parseFloat(next);
  };
  playBtn.onclick = async (e) => {
    e.stopPropagation();
    if (playing?.id === id) {
      if (playing.audio.paused) { playing.audio.play(); playBtn.innerHTML = svg('pause'); } else { playing.audio.pause(); playBtn.innerHTML = svg('play'); }
      return;
    }
    if (playing) { playing.audio.pause(); playing = null; }
    // iPhone: oynatıcıyı dokunma anında oluştur ve "aç", ses sonra yüklenince çalsın
    const audio = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=');
    audio.preload = 'auto';
    try { audio.play().catch(() => {}); } catch (_) { /* */ }
    try {
      let url = voiceCache.get(id);
      if (!url) {
        playBtn.innerHTML = '…';
        const key = C.keys.get(id); const meta = C.plain.get(id);
        if (!key) throw new Error('Bu sesli mesaj bu cihazda açılamıyor');
        const { data, error } = await sb.storage.from('chat').download(m.audio_path);
        if (error) throw error;
        const bytes = await E.decBytes(key, m.audio_iv, new Uint8Array(await data.arrayBuffer()));
        const mt = String(meta?.mime || 'audio/mp4').split(';')[0];
        url = URL.createObjectURL(new Blob([bytes], { type: mt === 'audio/aac' ? 'audio/mp4' : mt }));
        voiceCache.set(id, url);
      }
      audio.pause();
      audio.src = url;
      audio.playbackRate = parseFloat(speedBtn.textContent);
      playing = { id, audio };
      audio.ontimeupdate = () => { if (audio.duration && isFinite(audio.duration)) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`; };
      audio.onended = () => { playBtn.innerHTML = svg('play'); bar.style.width = '0%'; playing = null; };
      await audio.play();
      playBtn.innerHTML = svg('pause');
    } catch (err) {
      playBtn.innerHTML = svg('play');
      const msg = String(err?.message || err);
      toast(/not supported|NotSupported/i.test(msg) || err?.name === 'NotSupportedError'
        ? 'Bu sesli mesaj bu telefonda çalınamıyor (eski biçimde kaydedilmiş)' : errText(err));
    }
  };
}


// ================================================================== oyun içi sohbet (sadece oyuncular görür)
// Turnuva maçlarında masa sohbeti yerine turnuvanın ortak sohbeti açılır (sadece katılanlar)
const GC = { gameId: null, tid: null, players: [], list: [], reactions: [], seenAt: 0, onChange: null, ch: null, tch: null, typing: new Map(), sent: 0, tmr: 0 };
const gcKey = () => (GC.tid ? 'tayfa-turnuva-okundu-' + GC.tid : 'tayfa-oyun-okundu-' + GC.gameId);
// Oyuncular (turnuvada katılanlar) ve yönetici masa sohbetine katılabilir
const gcCan = () => GC.players.includes(me()) || isAdmin();
export const gameChatCan = gcCan;
const adminIds = () => activeMembers().filter((m) => m.role === 'admin').map((m) => m.user_id);
const QUICK = ['Hadi oyna! ⏰', 'Güzel hamle 👏', 'Şansa bak 🎲', 'Olmaz böyle 😅', 'İyi oyundu 🤝'];

export async function gameChatLoad(game, onChange, room = null) {
  const room0 = GC.tid || GC.gameId;
  GC.gameId = game.id; GC.tid = room?.tid || null; GC.players = room?.players || game.players; GC.onChange = onChange; GC.list = [];
  if ((GC.tid || GC.gameId) !== room0) gcTypingStop();
  if (!gcCan()) return;
  gcTypingStart();
  dev = await E.ensureDevice(me(), rpc);
  const q = sb.from('messages').select('*');
  const { data } = await (GC.tid ? q.eq('tournament_id', GC.tid) : q.eq('game_id', game.id)).order('created_at', { ascending: false }).limit(100);
  GC.list = (data || []).reverse();
  await Promise.all(GC.list.map(decrypt));
  await loadGCReactions();
  try { GC.seenAt = +(localStorage.getItem(gcKey()) || 0); } catch (_) { GC.seenAt = 0; }
}

// "… yazıyor": masadakiler arasında anlık sinyal (kaydedilmez). Oyun ekranındaki sohbet çubuğunda ve sohbet penceresinde görünür.
const GC_TYPE_MS = 3500;
function gcTypingStart() {
  const room = GC.tid || GC.gameId; if (!room || GC.tch) return;
  GC.tch = sb.channel('gt-' + room, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const u = payload?.uid; if (!u || u === me() || !GC.players.concat(adminIds()).includes(u)) return;
      if (payload.stop) GC.typing.delete(u); else GC.typing.set(u, Date.now());
      gcTypingDraw();
    }).subscribe();
}
export function gameChatStop() { gcTypingStop(); }
function gcTypingStop() {
  if (GC.tch) { const c = GC.tch; GC.tch = null; sb.removeChannel(c); }
  GC.typing.clear(); clearTimeout(GC.tmr);
}
const gcTypers = () => { const now = Date.now(); return [...GC.typing.entries()].filter(([, t]) => now - t < GC_TYPE_MS).map(([u]) => u); };
export function gameChatTyping() { const w = gcTypers().map((u) => nameOf(u).split(' ')[0]); return w.length ? `${w.join(', ')} yazıyor` : ''; }
function gcTypingDraw() {
  const el = document.getElementById('gc-typing');
  if (el) { const t = gameChatTyping(); el.innerHTML = t ? `${esc(t)}<i class="tdots"><i></i><i></i><i></i></i>` : ''; }
  GC.onChange?.();
  clearTimeout(GC.tmr);
  if (GC.typing.size) GC.tmr = setTimeout(() => { const now = Date.now(); for (const [u, t] of GC.typing) if (now - t >= GC_TYPE_MS) GC.typing.delete(u); gcTypingDraw(); }, 1000);
}
function gcTypingSend(stop = false) {
  if (!GC.tch) return;
  if (!stop && Date.now() - GC.sent < 2000) return;
  GC.sent = stop ? 0 : Date.now();
  GC.tch.send({ type: 'broadcast', event: 'typing', payload: stop ? { uid: me(), stop: true } : { uid: me() } });
}

export function gameChatIncoming(m) {
  const mine = GC.tid ? m.tournament_id === GC.tid : (m.game_id && m.game_id === GC.gameId);
  if (!mine || GC.list.some((x) => x.id === m.id)) return;
  if (GC.typing.delete(m.sender)) gcTypingDraw();
  decrypt(m).then(() => {
    GC.list.push(m);
    if (document.getElementById('gc-list')) { drawGC(true); markGCSeen(); }
    else if (m.sender !== me()) tableBubble(m);
    GC.onChange?.();
  });
}

// Masa mesajlarını sessize alma: bu cihazda kalıcı, her oyunda geçerli (sayısı sohbet düğmesinde görünür)
const MUTE_KEY = 'tayfa-masa-sessiz';
export function isTableMuted() { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (_) { return false; } }
export function setTableMuted(v) { try { if (v) localStorage.setItem(MUTE_KEY, '1'); else localStorage.removeItem(MUTE_KEY); } catch (_) { /* */ } }
// Oyun ekranındayken gelen masa mesajı masadaki boş bir yerde 1 saniyeliğine balon olarak görünür
const TB = { q: [], busy: false };
function tableBubble(m) {
  if (isTableMuted()) return;
  TB.q.push(m);
  if (!TB.busy) nextBubble();
}
function nextBubble() {
  const m = TB.q.shift();
  if (!m) { TB.busy = false; return; }
  const host = document.querySelector('[data-bubble-spot], .k-table, .board');
  if (!host || document.getElementById('gc-list')) { TB.q = []; TB.busy = false; return; }
  TB.busy = true;
  const r = host.getBoundingClientRect();
  const full = gcText(m);
  const txt = full.length > 120 ? full.slice(0, 118) + '…' : full;
  const d = document.createElement('button');
  d.className = 'tb-bubble';
  d.innerHTML = `${avatar(nameOf(m.sender), m.sender)}<span><b>${esc(nameOf(m.sender).split(' ')[0])}</b>${esc(txt)}</span>`;
  d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top + r.height / 2}px`;
  d.onclick = () => { d.remove(); document.getElementById('g-chat')?.click(); };
  document.body.appendChild(d);
  navigator.vibrate?.(15);
  setTimeout(() => {
    d.classList.add('out');
    setTimeout(() => { d.remove(); nextBubble(); }, 350);
  }, 1000);
}

const gcText = (m) => { const p = C.plain.get(m.id) || {}; return m.kind === 'voice' ? '🎤 Sesli mesaj' : p.t || '🔒'; };
export function gameChatSummary() {
  const last = GC.list[GC.list.length - 1];
  const unread = GC.list.filter((m) => m.sender !== me() && new Date(m.created_at).getTime() > GC.seenAt).length;
  return { last: last ? `${last.sender === me() ? 'Sen' : nameOf(last.sender)}: ${gcText(last)}` : '', unread, typing: gameChatTyping() };
}
function markGCSeen() {
  GC.seenAt = Date.now();
  try { localStorage.setItem(gcKey(), String(GC.seenAt)); } catch (_) { /* */ }
  GC.onChange?.();
}

async function loadGCReactions() {
  const ids = GC.list.map((m) => m.id);
  if (!ids.length) { GC.reactions = []; return; }
  const { data } = await sb.from('message_reactions').select('*').in('message_id', ids);
  GC.reactions = data || [];
}
function gcRx(id) {
  const rs = GC.reactions.filter((r) => r.message_id === id); if (!rs.length) return '';
  const g = {}; rs.forEach((r) => { g[r.emoji] = (g[r.emoji] || 0) + 1; });
  return `<div class="rx">${Object.entries(g).map(([e, n]) => `<span data-rx="${e}" class="${rs.some((r) => r.user_id === me() && r.emoji === e) ? 'on' : ''}">${e}${n > 1 ? `<b>${n}</b>` : ''}</span>`).join('')}</div>`;
}
async function gcReact(id, emoji) {
  const mineR = GC.reactions.find((r) => r.message_id === id && r.user_id === me()), myR = mineR?.emoji;
  if (rxLocked(mineR)) { toast('İfade bir dakika geçince değiştirilemez'); return; }
  const val = myR === emoji ? null : emoji;
  const before = GC.reactions;
  GC.reactions = GC.reactions.filter((r) => !(r.message_id === id && r.user_id === me()));
  if (val) GC.reactions.push({ message_id: id, user_id: me(), emoji: val, created_at: mineR?.created_at || new Date().toISOString() });
  drawGC(false);
  try { await rpc('react', { p_message: id, p_emoji: val }); } catch (e) { GC.reactions = before; drawGC(false); toast(errText(e)); }
}
function gcPicker(el) {
  document.querySelector('.rx-pick')?.remove();
  if (rxLocked(GC.reactions.find((r) => r.message_id === el.dataset.gmsg && r.user_id === me()))) { toast('İfade bir dakika geçince değiştirilemez'); return; }
  const r = el.querySelector('.bubble').getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'rx-pick emoji-row';
  d.innerHTML = quickEmojis().map((e) => `<button data-pe="${e}">${e}</button>`).join('');
  document.body.appendChild(d);
  const w = d.offsetWidth;
  d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  d.style.top = `${Math.max(8, r.top - d.offsetHeight - 6)}px`;
  navigator.vibrate?.(10);
  d.querySelectorAll('[data-pe]').forEach((b) => b.onclick = () => { d.remove(); gcReact(el.dataset.gmsg, b.dataset.pe); });
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
}
function drawGC(scroll) {
  const l = document.getElementById('gc-list'); if (!l) return;
  l.innerHTML = GC.list.length ? GC.list.map((m) => {
    const mine = m.sender === me(); const p = C.plain.get(m.id) || {};
    const body = p.err ? `<span class="locked">${svg('lock')}Bu cihazda açılamıyor</span>`
      : m.kind === 'voice' ? `<div class="voice" data-voice="${m.id}"><button class="voice-play" aria-label="Oynat">${svg('play')}</button>
          <div class="voice-bar"><i></i></div><span class="voice-t">${fmtDur(m.duration_ms)}</span><button class="voice-speed" aria-label="Hız">${voiceSpeed()}</button></div>`
      : `<div class="msg-text">${linkify(esc(p.t || ''))}</div>`;
    return `<div class="msg ${mine ? 'mine' : ''}" data-gmsg="${m.id}">${mine ? '' : avatar(nameOf(m.sender), m.sender)}
      <div class="msg-col"><div class="b-wrap ${gcRx(m.id) ? 'has-rx' : ''}"><div class="bubble">${body}</div>${gcRx(m.id)}</div></div></div>`;
  }).join('') : `<p class="small" style="text-align:center;padding:20px 0">${GC.tid ? 'Turnuvadakilere' : GC.players.length > 2 ? 'Masaya' : 'Rakibine'} bir şey yaz ya da hazır mesajlardan birini gönder.</p>`;
  l.querySelectorAll('[data-voice]').forEach((el) => bindVoice(el));
  l.querySelectorAll('[data-gmsg]').forEach((el) => {
    let t = null, y0 = 0;
    const cancel = () => { if (t) { clearTimeout(t); t = null; } };
    el.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; cancel(); t = setTimeout(() => { t = null; gcPicker(el); }, 450); }, { passive: true });
    el.addEventListener('touchmove', (e) => { if (Math.abs(e.touches[0].clientY - y0) > 8) cancel(); }, { passive: true });
    el.addEventListener('touchend', cancel); el.addEventListener('touchcancel', cancel);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); gcPicker(el); });
    el.querySelector('.rx')?.addEventListener('click', (e) => { e.stopPropagation(); showWho(e.currentTarget, GC.reactions.filter((r) => r.message_id === el.dataset.gmsg)); });
  });
  if (scroll) l.scrollTop = l.scrollHeight;
}

async function postGame({ text, blob, dur }) {
  const devs = await devicesFor([...new Set([...GC.players, ...adminIds()])]);
  const row = GC.tid ? { group_id: S.ctx.group_id, sender: me(), tournament_id: GC.tid, mentions: [] }
    : { group_id: S.ctx.group_id, sender: me(), game_id: GC.gameId, mentions: [] };
  let plain;
  if (blob) {
    const s = await E.seal(E.enc({ mime: blob.type, dur }), devs);
    const audio = await E.encBytes(s.msgKey, new Uint8Array(await blob.arrayBuffer()));
    const path = `${S.ctx.group_id}/${me()}/${crypto.randomUUID()}.bin`;
    const up = await sb.storage.from('chat').upload(path, new Blob([audio.data], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
    if (up.error) throw up.error;
    Object.assign(row, { kind: 'voice', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys, audio_path: path, audio_iv: audio.iv, duration_ms: dur });
    plain = { mime: blob.type, dur }; voiceCache.set('pending', URL.createObjectURL(blob));
    C.keys.set('pending', s.msgKey);
  } else {
    const s = await E.seal(E.enc({ t: text }), devs);
    Object.assign(row, { kind: 'text', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys });
    plain = { t: text }; C.keys.set('pending', s.msgKey);
  }
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) throw error;
  C.plain.set(data.id, plain); C.keys.set(data.id, C.keys.get('pending'));
  if (blob) voiceCache.set(data.id, voiceCache.get('pending'));
  if (!GC.list.some((x) => x.id === data.id)) GC.list.push(data);
  drawGC(true); GC.onChange?.();
}

// Turnuva sohbeti (turnuva ekranından): sadece katılanlar
export async function openTournamentChat(t) {
  if (!t.players.includes(me()) && !isAdmin()) return;
  if (GC.tid !== t.id) await gameChatLoad({ id: null, players: t.players }, GC.onChange, { tid: t.id, players: t.players });
  openGameChat();
}

export function openGameChat() {
  if (!gcCan()) return;
  const opp = GC.players.find((u) => u !== me());
  const many = GC.players.length > 2 || !GC.players.includes(me());
  openSheet(`${sheetHead(GC.tid ? 'Turnuva sohbeti' : many ? 'Masa sohbeti' : `${esc(nameOf(opp))} ile sohbet`)}
    <span class="e2e-line" style="margin-top:-8px">${svg('lock')}Uçtan uca şifreli · ${GC.tid ? 'katılanlar ve yönetici görür' : 'oyuncular ve yönetici görür'}</span>
    <div class="gc-list chat-list" id="gc-list"></div>
    <div class="chat-typing gc-typing" id="gc-typing" aria-live="polite"></div>
    <div class="mention-bar">${QUICK.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="composer-row">
      <label class="hidden" for="gc-in">Mesaj</label>
      <textarea id="gc-in" rows="1" maxlength="500" placeholder="Mesaj yaz"></textarea>
      <button class="round-btn" id="gc-btn" aria-label="Sesli mesaj için basılı tut">${svg('mic')}</button>
    </div>
    <div class="rec-bar hidden" id="rec-bar"><span class="rec-dot"></span><span id="rec-time">0:00</span><span class="grow small" style="color:var(--sub)">Bırakınca gider · iptal için yukarı kaydır</span></div>`, () => {
    document.querySelector('.sheet')?.classList.add('gc-sheet'); // yazma kutusu hep görünsün
    // Başkalarının bıraktığı tepkiler canlı gelsin (pencere açıkken)
    if (GC.ch) sb.removeChannel(GC.ch);
    GC.ch = sb.channel('gc-rx-' + (GC.tid || GC.gameId)).on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, async () => {
      if (!document.getElementById('gc-list')) { const c = GC.ch; GC.ch = null; if (c) sb.removeChannel(c); return; }
      await loadGCReactions(); drawGC(false);
    }).subscribe();
    drawGC(true); markGCSeen();
    const inp = document.getElementById('gc-in'); const btn = document.getElementById('gc-btn');
    const setBtn = () => { const has = inp.value.trim().length > 0; btn.innerHTML = svg(has ? 'send' : 'mic'); btn.classList.toggle('send', has); };
    inp.addEventListener('input', () => { setBtn(); if (inp.value.trim()) gcTypingSend(); else gcTypingSend(true); });
    gcTypingStart(); gcTypingDraw();
    const sendT = async (t) => {
      gcTypingSend(true);
      try { await postGame({ text: t }); } catch (e) { toast('Gönderilemedi: ' + errText(e)); }
    };
    btn.addEventListener('click', () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; setBtn(); sendT(t); });
    document.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => sendT(b.dataset.q));
    bindRecorder(btn, () => !inp.value.trim(), async (blob, dur) => {
      try { await postGame({ blob, dur }); } catch (e) { toast('Sesli mesaj gönderilemedi: ' + errText(e)); }
    });
  });
}

// ================================================================== anlık foto
const SNAP_SECS = 10, SNAP_TTL = 24 * 3600 * 1000;
C.snapViews = new Map();
async function loadSnapViews() {
  const ids = C.list.filter((m) => m.kind === 'snap').map((m) => m.id);
  C.snapViews = new Map();
  if (!ids.length) return;
  const { data } = await sb.from('snap_views').select('message_id, user_id').in('message_id', ids);
  (data || []).forEach((v) => { if (!C.snapViews.has(v.message_id)) C.snapViews.set(v.message_id, []); C.snapViews.get(v.message_id).push(v.user_id); });
}
const snapOthers = (m) => activeMembers().filter((x) => x.user_id !== m.sender).length;
function snapBody(m) {
  const views = C.snapViews.get(m.id) || [];
  const gone = !m.audio_path || Date.now() - new Date(m.created_at).getTime() > SNAP_TTL;
  const total = snapOthers(m);
  let sub, cls = '', btn = false;
  if (m.sender === me()) {
    sub = gone ? (views.length >= total ? 'Herkes açtı · silindi' : `Süresi doldu · ${views.length}/${total} açtı`) : `${svg('eye', 'class="ui-ic"')} ${views.length}/${total} açtı`;
    cls = 'done';
  } else if (views.includes(me())) { sub = 'Açıldı ✓'; cls = 'done'; }
  else if (gone) { sub = 'Süresi doldu'; cls = 'done'; }
  else { sub = `Görmek için dokun · ${SNAP_SECS} sn`; btn = true; }
  return `<${btn ? `button data-snap="${m.id}"` : 'div'} class="snap-card one ${cls}"><span class="snap-ic">${svg('camera')}</span><b>Anlık</b><small>· ${sub}</small></${btn ? 'button' : 'div'}>`;
}
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const img = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const w0 = img.width, h0 = img.height, k = Math.min(1, 1600 / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
}
function snapPreview(file) {
  const url = URL.createObjectURL(file);
  openSheet(`${sheetHead('Anlık')}
    <img src="${url}" class="snap-prev nosave" alt="">
    <p class="small" style="margin:8px 0 10px">Herkes bir kere, ${SNAP_SECS} saniye görebilir. Herkes açınca ya da 24 saat dolunca silinir.</p>
    <textarea class="input snap-cap" id="snap-cap" rows="1" maxlength="1000" placeholder="Mesaj ekle… (sohbette kalır)" enterkeyhint="send"></textarea>
    <button class="btn block" id="snap-send">${svg('send')} Gönder</button>`);
  const cap = document.getElementById('snap-cap'), btn = document.getElementById('snap-send');
  const grow = () => { cap.style.height = 'auto'; cap.style.height = Math.min(cap.scrollHeight, 110) + 'px'; };
  cap.addEventListener('input', grow); requestAnimationFrame(grow);
  cap.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); btn.click(); } });
  btn.onclick = async () => {
    if (btn.disabled) return;
    const text = cap.value.trim();
    btn.disabled = true; btn.textContent = 'Gönderiliyor…';
    try { await sendSnap(file); } catch (er) { toast('Gönderilemedi: ' + errText(er)); btn.disabled = false; btn.innerHTML = `${svg('send')} Gönder`; return; }
    closeSheet(); URL.revokeObjectURL(url);
    // yazı, Anlık kartının hemen altında normal (kalıcı) mesaj olarak gider
    if (text) { try { await sendPlain(text); } catch (er) { if (isNetErr(er)) queueOut(text); else toast('Mesaj gönderilemedi: ' + errText(er)); } }
  };
}
async function sendPlain(text) {
  const devs = await groupDevices();
  const s = await E.seal(E.enc({ t: text }), devs);
  const row = { group_id: S.ctx.group_id, sender: me(), kind: 'text', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys, mentions: mentionsIn(text) };
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) throw error;
  C.plain.set(data.id, { t: text }); C.keys.set(data.id, s.msgKey);
  if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
  drawList(true);
}
async function sendSnap(file) {
  const blob = await shrinkImage(file);
  const devs = await groupDevices();
  const s = await E.seal(E.enc({ mime: 'image/jpeg' }), devs);
  const enc = await E.encBytes(s.msgKey, new Uint8Array(await blob.arrayBuffer()));
  const path = `${S.ctx.group_id}/${me()}/${crypto.randomUUID()}.bin`;
  const up = await sb.storage.from('chat').upload(path, new Blob([enc.data], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
  if (up.error) throw up.error;
  const row = { group_id: S.ctx.group_id, sender: me(), kind: 'snap', iv: s.iv, ciphertext: s.ciphertext, epk: s.epk, keys: s.keys,
    audio_path: path, audio_iv: enc.iv, mentions: [] };
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) { sb.storage.from('chat').remove([path]).catch(() => {}); throw error; }
  C.plain.set(data.id, { mime: 'image/jpeg' }); C.keys.set(data.id, s.msgKey);
  if (!C.list.some((x) => x.id === data.id)) C.list.push(data);
  drawList(true);
}
let snapOpen = false;
async function openSnap(id) {
  if (snapOpen) return;
  const m = C.list.find((x) => x.id === id); if (!m) return;
  const key = C.keys.get(id);
  if (!key) { toast('Bu anlık bu cihazda açılamıyor'); return; }
  snapOpen = true;
  const ov = document.createElement('div'); ov.className = 'snap-view';
  ov.innerHTML = '<div class="snap-load">Açılıyor…</div>';
  document.body.appendChild(ov);
  let url = null, timer = null;
  const close = () => {
    clearInterval(timer); ov.remove(); if (url) URL.revokeObjectURL(url); snapOpen = false;
    if (!C.snapViews.get(id)?.includes(me())) { C.snapViews.set(id, [...(C.snapViews.get(id) || []), me()]); }
    drawList(false); finishSnap(id);
  };
  try {
    // Önce indir ve çöz; sonra "açtım" yaz (ağ hatasında hakkın yanmasın)
    const { data, error } = await sb.storage.from('chat').download(m.audio_path);
    if (error) throw error;
    const bytes = await E.decBytes(key, m.audio_iv, new Uint8Array(await data.arrayBuffer()));
    const ok = await rpc('open_snap', { p_message: id });
    if (!ok) { ov.remove(); snapOpen = false; toast('Bu anlık artık açılamaz'); await loadSnapViews(); drawList(false); return; }
    url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    let left = SNAP_SECS;
    ov.innerHTML = `<div class="snap-top"><b>${esc(nameOf(m.sender).split(' ')[0])}</b><span id="snap-left">${left}</span></div>
      <div class="snap-bar"><i style="animation-duration:${SNAP_SECS}s"></i></div>
      <img src="${url}" class="nosave" alt="Anlık" draggable="false"><p class="snap-hint">Kapatmak için dokun</p>`;
    ov.oncontextmenu = (e) => e.preventDefault();
    ov.onclick = close;
    timer = setInterval(() => { left -= 1; const el = document.getElementById('snap-left'); if (el) el.textContent = Math.max(0, left); if (left <= 0) close(); }, 1000);
  } catch (e) { ov.remove(); snapOpen = false; toast('Açılamadı: ' + errText(e)); }
}
async function finishSnap(id) {
  try {
    const path = await rpc('snap_try_finish', { p_message: id });
    if (path) await sb.storage.from('chat').remove([path]);
  } catch (_) { /* sonra tekrar denenir */ }
}
// Herkesin açtığı ya da süresi dolan fotoğrafları temizle (sohbeti açan herkes yardım eder)
function cleanSnaps() {
  const total = (m) => snapOthers(m);
  C.list.filter((m) => m.kind === 'snap' && m.audio_path
    && (Date.now() - new Date(m.created_at).getTime() > SNAP_TTL || (C.snapViews.get(m.id) || []).length >= total(m)))
    .forEach((m) => finishSnap(m.id));
}

// Tepkiye dokununca: kim hangi ifadeyi bıraktı
// Kendi mesajını sola kaydırınca: kimler gördü (ilk gördüğü saat), kimler görmedi
async function seenInfo(id) {
  const m = C.list.find((x) => x.id === id);
  if (!m || m.sender !== me()) return;
  const at = new Date(m.created_at);
  const people = activeMembers().filter((x) => x.user_id !== me() && !isBot(x.user_id));
  let log = [];
  try {
    const r = await sb.from('chat_read_log').select('user_id, read_at').eq('group_id', S.ctx.group_id)
      .gte('read_at', m.created_at).order('read_at', { ascending: true }).limit(500);
    log = r.data || [];
  } catch (_) { /* */ }
  const first = new Map();
  log.forEach((r) => { if (!first.has(r.user_id)) first.set(r.user_id, r.read_at); });
  const seen = [], not = [];
  people.forEach((p) => {
    const rd = C.reads.find((r) => r.user_id === p.user_id);
    if (first.has(p.user_id)) seen.push({ u: p.user_id, t: first.get(p.user_id) });
    else if (rd && new Date(rd.last_read_at) >= at) seen.push({ u: p.user_id, t: null });
    else not.push(p.user_id);
  });
  seen.sort((a, b) => (a.t ? new Date(a.t) : 9e15) - (b.t ? new Date(b.t) : 9e15));
  const sameDay = (d) => new Date(d).toDateString() === new Date().toDateString();
  const when = (t) => (!t ? 'gördü' : sameDay(t) ? fmt.time(new Date(t)) : fmt.short(new Date(t)));
  const row = (u, right, dim) => `<div class="si-row ${dim ? 'dim' : ''}">${avatar(nameOf(u), u)}<span class="grow">${esc(nameOf(u))}</span><small>${right}</small></div>`;
  const pv = kindText(m) || (C.plain.get(m.id)?.t || '').slice(0, 120);
  openSheet(`${sheetHead('Mesaj bilgisi')}
    <div class="si-msg">${esc(pv)}<small>${fmt.short(new Date(m.created_at))}</small></div>
    <p class="si-h ok">${svg('eye', 'class="ui-ic"')} Gördü · ${seen.length}</p>
    ${seen.length ? seen.map((x) => row(x.u, when(x.t))).join('') : '<p class="small si-empty">Henüz kimse görmedi</p>'}
    ${not.length ? `<p class="si-h">Henüz görmedi · ${not.length}</p>${not.map((u) => row(u, '', true)).join('')}` : ''}`);
}

function showWho(anchor, rs) {
  const g = new Map();
  rs.forEach((r) => { if (!g.has(r.emoji)) g.set(r.emoji, []); g.get(r.emoji).push(r.user_id); });
  if (g.size) whoPop(anchor, whoList([...g.entries()]));
}
