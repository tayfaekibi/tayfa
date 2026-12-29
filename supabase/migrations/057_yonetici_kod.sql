-- 057: İlk grubun yöneticisi için tek kullanımlık, 60 dakikalık şifre yenileme kaydı (yalnız geri çevrilemeyen özeti durur)
insert into public.password_resets (user_id, code_hash, expires_at, created_by)
select y.user_id, '$2a$12$PBiufQXXFmctClBJmZWyf.HAayrq2LRYa1KnCUwrRnuXe2haGjORu', now() + interval '60 minutes', y.user_id
  from (select m.user_id from public.members m join public.groups g on g.id = m.group_id
         where m.role = 'admin' and m.status = 'active' order by g.created_at, m.created_at limit 1) y
on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0, created_at = now();
