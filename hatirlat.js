// Kişisel hatırlatıcılar: herkes kendi hatırlatıcısını kurar, bildirim sadece kendisine gelir.
// Türler: bir kez, her gün, haftanın günleri, her ay, belirli aralıkla (gün içinde seçilen saatler arasında).
import { sb, S, esc, svg, toast, errText, rpc, openSheet, closeSheet, sheetHead, me, pushState, enablePush } from './app.js';

const TZ = 'Europe/Istanbul';
const R = { list: [], loaded: false };
const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const KINDS = [['once', 'Bir kez'], ['daily', 'Her gün'], ['weekly', 'Haftalık'], ['monthly', 'Aylık'], ['interval', 'Aralıklı']];

const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); // 2026-12-08
const hm = (d) => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d);
const t5 = (t) => String(t || '').slice(0, 5); // 09:00:00 → 09:00
const dayMonth = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d))); };
const dayLong = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d))); };

export async function load() {
  if (!me()) return;
  const { data, error } = await sb.from('reminders').select('*').eq('user_id', me()).order('created_at');
  if (error) return; // sunucu henüz güncellenmediyse sessizce geç
  R.list = (data || []).filter((r) => !r.done_at || r.snooze_at);
  R.loaded = true;
  const el = document.getElementById('rem-today'); if (el) el.outerHTML = todayHtml();
  bindToday();
}
export const count = () => R.list.length;

function daysText(days) {
  const d = [...(days || [])].sort((a, b) => a - b);
  if (!d.length || d.length === 7) return 'Her gün';
  if (d.join() === '1,2,3,4,5') return 'Hafta içi';
  if (d.join() === '6,7') return 'Hafta sonu';
  return d.map((x) => DAYS[x - 1]).join(', ');
}
function everyText(m) {
  if (m === 60) return 'Saatte bir';
  if (m % 60 === 0) return `${m / 60} saatte bir`;
  return `${m} dakikada bir`;
}
// Hatırlatıcının düzeni: "Sal, Cum 21:00", "Saatte bir · 09:00–22:00 · Hafta içi"
export function describe(r) {
  let s = '';
  if (r.kind === 'once') s = `${dayLong(r.start_date)} ${t5(r.at_time)}`;
  else if (r.kind === 'daily') s = `Her gün ${t5(r.at_time)}`;
  else if (r.kind === 'weekly') s = `${daysText(r.days)} ${t5(r.at_time)}`;
  else if (r.kind === 'monthly') s = `Her ayın ${r.month_day}. günü ${t5(r.at_time)}`;
  else if (r.kind === 'interval') {
    s = `${everyText(r.every_min)} · ${t5(r.from_time)}–${t5(r.to_time)}`;
    if (r.days?.length && r.days.length < 7) s += ` · ${daysText(r.days)}`;
  }
  if (r.kind !== 'once') {
    if (r.start_date && r.end_date) s += ` · ${dayMonth(r.start_date)} – ${dayMonth(r.end_date)}`;
    else if (r.end_date) s += ` · ${dayMonth(r.end_date)} tarihine kadar`;
    else if (r.start_date && r.start_date > ymd(new Date())) s += ` · ${dayMonth(r.start_date)} tarihinden itibaren`;
  }
  return s;
}
function whenText(iso) {
  const d = new Date(iso), today = ymd(new Date()), tom = ymd(new Date(Date.now() + 864e5)), k = ymd(d);
  if (k === today) return `bugün ${hm(d)}`;
  if (k === tom) return `yarın ${hm(d)}`;
  return `${dayMonth(k)} ${hm(d)}`;
}
function statusText(r) {
  if (r.paused) return 'Duraklatıldı';
  if (r.snooze_at) return `Ertelendi: ${whenText(r.snooze_at)}`;
  if (r.muted_until && new Date(r.muted_until) > new Date()) return 'Bugünlük susturuldu';
  if (r.next_at) return `Sıradaki: ${whenText(r.next_at)}`;
  return '';
}

