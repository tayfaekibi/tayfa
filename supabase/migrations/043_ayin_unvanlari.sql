-- 043: Ayın unvanları (ana sayfada kişi yuvarlağının üst köşelerindeki küçük işaretler)
-- İçinde olunan ayın (Türkiye saatiyle) o anki liderleri, etkin grup için:
--   quiz: en çok günün sorusunu doğru bilen. Eşitlikte ortalama cevap süresi kısa olan.
--   game: en çok maç kazanan (botlar alamaz; iptal edilen turnuvanın maçları sayılmaz). Eşitlikte daha az maç oynamış olan.
-- Yalnızca etkin üyeler unvan alabilir. Hiç doğru cevap / galibiyet yoksa ilgili alan boş döner.
create or replace function public.month_titles() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  gid uuid := public.my_group();
  tz constant text := 'Europe/Istanbul';
  d0 date := date_trunc('month', now() at time zone tz)::date;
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
