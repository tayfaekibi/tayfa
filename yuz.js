// Kişi fotoğrafları: uygulamanın sahibi, albümdeki (ya da telefondaki) bir fotoğraftan her kişinin yüzünü seçer.
// Fotoğraf açılır, kişi seçilir, daire yüzün üstüne getirilip büyütülür ve kaydedilir; aynı fotoğrafta sıradaki kişiye geçilir.
// Kaydedilen şey 128 piksellik küçük bir karedir; yalnız aynı gruptaki üyeler görebilir (bkz. 041_kisi_fotograflari.sql).
import { sb, S, esc, svg, avatar, toast, errText, rpc, me, activeMembers, faceUrl, setFace } from './app.js';
import { thumbUrls } from './anilar.js';

const OUT = 128; // kaydedilen karenin kenarı (piksel)
const Y = { view: 'list', sel: null, albums: null, album: null, photos: [], img: null, imgUrl: '', t: null, geo: null, from: 'list', onClose: null, busy: false };
const root = () => document.getElementById('yuz');
const people = () => activeMembers().slice().sort((a, b) => (b.user_id === me()) - (a.user_id === me()) || a.display_name.localeCompare(b.display_name, 'tr'));
const first = (m) => String(m.display_name || '').split(' ')[0];
const dateTr = (d) => { try { return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d + 'T12:00:00')); } catch (_) { return ''; } };

export function open(onClose) {
  if (root()) return;
  Object.assign(Y, { view: 'list', sel: null, albums: null, album: null, photos: [], onClose, busy: false });
  const ov = document.createElement('div');
  ov.id = 'yuz'; ov.className = 'yz-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Kişi fotoğrafları');
  document.body.appendChild(ov);
  document.body.classList.add('yz-open');
  draw();
}
function close() {
  dropImage();
  root()?.remove();
  document.body.classList.remove('yz-open');
  const f = Y.onClose; Y.onClose = null;
  try { f?.(); } catch (_) { /* */ }
}
function dropImage() {
  if (Y.imgUrl) { try { URL.revokeObjectURL(Y.imgUrl); } catch (_) { /* */ } }
  Y.img = null; Y.imgUrl = ''; Y.t = null; Y.geo = null;
}
const head = (title, back) => `<header class="yz-head">${back ? `<button class="yz-nav" id="yz-back" aria-label="Geri">${svg('back')}</button>` : '<span class="yz-nav-sp"></span>'}
  <h2>${esc(title)}</h2><button class="yz-nav" id="yz-x" aria-label="Kapat">${svg('x')}</button></header>`;

function draw() {
  const el = root(); if (!el) return;
  if (Y.view === 'list') drawList(el);
  else if (Y.view === 'albums') drawAlbums(el);
  else if (Y.view === 'grid') drawGrid(el);
  else drawEdit(el);
  el.querySelector('#yz-x')?.addEventListener('click', close);
}

