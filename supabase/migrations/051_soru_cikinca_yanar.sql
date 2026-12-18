-- 051: Günün sorusu açıkken uygulamadan çıkan (başka uygulamaya ya da ana ekrana geçen) kişinin sorusu yanar.
-- Telefon çıkışı anında bildirir (quiz_answer, p_left = true): cevap boş ve yanlış sayılır, "uygulamadan çıktı" olarak işaretlenir.
-- Sonuç listesinde herkes bunu görür. Daha önce verilmiş cevap değişmez.
alter table public.quiz_answers add column if not exists left_app boolean not null default false;

drop function if exists public.quiz_answer(smallint);
create or replace function public.quiz_answer(p_choice smallint, p_left boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g uuid; d date := public.quiz_day(); a public.quiz_answers; q public.quiz_questions; ok boolean;
begin
  g := public.my_group();
  if g is null then raise exception 'TAYFA: Yetki yok'; end if;
  select * into a from public.quiz_answers where group_id = g and day = d and user_id = auth.uid() for update;
  if not found then raise exception 'TAYFA: Önce soruyu aç'; end if;
  select * into q from public.quiz_questions where id = a.q_id;
  if a.answered_at is null then
    if coalesce(p_left, false) then p_choice := null; end if;
    if now() > a.opened_at + interval '33 seconds' then p_choice := null; end if; -- ağ gecikmesi payı
    ok := p_choice is not null and p_choice = q.ans;
    update public.quiz_answers set answered_at = now(), choice = p_choice, correct = ok, left_app = coalesce(p_left, false)
     where group_id = g and day = d and user_id = auth.uid();
  else
    p_choice := a.choice; ok := a.correct; p_left := a.left_app;
  end if;
  return jsonb_build_object('choice', p_choice, 'correct', ok, 'ans', q.ans, 'info', q.info, 'left', coalesce(p_left, false));
end $$;
revoke execute on function public.quiz_answer(smallint, boolean) from public, anon;
grant execute on function public.quiz_answer(smallint, boolean) to authenticated;

drop function if exists public.quiz_results();
create or replace function public.quiz_results() returns table (user_id uuid, answered boolean, correct boolean, choice smallint, left_app boolean)
language plpgsql security definer set search_path = '' as $$
declare g uuid; d date := public.quiz_day();
begin
  g := public.my_group();
  if g is null then raise exception 'TAYFA: Yetki yok'; end if;
  if not exists (select 1 from public.quiz_answers x where x.group_id = g and x.day = d and x.user_id = auth.uid() and x.answered_at is not null) then
    raise exception 'TAYFA: Önce sen cevapla';
  end if;
  update public.quiz_answers x set answered_at = x.opened_at + interval '30 seconds', choice = null, correct = false
   where x.group_id = g and x.day = d and x.answered_at is null and x.opened_at < now() - interval '35 seconds';
  return query
    select m.user_id, (x.answered_at is not null), coalesce(x.correct, false), x.choice, coalesce(x.left_app, false)
      from public.members m
      left join public.quiz_answers x on x.group_id = g and x.day = d and x.user_id = m.user_id
     where m.group_id = g and m.status = 'active';
end $$;
revoke execute on function public.quiz_results() from public, anon;
grant execute on function public.quiz_results() to authenticated;

create or replace function public.quiz_today() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g uuid; d date := public.quiz_day(); qid int; q public.quiz_questions; a public.quiz_answers;
begin
  g := public.my_group();
  if g is null then raise exception 'TAYFA: Yetki yok'; end if;
  qid := public.quiz_qid(d);
  if qid is null then return null; end if;
  perform public.quiz_expire(g, auth.uid());
  select * into q from public.quiz_questions where id = qid;
  select * into a from public.quiz_answers where group_id = g and day = d and user_id = auth.uid();
  return jsonb_build_object('day', d, 'cat', q.cat, 'q', q.q, 'opts', q.opts,
    'opened_at', a.opened_at, 'answered', a.answered_at is not null, 'choice', a.choice, 'correct', a.correct,
    'left', coalesce(a.left_app, false),
    'ans', case when a.answered_at is not null then q.ans end,
    'info', case when a.answered_at is not null then q.info end,
    'now', now());
end $$;
