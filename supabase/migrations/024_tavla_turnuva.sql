-- 024: Tavla turnuvası
--   3 kişi: lig (herkes herkesle, galibiyet 2 puan)
--   4 / 8 kişi: düz eleme
--   6 kişi: eleme; ilk turdan 3 kazanan + en iyi kaybeden yarı finale çıkar
--   5 ve 7 kişi açılamaz, botlar giremez.
-- Maçları grubun tamamı izler; turnuva sohbeti sadece katılanlarındır (uçtan uca şifreli).

create table if not exists public.tournaments (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  kind        text not null default 'tavla',
  format      text not null check (format in ('lig','eleme')),
  match_to    int  not null default 5,
  players     uuid[] not null,
  status      text not null default 'active' check (status in ('active','finished','cancelled')),
  winner      uuid,
  state       jsonb not null default '{}'::jsonb,
  created_by  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists tournaments_group_idx on public.tournaments (group_id, created_at desc);
alter table public.tournaments enable row level security;
grant select on public.tournaments to authenticated;
grant all on public.tournaments to service_role;
drop policy if exists "uye turnuvalari gorur" on public.tournaments;
create policy "uye turnuvalari gorur" on public.tournaments for select to authenticated using (public.is_member(group_id));

alter table public.games add column if not exists tournament_id uuid references public.tournaments(id) on delete cascade;
alter table public.games add column if not exists t_round int;
alter table public.games add column if not exists t_slot int;
create index if not exists games_tournament_idx on public.games (tournament_id) where tournament_id is not null;

alter table public.messages add column if not exists tournament_id uuid references public.tournaments(id) on delete cascade;
create index if not exists messages_tournament_idx on public.messages (tournament_id, created_at) where tournament_id is not null;

create or replace function public.is_t_player(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tournaments t where t.id = tid and auth.uid() = any(t.players));
$$;
grant execute on function public.is_t_player(uuid) to authenticated;

-- Mesaj izinleri: turnuva sohbetini sadece katılanlar görür ve yazar
drop policy if exists "uye mesajlari gorur" on public.messages;
create policy "uye mesajlari gorur" on public.messages for select to authenticated
  using (public.is_member(group_id) and (game_id is null or public.is_player(game_id))
         and (tournament_id is null or public.is_t_player(tournament_id)));

drop policy if exists "uye mesaj gonderir" on public.messages;
create policy "uye mesaj gonderir" on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.is_member(group_id) and payload is null
              and (kind in ('text','voice') or (kind = 'snap' and game_id is null and tournament_id is null and audio_path is not null))
              and (game_id is null or (public.is_player(game_id)
                   and exists (select 1 from public.games g where g.id = game_id and g.group_id = messages.group_id)))
              and (tournament_id is null or (game_id is null and public.is_t_player(tournament_id)
                   and exists (select 1 from public.tournaments t where t.id = tournament_id and t.group_id = messages.group_id))));

