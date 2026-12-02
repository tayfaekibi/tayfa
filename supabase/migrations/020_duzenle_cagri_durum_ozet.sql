-- 020 (3.9.0): mesaj düzenleme, sessiz saatler, çevrimiçi, açık oyun daveti, etkinlik günü durumu, yıl özeti

-- ---------------------------------------------------------------- mesaj düzenleme: 5 dk içinde bir kez
alter table public.messages add column if not exists edited_at timestamptz;

create or replace function public.edit_message(p_message uuid, p_iv text, p_ciphertext text, p_epk jsonb, p_keys jsonb, p_mentions uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message;
  if not found or m.sender is distinct from auth.uid() then raise exception 'TAYFA: Sadece kendi mesajını düzenleyebilirsin'; end if;
  if m.kind <> 'text' or m.game_id is not null then raise exception 'TAYFA: Bu mesaj düzenlenemez'; end if;
  if m.edited_at is not null then raise exception 'TAYFA: Mesaj bir kez düzenlenebilir'; end if;
  if m.created_at < now() - interval '5 minutes' then raise exception 'TAYFA: Düzenleme süresi (5 dk) doldu'; end if;
  if p_iv is null or p_ciphertext is null or p_keys is null then raise exception 'TAYFA: Mesaj boş'; end if;
  update public.messages set iv = p_iv, ciphertext = p_ciphertext, epk = p_epk, keys = p_keys,
    mentions = coalesce(p_mentions, '{}'), edited_at = now()
   where id = p_message;
end $$;
grant execute on function public.edit_message(uuid, text, text, jsonb, jsonb, uuid[]) to authenticated;

-- ---------------------------------------------------------------- sessiz saatler (İstanbul saatiyle)
alter table public.members add column if not exists quiet_from smallint;
alter table public.members add column if not exists quiet_to smallint;

create or replace function public.set_quiet_hours(p_from int, p_to int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_from is not null and (p_from < 0 or p_from > 23 or p_to is null or p_to < 0 or p_to > 23 or p_from = p_to) then
    raise exception 'TAYFA: Geçersiz saat';
  end if;
  update public.members set quiet_from = p_from, quiet_to = case when p_from is null then null else p_to end
   where user_id = auth.uid();
end $$;
grant execute on function public.set_quiet_hours(int, int) to authenticated;

-- ---------------------------------------------------------------- çevrimiçi (uygulama açıkken 30 sn'de bir)
alter table public.presence add column if not exists online_at timestamptz;

create or replace function public.ping_online() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.presence (user_id, online_at, seen_at) values (auth.uid(), now(), now() - interval '1 hour')
  on conflict (user_id) do update set online_at = now();
end $$;
grant execute on function public.ping_online() to authenticated;

create or replace function public.who_online() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.user_id), '{}')
    from public.presence p
    join public.members m on m.user_id = p.user_id and m.group_id = public.my_group() and m.status = 'active'
   where p.online_at > now() - interval '75 seconds'
$$;
grant execute on function public.who_online() to authenticated;

-- ---------------------------------------------------------------- açık oyun daveti: "Tavla atan var mı?"
create table if not exists public.game_calls (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  kind        text not null default 'tavla',
  created_by  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  status      text not null default 'open' check (status in ('open','taken','closed')),
  taken_by    uuid,
  game_id     uuid
);
create index if not exists game_calls_group_idx on public.game_calls (group_id, created_at desc);
alter table public.game_calls enable row level security;
grant select on public.game_calls to authenticated;
grant all on public.game_calls to service_role;
drop policy if exists "uye cagrilari gorur" on public.game_calls;
create policy "uye cagrilari gorur" on public.game_calls for select to authenticated using (public.is_member(group_id));

create or replace function public.open_call(p_kind text default 'tavla') returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); c uuid; others uuid[];
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_kind <> 'tavla' then raise exception 'TAYFA: Şimdilik sadece tavla'; end if;
  update public.game_calls set status = 'closed' where created_by = auth.uid() and status = 'open';
  insert into public.game_calls (group_id, kind, created_by) values (gid, p_kind, auth.uid()) returning id into c;
  select coalesce(array_agg(user_id), '{}') into others from public.members
   where group_id = gid and status = 'active' and user_id <> auth.uid();
  perform public.queue_notify(others, 'Tavla atan var mı? 🎲',
    public.member_name(gid, auth.uid()) || ' oyun arıyor · ilk kabul eden oynar', './#ana', 'cagri-' || c);
  return c;
