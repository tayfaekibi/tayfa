-- 032: Tüm maçlar (turnuva dahil) başladıktan 24 saat sonra kazanansız kapanır ve hiçbir yerde görünmez.
--      1 saat kala oyunculara uyarı gider. Süresi dolan turnuva maçı turnuvayı da kapatır (gizlenir).
alter table public.games add column if not exists warned_at timestamptz;

create or replace function public.expire_games() returns void
language plpgsql security definer set search_path = '' as $$
declare g record; tids uuid[];
begin
  -- 1 saat kala uyarı
  for g in
    update public.games set warned_at = now()
     where status = 'active' and warned_at is null
       and created_at < now() - interval '23 hours' and created_at >= now() - interval '24 hours'
    returning id, kind, players
  loop
    perform public.queue_notify(
      array(select u from unnest(g.players) u where not public.is_bot(u)),
      'Maçın 1 saat sonra kapanacak ⏳',
      case g.kind when 'tavla' then 'Tavla' when 'king' then 'King' when 'batak' then 'Batak' when 'okey101' then '101' else 'Okey' end
        || ' maçı 24 saati dolunca kazanansız kapanır',
      './#oyun/' || g.id, 'sure-' || g.id);
  end loop;

  -- 24 saat dolanlar: kazanansız kapat
  with c as (
    update public.games set status = 'abandoned', turn = null, updated_at = now()
     where status = 'active' and created_at < now() - interval '24 hours'
    returning tournament_id
  ) select coalesce(array_agg(distinct tournament_id) filter (where tournament_id is not null), '{}') into tids from c;

  if cardinality(tids) > 0 then
    update public.tournaments set status = 'cancelled', finished_at = now() where id = any(tids) and status = 'active';
    update public.games set status = 'abandoned', turn = null, updated_at = now() where tournament_id = any(tids) and status = 'active';
  end if;
end $$;

-- Mevcut 24 saati geçmiş maçlar hemen kapansın
select public.expire_games();

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'tayfa-mac-suresi';
  perform cron.schedule('tayfa-mac-suresi', '*/10 * * * *', 'select public.expire_games();');
end $$;
