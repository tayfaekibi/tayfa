-- Tavla çağrısında maç uzunluğu (1 el / 3 / 5 / 7 sayı)
alter table public.game_calls add column if not exists match_to int not null default 5;

drop function if exists public.open_call(text);
create or replace function public.open_call(p_kind text default 'tavla', p_match int default 5) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); c uuid; others uuid[];
begin
  if gid is null then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_kind <> 'tavla' then raise exception 'TAYFA: Şimdilik sadece tavla'; end if;
  update public.game_calls set status = 'closed' where created_by = auth.uid() and status = 'open';
  insert into public.game_calls (group_id, kind, created_by, match_to) values (gid, p_kind, auth.uid(), case when p_match in (1,3,5,7) then p_match else 5 end) returning id into c;
  select coalesce(array_agg(user_id), '{}') into others from public.members
   where group_id = gid and status = 'active' and user_id <> auth.uid();
  perform public.queue_notify(others, 'Tavla atan var mı? 🎲',
    public.member_name(gid, auth.uid()) || ' oyun arıyor · ' || case when p_match = 1 then 'tek el' else coalesce(nullif(p_match,0),5) || ' sayılık' end || ' · ilk kabul eden oynar', './#ana', 'cagri-' || c);
  return c;
end $$;
grant execute on function public.open_call(text, int) to authenticated;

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
            case when starter = 0 then c.created_by else auth.uid() end, coalesce(c.match_to, 5), c.created_by)
    returning id into g;
  update public.game_calls set status = 'taken', taken_by = auth.uid(), game_id = g where id = p_call;
  perform public.queue_notify(array[c.created_by], 'Tavla başladı 🎲',
    public.member_name(gid, auth.uid()) || ' davetini kabul etti' || case when starter = 0 then ', ilk zar senin' else '' end,
    './#oyun/' || g, 'tavla-' || g);
  return g;
end $$;
grant execute on function public.accept_call(uuid) to authenticated;
