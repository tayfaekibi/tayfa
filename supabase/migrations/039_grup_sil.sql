-- 039: Grup silme (sadece uygulamanın sahibi; ilk grup silinemez)
-- Grubun bütün kayıtları silinir. Başka hiçbir grupta kaydı olmayan üyelerin hesapları da silinir
-- (giriş yapamazlar, kişisel kayıtları kalmaz). Depodaki dosyaları uygulama bu çağrıdan önce siler.
create or replace function public.delete_group(p_group uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.groups; first_id uuid; doomed uuid[]; n_members int;
begin
  if not public.is_owner() then raise exception 'TAYFA: Grubu sadece uygulamanın sahibi silebilir'; end if;
  select * into g from public.groups where id = p_group for update;
  if not found then raise exception 'TAYFA: Grup bulunamadı'; end if;
  select id into first_id from public.groups order by created_at, id limit 1;
  if g.id = first_id then raise exception 'TAYFA: İlk grup silinemez'; end if;
  if not public.is_admin(g.id) then raise exception 'TAYFA: Bu grubun yöneticisi değilsin'; end if;
  if lower(trim(coalesce(p_name, ''))) <> lower(trim(g.name)) then raise exception 'TAYFA: Grup adı eşleşmiyor'; end if;

  select count(*) into n_members from public.members where group_id = g.id and status = 'active';
  -- sadece bu grupta kaydı olanlar (başka grupta herhangi bir kaydı olan ve işlemi yapan hariç)
  select coalesce(array_agg(distinct m.user_id), '{}') into doomed
    from public.members m
   where m.group_id = g.id and m.user_id <> auth.uid()
     and not exists (select 1 from public.members o where o.user_id = m.user_id and o.group_id <> g.id);

  -- bu gruba ait bekleyen bildirimler ve bildirim kutusu kayıtları
  delete from public.inbox where url like '%g=' || g.id || '%';
  delete from public.notify_queue where url like '%g=' || g.id || '%' or tag = 'sohbet-' || g.id;
  delete from public.tavla_boost where game_id in (select id from public.games where group_id = g.id);
  update public.groups set pinned_message = null where id = g.id;
  delete from public.groups where id = g.id;   -- üyelikler, mesajlar, fotoğraf kayıtları, etkinlikler, oyunlar zincirleme silinir

  if cardinality(doomed) > 0 then
    delete from auth.users where id = any(doomed);   -- hesap, oturumlar, bildirim abonelikleri, cihaz anahtarları, onay kayıtları
  end if;
  return jsonb_build_object('group', g.name, 'members', n_members, 'accounts_deleted', cardinality(doomed));
end $$;
revoke execute on function public.delete_group(uuid, text) from public, anon;
grant execute on function public.delete_group(uuid, text) to authenticated, service_role;
