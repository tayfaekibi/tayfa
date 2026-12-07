-- 036: Yönetici, bildirimi kapalı bir üyeye "bildirimleri aç" hatırlatması bırakır.
-- Üye uygulamayı açınca ana sayfasında tek seferlik kart görür (Aç / Kapat).
create table if not exists public.push_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_by uuid not null,
  created_at timestamptz not null default now()
);
alter table public.push_requests enable row level security; -- politika yok: sadece fonksiyonlarla

create or replace function public.request_push(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.members m where m.user_id = p_user and m.status = 'active' and public.is_admin(m.group_id)) then
    raise exception 'TAYFA: Bunu sadece yönetici yapabilir.';
  end if;
  insert into public.push_requests (user_id, requested_by) values (p_user, auth.uid())
  on conflict (user_id) do update set requested_by = excluded.requested_by, created_at = now();
end $$;

create or replace function public.my_push_request() returns text
language sql security definer set search_path = public stable as $$
  select coalesce((select m.display_name from public.members m where m.user_id = r.requested_by limit 1), 'Yönetici')
  from public.push_requests r where r.user_id = auth.uid();
$$;

create or replace function public.clear_push_request() returns void
language sql security definer set search_path = public as $$
  delete from public.push_requests where user_id = auth.uid();
$$;

revoke all on function public.request_push(uuid), public.my_push_request(), public.clear_push_request() from public;
grant execute on function public.request_push(uuid), public.my_push_request(), public.clear_push_request() to authenticated;
