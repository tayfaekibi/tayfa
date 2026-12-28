-- 054: Hızlı oyuna Poligon. Haftalık rekor ötekiler gibi; ayrıca toplam puan tutulur (silahlar bununla açılır, sıfırlanmaz)
alter table public.quick_scores drop constraint if exists quick_scores_game_check;
alter table public.quick_scores add constraint quick_scores_game_check check (game in ('yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'kafa', 'poligon'));

create table if not exists public.quick_totals (
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null,
  total bigint not null default 0,
  primary key (user_id, game)
);
alter table public.quick_totals enable row level security;
revoke all on public.quick_totals from anon, authenticated;
grant all on public.quick_totals to service_role;

do $$ declare c text; begin
  -- quick_runs'ta oyun adı kısıtı varsa kaldır (adlar fonksiyonda denetleniyor)
  for c in select conname from pg_constraint where conrelid = 'public.quick_runs'::regclass and contype = 'c' loop execute format('alter table public.quick_runs drop constraint %I', c); end loop;
end $$;

create or replace function public.quick_records() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group(); r jsonb := '{}'::jsonb; g text; t record; t0 timestamptz := public.week_start();
begin
  if gid is null or not public.is_member(gid) then return r; end if;
  foreach g in array array['yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'kafa', 'poligon'] loop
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

create or replace function public.quick_start(p_game text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_game not in ('yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'poligon') then return; end if;
  insert into public.quick_runs (user_id, game, started_at) values (auth.uid(), p_game, now())
  on conflict (user_id) do update set game = excluded.game, started_at = now();
end $$;

create or replace function public.quick_score(p_game text, p_score int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); run public.quick_runs; secs numeric; cap int;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_game not in ('yilan', 'tugla', 'kostebek', 'yelken', 'kosu', 'kule', 'parasut', 'poligon') or p_score is null or p_score < 0 or p_score % 10 <> 0 then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  select * into run from public.quick_runs where user_id = auth.uid();
  if not found or run.game <> p_game or run.started_at < now() - interval '3 hours' then return public.quick_records(); end if;
  secs := extract(epoch from (now() - run.started_at));
  if p_game = 'poligon' then secs := least(secs, 200); end if; -- süreli oyun: duraklatmak tavanı büyütmez
  cap := 30 + ceil(secs * case p_game when 'yilan' then 40 when 'tugla' then 80 when 'kostebek' then 40 when 'yelken' then 20 when 'kule' then 60 when 'parasut' then 20 when 'poligon' then 700 else 30 end)::int;
  delete from public.quick_runs where user_id = auth.uid();
  if p_score > cap then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  if p_score > 0 then
    insert into public.quick_scores (group_id, game, user_id, score) values (gid, p_game, auth.uid(), p_score)
    on conflict (group_id, game, user_id) do update set score = excluded.score, achieved_at = now()
      where excluded.score > public.quick_scores.score or public.quick_scores.achieved_at < public.week_start();
    if p_game = 'poligon' then
      insert into public.quick_totals as q (user_id, game, total) values (auth.uid(), p_game, p_score)
      on conflict (user_id, game) do update set total = q.total + excluded.total;
    end if;
  end if;
  return public.quick_records();
end $$;
