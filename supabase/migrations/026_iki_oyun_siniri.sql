-- 026: Bir kişi aynı anda en fazla 2 oyunda olabilir (tüm oyunlar, botlu maçlar dahil).
--      Devam eden bir turnuva da 1 oyun sayılır (elenene ya da turnuva bitene kadar).
--      "Tavla atan var mı?" çağrısı kaldırıldı.

create or replace function public.busy_count(u uuid) returns int
language sql stable security definer set search_path = '' as $$
  select ((
    -- turnuva dışı devam eden maçlar
    select count(*) from public.games g
     where g.status = 'active' and g.tournament_id is null and u = any(g.players)
  ) + (
    -- devam eden ve elenmediği turnuvalar
    select count(*) from public.tournaments t
     where t.status = 'active' and u = any(t.players)
       and (t.format = 'lig'
            or exists (select 1 from public.games g where g.tournament_id = t.id and g.status = 'active' and u = any(g.players))
            or not exists (select 1 from public.games g
                            where g.tournament_id = t.id and g.status = 'finished' and u = any(g.players) and g.winner <> u
                              -- 6 kişide ilk turda kaybeden, yarı final kurulana kadar en iyi kaybeden olabilir
                              and not (cardinality(t.players) = 6 and g.t_round = 1
                                       and not exists (select 1 from public.games g2 where g2.tournament_id = t.id and g2.t_round = 2))))
  ))::int;
$$;
grant execute on function public.busy_count(uuid) to authenticated;

-- Her yeni maçta (turnuva içi maçlar hariç) masadaki herkes için sınır kontrolü
create or replace function public.games_limit_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if new.tournament_id is not null then return new; end if;
  foreach u in array new.players loop
    if not public.is_bot(u) and public.busy_count(u) >= 2 then
      raise exception 'TAYFA: %', case when u = auth.uid() then 'Zaten 2 oyunun var, biri bitince yeni oyun açabilirsin'
        else public.member_name(new.group_id, u) || ' şu an 2 oyunda, biri bitince tekrar dene' end;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists games_limit_before on public.games;
create trigger games_limit_before before insert on public.games
  for each row execute function public.games_limit_before();

create or replace function public.create_tournament(p_players uuid[], p_match_to int default 5)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); bad uuid; n int; ps uuid[]; tid uuid; fmt text; m int; i int;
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
  -- Turnuva da bir oyun sayılır: katılanların hepsinin en fazla 1 oyunu olmalı
  select u into bad from unnest(ps) u where public.busy_count(u) >= 2 limit 1;
  if bad is not null then
    raise exception 'TAYFA: %', case when bad = auth.uid() then 'Zaten 2 oyunun var, biri bitince turnuva açabilirsin'
      else public.member_name(gid, bad) || ' şu an 2 oyunda, biri bitince tekrar dene' end;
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

-- "Tavla atan var mı?" kaldırıldı
update public.game_calls set status = 'closed' where status = 'open';
revoke execute on function public.open_call(text, int) from authenticated;
revoke execute on function public.accept_call(uuid) from authenticated;
