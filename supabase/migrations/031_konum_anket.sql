-- 031: Genel sohbette konum ve anket mesajları (içerik uçtan uca şifreli; sunucu sadece oy sıralarını bilir)
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text','voice','system','snap','location','poll'));
alter table public.messages add column if not exists poll_n int;
alter table public.messages add column if not exists poll_multi boolean not null default false;
alter table public.messages add column if not exists poll_ends timestamptz;
alter table public.messages add column if not exists poll_closed_at timestamptz;

drop policy if exists "uye mesaj gonderir" on public.messages;
create policy "uye mesaj gonderir" on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.is_member(group_id) and payload is null and poll_closed_at is null
              and (kind in ('text','voice')
                   or (kind = 'snap' and game_id is null and tournament_id is null and audio_path is not null)
                   or (kind = 'location' and game_id is null and tournament_id is null)
                   or (kind = 'poll' and game_id is null and tournament_id is null and poll_n between 2 and 6
                       and (poll_ends is null or poll_ends > now())))
              and (kind = 'poll' or poll_n is null)
              and (game_id is null or (public.is_player(game_id)
                   and exists (select 1 from public.games g where g.id = game_id and g.group_id = messages.group_id)))
              and (tournament_id is null or (game_id is null and public.is_t_player(tournament_id)
                   and exists (select 1 from public.tournaments t where t.id = tournament_id and t.group_id = messages.group_id))));

create table if not exists public.poll_votes (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  opt        int  not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, opt)
);
alter table public.poll_votes enable row level security;
grant select on public.poll_votes to authenticated;
grant all on public.poll_votes to service_role;
drop policy if exists "uye oylari gorur" on public.poll_votes;
create policy "uye oylari gorur" on public.poll_votes for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.is_member(m.group_id)));

create or replace function public.vote_poll(p_msg uuid, p_opts int[]) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.messages; o int;
begin
  select * into m from public.messages where id = p_msg;
  if not found or m.kind <> 'poll' or not public.is_member(m.group_id) then raise exception 'TAYFA: Anket bulunamadı'; end if;
  if m.poll_closed_at is not null or (m.poll_ends is not null and m.poll_ends <= now()) then raise exception 'TAYFA: Anket kapandı'; end if;
  p_opts := coalesce((select array_agg(distinct x) from unnest(p_opts) x), '{}');
  if not m.poll_multi and cardinality(p_opts) > 1 then raise exception 'TAYFA: Bu ankette tek seçim yapılır'; end if;
  foreach o in array p_opts loop
    if o < 0 or o >= m.poll_n then raise exception 'TAYFA: Geçersiz seçenek'; end if;
  end loop;
  delete from public.poll_votes where message_id = p_msg and user_id = auth.uid();
  insert into public.poll_votes (message_id, user_id, opt) select p_msg, auth.uid(), x from unnest(p_opts) x;
end $$;
grant execute on function public.vote_poll(uuid, int[]) to authenticated;

create or replace function public.close_poll(p_msg uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set poll_closed_at = now()
   where id = p_msg and kind = 'poll' and sender = auth.uid() and poll_closed_at is null;
  if not found then raise exception 'TAYFA: Anketi sadece açan kişi bitirebilir'; end if;
end $$;
grant execute on function public.close_poll(uuid) to authenticated;

do $$ begin
  begin execute 'alter publication supabase_realtime add table public.poll_votes'; exception when others then null; end;
end $$;

create or replace function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text; targets uuid[]; direct uuid[]; replied uuid;
begin
  if new.kind = 'system' then return null; end if;
  who := public.member_name(new.group_id, new.sender);

  if new.tournament_id is not null then
    select coalesce(array_agg(u), '{}') into targets
      from public.tournaments t, unnest(t.players) u
     where t.id = new.tournament_id and u <> new.sender;
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Turnuva · ' || who,
              case when new.kind = 'voice' then 'Sesli mesaj gönderdi' else 'Mesaj gönderdi' end,
              './#turnuva/' || new.tournament_id, 'turnuva-sohbet-' || new.tournament_id, false);
    return null;
  end if;

  if new.game_id is not null then
    select coalesce(array_agg(u), '{}') into targets
      from public.games g, unnest(g.players) u
     where g.id = new.game_id and u <> new.sender;
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Tavla · ' || who,
              case when new.kind = 'voice' then 'Sesli mesaj gönderdi' else 'Mesaj gönderdi' end,
              './#oyun/' || new.game_id, 'oyun-sohbet-' || new.game_id, false);
    return null;
  end if;

  if new.reply_to is not null then
    select sender into replied from public.messages where id = new.reply_to;
  end if;

  select coalesce(array_agg(user_id), '{}') into direct from public.members
   where group_id = new.group_id and status = 'active' and user_id <> new.sender
     and chat_notify <> 'off'
     and (not chat_muted or chat_mute_mentions)
     and (user_id = any(new.mentions) or user_id = replied);
  if replied is not null and replied = any(direct) then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (array[replied], 'Sohbet', who || ' sana yanıt verdi', './#sohbet', 'bahis-' || new.id, true);
  end if;
  if cardinality(array_remove(direct, replied)) > 0 then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (array_remove(direct, replied), 'Sohbet', who || ' senden bahsetti', './#sohbet', 'bahis-' || new.id, true);
  end if;

  select coalesce(array_agg(user_id), '{}') into targets from public.members
   where group_id = new.group_id and status = 'active' and user_id <> new.sender
     and chat_notify = 'all' and not chat_muted
     and not (user_id = any(new.mentions)) and user_id is distinct from replied;
  if cardinality(targets) > 0 then
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (targets, 'Sohbet',
              case when new.kind = 'voice' then who || ' sesli mesaj gönderdi'
                   when new.kind = 'snap' then who || ' anlık gönderdi 📸'
                   when new.kind = 'location' then who || ' konum gönderdi 📍'
                   when new.kind = 'poll' then who || ' anket açtı 📊 · oy ver'
                   else who || ' yeni mesaj gönderdi' end,
              './#sohbet', 'sohbet-' || new.group_id, false);
  end if;
  return null;
end $$;
