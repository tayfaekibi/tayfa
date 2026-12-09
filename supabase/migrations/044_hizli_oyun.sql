-- 044: Hızlı oyunlar (Yılan, Tuğla kırma) için grup rekorları
-- Tek kişilik küçük oyunlar; "Ayın oyuncusu" hesabına girmez. Her kişinin en iyi puanı tutulur, grubun rekoru en yükseğidir.
-- Puanı telefon bildirir; sunucu oyunun ne zaman başladığını kendisi kaydeder ve o süreye sığmayacak puanı kabul etmez.
create table if not exists public.quick_runs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  game       text not null,
  started_at timestamptz not null default now()
);
create table if not exists public.quick_scores (
  group_id    uuid not null references public.groups(id) on delete cascade,
  game        text not null check (game in ('yilan', 'tugla')),
  user_id     uuid not null references auth.users(id) on delete cascade,
  score       int  not null check (score >= 0),
  achieved_at timestamptz not null default now(),
  primary key (group_id, game, user_id)
);
alter table public.quick_runs enable row level security;
alter table public.quick_scores enable row level security;
revoke all on public.quick_runs, public.quick_scores from anon, authenticated;

-- Grubun rekorları + benim en iyi puanlarım
create or replace function public.quick_records() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group(); r jsonb := '{}'::jsonb; g text; t record;
begin
  if gid is null or not public.is_member(gid) then return r; end if;
  foreach g in array array['yilan', 'tugla'] loop
    select s.user_id, s.score into t
      from public.quick_scores s
      join public.members m on m.group_id = s.group_id and m.user_id = s.user_id and m.status = 'active'
     where s.group_id = gid and s.game = g and s.score > 0
     order by s.score desc, s.achieved_at asc limit 1;
    r := r || jsonb_build_object(g, case when t.user_id is null then null else jsonb_build_object('user_id', t.user_id, 'score', t.score) end);
    r := r || jsonb_build_object('my_' || g, coalesce((select s.score from public.quick_scores s where s.group_id = gid and s.game = g and s.user_id = auth.uid()), 0));
  end loop;
  return r;
end $$;

create or replace function public.quick_start(p_game text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_game not in ('yilan', 'tugla') then return; end if;
  insert into public.quick_runs (user_id, game, started_at) values (auth.uid(), p_game, now())
  on conflict (user_id) do update set game = excluded.game, started_at = now();
end $$;

-- Oyun bitti: puanı kaydet (kendi en iyisinden yüksekse). Dönen değer: güncel rekorlar
create or replace function public.quick_score(p_game text, p_score int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); run public.quick_runs; secs numeric; cap int;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_game not in ('yilan', 'tugla') or p_score is null or p_score < 0 or p_score % 10 <> 0 then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  select * into run from public.quick_runs where user_id = auth.uid();
  if not found or run.game <> p_game or run.started_at < now() - interval '3 hours' then return public.quick_records(); end if;
  secs := extract(epoch from (now() - run.started_at));
  -- en hızlı oyunda bile saniyede bu kadardan fazla puan toplanamaz (yılan: 4 yem, tuğla: 8 tuğla)
  cap := 30 + ceil(secs * case when p_game = 'yilan' then 40 else 80 end)::int;
  delete from public.quick_runs where user_id = auth.uid();
  if p_score > cap then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  if p_score > 0 then
    insert into public.quick_scores (group_id, game, user_id, score) values (gid, p_game, auth.uid(), p_score)
    on conflict (group_id, game, user_id) do update set score = excluded.score, achieved_at = now()
      where excluded.score > public.quick_scores.score;
  end if;
  return public.quick_records();
end $$;
revoke execute on function public.quick_records(), public.quick_start(text), public.quick_score(text, int) from public, anon;
grant execute on function public.quick_records(), public.quick_start(text), public.quick_score(text, int) to authenticated;
