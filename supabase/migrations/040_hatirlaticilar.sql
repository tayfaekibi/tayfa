-- 040: Kişisel hatırlatıcılar
-- Herkes kendi hatırlatıcısını kurar; sadece kendisine bildirim gider, başkası göremez.
-- Türler: bir kez, her gün, haftanın günleri, her ay, belirli aralıkla (gün içinde seçilen saatler arasında).
-- İsteğe bağlı başlangıç ve bitiş tarihi. Saatler Türkiye saatiyledir.
create table if not exists public.reminders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  text          text not null check (char_length(text) between 1 and 120),
  kind          text not null check (kind in ('once', 'daily', 'weekly', 'monthly', 'interval')),
  at_time       time,                 -- once, daily, weekly, monthly
  days          int[],                -- weekly (zorunlu), interval (boşsa her gün); 1 = Pazartesi … 7 = Pazar
  month_day     int check (month_day between 1 and 31),
  every_min     int check (every_min between 15 and 720),
  from_time     time,
  to_time       time,
  start_date    date,                 -- once: hatırlatma günü; diğerleri: isteğe bağlı başlangıç
  end_date      date,
  next_at       timestamptz,
  snooze_at     timestamptz,
  muted_until   timestamptz,
  paused        boolean not null default false,
  done_at       timestamptz,
  last_fired_at timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists reminders_due on public.reminders (next_at) where done_at is null and not paused;
create index if not exists reminders_user on public.reminders (user_id);
alter table public.reminders enable row level security;
drop policy if exists reminders_own on public.reminders;
create policy reminders_own on public.reminders for select using (user_id = auth.uid());
revoke all on public.reminders from anon, authenticated;
grant select on public.reminders to authenticated;

