-- 041: Kişi fotoğrafları (baş harf yerine görünen küçük yüz fotoğrafı)
-- Fotoğraf küçük bir JPEG (yaklaşık 128 piksel) olarak veritabanında durur; depoda ya da kodda dosya yoktur.
-- Yalnızca aynı gruptaki etkin üyeler görebilir. Fotoğrafı yalnızca uygulamanın sahibi atar ya da kaldırır.
create table if not exists public.avatars (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  img        text not null check (img like 'data:image/jpeg;base64,%' and char_length(img) <= 60000),
  v          int  not null default 1,
  set_by     uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.avatars enable row level security;

drop policy if exists avatars_read on public.avatars;
create policy avatars_read on public.avatars for select to authenticated
  using (user_id = auth.uid() or public.shares_group(user_id));
revoke all on public.avatars from anon, authenticated;
grant select on public.avatars to authenticated;

-- Fotoğraf ata (p_img boşsa kaldır). Dönen değer: yeni sürüm numarası (kaldırıldıysa 0)
create or replace function public.set_avatar(p_user uuid, p_img text) returns int
language plpgsql security definer set search_path = '' as $$
declare nv int;
begin
  if not public.is_owner() then raise exception 'TAYFA: Kişi fotoğrafını sadece uygulamanın sahibi değiştirebilir'; end if;
  if p_user <> auth.uid() and not public.shares_group(p_user) then raise exception 'TAYFA: Bu kişi gruplarında değil'; end if;
  if p_img is null or p_img = '' then
    delete from public.avatars where user_id = p_user;
    return 0;
  end if;
  if p_img not like 'data:image/jpeg;base64,%' or char_length(p_img) > 60000 then
    raise exception 'TAYFA: Fotoğraf kaydedilemedi (biçim ya da boyut uygun değil)';
  end if;
  insert into public.avatars (user_id, img, set_by) values (p_user, p_img, auth.uid())
  on conflict (user_id) do update set img = excluded.img, v = public.avatars.v + 1, set_by = excluded.set_by, updated_at = now()
  returning v into nv;
  return nv;
end $$;
revoke execute on function public.set_avatar(uuid, text) from public, anon;
grant execute on function public.set_avatar(uuid, text) to authenticated;