// ---- 1) Kişiler
function drawList(el) {
  const ps = people();
  const n = ps.filter((m) => faceUrl(m.user_id)).length;
  el.innerHTML = `${head('Kişi fotoğrafları', false)}
    <div class="yz-body">
      <p class="yz-info">Bir fotoğraf aç, kişiyi seç, daireyi yüzünün üstüne getirip kaydet. Aynı fotoğraftan sırayla herkesi seçebilirsin.</p>
      <div class="yz-two"><button class="btn primary" id="yz-alb">${svg('camera')}Albümden seç</button><button class="btn" id="yz-file">${svg('upload')}Telefondan seç</button></div>
      <input type="file" id="yz-inp" accept="image/*" hidden>
      <p class="section-title">Kişiler · ${n} / ${ps.length} fotoğraflı</p>
      <div class="yz-list">${ps.map((m) => `<div class="yz-row">${avatar(m.display_name, m.user_id, 'lg')}
        <span class="grow"><b>${esc(m.display_name)}${m.user_id === me() ? ' (sen)' : ''}</b><small>${faceUrl(m.user_id) ? 'Fotoğrafı var' : 'Baş harfiyle görünüyor'}</small></span>
        ${faceUrl(m.user_id) ? `<button class="btn small danger" data-yz-rm="${m.user_id}">Kaldır</button>` : ''}
        <button class="btn small" data-yz-pick="${m.user_id}">${faceUrl(m.user_id) ? 'Değiştir' : 'Seç'}</button></div>`).join('')}</div>
    </div>`;
  el.querySelector('#yz-alb').onclick = () => { Y.sel = null; goAlbums(); };
  const inp = el.querySelector('#yz-inp');
  el.querySelector('#yz-file').onclick = () => { Y.sel = null; inp.click(); };
  inp.onchange = () => { const f = inp.files?.[0]; inp.value = ''; if (f) openEditor(f, 'list'); };
  el.querySelectorAll('[data-yz-pick]').forEach((b) => b.onclick = () => { Y.sel = b.dataset.yzPick; goAlbums(); });
  el.querySelectorAll('[data-yz-rm]').forEach((b) => b.onclick = async () => {
    const u = b.dataset.yzRm, m = people().find((x) => x.user_id === u);
    if (!confirm(`${m ? first(m) : 'Bu kişi'} için fotoğraf kaldırılsın mı? Yeniden baş harfiyle görünür.`)) return;
    b.disabled = true;
    try { await rpc('set_avatar', { p_user: u, p_img: null }); setFace(u, 0, null); toast('Fotoğraf kaldırıldı'); draw(); }
    catch (e) { toast(errText(e)); b.disabled = false; }
  });
}

