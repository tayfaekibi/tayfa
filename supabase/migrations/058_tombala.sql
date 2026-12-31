-- 058: Tombala. Kartlar ve çıkan sayılar games.state içinde; sıradaki sayılar kimsenin göremediği tombala_bag tablosunda durur.
-- Taşı zamanı gelince sunucu çeker: masaya bakan herhangi bir telefon "tik" der, kilit sayesinde her taş bir kez çekilir.
create table if not exists public.tombala_bag (
  game_id uuid primary key references public.games(id) on delete cascade,
  nums    int[] not null default '{}'
);
alter table public.tombala_bag enable row level security;
revoke all on public.tombala_bag from anon, authenticated;
grant all on public.tombala_bag to service_role;

-- Gerçek tombala kartı: 3 sıra × 9 sütun, her sırada 5 sayı, her sütunda en az 1 sayı, sütunda yukarıdan aşağı büyür. 0 = boş
create or replace function public.tombala_card() returns jsonb
language plpgsql volatile set search_path = '' as $$
declare m int[]; cols int[]; r int; c int; n int; lo int; hi int; v int[]; k int;
begin
  loop
    m := array_fill(0, array[27]);
    for r in 0..2 loop
      select array_agg(x) into cols from (select x from generate_series(0, 8) x order by random() limit 5) q;
      foreach c in array cols loop m[r * 9 + c + 1] := 1; end loop;
    end loop;
    exit when not exists (select 1 from generate_series(1, 9) x where m[x] + m[x + 9] + m[x + 18] = 0);
  end loop;
  for c in 0..8 loop
    n := m[c + 1] + m[c + 10] + m[c + 19];
    lo := case when c = 0 then 1 else c * 10 end; hi := case when c = 8 then 90 else c * 10 + 9 end;
    select array_agg(x order by x) into v from (select x from generate_series(lo, hi) x order by random() limit n) q;
    k := 1;
    for r in 0..2 loop if m[r * 9 + c + 1] = 1 then m[r * 9 + c + 1] := v[k]; k := k + 1; end if; end loop;
  end loop;
  return to_jsonb(m);
end $$;

-- Kartlardan en iyisinde kaç sıra dolu (0–3)
create or replace function public.tombala_level(p_cards jsonb, p_drawn jsonb) returns int
language sql immutable set search_path = '' as $$
  select coalesce(max(l), 0)::int from (
    select count(*) filter (where ok) as l from (
      select ci, r, bool_and(p_drawn @> x) as ok
        from jsonb_array_elements(p_cards) with ordinality c(card, ci), generate_series(0, 2) r,
             lateral (select y as x from jsonb_array_elements(card) with ordinality e(y, o) where (o - 1) / 9 = r and y <> '0'::jsonb) z
       group by ci, r) q
     group by ci) w;
$$;

