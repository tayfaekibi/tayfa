-- 022 (3.11.0): Okey (klasik) ve 101. Istakalar king_hands tablosunda (herkes kendi taşlarını görür),
-- deste kimsenin göremediği okey_deck tablosunda. Taşları sunucu dağıtır (ilk çağrıda ve her yeni elde).
create table if not exists public.okey_deck (
  game_id  uuid primary key references public.games(id) on delete cascade,
  tiles    text[] not null default '{}'
);
alter table public.okey_deck enable row level security;
grant all on public.okey_deck to service_role;

create or replace function public.create_okey(p_others uuid[], p_variant text default 'okey', p_opt int default 20)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); g uuid; humans uuid[]; ps uuid[]; d int; st jsonb; k text;
  bots uuid[] := array['00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002', '00000000-0000-4000-8000-00000000b003']::uuid[];
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_variant not in ('okey','101') then raise exception 'TAYFA: Oyun türü geçersiz'; end if;
  select coalesce(array_agg(distinct u), '{}') into humans from unnest(coalesce(p_others, '{}')) u where u <> auth.uid() and not public.is_bot(u);
  if cardinality(humans) > 3 then raise exception 'TAYFA: En fazla 3 kişi seçebilirsin'; end if;
  if (select count(*) from public.members where group_id = gid and status = 'active' and user_id = any(humans)) <> cardinality(humans) then
    raise exception 'TAYFA: Seçilen kişilerden biri grupta değil';
  end if;
  ps := array[auth.uid()] || humans || bots[1 : 3 - cardinality(humans)];
  d := floor(random() * 4)::int;
  k := case when p_variant = '101' then 'okey101' else 'okey' end;
  st := jsonb_build_object('kind', k, 'variant', p_variant, 'phase', 'deal', 'hand', 1, 'dealer', d,
    'hands', case when p_variant = '101' then (case when p_opt in (5, 7) then p_opt else 5 end) else null end,
    'start', case when p_variant = 'okey' then (case when p_opt in (10, 20) then p_opt else 20 end) else null end,
    'score', case when p_variant = 'okey' then jsonb_build_array(p_opt, p_opt, p_opt, p_opt) else jsonb_build_array(0,0,0,0) end,
    'history', '[]'::jsonb, 'turn', (d + 1) % 4, 'counts', jsonb_build_array(0,0,0,0), 'discards', jsonb_build_array('[]'::jsonb,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb));
  if p_variant = 'okey' and p_opt not in (10, 20) then
    st := jsonb_set(st, '{score}', jsonb_build_array(20,20,20,20));
  end if;
  insert into public.games (group_id, kind, players, state, turn, match_to, created_by)
    values (gid, k, ps, st, ps[(d + 1) % 4 + 1], coalesce(p_opt, 0), auth.uid())
    returning id into g;
  if cardinality(humans) > 0 then
    perform public.queue_notify(humans, case when p_variant = '101' then '101 daveti 🀄' else 'Okey daveti 🀄' end,
      public.member_name(gid, auth.uid()) || case when p_variant = '101' then ' 101 masası açtı' else ' Okey masası açtı' end,
      './#oyun/' || g, 'okey-' || g);
  end if;
  return g;
end $$;
grant execute on function public.create_okey(uuid[], text, int) to authenticated;
