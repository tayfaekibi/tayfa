-- 037: Güvenlik sıkılaştırma (saldırgan testi sonuçları)
--  Sorun: bazı iç fonksiyonlar giriş yapmamış kişilerce (herkese açık anahtarla) ya da sıradan üyelerce çağrılabiliyordu:
--    quiz_notify / run_daily_cleanup / expire_games  → dışarıdan bildirim yağdırma, temizlik ve oyun kapatma tetikleme
--    t_finish / t_new_game / t_advance               → turnuvayı bitirme, şampiyon atama, maç ekleme
--    busy_count                                      → başkasının oyun sayısını öğrenme
--  Çözüm: giriş yapmamış kişi yalnızca kayıt/giriş için gereken 3 fonksiyonu çağırabilir;
--         iç fonksiyonlar yalnızca sunucunun kendisi (tetikleyiciler, zamanlanmış işler, sunucu fonksiyonları) tarafından çalışır.

-- 1) Giriş yapmamış (anon) ve "herkes" (PUBLIC) için bütün fonksiyon izinlerini kaldır
revoke execute on all functions in schema public from public, anon;
-- 2) Giriş yapmış üyeler ve sunucu: hepsi (her fonksiyon kendi içinde üyelik/yöneticilik denetimi yapıyor)
grant execute on all functions in schema public to authenticated, service_role;
-- 3) İç fonksiyonlar: üyeler de çağıramaz
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in (
       'quiz_notify', 'run_daily_cleanup', 'run_reminders', 'expire_games', 'notify_queue_to_inbox',
       't_finish', 't_new_game', 't_advance', 'busy_count', 'king_deal', 'post_system', 'queue_notify',
       'quiz_expire', 'quiz_qid', 'refresh_album', 'group_users', 'group_admins', 'member_name')
  loop
    execute format('revoke execute on function %s from authenticated, anon, public', f.sig);
  end loop;
end $$;
-- 4) Giriş yapmadan gerekenler: davet kodu denetimi, ilk kurulum denetimi, kodla şifre yenileme
grant execute on function public.check_invite(text, text) to anon;
grant execute on function public.setup_needed() to anon;
grant execute on function public.reset_password_with_code(text, text, text) to anon;
-- 5) Bundan sonra eklenecek fonksiyonlar da giriş yapmamış kişilere kendiliğinden açılmasın
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

-- 6) Kodla şifre yenilemede yeni şifre en az 10 karakter
create or replace function public.reset_password_with_code(p_email text, p_code text, p_new text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  u uuid; r public.password_resets; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if length(coalesce(p_new, '')) < 10 then return 'kisa'; end if;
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
revoke all on function public.reset_password_with_code(text, text, text) from public;
grant execute on function public.reset_password_with_code(text, text, text) to anon, authenticated;
