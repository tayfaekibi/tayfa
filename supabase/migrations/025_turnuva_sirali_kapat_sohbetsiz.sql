-- 025: 3 kişilik turnuva sırayla oynanır; açan kişi turnuvayı kapatabilir;
--      oyunlarla ilgili hiçbir şey genel sohbete düşmez (eski maç sonuçları da silinir).

-- Genel sohbetteki eski oyun mesajları (maç sonuçları, turnuva duyuruları)
delete from public.messages where kind = 'system' and payload->>'type' = 'game';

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
  else
    for i in 0 .. n / 2 - 1 loop
      perform public.t_new_game(tid, ps[2 * i + 1], ps[2 * i + 2], 1, i, public.t_round_name(n, 1));
    end loop;
  end if;
  return tid;
end $$;

create or replace function public.t_finish(p_tid uuid, p_winner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; others uuid[];
begin
  update public.tournaments set status = 'finished', winner = p_winner, finished_at = now()
   where id = p_tid and status = 'active' returning * into t;
  if not found then return; end if;
  select coalesce(array_agg(user_id), '{}') into others from public.members
   where group_id = t.group_id and status = 'active' and user_id <> p_winner;
  perform public.queue_notify(array[p_winner], 'Şampiyonsun! 🏆', 'Tavla turnuvasını kazandın', './#turnuva/' || p_tid, 'turnuva-' || p_tid);
  perform public.queue_notify(others, 'Turnuva bitti 🏆',
    public.member_name(t.group_id, p_winner) || ' tavla turnuvasının şampiyonu', './#turnuva/' || p_tid, 'turnuva-' || p_tid);
end $$;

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
    -- sırayla: 1. tur bitince 2. tur, o bitince 3. tur açılır
    if (select count(*) from public.games where tournament_id = p_tid) = 1 then
      perform public.t_new_game(p_tid, t.players[1], t.players[3], 2, 0, '2. tur'); return;
    elsif (select count(*) from public.games where tournament_id = p_tid) = 2 then
      perform public.t_new_game(p_tid, t.players[2], t.players[3], 3, 0, '3. tur'); return;
    end if;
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

-- Turnuvayı kapat: sadece açan kişi; devam eden maçlar kazanansız sonlanır
create or replace function public.cancel_tournament(p_tid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; others uuid[];
begin
  select * into t from public.tournaments where id = p_tid for update;
  if not found then raise exception 'TAYFA: Turnuva bulunamadı'; end if;
  if t.created_by <> auth.uid() then raise exception 'TAYFA: Turnuvayı sadece açan kişi kapatabilir'; end if;
  if t.status <> 'active' then raise exception 'TAYFA: Turnuva zaten bitmiş'; end if;
  update public.tournaments set status = 'cancelled', finished_at = now() where id = p_tid;
  update public.games set status = 'abandoned', turn = null, updated_at = now()
   where tournament_id = p_tid and status = 'active';
  select coalesce(array_agg(u), '{}') into others from unnest(t.players) u where u <> auth.uid();
  perform public.queue_notify(others, 'Turnuva kapatıldı',
    public.member_name(t.group_id, auth.uid()) || ' tavla turnuvasını kapattı', './#turnuva/' || p_tid, 'turnuva-' || p_tid);
end $$;
grant execute on function public.cancel_tournament(uuid) to authenticated;