-- Verilen andan sonraki ilk hatırlatma zamanı (yoksa null)
create or replace function public.reminder_next(r public.reminders, p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  tz constant text := 'Europe/Istanbul';
  loc timestamp := p_after at time zone tz;
  d date; i int; cand timestamp; dow int; dim int; k int;
begin
  if r.kind = 'once' then
    cand := r.start_date + r.at_time;
    if cand > loc then return cand at time zone tz; end if;
    return null;
  end if;
  d := greatest(loc::date, coalesce(r.start_date, loc::date));
  for i in 0..400 loop
    exit when r.end_date is not null and d > r.end_date;
    dow := extract(isodow from d)::int;
    if r.kind = 'daily' then
      cand := d + r.at_time; if cand > loc then return cand at time zone tz; end if;
    elsif r.kind = 'weekly' then
      if dow = any(r.days) then cand := d + r.at_time; if cand > loc then return cand at time zone tz; end if; end if;
    elsif r.kind = 'monthly' then
      dim := extract(day from (date_trunc('month', d::timestamp) + interval '1 month - 1 day'))::int;
      if extract(day from d)::int = least(r.month_day, dim) then
        cand := d + r.at_time; if cand > loc then return cand at time zone tz; end if;
      end if;
    elsif r.kind = 'interval' then
      if r.days is null or cardinality(r.days) = 0 or dow = any(r.days) then
        if loc < d + r.from_time then return (d + r.from_time) at time zone tz; end if;
        if loc::date = d then
          k := floor(extract(epoch from (loc - (d + r.from_time))) / 60 / r.every_min)::int + 1;
          cand := d + r.from_time + make_interval(mins => k * r.every_min);
          if cand::date = d and cand::time <= r.to_time then return cand at time zone tz; end if;
        end if;
      end if;
    end if;
    d := d + 1;
  end loop;
  return null;
end $$;

-- Kaydet (yeni ya da düzenleme)
create or replace function public.reminder_save(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.reminders; v_days int[]; nxt timestamptz; today date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if auth.uid() is null then raise exception 'TAYFA: Giriş gerekli'; end if;
  if p_id is not null then
    select * into r from public.reminders where id = p_id and user_id = auth.uid() for update;
    if not found then raise exception 'TAYFA: Hatırlatıcı bulunamadı'; end if;
  else
    if (select count(*) from public.reminders where user_id = auth.uid() and done_at is null) >= 30 then
      raise exception 'TAYFA: En fazla 30 hatırlatıcı kurabilirsin';
    end if;
    r.id := gen_random_uuid(); r.user_id := auth.uid(); r.created_at := now(); r.paused := false;
  end if;
  r.text := left(trim(coalesce(p->>'text', '')), 120);
  if r.text = '' then raise exception 'TAYFA: Ne hatırlatılacağını yaz'; end if;
  r.kind := p->>'kind';
  if r.kind is null or r.kind not in ('once', 'daily', 'weekly', 'monthly', 'interval') then raise exception 'TAYFA: Tekrar türü seçilmeli'; end if;
  begin
    r.at_time := nullif(p->>'at_time', '')::time; r.from_time := nullif(p->>'from_time', '')::time; r.to_time := nullif(p->>'to_time', '')::time;
    r.start_date := nullif(p->>'start_date', '')::date; r.end_date := nullif(p->>'end_date', '')::date;
    r.month_day := nullif(p->>'month_day', '')::int; r.every_min := nullif(p->>'every_min', '')::int;
  exception when others then raise exception 'TAYFA: Saat ya da tarih geçersiz'; end;
  select array_agg(distinct e::int order by e::int) into v_days
    from jsonb_array_elements_text(case when jsonb_typeof(p->'days') = 'array' then p->'days' else '[]'::jsonb end) e
   where e ~ '^[1-7]$';
  r.days := v_days;

  if r.kind = 'interval' then
    if r.every_min is null or r.every_min < 15 or r.every_min > 720 then raise exception 'TAYFA: Aralık 15 dakika ile 12 saat arasında olmalı'; end if;
    if r.from_time is null or r.to_time is null or r.from_time >= r.to_time then raise exception 'TAYFA: Başlangıç saati bitiş saatinden önce olmalı'; end if;
    r.at_time := null; r.month_day := null;
  else
    if r.at_time is null then raise exception 'TAYFA: Saat seçilmeli'; end if;
    r.every_min := null; r.from_time := null; r.to_time := null;
    if r.kind <> 'weekly' then r.days := null; end if;
    if r.kind <> 'monthly' then r.month_day := null; end if;
  end if;
  if r.kind = 'weekly' and (r.days is null or cardinality(r.days) = 0) then raise exception 'TAYFA: En az bir gün seç'; end if;
  if r.kind = 'monthly' and r.month_day is null then raise exception 'TAYFA: Ayın gününü seç'; end if;
  if r.kind = 'once' then
    if r.start_date is null then raise exception 'TAYFA: Tarih seçilmeli'; end if;
    r.end_date := null;
  else
    if r.start_date is not null and r.end_date is not null and r.end_date < r.start_date then raise exception 'TAYFA: Bitiş tarihi başlangıçtan önce olamaz'; end if;
    if r.end_date is not null and r.end_date < today then raise exception 'TAYFA: Bitiş tarihi geçmişte'; end if;
  end if;

  nxt := public.reminder_next(r, now());
  if nxt is null then
    if r.kind = 'once' then raise exception 'TAYFA: Seçtiğin zaman geçmişte'; end if;
    raise exception 'TAYFA: Bu ayarlarla gelecek bir hatırlatma yok';
  end if;
  r.next_at := nxt; r.done_at := null; r.snooze_at := null; r.muted_until := null;

  insert into public.reminders as t (id, user_id, text, kind, at_time, days, month_day, every_min, from_time, to_time,
                                     start_date, end_date, next_at, snooze_at, muted_until, paused, done_at, last_fired_at, created_at)
    values (r.id, r.user_id, r.text, r.kind, r.at_time, r.days, r.month_day, r.every_min, r.from_time, r.to_time,
            r.start_date, r.end_date, r.next_at, null, null, coalesce(r.paused, false), null, r.last_fired_at, r.created_at)
  on conflict (id) do update set text = excluded.text, kind = excluded.kind, at_time = excluded.at_time, days = excluded.days,
    month_day = excluded.month_day, every_min = excluded.every_min, from_time = excluded.from_time, to_time = excluded.to_time,
    start_date = excluded.start_date, end_date = excluded.end_date, next_at = excluded.next_at,
    snooze_at = null, muted_until = null, done_at = null
  where t.user_id = auth.uid();
  return r.id;
end $$;

create or replace function public.reminder_delete(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.reminders where id = p_id and user_id = auth.uid();
$$;

create or replace function public.reminder_pause(p_id uuid, p_paused boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reminders;
begin
  select * into r from public.reminders where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'TAYFA: Hatırlatıcı bulunamadı'; end if;
  if coalesce(p_paused, false) then
    update public.reminders set paused = true, snooze_at = null where id = p_id;
  else
    r.paused := false;
    update public.reminders set paused = false, muted_until = null, next_at = public.reminder_next(r, now()),
           done_at = case when public.reminder_next(r, now()) is null then now() else null end
     where id = p_id;
  end if;
end $$;

-- Ertele: p_minutes dakika sonra bir kez daha hatırlat (asıl düzen bozulmaz)
create or replace function public.reminder_snooze(p_id uuid, p_minutes int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 2880 then raise exception 'TAYFA: Erteleme süresi geçersiz'; end if;
  t := now() + make_interval(mins => p_minutes);
  update public.reminders set snooze_at = t where id = p_id and user_id = auth.uid();
  if not found then raise exception 'TAYFA: Hatırlatıcı bulunamadı'; end if;
  return t;
end $$;

-- Bugünlük sustur: gece yarısına kadar gelmez, yarın kaldığı yerden sürer
create or replace function public.reminder_mute_today(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders
     set muted_until = (((now() at time zone 'Europe/Istanbul')::date + 1)::timestamp at time zone 'Europe/Istanbul'), snooze_at = null
   where id = p_id and user_id = auth.uid();
  if not found then raise exception 'TAYFA: Hatırlatıcı bulunamadı'; end if;
end $$;

-- Zamanı gelenleri bildirim sırasına koyar (her dakika çalışır)
create or replace function public.run_user_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reminders; fire boolean; nxt timestamptz;
begin
  for r in
    select * from public.reminders
     where not paused and ((done_at is null and next_at <= now()) or snooze_at <= now())
     for update skip locked
  loop
    fire := false;
    if r.snooze_at is not null and r.snooze_at <= now() then fire := true; r.snooze_at := null; end if;
    if r.done_at is null and r.next_at is not null and r.next_at <= now() then
      if r.muted_until is null or r.muted_until <= now() then fire := true; end if;
      nxt := public.reminder_next(r, now());
      r.next_at := nxt;
      if nxt is null then r.done_at := now(); end if;
    end if;
    update public.reminders set snooze_at = r.snooze_at, next_at = r.next_at, done_at = r.done_at,
           last_fired_at = case when fire then now() else last_fired_at end,
           muted_until = case when muted_until <= now() then null else muted_until end
     where id = r.id;
    if fire then
      insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
        values (array[r.user_id], 'Hatırlatıcı ⏰', r.text, './#hatirlat/' || r.id, 'hatirlat-' || r.id, false);
    end if;
  end loop;
  -- biten tek seferlikler bir gün sonra silinir
  delete from public.reminders where done_at is not null and done_at < now() - interval '1 day' and snooze_at is null;
end $$;

revoke execute on function public.reminder_next(public.reminders, timestamptz), public.run_user_reminders() from public, anon, authenticated;
grant execute on function public.reminder_next(public.reminders, timestamptz), public.run_user_reminders() to service_role;
revoke execute on function public.reminder_save(uuid, jsonb), public.reminder_delete(uuid), public.reminder_pause(uuid, boolean),
  public.reminder_snooze(uuid, int), public.reminder_mute_today(uuid) from public, anon;
grant execute on function public.reminder_save(uuid, jsonb), public.reminder_delete(uuid), public.reminder_pause(uuid, boolean),
  public.reminder_snooze(uuid, int), public.reminder_mute_today(uuid) to authenticated, service_role;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'tayfa-kisisel-hatirlatici';
  perform cron.schedule('tayfa-kisisel-hatirlatici', '* * * * *', 'select public.run_user_reminders();');
end $$;
