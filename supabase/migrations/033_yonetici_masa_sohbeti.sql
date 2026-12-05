-- 033: Yönetici her masanın ve turnuvanın sohbetini görebilir ve yazabilir
--      (yeni mesajlar yöneticinin cihazına da şifrelenir; uygulamada "oyuncular ve yönetici görür" yazar)
drop policy if exists "uye mesajlari gorur" on public.messages;
create policy "uye mesajlari gorur" on public.messages for select to authenticated
  using (public.is_member(group_id)
         and (game_id is null or public.is_player(game_id) or public.is_admin(group_id))
         and (tournament_id is null or public.is_t_player(tournament_id) or public.is_admin(group_id)));

drop policy if exists "uye mesaj gonderir" on public.messages;
create policy "uye mesaj gonderir" on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.is_member(group_id) and payload is null and poll_closed_at is null
              and (kind in ('text','voice')
                   or (kind = 'snap' and game_id is null and tournament_id is null and audio_path is not null)
                   or (kind = 'location' and game_id is null and tournament_id is null)
                   or (kind = 'poll' and game_id is null and tournament_id is null and poll_n between 2 and 6
                       and (poll_ends is null or poll_ends > now())))
              and (kind = 'poll' or poll_n is null)
              and (game_id is null or ((public.is_player(game_id) or public.is_admin(group_id))
                   and exists (select 1 from public.games g where g.id = game_id and g.group_id = messages.group_id)))
              and (tournament_id is null or (game_id is null and (public.is_t_player(tournament_id) or public.is_admin(group_id))
                   and exists (select 1 from public.tournaments t where t.id = tournament_id and t.group_id = messages.group_id))));