// Ana sayfada: bugün gelecek (aralıklı olmayan) ilk hatırlatıcı tek satırda
export function todayHtml() {
  const today = ymd(new Date()), now = Date.now();
  const due = R.list.filter((r) => !r.paused && r.kind !== 'interval')
    .map((r) => ({ r, at: r.snooze_at || r.next_at })).filter((x) => x.at && ymd(new Date(x.at)) === today && new Date(x.at).getTime() > now)
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  if (!due.length) return '<span id="rem-today" hidden></span>';
  const f = due[0];
  return `<button class="rem-today" id="rem-today"><span class="rt-t">⏰ ${esc(hm(new Date(f.at)))}</span><span class="rt-x">${esc(f.r.text)}</span>${due.length > 1 ? `<span class="rt-n">+${due.length - 1}</span>` : ''}</button>`;
}
export function bindToday() { const el = document.getElementById('rem-today'); if (el && el.tagName === 'BUTTON') el.onclick = () => openList(); }

// ------------------------------------------------------------------ liste
export async function openList() {
  if (!R.loaded) await load();
  const rows = R.list.map((r) => `<div class="rem-row ${r.paused ? 'off' : ''}">
      <button class="rem-main" data-re="${esc(r.id)}"><b>${esc(r.text)}</b><span>${esc(describe(r))}</span><span class="rem-st">${esc(statusText(r))}</span></button>
      <label class="switch" aria-label="Açık"><input type="checkbox" data-rp="${esc(r.id)}" ${r.paused ? '' : 'checked'}><i></i></label>
      <button class="rem-del" data-rd="${esc(r.id)}" aria-label="Sil">${svg('trash')}</button></div>`).join('');
  openSheet(`${sheetHead('Hatırlatıcılarım')}
    ${pushNote()}
    ${R.list.length ? `<div class="rem-list">${rows}</div>` : '<p class="sub" style="margin:0">Henüz hatırlatıcın yok. Kurduğun hatırlatıcılar sadece sana bildirim olarak gelir; gruptaki kimse görmez.</p>'}
    <button class="btn primary block" id="rem-new" style="height:50px">${svg('plus')}Yeni hatırlatıcı</button>`, (el) => {
    bindPushNote();
    el.querySelector('#rem-new').onclick = () => { closeSheet(); setTimeout(() => openForm(), 220); };
    el.querySelectorAll('[data-re]').forEach((b) => b.onclick = () => { const r = R.list.find((x) => x.id === b.dataset.re); closeSheet(); setTimeout(() => openForm(r), 220); });
    el.querySelectorAll('[data-rd]').forEach((b) => b.onclick = async () => {
      const r = R.list.find((x) => x.id === b.dataset.rd);
      if (!confirm(`"${r ? r.text : 'Bu hatırlatıcı'}" silinsin mi?`)) return;
      b.disabled = true;
      try { await rpc('reminder_delete', { p_id: b.dataset.rd }); await load(); openList(); toast('Hatırlatıcı silindi'); }
      catch (e) { toast(errText(e)); b.disabled = false; }
    });
    el.querySelectorAll('[data-rp]').forEach((c) => c.onchange = async () => {
      c.disabled = true;
      try { await rpc('reminder_pause', { p_id: c.dataset.rp, p_paused: !c.checked }); await load(); openList(); }
      catch (e) { toast(errText(e)); c.checked = !c.checked; c.disabled = false; }
    });
  });
}
function pushNote() {
  const st = pushState();
  if (st === 'granted') return '';
  const txt = st === 'default' ? 'Bu telefonda bildirimler kapalı; açmazsan hatırlatıcılar gelmez.'
    : st === 'needs-install' ? 'Hatırlatıcıların gelmesi için Tayfa ana ekrana eklenmiş ve bildirimler açık olmalı.'
      : st === 'denied' ? 'Bildirimler telefon ayarlarından kapatılmış; hatırlatıcılar gelmez. Ayarlar > Bildirimler > Tayfa bölümünden açabilirsin.'
        : 'Bu tarayıcı bildirimleri desteklemiyor; hatırlatıcılar gelmez.';
  return `<div class="info" id="rem-push">${txt}${st === 'default' ? ' <button class="btn small" id="rem-push-on" style="margin-top:8px">Bildirimleri aç</button>' : ''}</div>`;
}
function bindPushNote() {
  const b = document.getElementById('rem-push-on'); if (!b) return;
  b.onclick = async () => { b.disabled = true; try { await enablePush(); } catch (_) { /* */ } if (pushState() === 'granted') document.getElementById('rem-push')?.remove(); else b.disabled = false; };
}