-- Bildirim: turnuva sohbeti mesajı katılanlara gider
create or replace function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text; targets uuid[]; direct uuid[]; replied uuid;
begin
  if new.kind = 'system' then return null; end if;
  who := public.member_name(new.group_id, new.sender);

  if new.tournament_id is not null then
    select coalesce(array_agg(u), '{}') into targets
      from public.tournaments t, unnest(t.players) u
     where t.id = new.tournament_id and u <> new.sender;
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Turnuva · ' || who,
              case when new.kind = 'voice' then 'Sesli mesaj gönderdi' else 'Mesaj gönderdi' end,
              './#turnuva/' || new.tournament_id, 'turnuva-sohbet-' || new.tournament_id, false);
    return null;
  end if;

  if new.game_id is not null then
    select coalesce(array_agg(u), '{}') into targets
      from public.games g, unnest(g.players) u
     where g.id = new.game_id and u <> new.sender;
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Tavla · ' || who,
              case when new.kind = 'voice' then 'Sesli mesaj gönderdi' else 'Mesaj gönderdi' end,
              './#oyun/' || new.game_id, 'oyun-sohbet-' || new.game_id, false);
    return null;
  end if;

  if new.reply_to is not null then
    select sender into replied from public.messages where id = new.reply_to;
  end if;

  select coalesce(array_agg(user_id), '{}') into direct from public.members
   where group_id = new.group_id and status = 'active' and user_id <> new.sender
     and chat_notify <> 'off'
     and (not chat_muted or chat_mute_mentions)
     and (user_id = any(new.mentions) or user_id = replied);
  if replied is not null and replied = any(direct) then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (array[replied], 'Sohbet', who || ' sana yanıt verdi', './#sohbet', 'bahis-' || new.id, true);
  end if;
  if cardinality(array_remove(direct, replied)) > 0 then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (array_remove(direct, replied), 'Sohbet', who || ' senden bahsetti', './#sohbet', 'bahis-' || new.id, true);
  end if;

  select coalesce(array_agg(user_id), '{}') into targets from public.members
   where group_id = new.group_id and status = 'active' and user_id <> new.sender
     and chat_notify = 'all' and not chat_muted
     and not (user_id = any(new.mentions)) and user_id is distinct from replied;
  if cardinality(targets) > 0 then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Sohbet',
              case when new.kind = 'voice' then who || ' sesli mesaj gönderdi'
                   when new.kind = 'snap' then who || ' anlık gönderdi 📸'
                   else who || ' yeni mesaj gönderdi' end,
              './#sohbet', 'sohbet-' || new.group_id, false);
  end if;
  return null;
end $$;

-- Turnuva için yeni tavla maçı
create or replace function public.t_new_game(p_tid uuid, a uuid, b uuid, p_round int, p_slot int, p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; g uuid; starter int; st jsonb;
begin
  select * into t from public.tournaments where id = p_tid;
  starter := floor(random() * 2)::int;
  st := jsonb_build_object(
    'board', jsonb_build_array(-2,0,0,0,0,5, 0,3,0,0,0,-5, 5,0,0,0,-3,0, -5,0,0,0,0,2),
    'bar', jsonb_build_array(0,0), 'off', jsonb_build_array(0,0),
    'turn', starter, 'dice', '[]'::jsonb, 'score', jsonb_build_array(0,0), 'hand', 1);
  insert into public.games (group_id, kind, players, state, turn, match_to, created_by, tournament_id, t_round, t_slot)
    values (t.group_id, 'tavla', array[a, b], st, case when starter = 0 then a else b end,
            t.match_to, t.created_by, p_tid, p_round, p_slot)
    returning id into g;
  perform public.queue_notify(array[a], 'Turnuva · ' || p_label || ' 🏆',
    public.member_name(t.group_id, b) || ' ile maçın başladı' || case when starter = 0 then ', ilk zar senin' else '' end,
    './#oyun/' || g, 'tavla-' || g);
  perform public.queue_notify(array[b], 'Turnuva · ' || p_label || ' 🏆',
    public.member_name(t.group_id, a) || ' ile maçın başladı' || case when starter = 1 then ', ilk zar senin' else '' end,
    './#oyun/' || g, 'tavla-' || g);
  return g;
end $$;

-- Tur adı (eleme): son tur final, ondan önceki yarı final, 8 kişide ilk tur çeyrek final
create or replace function public.t_round_name(n int, r int) returns text
language sql immutable set search_path = '' as $$
  select case
    when n = 3 then r || '. tur'
    when r = (case n when 4 then 2 else 3 end) then 'Final'
    when r = (case n when 4 then 2 else 3 end) - 1 then 'Yarı final'
    when n = 8 and r = 1 then 'Çeyrek final'
    else 'İlk tur' end;
$$;

create or replace function public.create_tournament(p_players uuid[], p_match_to int default 5)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); n int; ps uuid[]; tid uuid; fmt text; m int; i int;
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  select array_agg(distinct u) into ps from unnest(p_players) u;
  n := coalesce(cardinality(ps), 0);
  if not (auth.uid() = any(ps)) then raise exception 'TAYFA: Turnuvayı açan da katılmalı'; end if;
  if n not in (3, 4, 6, 8) then raise exception 'TAYFA: Turnuva 3, 4, 6 ya da 8 kişiyle açılır'; end if;
  if exists (select 1 from unnest(ps) u where public.is_bot(u)
             or not exists (select 1 from public.members where group_id = gid and user_id = u and status = 'active')) then
    raise exception 'TAYFA: Turnuvaya sadece gruptaki kişiler girebilir';
  end if;
  if exists (select 1 from public.tournaments where group_id = gid and status = 'active' and players && ps) then
    raise exception 'TAYFA: Seçilenlerden birinin devam eden bir turnuvası var';
  end if;
  m := case when p_match_to in (1, 3, 5, 7) then p_match_to else 5 end;
  fmt := case when n = 3 then 'lig' else 'eleme' end;
  -- kura
  select array_agg(u order by random()) into ps from unnest(ps) u;
  insert into public.tournaments (group_id, format, match_to, players, created_by)
    values (gid, fmt, m, ps, auth.uid()) returning id into tid;
  if fmt = 'lig' then
    perform public.t_new_game(tid, ps[1], ps[2], 1, 0, '1. tur');
    perform public.t_new_game(tid, ps[1], ps[3], 2, 0, '2. tur');
    perform public.t_new_game(tid, ps[2], ps[3], 3, 0, '3. tur');
  else
    for i in 0 .. n / 2 - 1 loop
      perform public.t_new_game(tid, ps[2 * i + 1], ps[2 * i + 2], 1, i, public.t_round_name(n, 1));
    end loop;
  end if;
  perform public.post_system(gid, jsonb_build_object('type', 'game', 'text',
    '🏆 ' || public.member_name(gid, auth.uid()) || ' ' || n || ' kişilik tavla turnuvası başlattı · '
    || case when fmt = 'lig' then 'lig usulü' else 'eleme usulü' end || ' · '
    || case when m = 1 then 'tek el' else m || ' sayılık maçlar' end));
  return tid;
