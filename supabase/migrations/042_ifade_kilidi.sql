-- 042: Mesaja bırakılan ifade (emoji tepkisi) bir dakika sonra kilitlenir
-- İlk bir dakikada değiştirilebilir ya da kaldırılabilir; sonra değiştirilemez, kaldırılamaz.
-- Süre ifadenin ilk konulduğu andan sayılır (değiştirmek süreyi yeniden başlatmaz).
create or replace function public.react(p_message uuid, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.messages; old public.message_reactions;
begin
  select * into m from public.messages where id = p_message;
  if not found or not public.is_member(m.group_id) then raise exception 'TAYFA: Yetki yok'; end if;
  select * into old from public.message_reactions where message_id = p_message and user_id = auth.uid();
  if found then
    if old.created_at < now() - interval '65 seconds' then
      raise exception 'TAYFA: İfade bir dakika geçince değiştirilemez';
    end if;
    if p_emoji is null or p_emoji = '' then
      delete from public.message_reactions where message_id = p_message and user_id = auth.uid();
    else
      update public.message_reactions set emoji = left(p_emoji, 8) where message_id = p_message and user_id = auth.uid();
    end if;
  elsif p_emoji is not null and p_emoji <> '' then
    insert into public.message_reactions (message_id, user_id, emoji) values (p_message, auth.uid(), left(p_emoji, 8))
    on conflict (message_id, user_id) do nothing;
  end if;
end $$;
revoke execute on function public.react(uuid, text) from public, anon;
grant execute on function public.react(uuid, text) to authenticated;