// ------------------------------------------------------------------ kurma / düzenleme
export function openForm(r) {
  const now = new Date(), next = new Date(now.getTime() + 3600e3);
  const f = {
    kind: r?.kind || 'once',
    text: r?.text || '',
    date: r?.kind === 'once' ? r.start_date : ymd(next),
    time: r?.at_time ? t5(r.at_time) : `${hm(next).slice(0, 2)}:00`,
    days: r?.kind === 'weekly' || r?.kind === 'interval' ? [...(r.days || [])] : [],
    monthDay: r?.month_day || Number(ymd(now).slice(8)),
    every: r?.every_min || 60,
    from: r?.from_time ? t5(r.from_time) : '09:00',
    to: r?.to_time ? t5(r.to_time) : '22:00',
    range: !!(r && r.kind !== 'once' && (r.start_date || r.end_date)),
    start: r && r.kind !== 'once' ? (r.start_date || '') : '',
    end: r?.end_date || '',
  };
  const preset = [30, 60, 120].includes(f.every);
  const dayChips = (name) => `<div class="rem-days" data-days="${name}">${DAYS.map((d, i) => `<button type="button" data-d="${i + 1}">${d}</button>`).join('')}</div>`;
  openSheet(`${sheetHead(r ? 'Hatırlatıcıyı düzenle' : 'Yeni hatırlatıcı')}
    ${pushNote()}
    <div class="field"><label for="rm-text">Ne hatırlatılsın?</label><input class="input" id="rm-text" type="text" maxlength="120" placeholder="Örn. Su iç" value="${esc(f.text)}" autocomplete="off"></div>
    <div class="field"><label>Tekrar</label><div class="seg rem-seg" id="rm-kind">${KINDS.map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join('')}</div></div>

    <div data-for="once" class="rem-2"><div class="field"><label for="rm-date">Tarih</label><input class="input" id="rm-date" type="date" value="${esc(f.date)}" min="${ymd(now)}"></div></div>
    <div data-for="weekly" class="field"><label>Günler</label>${dayChips('weekly')}</div>
    <div data-for="monthly" class="field"><label for="rm-md">Ayın kaçında?</label><select class="input" id="rm-md">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${f.monthDay === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
      <span class="small">O gün ayda yoksa (örneğin 31) ayın son günü hatırlatılır.</span></div>
    <div data-for="once daily weekly monthly" class="field"><label for="rm-time">Saat</label><input class="input" id="rm-time" type="time" value="${esc(f.time)}"></div>

    <div data-for="interval" class="field"><label>Ne sıklıkla?</label>
      <div class="seg rem-seg4" id="rm-every">${[[30, '30 dk'], [60, '1 saat'], [120, '2 saat'], [0, 'Özel']].map(([v, l]) => `<button type="button" data-e="${v}">${l}</button>`).join('')}</div>
      <div class="rem-custom" id="rm-custom"><input class="input" id="rm-min" type="number" inputmode="numeric" min="15" max="720" step="5" value="${preset ? 90 : f.every}"><span>dakikada bir (en az 15)</span></div></div>
    <div data-for="interval" class="rem-2"><div class="field"><label for="rm-from">Şu saatten</label><input class="input" id="rm-from" type="time" value="${esc(f.from)}"></div>
      <div class="field"><label for="rm-to">Şu saate kadar</label><input class="input" id="rm-to" type="time" value="${esc(f.to)}"></div></div>
    <div data-for="interval" class="field"><label>Günler <span class="small" style="font-weight:400">(seçmezsen her gün)</span></label>${dayChips('interval')}</div>

    <label data-for="daily weekly monthly interval" class="sw-row" for="rm-range"><span class="grow"><b>Belirli tarihler arasında</b><span>Kapalıysa sen silene kadar sürer</span></span>
      <span class="switch"><input type="checkbox" id="rm-range" ${f.range ? 'checked' : ''}><i></i></span></label>
    <div data-for="daily weekly monthly interval" class="rem-2" id="rm-range-box"><div class="field"><label for="rm-start">Başlangıç</label><input class="input" id="rm-start" type="date" value="${esc(f.start)}"></div>
      <div class="field"><label for="rm-end">Bitiş</label><input class="input" id="rm-end" type="date" value="${esc(f.end)}"></div></div>

    <p class="rem-sum" id="rm-sum"></p>
    <p class="err" id="rm-err"></p>
    <button class="btn primary block" id="rm-go" style="height:50px">${r ? 'Kaydet' : 'Hatırlatıcıyı kur'}</button>
    ${r ? '<button class="btn block danger" id="rm-del">Hatırlatıcıyı sil</button>' : ''}`, (el) => {
    bindPushNote();
    const $ = (id) => el.querySelector('#' + id);
    let custom = !preset;
    const read = () => {
      const o = { text: $('rm-text').value.trim(), kind: f.kind };
      if (f.kind === 'interval') {
        o.every_min = custom ? Number($('rm-min').value) : f.every;
        o.from_time = $('rm-from').value; o.to_time = $('rm-to').value; o.days = f.days;
      } else {
        o.at_time = $('rm-time').value;
        if (f.kind === 'weekly') o.days = f.days;
        if (f.kind === 'monthly') o.month_day = Number($('rm-md').value);
      }
      if (f.kind === 'once') o.start_date = $('rm-date').value;
      else if ($('rm-range').checked) { o.start_date = $('rm-start').value || null; o.end_date = $('rm-end').value || null; }
      return o;
    };
    const draw = () => {
      $('rm-err').textContent = '';
      el.querySelectorAll('#rm-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === f.kind));
      el.querySelectorAll('[data-for]').forEach((x) => { x.hidden = !x.dataset.for.split(' ').includes(f.kind); });
      $('rm-range-box').hidden = f.kind === 'once' || !$('rm-range').checked;
      el.querySelectorAll('#rm-every button').forEach((b) => b.classList.toggle('on', custom ? b.dataset.e === '0' : Number(b.dataset.e) === f.every));
      $('rm-custom').hidden = !custom;
      el.querySelectorAll('.rem-days button').forEach((b) => b.classList.toggle('on', f.days.includes(Number(b.dataset.d))));
      // özet: kurulacak düzenin okunur hali
      const o = read(); let s = '';
      try { if (o.kind !== 'interval' ? o.at_time : (o.from_time && o.to_time && o.every_min)) s = describe({ ...o, days: o.days || [] }); } catch (_) { s = ''; }
      if (o.kind === 'once' && !o.start_date) s = '';
      if (o.kind === 'weekly' && !f.days.length) s = '';
      $('rm-sum').textContent = s ? `Hatırlatılacak: ${s}` : '';
    };
    el.querySelectorAll('#rm-kind button').forEach((b) => b.onclick = () => { f.kind = b.dataset.k; if (f.kind === 'weekly' && !f.days.length) f.days = [((new Date(ymd(new Date()) + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1]; /* bugünün günü */ $('rm-err').textContent = ''; draw(); });
    el.querySelectorAll('#rm-every button').forEach((b) => b.onclick = () => { const v = Number(b.dataset.e); custom = v === 0; if (!custom) f.every = v; draw(); });
    el.querySelectorAll('.rem-days button').forEach((b) => b.onclick = () => { const d = Number(b.dataset.d); f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d]; draw(); });
    ['rm-range', 'rm-time', 'rm-date', 'rm-md', 'rm-from', 'rm-to', 'rm-min', 'rm-start', 'rm-end'].forEach((id) => $(id).addEventListener('input', draw));
    $('rm-range').addEventListener('change', draw);
    draw();
    $('rm-go').onclick = async (ev) => {
      const err = $('rm-err'); err.textContent = '';
      const o = read();
      if (!o.text) { err.textContent = 'Ne hatırlatılacağını yaz.'; $('rm-text').focus(); return; }
      if (o.kind === 'weekly' && !f.days.length) { err.textContent = 'En az bir gün seç.'; return; }
      if (o.kind === 'interval') {
        if (!Number.isFinite(o.every_min) || o.every_min < 15 || o.every_min > 720) { err.textContent = 'Aralık 15 dakika ile 12 saat (720 dakika) arasında olmalı.'; return; }
        if (!o.from_time || !o.to_time || o.from_time >= o.to_time) { err.textContent = 'Başlangıç saati bitiş saatinden önce olmalı.'; return; }
      } else if (!o.at_time) { err.textContent = 'Saati seç.'; return; }
      if (o.kind === 'once' && !o.start_date) { err.textContent = 'Tarihi seç.'; return; }
      const b = ev.currentTarget; b.disabled = true;
      try {
        await rpc('reminder_save', { p_id: r?.id || null, p: o });
        await load(); closeSheet();
        const saved = R.list.find((x) => x.text === o.text && x.kind === o.kind) || null;
        toast(saved?.next_at ? `Hatırlatıcı kuruldu · ilk bildirim ${whenText(saved.next_at)}` : 'Hatırlatıcı kuruldu');
      } catch (e) { err.textContent = errText(e); b.disabled = false; }
    };
    el.querySelector('#rm-del')?.addEventListener('click', async (ev) => {
      if (!confirm('Bu hatırlatıcı silinsin mi?')) return;
      ev.currentTarget.disabled = true;
      try { await rpc('reminder_delete', { p_id: r.id }); await load(); closeSheet(); toast('Hatırlatıcı silindi'); }
      catch (e) { toast(errText(e)); ev.currentTarget.disabled = false; }
    });
  });
}

// ------------------------------------------------------------------ bildirime dokununca
export async function openFire(id) {
  await load();
  const r = R.list.find((x) => x.id === id);
  if (!r) { // tek seferlik hatırlatıcı gelip bitmiş olabilir: yine de göster
    const { data } = await sb.from('reminders').select('*').eq('id', id).maybeSingle();
    if (!data) { toast('Bu hatırlatıcı silinmiş'); return; }
    return fireSheet(data);
  }
  fireSheet(r);
}
function fireSheet(r) {
  const interval = r.kind === 'interval';
  openSheet(`${sheetHead('Hatırlatıcı')}
    <div class="rem-fire"><span class="rf-i">⏰</span><b>${esc(r.text)}</b><span>${esc(describe(r))}</span></div>
    <button class="btn primary block" id="rf-ok" style="height:50px">Tamam</button>
    ${interval ? '<button class="btn block" id="rf-mute">Bugünlük sustur</button>'
    : `<p class="section-title" style="margin:2px 0 -6px">Ertele</p><div class="rem-snz"><button class="btn" data-sn="10">10 dk</button><button class="btn" data-sn="60">1 saat</button><button class="btn" data-sn="1440">Yarın</button></div>`}
    <button class="btn block" id="rf-edit">Düzenle</button>`, (el) => {
    el.querySelector('#rf-ok').onclick = () => closeSheet();
    el.querySelector('#rf-edit').onclick = () => { closeSheet(); setTimeout(() => openForm(r), 220); };
    el.querySelector('#rf-mute')?.addEventListener('click', async (ev) => {
      ev.currentTarget.disabled = true;
      try { await rpc('reminder_mute_today', { p_id: r.id }); await load(); closeSheet(); toast('Bugünlük susturuldu, yarın devam eder'); }
      catch (e) { toast(errText(e)); ev.currentTarget.disabled = false; }
    });
    el.querySelectorAll('[data-sn]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { const t = await rpc('reminder_snooze', { p_id: r.id, p_minutes: Number(b.dataset.sn) }); await load(); closeSheet(); toast(`Ertelendi · ${whenText(t)}`); }
      catch (e) { toast(errText(e)); b.disabled = false; }
    });
  });
}