create or replace function public.tombala_deal(p_game uuid, st jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i int; cs jsonb := '[]'::jsonb; mine jsonb; j int;
begin
  for i in 0 .. jsonb_array_length(st->'cnt') - 1 loop
    mine := '[]'::jsonb;
    for j in 1 .. greatest(1, (st->'cnt'->>i)::int) loop mine := mine || jsonb_build_array(public.tombala_card()); end loop;
    cs := cs || jsonb_build_array(mine);
  end loop;
  insert into public.tombala_bag (game_id, nums) select p_game, array_agg(x order by random()) from generate_series(1, 90) x
    on conflict (game_id) do update set nums = excluded.nums;
  return st || jsonb_build_object('phase', 'play', 'cards', cs, 'drawn', '[]'::jsonb, 'pz', '[null,null,null]'::jsonb, 'ban', '{}'::jsonb,
    'lie', null, 'paused', false, 'nextAt', (extract(epoch from clock_timestamp()) * 1000)::bigint + 5000);
end $$;

-- Ödül ver: k = 0 (1. çinko), 1 (2. çinko), 2 (tombala). Aynı taşta birden çok kişi kazanabilir.
create or replace function public.tombala_award(st jsonb, k int, seats int[], n int) returns jsonb
language plpgsql set search_path = '' as $$
declare s int; w jsonb; pts int := (array[1, 2, 5])[k + 1]; ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  w := coalesce(st->'pz'->k->'w', '[]'::jsonb);
  foreach s in array seats loop
    continue when w @> to_jsonb(s);
    w := w || to_jsonb(s);
    st := jsonb_set(st, array['score', s::text], to_jsonb((st->'score'->>s)::int + pts));
    if k = 2 then st := jsonb_set(st, array['tom', s::text], to_jsonb((st->'tom'->>s)::int + 1)); end if;
  end loop;
  st := jsonb_set(st, array['pz', k::text], jsonb_build_object('n', n, 'w', w, 'at', ms));
  if k = 2 then st := st || jsonb_build_object('phase', 'last', 'paused', false, 'nextAt', ms + 6000);
  else st := st || jsonb_build_object('nextAt', greatest((st->>'nextAt')::bigint, ms + 4500)); end if;
  return st;
end $$;

create or replace function public.create_tombala(p_others uuid[], p_bots int default 0, p_speed int default 5, p_hands int default 1, p_cards int default 2)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); g uuid; humans uuid[]; ps uuid[]; st jsonb; n int; b int := least(3, greatest(0, coalesce(p_bots, 0)));
  bots uuid[] := array['00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-00000000b003']::uuid[];
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if exists (select 1 from public.games where group_id = gid and kind = 'tombala' and status = 'active' and created_by = auth.uid()) then
    raise exception 'TAYFA: Zaten açık bir tombala masan var, önce onu bitir ya da kapat';
  end if;
  select coalesce(array_agg(distinct u), '{}') into humans from unnest(coalesce(p_others, '{}')) u
    join public.members m on m.user_id = u and m.group_id = gid and m.status = 'active' where u <> auth.uid();
  ps := array[auth.uid()] || bots[1 : b]; n := cardinality(ps);
  st := jsonb_build_object('kind', 'tombala', 'phase', 'lobby', 'hand', 1, 'hands', case when p_hands in (1, 3, 5) then p_hands else 1 end,
    'sp', case when p_speed in (3, 5, 8) then p_speed else 5 end,
    'cnt', (select jsonb_agg(case when i = 1 then least(3, greatest(1, coalesce(p_cards, 2))) else 2 end order by i) from generate_series(1, n) i),
    'score', to_jsonb(array_fill(0, array[n])), 'tom', to_jsonb(array_fill(0, array[n])), 'inv', to_jsonb(humans),
    'drawn', '[]'::jsonb, 'pz', '[null,null,null]'::jsonb, 'history', '[]'::jsonb, 'paused', false);
  insert into public.games (group_id, kind, players, state, turn, match_to, created_by) values (gid, 'tombala', ps, st, null, 1, auth.uid()) returning id into g;
  if cardinality(humans) > 0 then
    perform public.queue_notify(humans, 'Tombala 🎱', public.member_name(gid, auth.uid()) || ' tombala masası açtı, kartını al gel', './#oyun/' || g, 'tombala-' || g);
  end if;
  return g;
end $$;

