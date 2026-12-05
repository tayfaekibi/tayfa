-- 034: Şifre sıfırlama (e-posta gerekmeden)
--  - Yönetici bir üye (ya da kendisi) için 30 dakika geçerli, tek kullanımlık kod üretir.
--  - Üye giriş ekranında e-postası + kod + yeni şifreyle şifresini yeniler. 5 yanlış denemede kod silinir.
--  - Kodlar düz yazı olarak saklanmaz (bcrypt).
do $$ begin
  if not has_table_privilege(current_user, 'auth.users', 'UPDATE') then
    raise exception 'TAYFA: auth.users tablosu güncellenemiyor (%).', current_user;
  end if;
end $$;

create table if not exists public.password_resets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  tries int not null default 0,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
alter table public.password_resets enable row level security; -- politika yok: doğrudan okunamaz

create or replace function public.create_reset_code(p_user uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v text := ''; alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if auth.uid() is null then raise exception 'TAYFA: Giriş yapman gerekiyor.'; end if;
  if p_user <> auth.uid() and not exists (
    select 1 from public.members b where b.user_id = p_user and public.is_admin(b.group_id)) then
    raise exception 'TAYFA: Bunu sadece yönetici yapabilir.';
  end if;
  for i in 1..8 loop v := v || substr(alpha, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1); end loop;
  insert into public.password_resets (user_id, code_hash, expires_at, created_by)
  values (p_user, crypt(v, gen_salt('bf', 10)), now() + interval '30 minutes', auth.uid())
  on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
    tries = 0, created_by = excluded.created_by, created_at = now();
  return substr(v, 1, 4) || '-' || substr(v, 5, 4);
end $$;

create or replace function public.reset_password_with_code(p_email text, p_code text, p_new text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  u uuid; r public.password_resets; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if length(coalesce(p_new, '')) < 8 then return 'kisa'; end if;
  select id into u from auth.users where lower(email) = lower(trim(coalesce(p_email, ''))) limit 1;
  if u is null then return 'gecersiz'; end if;
  select * into r from public.password_resets where user_id = u for update;
  if not found or r.expires_at < now() then return 'gecersiz'; end if;
  if r.tries >= 5 then delete from public.password_resets where user_id = u; return 'cok'; end if;
  if crypt(c, r.code_hash) <> r.code_hash then
    update public.password_resets set tries = tries + 1 where user_id = u;
    return 'gecersiz';
  end if;
  update auth.users set encrypted_password = crypt(p_new, gen_salt('bf', 10)), updated_at = now() where id = u;
  delete from public.password_resets where user_id = u;
  return 'tamam';
end $$;

revoke all on function public.create_reset_code(uuid) from public;
revoke all on function public.reset_password_with_code(text, text, text) from public;
grant execute on function public.create_reset_code(uuid) to authenticated;
grant execute on function public.reset_password_with_code(text, text, text) to anon, authenticated;
