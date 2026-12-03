-- 027: Yöneticinin doğrudan açtığı etkinlikte oluşturan otomatik "Geliyorum" sayılır.
--      Onay bekleyen önerilerde öneren kendisi seçer. Mevcut etkinliklere dokunulmaz.
create or replace function public.events_creator_yes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' and new.created_by is not null then
    insert into public.rsvps (event_id, user_id, answer) values (new.id, new.created_by, 'yes')
      on conflict (event_id, user_id) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists events_creator_yes on public.events;
create trigger events_creator_yes after insert on public.events
  for each row execute function public.events_creator_yes();