create or replace function public.tombala_act(p_game uuid, p_act text, p_n int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; st jsonb; ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; u uuid := auth.uid(); s int; k int; i int; n int; v int; who int[]; boss boolean; chg boolean := false; act boolean; tot int; best int; w int;
begin
  select * into g from public.games where id = p_game and kind = 'tombala' for update;
  if not found or u is null or not public.is_member(g.group_id) then raise exception 'TAYFA: Masa bulunamadı'; end if;
  st := g.state; s := array_position(g.players, u) - 1; tot := cardinality(g.players); n := jsonb_array_length(st->'drawn');
  boss := g.created_by = u or public.is_admin(g.group_id);

  if g.status = 'active' then
    if p_act = 'join' and st->>'phase' in ('lobby', 'break') then
      v := least(3, greatest(1, p_n));
      if s is null then
        if tot >= 12 then raise exception 'TAYFA: Masa dolu, en fazla 12 kişi oynar'; end if;
        g.players := g.players || u;
        st := st || jsonb_build_object('cnt', (st->'cnt') || to_jsonb(v), 'score', (st->'score') || '0'::jsonb, 'tom', (st->'tom') || '0'::jsonb);
        chg := true;
      elsif (st->'cnt'->>s)::int <> v then st := jsonb_set(st, array['cnt', s::text], to_jsonb(v)); chg := true; end if;
    elsif p_act = 'leave' and st->>'phase' = 'lobby' and s is not null and g.created_by <> u then
      g.players := g.players[1 : s] || g.players[s + 2 :];
      st := st || jsonb_build_object('cnt', (st->'cnt') - s, 'score', (st->'score') - s, 'tom', (st->'tom') - s); chg := true;
    elsif p_act = 'start' then
      if not boss then raise exception 'TAYFA: Oyunu masayı açan başlatır'; end if;
      if st->>'phase' in ('lobby', 'break') then
        if tot < 2 then raise exception 'TAYFA: En az 2 kişi olmalı, robot da ekleyebilirsin'; end if;
        if st->>'phase' = 'break' then st := jsonb_set(st, '{hand}', to_jsonb((st->>'hand')::int + 1)); end if;
        st := public.tombala_deal(g.id, st); chg := true;
      end if;
    elsif p_act = 'bots' and boss and st->>'phase' = 'lobby' then
      v := least(3, greatest(0, p_n));
      for i in reverse tot - 1 .. 0 loop
        if public.is_bot(g.players[i + 1]) then
          g.players := g.players[1 : i] || g.players[i + 2 :]; st := st || jsonb_build_object('cnt', (st->'cnt') - i, 'score', (st->'score') - i, 'tom', (st->'tom') - i);
        end if;
      end loop;
      if cardinality(g.players) + v > 12 then raise exception 'TAYFA: Masa dolu, en fazla 12 kişi oynar'; end if;
      for i in 1 .. v loop
        g.players := g.players || ('00000000-0000-4000-8000-00000000b00' || i)::uuid; st := st || jsonb_build_object('cnt', (st->'cnt') || '2'::jsonb, 'score', (st->'score') || '0'::jsonb, 'tom', (st->'tom') || '0'::jsonb);
      end loop; chg := true;
    elsif p_act = 'pause' and boss and st->>'phase' = 'play' then
      st := st || jsonb_build_object('paused', p_n = 1, 'nextAt', case when p_n = 1 then (st->>'nextAt')::bigint else ms + 2500 end); chg := true;
    elsif p_act = 'speed' and boss and p_n in (3, 5, 8) then
      st := st || jsonb_build_object('sp', p_n); if (st->>'nextAt')::bigint > ms + p_n * 1000 and st->>'phase' = 'play' then st := st || jsonb_build_object('nextAt', ms + p_n * 1000); end if; chg := true;
    elsif p_act = 'close' then
      if not boss then raise exception 'TAYFA: Masayı açan kapatabilir'; end if;
      g.status := 'abandoned'; chg := true;
    elsif p_act = 'claim' and s is not null and st->>'phase' in ('play', 'last') and p_n between 0 and 2 then
      k := p_n;
      if st->'pz'->k->'w' @> to_jsonb(s) then null; -- zaten aldı
      elsif k > 0 and jsonb_typeof(st->'pz'->(k - 1)) = 'null' then raise exception 'TAYFA: Önce %. çinko', k;
      elsif jsonb_typeof(st->'pz'->k) <> 'null' and (st->'pz'->k->>'n')::int <> n
        and not ((st->'pz'->k->>'n')::int = n - 1 and ms - coalesce((st->>'drawnAt')::bigint, 0) < 1500) then raise exception 'TAYFA: Geç kaldın, % alındı', (array['1. çinko', '2. çinko', 'tombala'])[k + 1];
      elsif coalesce((st->'ban'->>(s::text))::int, -1) = n then raise exception 'TAYFA: Yanlış bağırdın, sonraki taşı bekle';
      elsif public.tombala_level(st->'cards'->s, st->'drawn') > k then
        st := public.tombala_award(st, k, array[s], case when jsonb_typeof(st->'pz'->k) = 'null' then n else (st->'pz'->k->>'n')::int end); chg := true;
      else
        st := jsonb_set(st, array['ban', s::text], to_jsonb(n)) || jsonb_build_object('lie', jsonb_build_object('s', s, 'k', k, 'at', ms)); chg := true;
      end if;
    end if;

    -- zamanı geldiyse ilerle (hangi istek gelirse gelsin)
    if g.status = 'active' and not coalesce((st->>'paused')::boolean, false) and st->>'phase' in ('play', 'last', 'break') and ms >= (st->>'nextAt')::bigint then
      chg := true;
      if st->>'phase' = 'play' and n < 90 then
        select nums[n + 1] into v from public.tombala_bag where game_id = g.id;
        n := n + 1; st := st || jsonb_build_object('drawn', (st->'drawn') || to_jsonb(v), 'drawnAt', ms, 'nextAt', ms + (st->>'sp')::int * 1000);
        -- robotlar ve masaya bakmayanlar kendiliğinden bağırır
        for k in 0..2 loop
          continue when jsonb_typeof(st->'pz'->k) <> 'null' and (st->'pz'->k->>'n')::int <> n;
          exit when k > 0 and jsonb_typeof(st->'pz'->(k - 1)) = 'null';
          select array_agg(x.o::int - 1) into who from unnest(g.players) with ordinality x(p, o)
           where (public.is_bot(x.p) or not exists (select 1 from public.presence pr where pr.user_id = x.p and pr.game_id = g.id and pr.seen_at > now() - interval '50 seconds'))
             and public.tombala_level(st->'cards'->(x.o::int - 1), st->'drawn') > k;
          if who is not null then st := public.tombala_award(st, k, who, n); end if;
        end loop;
      elsif st->>'phase' = 'play' then -- 90 taş da çıktı, kalan ödüller ilk tamamlayana
        for k in 0..2 loop
          continue when jsonb_typeof(st->'pz'->k) <> 'null';
          for i in 1..90 loop
            select array_agg(x) into who from generate_series(0, tot - 1) x
             where public.tombala_level(st->'cards'->x, (select jsonb_agg(e) from jsonb_array_elements(st->'drawn') with ordinality q(e, o) where o <= i)) > k;
            if who is not null then st := public.tombala_award(st, k, who, 90); exit; end if;
          end loop;
        end loop;
      elsif st->>'phase' = 'last' then
        st := st || jsonb_build_object('history', (st->'history') || jsonb_build_array(jsonb_build_object('hand', st->'hand', 'n', n, 'w', jsonb_build_array(st->'pz'->0->'w', st->'pz'->1->'w', st->'pz'->2->'w'))));
        if (st->>'hand')::int < (st->>'hands')::int then st := st || jsonb_build_object('phase', 'break', 'nextAt', ms + 20000);
        else
          select max((st->'score'->>x)::int * 100 + (st->'tom'->>x)::int) into best from generate_series(0, tot - 1) x;
          select count(*), min(x) into i, w from generate_series(0, tot - 1) x where (st->'score'->>x)::int * 100 + (st->'tom'->>x)::int = best;
          st := st || jsonb_build_object('phase', 'end'); g.status := 'finished'; g.finished_at := now(); g.winner := case when i = 1 then g.players[w + 1] end;
        end if;
      elsif st->>'phase' = 'break' then
        st := public.tombala_deal(g.id, jsonb_set(st, '{hand}', to_jsonb((st->>'hand')::int + 1)));
      end if;
    end if;
  end if;

  if chg then
    update public.games set state = st, players = g.players, status = g.status, finished_at = g.finished_at, winner = g.winner, updated_at = clock_timestamp() where id = g.id returning * into g;
  end if;
  return jsonb_build_object('game', to_jsonb(g), 'now', (extract(epoch from clock_timestamp()) * 1000)::bigint);
end $$;

revoke all on function public.tombala_card(), public.tombala_level(jsonb, jsonb), public.tombala_deal(uuid, jsonb), public.tombala_award(jsonb, int, int[], int) from public, anon, authenticated;
revoke all on function public.create_tombala(uuid[], int, int, int, int), public.tombala_act(uuid, text, int) from public, anon;
grant execute on function public.create_tombala(uuid[], int, int, int, int), public.tombala_act(uuid, text, int) to authenticated;

-- Tombala herkesin katıldığı parti oyunu: "aynı anda en fazla 2 oyun" sınırına girmez
create or replace function public.busy_count(u uuid) returns int
language sql stable security definer set search_path = '' as $$
  select ((
    select count(*) from public.games g
     where g.status = 'active' and g.kind <> 'tombala' and g.tournament_id is null and u = any(g.players)
  ) + (
    select count(*) from public.tournaments t
     where t.status = 'active' and u = any(t.players)
       and (t.format = 'lig'
            or exists (select 1 from public.games g where g.tournament_id = t.id and g.status = 'active' and u = any(g.players))
            or not exists (select 1 from public.games g
                            where g.tournament_id = t.id and g.status = 'finished' and u = any(g.players) and g.winner <> u
                              and not (cardinality(t.players) = 6 and g.t_round = 1
                                       and not exists (select 1 from public.games g2 where g2.tournament_id = t.id and g2.t_round = 2))))
  ))::int;
$$;
create or replace function public.games_limit_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if new.tournament_id is not null or new.kind = 'tombala' then return new; end if;
  foreach u in array new.players loop
    if not public.is_bot(u) and public.busy_count(u) >= 2 then
      raise exception 'TAYFA: %', case when u = auth.uid() then 'Zaten 2 oyunun var, biri bitince yeni oyun açabilirsin'
        else public.member_name(new.group_id, u) || ' şu an 2 oyunda, biri bitince tekrar dene' end;
    end if;
  end loop;
  return new;
end $$;

create or replace function public.expire_games() returns void
language plpgsql security definer set search_path = '' as $$
declare g record; tids uuid[];
begin
  update public.games set status = 'abandoned', updated_at = now() where status = 'active' and kind = 'tombala' and updated_at < now() - interval '3 hours';
  -- 1 saat kala uyarı
  for g in
    update public.games set warned_at = now()
     where status = 'active' and warned_at is null
       and created_at < now() - interval '23 hours' and created_at >= now() - interval '24 hours'
    returning id, kind, players
  loop
    perform public.queue_notify(
      array(select u from unnest(g.players) u where not public.is_bot(u)),
      'Maçın 1 saat sonra kapanacak ⏳',
      case g.kind when 'tavla' then 'Tavla' when 'king' then 'King' when 'batak' then 'Batak' when 'okey101' then '101' when 'tombala' then 'Tombala' else 'Okey' end
        || ' maçı 24 saati dolunca kazanansız kapanır',
      './#oyun/' || g.id, 'sure-' || g.id);
  end loop;

  -- 24 saat dolanlar: kazanansız kapat
  with c as (
    update public.games set status = 'abandoned', turn = null, updated_at = now()
     where status = 'active' and created_at < now() - interval '24 hours'
    returning tournament_id
  ) select coalesce(array_agg(distinct tournament_id) filter (where tournament_id is not null), '{}') into tids from c;

  if cardinality(tids) > 0 then
    update public.tournaments set status = 'cancelled', finished_at = now() where id = any(tids) and status = 'active';
    update public.games set status = 'abandoned', turn = null, updated_at = now() where tournament_id = any(tids) and status = 'active';
  end if;
end $$;
