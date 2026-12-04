-- 030: Sohbet sayfası — mesajlar yalnızca isteyen cihazın anahtarıyla gelir (indirilen veri küçülür)
--      security invoker: mesaj izinleri (RLS) aynen geçerli.
create or replace function public.chat_page(p_device uuid, p_before timestamptz default null, p_limit int default 30)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select (to_jsonb(m) - 'keys') || jsonb_build_object('keys',
           case when m.keys ? p_device::text then jsonb_build_object(p_device::text, m.keys -> p_device::text) else '{}'::jsonb end)
    from public.messages m
   where m.group_id = public.my_group() and m.game_id is null and m.tournament_id is null
     and (p_before is null or m.created_at < p_before)
   order by m.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 300);
$$;
grant execute on function public.chat_page(uuid, timestamptz, int) to authenticated;
