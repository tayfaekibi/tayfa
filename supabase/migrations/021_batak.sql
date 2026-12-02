-- 021 (3.10.0): Batak · ihaleli ya da koz maça, tekli ya da eşli. Boş koltuklara bot oturur.
-- Kartlar King'deki gibi king_hands tablosunda tutulur (herkes sadece kendi elini görür).

create or replace function public.create_batak(p_others uuid[], p_partner uuid default null, p_mode text default 'ihale', p_esli boolean default false, p_hands int default 12)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); g uuid; humans uuid[]; ps uuid[]; d int; first int; st jsonb; free uuid[]; bi int := 1;
  bots uuid[] := array['00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-00000000b003']::uuid[];
  others uuid[];
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_mode not in ('ihale','koz') then raise exception 'TAYFA: Oyun türü geçersiz'; end if;
  select coalesce(array_agg(distinct u), '{}') into humans from unnest(coalesce(p_others, '{}') || case when p_partner is null then '{}'::uuid[] else array[p_partner] end) u
   where u <> auth.uid() and not public.is_bot(u);
  if cardinality(humans) > 3 then raise exception 'TAYFA: En fazla 3 kişi seçebilirsin'; end if;
  if (select count(*) from public.members where group_id = gid and status = 'active' and user_id = any(humans)) <> cardinality(humans) then
    raise exception 'TAYFA: Seçilen kişilerden biri grupta değil';
  end if;
  -- Koltuklar: sen 0, eşin 2 (karşında), diğerleri 1 ve 3
  others := array(select u from unnest(humans) u where not (p_esli and p_partner is not null and u = p_partner));
  ps := array[auth.uid(), null, null, null]::uuid[];
  if p_esli and p_partner is not null and p_partner = any(humans) then ps[3] := p_partner; end if;
  foreach g in array others loop
    if ps[2] is null then ps[2] := g; elsif ps[3] is null then ps[3] := g; elsif ps[4] is null then ps[4] := g; end if;
  end loop;
  for i in 2..4 loop
    if ps[i] is null then ps[i] := bots[bi]; bi := bi + 1; end if;
  end loop;
  d := floor(random() * 4)::int;
  first := (d + 1) % 4;
  st := jsonb_build_object(
    'kind', 'batak', 'mode', p_mode, 'esli', p_esli, 'hands', case when p_hands in (8, 12) then p_hands else 12 end,
    'hand', 1, 'dealer', d, 'score', jsonb_build_array(0,0,0,0), 'history', '[]'::jsonb,
    'phase', 'bid', 'bids', jsonb_build_array(null,null,null,null), 'passed', jsonb_build_array(false,false,false,false),
    'bidTurn', first, 'highBid', 0, 'declarer', null, 'contract', null,
    'turn', first, 'leader', first, 'trick', '[]'::jsonb, 'tricksDone', 0, 'tricksBy', jsonb_build_array(0,0,0,0), 'broken', false,
    'counts', jsonb_build_array(13,13,13,13), 'lastTrick', null);
  insert into public.games (group_id, kind, players, state, turn, match_to, created_by)
    values (gid, 'batak', ps, st, ps[first + 1], case when p_hands in (8, 12) then p_hands else 12 end, auth.uid())
    returning id into g;
  perform public.king_deal(g, ps);
  if cardinality(humans) > 0 then
    perform public.queue_notify(humans, 'Batak daveti ♠️',
      public.member_name(gid, auth.uid()) || ' Batak masası açtı · ' || case when p_mode = 'koz' then 'Koz maça' else 'İhaleli' end || case when p_esli then ', eşli' else ', tekli' end,
      './#oyun/' || g, 'batak-' || g);
  end if;
  return g;
end $$;
grant execute on function public.create_batak(uuid[], uuid, text, boolean, int) to authenticated;
