-- 029: Saat 10'daki "Günün sorusu" bildirimi, o günün sorusunu zaten açmış/cevaplamış olanlara gitmez.
create or replace function public.quiz_notify() returns void
language plpgsql security definer set search_path = '' as $$
declare g record; d date := public.quiz_day(); qq public.quiz_questions;
begin
  select * into qq from public.quiz_questions where id = public.quiz_qid(d);
  if qq.id is null then return; end if;
  for g in
    select m.group_id, array_agg(m.user_id) as uids from public.members m
     where m.status = 'active' and not public.is_bot(m.user_id)
       and not exists (select 1 from public.quiz_answers a where a.group_id = m.group_id and a.day = d and a.user_id = m.user_id)
     group by m.group_id
  loop
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (g.uids, 'Günün sorusu 🧠', qq.cat || ' sorusu hazır · 30 saniyen var', './#soru', 'soru-' || d, false);
  end loop;
end $$;