end $$;
grant execute on function public.open_call(text) to authenticated;

create or replace function public.cancel_call(p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.game_calls set status = 'closed' where id = p_call and created_by = auth.uid() and status = 'open';
end $$;
grant execute on function public.cancel_call(uuid) to authenticated;

create or replace function public.accept_call(p_call uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.game_calls; gid uuid := public.my_group(); g uuid; starter int; st jsonb;
begin
  select * into c from public.game_calls where id = p_call for update;
  if not found or c.group_id is distinct from gid then raise exception 'TAYFA: Davet bulunamadı'; end if;
  if c.created_by = auth.uid() then raise exception 'TAYFA: Kendi davetini kabul edemezsin'; end if;
  if c.status <> 'open' or c.created_at < now() - interval '30 minutes' then
    raise exception 'TAYFA: Bu daveti başkası kaptı ya da süresi doldu';
  end if;
  starter := floor(random() * 2)::int;
  st := jsonb_build_object(
    'board', jsonb_build_array(-2,0,0,0,0,5, 0,3,0,0,0,-5, 5,0,0,0,-3,0, -5,0,0,0,0,2),
    'bar', jsonb_build_array(0,0), 'off', jsonb_build_array(0,0),
    'turn', starter, 'dice', '[]'::jsonb, 'score', jsonb_build_array(0,0), 'hand', 1);
  insert into public.games (group_id, kind, players, state, turn, match_to, created_by)
    values (gid, 'tavla', array[c.created_by, auth.uid()], st,
            case when starter = 0 then c.created_by else auth.uid() end, 5, c.created_by)
    returning id into g;
  update public.game_calls set status = 'taken', taken_by = auth.uid(), game_id = g where id = p_call;
  perform public.queue_notify(array[c.created_by], 'Tavla başladı 🎲',
    public.member_name(gid, auth.uid()) || ' davetini kabul etti' || case when starter = 0 then ', ilk zar senin' else '' end,
    './#oyun/' || g, 'tavla-' || g);
  return g;
end $$;
grant execute on function public.accept_call(uuid) to authenticated;

-- ---------------------------------------------------------------- etkinlik günü: Yoldayım / 10 dk gecikirim / Vardım
create table if not exists public.event_status (
  event_id  uuid not null references public.events(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  status    text not null check (status in ('yolda','gec','vardi')),
  at        timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_status enable row level security;
grant select on public.event_status to authenticated;
grant all on public.event_status to service_role;
drop policy if exists "uye durumlari gorur" on public.event_status;
create policy "uye durumlari gorur" on public.event_status for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_member(e.group_id)));

create or replace function public.set_event_status(p_event uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; who text; txt text; others uuid[];
begin
  select * into e from public.events where id = p_event;
  if not found or not public.is_member(e.group_id) or e.status <> 'approved' then raise exception 'TAYFA: Etkinlik bulunamadı'; end if;
  if now() < e.starts_at - interval '8 hours' or now() > e.starts_at + interval '4 hours' then
    raise exception 'TAYFA: Durum sadece etkinlik günü paylaşılır';
  end if;
  if p_status is null then
    delete from public.event_status where event_id = p_event and user_id = auth.uid();
    return;
  end if;
  if p_status not in ('yolda','gec','vardi') then raise exception 'TAYFA: Geçersiz durum'; end if;
  insert into public.event_status (event_id, user_id, status) values (p_event, auth.uid(), p_status)
  on conflict (event_id, user_id) do update set status = excluded.status, at = now();
  who := public.member_name(e.group_id, auth.uid());
  txt := case p_status when 'yolda' then who || ' yolda 🚗' when 'gec' then who || ' 10 dk gecikecek ⏱' else who || ' vardı 📍' end;
  select coalesce(array_agg(user_id), '{}') into others from public.rsvps
   where event_id = p_event and answer = 'yes' and user_id <> auth.uid();
  perform public.queue_notify(others, e.title, txt, './#plan/' || p_event, 'durum-' || p_event || '-' || auth.uid());
end $$;
grant execute on function public.set_event_status(uuid, text) to authenticated;

do $$ begin
  begin execute 'alter publication supabase_realtime add table public.game_calls'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.event_status'; exception when others then null; end;
end $$;

-- ---------------------------------------------------------------- yıl özeti
create or replace function public.year_summary(p_year int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group(); t0 timestamptz; t1 timestamptz; r jsonb := '{}'::jsonb;
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  t0 := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Istanbul');
  t1 := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Europe/Istanbul');

  -- oyunlar: tür başına maç sayısı ve kazananlar (botlar hariç)
  r := r || jsonb_build_object('games', coalesce((
    select jsonb_object_agg(kind, jsonb_build_object('n', n, 'wins', wins)) from (
      select g.kind, count(*) n,
        coalesce((select jsonb_object_agg(w, c) from (
          select winner w, count(*) c from public.games x
           where x.group_id = gid and x.kind = g.kind and x.status = 'finished' and x.finished_at >= t0 and x.finished_at < t1
             and x.winner is not null and not public.is_bot(x.winner) group by winner) z), '{}'::jsonb) wins
        from public.games g
       where g.group_id = gid and g.status = 'finished' and g.finished_at >= t0 and g.finished_at < t1
       group by g.kind) q), '{}'::jsonb));
  -- kim kaç maç oynadı
  r := r || jsonb_build_object('played', coalesce((
    select jsonb_object_agg(u, c) from (
      select u, count(*) c from public.games g, unnest(g.players) u
       where g.group_id = gid and g.status = 'finished' and g.finished_at >= t0 and g.finished_at < t1 and not public.is_bot(u)
       group by u) q), '{}'::jsonb));
  -- etkinlikler ve katılım
  r := r || jsonb_build_object('events', (select count(*) from public.events
     where group_id = gid and status = 'approved' and starts_at >= t0 and starts_at < least(t1, now())));
  r := r || jsonb_build_object('attend', coalesce((
    select jsonb_object_agg(user_id, c) from (
      select v.user_id, count(*) c from public.rsvps v join public.events e on e.id = v.event_id
       where e.group_id = gid and e.status = 'approved' and v.answer = 'yes' and e.starts_at >= t0 and e.starts_at < least(t1, now())
       group by v.user_id) q), '{}'::jsonb));
  -- fotoğraflar ve en çok beğenilen
  r := r || jsonb_build_object('photos', (select count(*) from public.photos where group_id = gid and created_at >= t0 and created_at < t1));
  r := r || jsonb_build_object('albums', (select count(*) from public.albums where group_id = gid and created_at >= t0 and created_at < t1 and title <> 'Tek fotoğraflar'));
  r := r || jsonb_build_object('top_photo', (
    select jsonb_build_object('id', p.id, 'thumb', p.thumb_path, 'path', p.path, 'likes', count(l.user_id))
      from public.photos p join public.photo_likes l on l.photo_id = p.id
     where p.group_id = gid and p.created_at >= t0 and p.created_at < t1
     group by p.id order by count(l.user_id) desc, p.created_at limit 1));
  -- günün sorusu: doğru cevap sayısı
  r := r || jsonb_build_object('quiz', coalesce((
    select jsonb_object_agg(user_id, c) from (
      select user_id, count(*) filter (where correct) c from public.quiz_answers
       where group_id = gid and day >= t0::date and day < t1::date group by user_id) q), '{}'::jsonb));
  -- sohbet (mesajlar 30 gün tutulduğu için son 30 gün)
  r := r || jsonb_build_object('chat', coalesce((
    select jsonb_object_agg(sender, c) from (
      select sender, count(*) c from public.messages
       where group_id = gid and game_id is null and kind in ('text','voice','snap') and sender is not null
         and created_at > now() - interval '30 days'
       group by sender) q), '{}'::jsonb));
  return r;
end $$;
grant execute on function public.year_summary(int) to authenticated;