// ---- 2) Albümler ve fotoğraflar
async function goAlbums() {
  Y.view = 'albums'; draw();
  if (Y.albums) return;
  try {
    const { data, error } = await sb.from('albums').select('id,title,taken_on,photo_count,cover_thumb,created_at').eq('group_id', S.ctx.group_id)
      .order('taken_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
    if (error) throw error;
    Y.albums = (data || []).filter((a) => a.photo_count > 0);
    Y.albumUrl = await thumbUrls(Y.albums.map((a) => a.cover_thumb)).catch(() => () => '');
  } catch (e) { Y.albums = []; Y.albumUrl = () => ''; toast(errText(e)); }
  if (Y.view === 'albums') draw();
}
function drawAlbums(el) {
  const who = Y.sel ? people().find((m) => m.user_id === Y.sel) : null;
  el.innerHTML = `${head(who ? `${first(who)} için fotoğraf` : 'Albüm seç', true)}
    <div class="yz-body">${Y.albums == null ? '<p class="yz-info">Albümler yükleniyor…</p>'
    : Y.albums.length ? `<div class="yz-list">${Y.albums.map((a) => `<button class="yz-row yz-alb" data-yz-a="${a.id}">
        <span class="yz-cover">${Y.albumUrl(a.cover_thumb) ? `<img src="${esc(Y.albumUrl(a.cover_thumb))}" alt="" loading="lazy">` : svg('camera')}</span>
        <span class="grow"><b>${esc(a.title)}</b><small>${a.taken_on ? esc(dateTr(a.taken_on)) + ' · ' : ''}${a.photo_count} fotoğraf</small></span>${svg('back', 'class="yz-go"')}</button>`).join('')}</div>`
      : '<p class="yz-info">Bu grupta henüz fotoğraf yok. Geri dönüp “Telefondan seç” ile bir fotoğraf açabilirsin.</p>'}</div>`;
  el.querySelector('#yz-back').onclick = () => { Y.view = 'list'; draw(); };
  el.querySelectorAll('[data-yz-a]').forEach((b) => b.onclick = () => goGrid(Y.albums.find((a) => a.id === b.dataset.yzA)));
}
async function goGrid(album) {
  if (!album) return;
  Y.album = album; Y.photos = null; Y.view = 'grid'; draw();
  try {
    const { data, error } = await sb.from('photos').select('id,path,thumb_path').eq('album_id', album.id).order('taken_at', { nullsFirst: false }).order('created_at');
    if (error) throw error;
    Y.photos = data || [];
    Y.photoUrl = await thumbUrls(Y.photos.map((p) => p.thumb_path));
  } catch (e) { Y.photos = []; Y.photoUrl = () => ''; toast(errText(e)); }
  if (Y.view === 'grid' && Y.album === album) draw();
}
function drawGrid(el) {
  el.innerHTML = `${head(Y.album?.title || 'Fotoğraf seç', true)}
    <div class="yz-body">${Y.photos == null ? '<p class="yz-info">Fotoğraflar yükleniyor…</p>'
    : Y.photos.length ? `<p class="yz-info">Yüzlerin iyi göründüğü bir fotoğrafa dokun.</p><div class="yz-grid">${Y.photos.map((p, i) => `<button data-yz-p="${i}" aria-label="Fotoğraf ${i + 1}"><img src="${esc(Y.photoUrl(p.thumb_path))}" alt="" loading="lazy"></button>`).join('')}</div>`
      : '<p class="yz-info">Bu albümde fotoğraf yok.</p>'}</div>`;
  el.querySelector('#yz-back').onclick = () => { Y.view = 'albums'; draw(); };
  el.querySelectorAll('[data-yz-p]').forEach((b) => b.onclick = async () => {
    if (Y.busy) return;
    const p = Y.photos[+b.dataset.yzP]; if (!p) return;
    Y.busy = true; b.classList.add('wait');
    try {
      const url = (await thumbUrls([p.path]))(p.path);
      if (!url) throw new Error('Fotoğraf açılamadı');
      const res = await fetch(url);
      if (!res.ok) throw new Error('Fotoğraf açılamadı');
      const blob = await res.blob();
      Y.busy = false;
      await openEditor(blob, 'grid');
    } catch (e) { toast(errText(e)); }
    Y.busy = false; b.classList.remove('wait');
  });
}

// ---- 3) Yüzü seç
async function openEditor(blob, from) {
  dropImage();
  const url = URL.createObjectURL(blob), img = new Image();
  img.decoding = 'async'; img.src = url;
  try { await (img.decode ? img.decode() : new Promise((ok, no) => { img.onload = ok; img.onerror = no; })); }
  catch (_) { try { URL.revokeObjectURL(url); } catch (_e) { /* */ } toast('Bu fotoğraf açılamadı, başka birini dene'); return; }
  if (!img.naturalWidth || !img.naturalHeight) { toast('Bu fotoğraf açılamadı, başka birini dene'); return; }
  Y.img = img; Y.imgUrl = url; Y.from = from; Y.view = 'edit';
  if (!Y.sel) Y.sel = (people().find((m) => !faceUrl(m.user_id)) || people()[0])?.user_id || null;
  draw();
}
const chipsHtml = () => people().map((m) => `<button class="yz-chip ${m.user_id === Y.sel ? 'on' : ''} ${faceUrl(m.user_id) ? 'has' : ''}" data-yz-u="${m.user_id}">${avatar(m.display_name, m.user_id)}<span>${esc(first(m))}</span></button>`).join('');
function drawEdit(el) {
  el.innerHTML = `${head('Yüzü seç', true)}
    <div class="yz-chips" id="yz-chips">${chipsHtml()}</div>
    <div class="yz-stage" id="yz-stage"><img class="yz-img" id="yz-img" src="${Y.imgUrl}" alt="" draggable="false"><div class="yz-ring" id="yz-ring"></div>
      <p class="yz-hint">Sürükle · iki parmakla büyüt</p></div>
    <div class="yz-zoom"><button id="yz-out" aria-label="Küçült">−</button><input type="range" id="yz-rng" min="0" max="1000" value="0" aria-label="Büyütme"><button id="yz-in" aria-label="Büyüt">+</button></div>
    <div class="yz-foot"><button class="btn primary block" id="yz-save"></button></div>`;
  el.querySelector('#yz-back').onclick = () => { dropImage(); Y.view = Y.from === 'grid' ? 'grid' : 'list'; draw(); };
  bindChips(el);
  setSaveLabel();
  el.querySelector('#yz-save').onclick = save;
  const stage = el.querySelector('#yz-stage');
  // Ölçüler yerleşince (bir kare sonra) başlangıç konumu: fotoğraf sahneye sığar, daire ortada
  requestAnimationFrame(() => { layout(true); bindGestures(stage); });
  Y.onResize && window.removeEventListener('resize', Y.onResize);
  Y.onResize = () => { if (Y.view === 'edit' && root()) layout(false); };
  window.addEventListener('resize', Y.onResize);
}
function bindChips(el) {
  el.querySelectorAll('[data-yz-u]').forEach((b) => b.onclick = () => { Y.sel = b.dataset.yzU; refreshChips(); });
}
function refreshChips() {
  const el = root(), box = el?.querySelector('#yz-chips'); if (!box) return;
  const left = box.scrollLeft;
  box.innerHTML = chipsHtml(); box.scrollLeft = left;
  bindChips(el); setSaveLabel();
  box.querySelector('.yz-chip.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
function setSaveLabel() {
  const b = root()?.querySelector('#yz-save'); if (!b) return;
  const m = people().find((x) => x.user_id === Y.sel);
  b.disabled = !m || Y.busy;
  b.textContent = m ? `${first(m)} için kaydet` : 'Önce yukarıdan kişiyi seç';
}
// Sahne ölçüleri: W×H alan, ortada D çaplı daire. t = { s: ölçek, x, y: fotoğrafın sol üst köşesi }
function layout(reset) {
  const stage = root()?.querySelector('#yz-stage'), ring = root()?.querySelector('#yz-ring'); if (!stage || !Y.img) return;
  const W = stage.clientWidth, H = stage.clientHeight, w = Y.img.naturalWidth, h = Y.img.naturalHeight;
  const D = Math.round(Math.max(120, Math.min(260, Math.min(W, H) * 0.58)));
  const minS = D / Math.min(w, h), maxS = Math.max(minS, D / 44); // en fazla: 44 piksellik bir yüz daireyi doldurur
  const prev = Y.geo;
  Y.geo = { W, H, D, cx: W / 2, cy: H / 2, w, h, minS, maxS };
  ring.style.width = ring.style.height = D + 'px';
  if (reset || !Y.t || !prev) {
    const s = Math.max(minS, Math.min(W / w, H / h));
    Y.t = { s, x: (W - w * s) / 2, y: (H - h * s) / 2 };
  } else { // ekran döndü ya da boyut değişti: dairenin ortasındaki nokta yerinde kalsın
    const px = (prev.cx - Y.t.x) / Y.t.s, py = (prev.cy - Y.t.y) / Y.t.s;
    Y.t.x = Y.geo.cx - px * Y.t.s; Y.t.y = Y.geo.cy - py * Y.t.s;
  }
  apply();
}
function apply() {
  const g = Y.geo, t = Y.t; if (!g || !t) return;
  t.s = Math.max(g.minS, Math.min(g.maxS, t.s));
  const R = g.D / 2;
  t.x = Math.min(g.cx - R, Math.max(g.cx + R - g.w * t.s, t.x));
  t.y = Math.min(g.cy - R, Math.max(g.cy + R - g.h * t.s, t.y));
  const img = root()?.querySelector('#yz-img'); if (img) img.style.transform = `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.s})`;
  const rng = root()?.querySelector('#yz-rng');
  if (rng && !rng.matches(':active')) rng.value = g.maxS > g.minS ? Math.round(1000 * Math.log(t.s / g.minS) / Math.log(g.maxS / g.minS)) : 0;
}
function zoomAt(px, py, factor) {
  const g = Y.geo, t = Y.t; if (!g || !t) return;
  const ns = Math.max(g.minS, Math.min(g.maxS, t.s * factor)), k = ns / t.s;
  t.x = px - (px - t.x) * k; t.y = py - (py - t.y) * k; t.s = ns;
  apply();
}
function bindGestures(stage) {
  const pts = new Map(); let lastTap = 0;
  const pos = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hide = () => stage.classList.add('touched');
  stage.addEventListener('pointerdown', (e) => {
    try { stage.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    const p = pos(e); pts.set(e.pointerId, p); hide();
    if (pts.size === 1) { const now = Date.now(); if (now - lastTap < 300) { zoomAt(p.x, p.y, 2); lastTap = 0; } else lastTap = now; }
  });
  stage.addEventListener('pointermove', (e) => {
    const old = pts.get(e.pointerId); if (!old || !Y.t) return;
    const p = pos(e);
    if (pts.size === 1) { Y.t.x += p.x - old.x; Y.t.y += p.y - old.y; pts.set(e.pointerId, p); if (Math.abs(p.x - old.x) + Math.abs(p.y - old.y) > 2) lastTap = 0; apply(); return; }
    const other = [...pts].find(([id]) => id !== e.pointerId)?.[1]; if (!other) return;
    const d0 = Math.hypot(old.x - other.x, old.y - other.y) || 1, d1 = Math.hypot(p.x - other.x, p.y - other.y) || 1;
    const m0 = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 }, m1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
    Y.t.x += m1.x - m0.x; Y.t.y += m1.y - m0.y;
    pts.set(e.pointerId, p); lastTap = 0;
    zoomAt(m1.x, m1.y, d1 / d0);
  });
  const up = (e) => { pts.delete(e.pointerId); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); hide(); zoomAt(p.x, p.y, Math.exp(-e.deltaY / 300)); }, { passive: false });
  const el = root(), rng = el.querySelector('#yz-rng');
  rng.oninput = () => { const g = Y.geo; if (!g) return; hide(); const s = g.minS * Math.pow(g.maxS / g.minS, rng.value / 1000); zoomAt(g.cx, g.cy, s / Y.t.s); };
  el.querySelector('#yz-in').onclick = () => { hide(); zoomAt(Y.geo.cx, Y.geo.cy, 1.35); };
  el.querySelector('#yz-out').onclick = () => { hide(); zoomAt(Y.geo.cx, Y.geo.cy, 1 / 1.35); };
}
// Dairenin içini 128 piksellik kareye çizer
export function cropData() {
  const g = Y.geo, t = Y.t, R = g.D / 2;
  const c = document.createElement('canvas'); c.width = c.height = OUT;
  const x = c.getContext('2d');
  x.fillStyle = '#FFF'; x.fillRect(0, 0, OUT, OUT);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(Y.img, (g.cx - R - t.x) / t.s, (g.cy - R - t.y) / t.s, g.D / t.s, g.D / t.s, 0, 0, OUT, OUT);
  let d = c.toDataURL('image/jpeg', 0.86);
  if (d.length > 58000) d = c.toDataURL('image/jpeg', 0.7);
  return d;
}
async function save() {
  const m = people().find((x) => x.user_id === Y.sel);
  if (!m || !Y.img || !Y.geo || Y.busy) return;
  let d;
  try { d = cropData(); } catch (_) { toast('Fotoğraf işlenemedi, başka birini dene'); return; }
  if (!/^data:image\/jpeg;base64,/.test(d)) { toast('Fotoğraf işlenemedi, başka birini dene'); return; }
  Y.busy = true; setSaveLabel();
  const b = root()?.querySelector('#yz-save'); if (b) b.textContent = 'Kaydediliyor…';
  try {
    const v = await rpc('set_avatar', { p_user: m.user_id, p_img: d });
    setFace(m.user_id, v || 1, d);
    toast(`${first(m)} kaydedildi`);
    // Aynı fotoğrafta sıradaki fotoğrafsız kişiye geç
    const next = people().find((x) => !faceUrl(x.user_id));
    if (next) Y.sel = next.user_id;
  } catch (e) { toast(errText(e)); }
  Y.busy = false;
  if (root() && Y.view === 'edit') refreshChips();
}
