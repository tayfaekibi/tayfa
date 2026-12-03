-- 028: Sohbet okuma kaydı — "kimler gördü" penceresinde her kişinin mesajı ilk gördüğü saat
create table if not exists public.chat_read_log (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  read_at  timestamptz not null default now()
);
create index if not exists chat_read_log_idx on public.chat_read_log (group_id, read_at);
alter table public.chat_read_log enable row level security;
grant select on public.chat_read_log to authenticated;
grant all on public.chat_read_log to service_role;
drop policy if exists "uye okuma kaydini gorur" on public.chat_read_log;
create policy "uye okuma kaydini gorur" on public.chat_read_log for select to authenticated using (public.is_member(group_id));

create or replace function public.mark_read() returns void
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group();
begin
  if gid is null then return; end if;
  insert into public.chat_reads (group_id, user_id, last_read_at) values (gid, auth.uid(), now())
  on conflict (group_id, user_id) do update set last_read_at = now();
  -- aynı kişi için 10 saniyede bir kayıt yeter
  if not exists (select 1 from public.chat_read_log where group_id = gid and user_id = auth.uid() and read_at > now() - interval '10 seconds') then
    insert into public.chat_read_log (group_id, user_id) values (gid, auth.uid());
  end if;
  if random() < 0.02 then delete from public.chat_read_log where read_at < now() - interval '90 days'; end if;
end $$;