end $$;
grant execute on function public.create_tournament(uuid[], int) to authenticated;

-- Turnuvayı bitir
create or replace function public.t_finish(p_tid uuid, p_winner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; others uuid[];
begin
  update public.tournaments set status = 'finished', winner = p_winner, finished_at = now()
   where id = p_tid and status = 'active' returning * into t;
  if not found then return; end if;
  perform public.post_system(t.group_id, jsonb_build_object('type', 'game', 'text',
    '🏆 ' || public.member_name(t.group_id, p_winner) || ' tavla turnuvasının şampiyonu oldu!'));
  select coalesce(array_agg(user_id), '{}') into others from public.members
   where group_id = t.group_id and status = 'active' and user_id <> p_winner;
  perform public.queue_notify(array[p_winner], 'Şampiyonsun! 🏆', 'Tavla turnuvasını kazandın', './#turnuva/' || p_tid, 'turnuva-' || p_tid);
  perform public.queue_notify(others, 'Turnuva bitti 🏆',
    public.member_name(t.group_id, p_winner) || ' tavla turnuvasının şampiyonu', './#turnuva/' || p_tid, 'turnuva-' || p_tid);
end $$;

-- Bir maç bitince turnuvayı ilerlet
create or replace function public.t_advance(p_tid uuid, r int) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; n int; last_r int; w uuid[]; bl record; s int; a uuid; b uuid;
        x uuid; y uuid; z uuid; ws uuid[];
begin
  select * into t from public.tournaments where id = p_tid for update;
  if not found or t.status <> 'active' then return; end if;
  n := cardinality(t.players);

  -- ---------------------------------------------------------------- lig
  if t.format = 'lig' then
    if exists (select 1 from public.games where tournament_id = p_tid and status <> 'finished') then return; end if;
    -- puan (galibiyet 2), averaj (alınan − verilen sayı)
    with tab as (
      select p.u,
             sum(case when g.winner = p.u then 2 else 0 end)::int as pts,
             sum((g.state->'score'->>((p.i - 1)::int))::int - (g.state->'score'->>((2 - p.i)::int))::int)::int as av
        from public.games g, unnest(g.players) with ordinality p(u, i)
       where g.tournament_id = p_tid group by p.u),
    top as (select pts, av from tab order by pts desc, av desc limit 1)
    select array_agg(tab.u order by random()) into ws from tab, top where tab.pts = top.pts and tab.av = top.av;
    if cardinality(ws) = 2 then
      select winner into x from public.games where tournament_id = p_tid and players @> ws;
      if x is not null then ws := array[x]; end if;
    end if;
    perform public.t_finish(p_tid, ws[1]);
    return;
  end if;

  -- ---------------------------------------------------------------- eleme
  last_r := case n when 4 then 2 else 3 end;

  if r = last_r then
    select winner into x from public.games where tournament_id = p_tid and t_round = r and status = 'finished' limit 1;
    if x is not null then perform public.t_finish(p_tid, x); end if;
    return;
  end if;

  if n = 6 and r = 1 then
    -- ilk turun 3 maçı da bitmeden yarı final kurulmaz
    if exists (select 1 from public.games where tournament_id = p_tid and t_round = 1 and status <> 'finished') then return; end if;
    -- en iyi kaybeden: en az farkla kaybeden, eşitse daha çok sayı alan, o da eşitse kura
    select g.winner as w, l.u as loser,
           (g.state->'score'->>(case when g.players[1] = g.winner then 0 else 1 end))::int
             - (g.state->'score'->>(case when g.players[1] = g.winner then 1 else 0 end))::int as margin,
           (g.state->'score'->>(case when g.players[1] = g.winner then 1 else 0 end))::int as lsc
      into bl
      from public.games g, unnest(g.players) l(u)
     where g.tournament_id = p_tid and g.t_round = 1 and l.u <> g.winner
     order by 3 asc, 4 desc, random() limit 1;
    select array_agg(winner order by random()) into w from public.games where tournament_id = p_tid and t_round = 1;
    -- en iyi kaybeden kendisini eleyenle eşleşmez
    select u into x from unnest(w) u where u <> bl.w order by random() limit 1;
    select array_agg(u order by random()) into ws from unnest(w) u where u <> x;
    update public.tournaments set state = state || jsonb_build_object('best_loser', bl.loser, 'best_loser_margin', bl.margin)
     where id = p_tid;
    perform public.t_new_game(p_tid, bl.loser, x, 2, 0, 'Yarı final');
    perform public.t_new_game(p_tid, ws[1], ws[2], 2, 1, 'Yarı final');
    return;
  end if;

  -- düz eleme: biten maçın eşi de bittiyse bir üst tur maçını kur
  for s in 0 .. (select count(*) from public.games where tournament_id = p_tid and t_round = r)::int / 2 - 1 loop
    if exists (select 1 from public.games where tournament_id = p_tid and t_round = r + 1 and t_slot = s) then continue; end if;
    select winner into a from public.games where tournament_id = p_tid and t_round = r and t_slot = 2 * s and status = 'finished';
    select winner into b from public.games where tournament_id = p_tid and t_round = r and t_slot = 2 * s + 1 and status = 'finished';
    if a is not null and b is not null then
      perform public.t_new_game(p_tid, a, b, r + 1, s, public.t_round_name(n, r + 1));
    end if;
  end loop;
end $$;

create or replace function public.games_tournament_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tournament_id is not null and new.status = 'finished' and old.status is distinct from 'finished' then
    perform public.t_advance(new.tournament_id, new.t_round);
  end if;
  return null;
end $$;
drop trigger if exists games_tournament_after on public.games;
create trigger games_tournament_after after update of status on public.games
  for each row execute function public.games_tournament_after();

do $$ begin
  begin execute 'alter publication supabase_realtime add table public.tournaments'; exception when others then null; end;
end $$;
