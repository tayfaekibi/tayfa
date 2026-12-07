-- 035: Yönetim ekranı için üyelerin bildirim durumu (kaç cihazda bildirim açık). Sadece yönetici görür.
create or replace function public.member_push_status() returns table (user_id uuid, devices int)
language sql security definer set search_path = public stable as $$
  select m.user_id, count(ps.endpoint)::int
  from public.members m
  left join public.push_subscriptions ps on ps.user_id = m.user_id
  where m.group_id = public.my_group() and public.is_admin(m.group_id) and m.status = 'active'
  group by m.user_id;
$$;
revoke all on function public.member_push_status() from public;
grant execute on function public.member_push_status() to authenticated;
