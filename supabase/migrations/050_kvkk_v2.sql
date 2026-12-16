-- 050: KVKK v2 — güncel aydınlatma metni ve ayrı açık rıza metni
--  * Onay kayıtları (consents) sürüm sürüm tutulur; her değişiklik yeni bir satırdır (geçmiş silinmez, hesap silinince gider).
--  * Açık rıza iki ayrı konu içindir: (1) fotoğraflarda görünme ve fotoğraf konumlarının haritada gösterilmesi,
--    (2) kişi fotoğrafının (küçük yüz fotoğrafı) kişi dairelerinde gösterilmesi. İkisi de isteğe bağlıdır.
--  * Yurt dışında saklama için ayrı rıza artık istenmez (aydınlatma metninde açıkça anlatılır); eski sütun geçmiş için kalır.
--  * Kişi fotoğrafı yalnız rıza veren kişinin fotoğrafıysa grup üyelerine görünür (kişinin kendisi ve uygulamanın sahibi
--    yönetim için her zaman görür).

alter table public.consents add column if not exists riza_yuz boolean;
alter table public.consents alter column riza_yurtdisi drop not null;
alter table public.consents alter column riza_foto drop not null;
create index if not exists consents_user_time on public.consents (user_id, created_at desc);

-- Kişinin en son onay kaydı
create or replace function public.kvkk_last(uid uuid) returns public.consents
language sql stable security definer set search_path = '' as $$
  select c.* from public.consents c where c.user_id = uid order by c.created_at desc, c.id desc limit 1
$$;
revoke execute on function public.kvkk_last(uuid) from public, anon, authenticated;

-- Kişi fotoğrafı gösterilebilir mi (en son kayıt v2 ve yüz rızası var)
create or replace function public.face_ok(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.riza_yuz from public.consents c where c.user_id = uid order by c.created_at desc, c.id desc limit 1), false)
$$;
grant execute on function public.face_ok(uuid) to authenticated;

drop policy if exists avatars_read on public.avatars;
create policy avatars_read on public.avatars for select to authenticated
  using (user_id = auth.uid() or (public.shares_group(user_id) and (public.face_ok(user_id) or public.is_owner())));

-- Benim son onayım
create or replace function public.kvkk_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.consents;
begin
  if auth.uid() is null then return null; end if;
  c := public.kvkk_last(auth.uid());
  if c.id is null then return jsonb_build_object('version', null); end if;
  return jsonb_build_object('version', c.version, 'aydinlatma', c.aydinlatma, 'foto', c.riza_foto, 'yuz', c.riza_yuz, 'at', c.created_at);
end $$;
grant execute on function public.kvkk_mine() to authenticated;

-- Onay kaydet: aydınlatma okundu + iki açık rıza seçimi (ikisi de zorunlu olarak seçilmiş olmalı: evet ya da hayır)
create or replace function public.kvkk_record(p_foto boolean, p_yuz boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'TAYFA: Giriş gerekli'; end if;
  if p_foto is null or p_yuz is null then raise exception 'TAYFA: İki konuda da seçim yapmalısın'; end if;
  insert into public.consents (user_id, version, aydinlatma, riza_foto, riza_yuz, riza_yurtdisi)
    values (auth.uid(), 'v2', true, p_foto, p_yuz, null);
  return public.kvkk_mine();
end $$;
revoke execute on function public.kvkk_record(boolean, boolean) from public, anon;
grant execute on function public.kvkk_record(boolean, boolean) to authenticated;

-- Veri sorumlusu bilgisi (uygulama içindeki aydınlatma metninde gösterilir): grubumun yöneticileri, adları ve e-postaları
create or replace function public.kvkk_controller() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', m.display_name, 'email', u.email) order by m.approved_at nulls last), '[]'::jsonb)
    from public.members m join auth.users u on u.id = m.user_id
   where m.group_id = public.my_group() and m.role = 'admin' and m.status = 'active' and public.is_member(public.my_group())
$$;
grant execute on function public.kvkk_controller() to authenticated;

-- Yönetici için: gruptaki herkesin son onay durumu ve kaç kez değiştirdiği
create or replace function public.kvkk_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group();
begin
  if not public.is_admin(gid) then raise exception 'TAYFA: Yalnız yönetici görebilir'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'name', m.display_name, 'status', m.status,
      'version', c.version, 'aydinlatma', c.aydinlatma, 'foto', c.riza_foto, 'yuz', c.riza_yuz, 'at', c.created_at,
      'changes', (select count(*) from public.consents x where x.user_id = m.user_id and x.version = 'v2'))
      order by m.display_name), '[]'::jsonb)
    from public.members m left join lateral (select * from public.consents c where c.user_id = m.user_id order by c.created_at desc, c.id desc limit 1) c on true
   where m.group_id = gid and m.status in ('active', 'pending') and not public.is_bot(m.user_id));
end $$;
grant execute on function public.kvkk_list() to authenticated;

-- Yeni üye kaydında v2 onayı doğrudan kaydedilir (kayıt formu iki seçimi de zorunlu tutar)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name   text  := left(trim(coalesce(meta->>'display_name', '')), 40);
  v_code   text  := upper(trim(coalesce(meta->>'invite_code', '')));
  v_group  text  := left(trim(coalesce(meta->>'group_name', '')), 60);
  v_ayd    boolean := coalesce((meta->>'aydinlatma')::boolean, false);
  v_ver    text  := case when meta->>'kvkk' = 'v2' then 'v2' else 'v1' end;
  v_foto   boolean := (meta->>'riza_foto')::boolean;
  v_yuz    boolean := (meta->>'riza_yuz')::boolean;
  v_yd     boolean := (meta->>'riza_yurtdisi')::boolean;
  inv      public.invites;
  gid      uuid;
begin
  if v_name = '' then raise exception 'TAYFA: Ad gerekli'; end if;
  if not v_ayd then raise exception 'TAYFA: Aydınlatma metni onayı gerekli'; end if;
  if v_ver = 'v2' and (v_foto is null or v_yuz is null) then raise exception 'TAYFA: Açık rıza metnindeki iki konuda da seçim yapmalısın'; end if;

  if v_code <> '' then
    select * into inv from public.invites where code = v_code for update;
    if not found then raise exception 'TAYFA: Davet kodu geçersiz'; end if;
    if inv.used_at is not null then raise exception 'TAYFA: Davet kodu kullanılmış'; end if;
    if inv.expires_at < now() then raise exception 'TAYFA: Davet kodunun süresi dolmuş'; end if;
    if lower(inv.email) <> lower(new.email) then raise exception 'TAYFA: Davet kodu bu e-posta için değil'; end if;

    update public.invites set used_at = now(), used_by = new.id where code = v_code;
    insert into public.members (group_id, user_id, display_name, role, status)
      values (inv.group_id, new.id, v_name, 'member', 'pending');
    perform public.queue_notify(public.group_admins(inv.group_id),
      'Yeni üye onay bekliyor', v_name || ' gruba katılmak istiyor.', './#yonetim');

  elsif v_group <> '' and not exists (select 1 from public.groups) then
    insert into public.groups (name) values (v_group) returning id into gid;
    insert into public.members (group_id, user_id, display_name, role, status, approved_at)
      values (gid, new.id, v_name, 'admin', 'active', now());
  else
    raise exception 'TAYFA: Davet kodu gerekli';
  end if;

  insert into public.consents (user_id, version, aydinlatma, riza_foto, riza_yuz, riza_yurtdisi)
    values (new.id, v_ver, v_ayd, coalesce(v_foto, false), v_yuz, case when v_ver = 'v1' then coalesce(v_yd, false) end);
  return new;
end $$;
