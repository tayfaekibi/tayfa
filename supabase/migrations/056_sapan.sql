-- 056: Hızlı oyuna Sapan. Robota karşı üst üste galibiyet haftalık rekordur; arkadaş maçı için davet kaydı tutulur.
alter table public.quick_scores drop constraint if exists quick_scores_game_check;
alter table public.quick_scores add constraint quick_scores_game_check check (game in ('yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'kafa', 'poligon', 'emir', 'sapan'));

create or replace function public.quick_records() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group(); r jsonb := '{}'::jsonb; g text; t record; t0 timestamptz := public.week_start();
begin
  if gid is null or not public.is_member(gid) then return r; end if;
  foreach g in array array['yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'kafa', 'poligon', 'emir', 'sapan'] loop
    select s.user_id, s.score into t
      from public.quick_scores s
      join public.members m on m.group_id = s.group_id and m.user_id = s.user_id and m.status = 'active'
     where s.group_id = gid and s.game = g and s.score > 0 and s.achieved_at >= t0
     order by s.score desc, s.achieved_at asc limit 1;
    r := r || jsonb_build_object(g, case when t.user_id is null then null else jsonb_build_object('user_id', t.user_id, 'score', t.score) end);
    r := r || jsonb_build_object('my_' || g, coalesce((select s.score from public.quick_scores s where s.group_id = gid and s.game = g and s.user_id = auth.uid() and s.achieved_at >= t0), 0));
  end loop;
  return r || jsonb_build_object('tot_poligon', coalesce((select q.total from public.quick_totals q where q.user_id = auth.uid() and q.game = 'poligon'), 0));
end $$;

-- ---- Robota karşı seri. open_at: başlamış ama sonucu gelmemiş maç; yarıda bırakılan maç yenilgi sayılır
create table if not exists public.sapan_runs (
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  streak int not null default 0,
  streak_at timestamptz not null default now(),
  open_at timestamptz,
  primary key (user_id, group_id)
);
alter table public.sapan_runs enable row level security;
revoke all on public.sapan_runs from anon, authenticated;
grant all on public.sapan_runs to service_role;

create or replace function public.sapan_start() returns int
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); n int;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  insert into public.sapan_runs as k (user_id, group_id, open_at) values (auth.uid(), gid, now())
  on conflict (user_id, group_id) do update
    set streak = case when k.open_at is not null or k.streak_at < public.week_start() then 0 else k.streak end, open_at = now()
  returning streak into n;
  return n;
end $$;

create or replace function public.sapan_result(p_win boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); k public.sapan_runs; n int := 0;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  select * into k from public.sapan_runs where user_id = auth.uid() and group_id = gid for update;
  if not found or k.open_at is null then return jsonb_build_object('streak', coalesce(k.streak, 0), 'rec', public.quick_records()); end if;
  -- geri sayımla birlikte 6 saniyeden erken gelen galibiyet sayılmaz
  if p_win and k.open_at < now() - interval '6 seconds' then n := (case when k.streak_at < public.week_start() then 0 else k.streak end) + 1;
  elsif p_win then n := k.streak; end if;
  update public.sapan_runs set streak = n, streak_at = now(), open_at = null where user_id = auth.uid() and group_id = gid;
  if n > 0 then
    insert into public.quick_scores (group_id, game, user_id, score) values (gid, 'sapan', auth.uid(), n)
    on conflict (group_id, game, user_id) do update set score = excluded.score, achieved_at = now()
      where excluded.score > public.quick_scores.score or public.quick_scores.achieved_at < public.week_start();
  end if;
  return jsonb_build_object('streak', n, 'rec', public.quick_records());
end $$;

-- ---- Arkadaşla: davet
create table if not exists public.sapan_duels (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  a uuid not null references auth.users(id) on delete cascade,
  b uuid not null references auth.users(id) on delete cascade,
  a_name text not null default '',
  status text not null default 'wait' check (status in ('wait', 'on', 'no', 'busy', 'x')),
  created_at timestamptz not null default now()
);
create index if not exists sapan_duels_a_idx on public.sapan_duels (a, created_at desc);
alter table public.sapan_duels enable row level security;
revoke all on public.sapan_duels from anon, authenticated;
grant select on public.sapan_duels to authenticated;
grant all on public.sapan_duels to service_role;
drop policy if exists "sapan taraflari gorur" on public.sapan_duels;
create policy "sapan taraflari gorur" on public.sapan_duels for select to authenticated using (auth.uid() in (a, b));
do $$ begin
  begin execute 'alter publication supabase_realtime add table public.sapan_duels'; exception when others then null; end;
end $$;

create or replace function public.sapan_invite(p_to uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); d uuid; nm text;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_to = auth.uid() or not exists (select 1 from public.members where group_id = gid and user_id = p_to and status = 'active') then raise exception 'TAYFA: Bu kişi grupta değil'; end if;
  if (select count(*) from public.sapan_duels where a = auth.uid() and created_at > now() - interval '5 minutes') >= 12 then raise exception 'TAYFA: Çok sık davet gönderdin, biraz bekle'; end if;
  delete from public.sapan_duels where a = auth.uid() and created_at < now() - interval '1 day';
  update public.sapan_duels set status = 'x' where a = auth.uid() and status = 'wait';
  nm := public.member_name(gid, auth.uid());
  insert into public.sapan_duels (group_id, a, b, a_name) values (gid, auth.uid(), p_to, nm) returning id into d;
  perform set_config('tayfa.gid', gid::text, true);
  insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
  values (array[p_to], 'Sapan 🏹', split_part(nm, ' ', 1) || ' seni sapana çağırıyor', './#sapan/' || d, 'sapan-' || d, false);
  return d;
end $$;

-- Davetin son hâli (yalnız iki taraf görür); left: kalan saniye
create or replace function public.sapan_get(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'group_id', d.group_id, 'a', d.a, 'b', d.b, 'a_name', d.a_name, 'status', d.status,
    'left', greatest(0, 30 - extract(epoch from now() - d.created_at))::int)
  from public.sapan_duels d where d.id = p_id and auth.uid() in (d.a, d.b)
$$;

create or replace function public.sapan_answer(p_id uuid, p_status text) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.sapan_duels;
begin
  select * into d from public.sapan_duels where id = p_id and b = auth.uid() for update;
  if not found or p_status not in ('on', 'no', 'busy') then raise exception 'TAYFA: Davet bulunamadı'; end if;
  if d.status <> 'wait' then return d.status; end if;
  if d.created_at < now() - interval '33 seconds' then update public.sapan_duels set status = 'x' where id = p_id; return 'x'; end if;
  update public.sapan_duels set status = p_status where id = p_id;
  return p_status;
end $$;

create or replace function public.sapan_cancel(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.sapan_duels set status = 'x' where id = p_id and a = auth.uid() and status = 'wait'
$$;

revoke all on function public.sapan_start(), public.sapan_result(boolean), public.sapan_invite(uuid), public.sapan_get(uuid), public.sapan_answer(uuid, text), public.sapan_cancel(uuid) from public, anon;
grant execute on function public.sapan_start(), public.sapan_result(boolean), public.sapan_invite(uuid), public.sapan_get(uuid), public.sapan_answer(uuid, text), public.sapan_cancel(uuid) to authenticated;
