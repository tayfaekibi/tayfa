-- 048: Haftalık sıfırlama ve günün sorusu akşam hatırlatması
-- Hafta Türkiye saatiyle pazartesi 00:00'da (pazar gecesi yarısı) başlar.
--  * Hızlı oyun rekorları: yalnız bu haftanın puanları sayılır; yeni hafta boş başlar (eski satırlar silinmez,
--    geçen haftadan kalan puan bu hafta ilk oynayışta üzerine yazılır).
--  * Unvanlar (Haftanın oyuncusu / Haftanın entelektüeli): bu haftanın liderleri; kimse yoksa boş.
--    (İşlevin adı uygulama uyumu için month_titles olarak kaldı.) Oyunlar'daki ay şampiyonları aylık kalır.
--  * Günün sorusu: o güne kadar açmayanlara 19:00'da hatırlatma bildirimi.

create or replace function public.week_start() returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('week', now() at time zone 'Europe/Istanbul')) at time zone 'Europe/Istanbul'
$$;
grant execute on function public.week_start() to authenticated, service_role;

create or replace function public.month_titles() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  gid uuid := public.my_group();
  tz constant text := 'Europe/Istanbul';
  d0 date := date_trunc('week', now() at time zone tz)::date; -- pazartesi
  t0 timestamptz := (d0::timestamp) at time zone tz;
  q uuid; g uuid;
begin
  if gid is null or not public.is_member(gid) then return '{}'::jsonb; end if;

  select a.user_id into q
    from public.quiz_answers a
    join public.members m on m.group_id = a.group_id and m.user_id = a.user_id and m.status = 'active'
   where a.group_id = gid and a.day >= d0 and a.correct is true
   group by a.user_id
   order by count(*) desc,
            avg(extract(epoch from (a.answered_at - a.opened_at))) asc nulls last,
            max(a.answered_at) asc, a.user_id
   limit 1;

  with fin as (
    select gm.id, gm.winner, gm.players, gm.finished_at
      from public.games gm
      left join public.tournaments t on t.id = gm.tournament_id
     where gm.group_id = gid and gm.status = 'finished' and gm.finished_at >= t0
       and (t.id is null or t.status <> 'cancelled')
  ), w as (
    select f.winner as u, count(*) as wins, max(f.finished_at) as last_win
      from fin f
      join public.members m on m.group_id = gid and m.user_id = f.winner and m.status = 'active'
     where f.winner is not null and not public.is_bot(f.winner)
     group by f.winner
  )
  select w.u into g
    from w
   order by w.wins desc,
            (select count(*) from fin f2 where w.u = any (f2.players)) asc,
            w.last_win asc, w.u
   limit 1;

  return jsonb_build_object('quiz', q, 'game', g);
end $$;
revoke execute on function public.month_titles() from public, anon;
grant execute on function public.month_titles() to authenticated;

create or replace function public.quick_records() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid := public.my_group(); r jsonb := '{}'::jsonb; g text; t record; t0 timestamptz := public.week_start();
begin
  if gid is null or not public.is_member(gid) then return r; end if;
  foreach g in array array['yilan', 'tugla', 'kostebek', 'yelken', 'kosu'] loop
    select s.user_id, s.score into t
      from public.quick_scores s
      join public.members m on m.group_id = s.group_id and m.user_id = s.user_id and m.status = 'active'
     where s.group_id = gid and s.game = g and s.score > 0 and s.achieved_at >= t0
     order by s.score desc, s.achieved_at asc limit 1;
    r := r || jsonb_build_object(g, case when t.user_id is null then null else jsonb_build_object('user_id', t.user_id, 'score', t.score) end);
    r := r || jsonb_build_object('my_' || g, coalesce((select s.score from public.quick_scores s where s.group_id = gid and s.game = g and s.user_id = auth.uid() and s.achieved_at >= t0), 0));
  end loop;
  return r;
end $$;

create or replace function public.quick_score(p_game text, p_score int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gid uuid := public.my_group(); run public.quick_runs; secs numeric; cap int;
begin
  if gid is null or not public.is_member(gid) then raise exception 'TAYFA: Üyeliğiniz etkin değil'; end if;
  if p_game not in ('yilan', 'tugla', 'kostebek', 'yelken', 'kosu') or p_score is null or p_score < 0 or p_score % 10 <> 0 then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  select * into run from public.quick_runs where user_id = auth.uid();
  if not found or run.game <> p_game or run.started_at < now() - interval '3 hours' then return public.quick_records(); end if;
  secs := extract(epoch from (now() - run.started_at));
  cap := 30 + ceil(secs * case p_game when 'yilan' then 40 when 'tugla' then 80 when 'kostebek' then 40 when 'yelken' then 20 else 30 end)::int;
  delete from public.quick_runs where user_id = auth.uid();
  if p_score > cap then raise exception 'TAYFA: Puan kaydedilemedi'; end if;
  if p_score > 0 then
    insert into public.quick_scores (group_id, game, user_id, score) values (gid, p_game, auth.uid(), p_score)
    on conflict (group_id, game, user_id) do update set score = excluded.score, achieved_at = now()
      where excluded.score > public.quick_scores.score or public.quick_scores.achieved_at < public.week_start();
  end if;
  return public.quick_records();
end $$;

create or replace function public.quiz_remind() returns void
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
    perform set_config('tayfa.gid', g.group_id::text, true);
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (g.uids, 'Günün sorusu seni bekliyor 🧠', 'Bugünkü ' || qq.cat || ' sorusunu daha cevaplamadın · 30 saniyen var', './#soru',
              'soru-ak-' || d || '-' || left(g.group_id::text, 8), false);
  end loop;
end $$;
revoke execute on function public.quiz_remind() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'tayfa-soru-aksam';
  perform cron.schedule('tayfa-soru-aksam', '0 16 * * *', 'select public.quiz_remind();'); -- 16:00 UTC = 19:00 TR
end $$;
