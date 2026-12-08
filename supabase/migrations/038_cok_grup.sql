-- 038: Birden fazla grup
-- * Kişi birden fazla grupta olabilir; uygulama hangi grubu gösteriyorsa istekler o grupta işlem yapar.
--   Seçili grup her istekte "x-client-info" başlığında gelir (g=<grup>) ve üyelik sunucuda doğrulanır;
--   başlık yoksa sunucuda kayıtlı son seçim, o da yoksa kişinin ilk grubu geçerlidir (eski sürümler aynen çalışır).
-- * Yeni grubu sadece uygulamanın sahibi (ilk grubun ilk yöneticisi) açabilir.
-- * Birden fazla grupta olan kişiye giden bildirimin başına grup adı eklenir, bağlantısına grup yazılır.

-- 1) Grup bilgileri: hava durumu için şehir
alter table public.groups add column if not exists city text not null default 'Samsun';
alter table public.groups add column if not exists lat double precision not null default 41.2867;
alter table public.groups add column if not exists lng double precision not null default 36.33;
alter table public.groups add column if not exists created_by uuid references auth.users(id) on delete set null;

-- 2) Sunucuda kayıtlı son seçilen grup (başlık ulaşmazsa yedek)
create table if not exists public.user_group (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  group_id  uuid not null references public.groups(id) on delete cascade,
  set_at    timestamptz not null default now()
);
alter table public.user_group enable row level security;
revoke all on public.user_group from anon, authenticated;

-- 3) Etkin grup
create or replace function public.my_group() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare h uuid; g uuid;
begin
  if auth.uid() is null then return null; end if;
  begin
    h := public.try_uuid(substring(
      (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-client-info')
      from 'g=([0-9a-fA-F-]{36})'));
  exception when others then h := null; end;
  if h is not null then
    select m.group_id into g from public.members m
     where m.user_id = auth.uid() and m.status = 'active' and m.group_id = h;
  end if;
  if g is null then
    select m.group_id into g from public.user_group u
      join public.members m on m.group_id = u.group_id and m.user_id = u.user_id and m.status = 'active'
     where u.user_id = auth.uid();
  end if;
  if g is null then
    select m.group_id into g from public.members m
     where m.user_id = auth.uid() and m.status = 'active'
     order by m.created_at limit 1;
  end if;
  -- bu istekte hazırlanan bildirimler için ipucu: işlem bu grupta yapılıyor
  if g is not null then perform set_config('tayfa.gid', g::text, true); end if;
  return g;
end $$;

create or replace function public.set_active_group(p_group uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_group) then raise exception 'TAYFA: Bu grubun üyesi değilsin'; end if;
  insert into public.user_group (user_id, group_id) values (auth.uid(), p_group)
  on conflict (user_id) do update set group_id = excluded.group_id, set_at = now();
  return p_group;
end $$;

-- 4) Uygulamanın sahibi: ilk grubun ilk yöneticisi
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.uid() = (
    select m.user_id from public.members m
     where m.group_id = (select id from public.groups order by created_at, id limit 1)
       and m.role = 'admin' and m.status = 'active'
     order by m.created_at, m.user_id limit 1), false);
$$;

-- 5) Açılış bilgisi: etkin grup + kişinin bütün grupları
create or replace function public.my_context() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g uuid := public.my_group(); r jsonb;
begin
  select jsonb_build_object(
      'group_id', m.group_id, 'group_name', gr.name, 'role', m.role,
      'status', m.status, 'display_name', m.display_name,
      'city', gr.city, 'lat', gr.lat, 'lng', gr.lng)
    into r
    from public.members m join public.groups gr on gr.id = m.group_id
   where m.user_id = auth.uid() and m.status <> 'removed'
   order by (m.group_id = g) desc nulls last, (m.status = 'active') desc, m.created_at
   limit 1;
  if r is null then return '{}'::jsonb; end if;
  return r || jsonb_build_object(
    'owner', public.is_owner(),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.group_id, 'name', gr.name, 'role', m.role, 'status', m.status)
                       order by m.created_at)
        from public.members m join public.groups gr on gr.id = m.group_id
       where m.user_id = auth.uid() and m.status <> 'removed'), '[]'::jsonb));
end $$;

-- 6) Yeni grup (sadece uygulamanın sahibi)
create or replace function public.create_group(p_name text, p_city text, p_lat double precision, p_lng double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid; v_name text := left(trim(coalesce(p_name, '')), 60); v_city text := left(trim(coalesce(p_city, '')), 60); dn text;
begin
  if not public.is_owner() then raise exception 'TAYFA: Yeni grubu sadece uygulamanın sahibi açabilir'; end if;
  if char_length(v_name) < 2 then raise exception 'TAYFA: Grup adı gerekli'; end if;
  if v_city = '' or p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'TAYFA: Şehir seçilmeli';
  end if;
  if exists (select 1 from public.groups gr join public.members m on m.group_id = gr.id
              where m.user_id = auth.uid() and m.status = 'active' and lower(gr.name) = lower(v_name)) then
    raise exception 'TAYFA: Bu adda bir grubun zaten var';
  end if;
  if (select count(*) from public.groups) >= 20 then raise exception 'TAYFA: En fazla 20 grup açılabilir'; end if;
  select m.display_name into dn from public.members m
   where m.user_id = auth.uid() and m.status = 'active' order by m.created_at limit 1;
  insert into public.groups (name, city, lat, lng, created_by) values (v_name, v_city, p_lat, p_lng, auth.uid()) returning id into gid;
  insert into public.members (group_id, user_id, display_name, role, status, approved_at)
    values (gid, auth.uid(), dn, 'admin', 'active', now());
  return gid;
end $$;

-- 7) Hesabı olan biri davet koduyla başka bir gruba katılır (yönetici onayı yine gerekir)
create or replace function public.join_with_code(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv public.invites; v_code text := upper(trim(coalesce(p_code, ''))); em text; dn text; cur public.members;
begin
  if auth.uid() is null then raise exception 'TAYFA: Giriş gerekli'; end if;
  select email into em from auth.users where id = auth.uid();
  select * into inv from public.invites where code = v_code for update;
  if not found then raise exception 'TAYFA: Davet kodu geçersiz'; end if;
  if inv.used_at is not null then raise exception 'TAYFA: Davet kodu kullanılmış'; end if;
  if inv.expires_at < now() then raise exception 'TAYFA: Davet kodunun süresi dolmuş'; end if;
  if lower(inv.email) <> lower(coalesce(em, '')) then raise exception 'TAYFA: Davet kodu bu e-posta için değil'; end if;
  select * into cur from public.members where group_id = inv.group_id and user_id = auth.uid();
  if found and cur.status in ('active', 'pending') then raise exception 'TAYFA: Bu grupta zaten kaydın var'; end if;
  select m.display_name into dn from public.members m
   where m.user_id = auth.uid() and m.status <> 'removed' order by (m.status = 'active') desc, m.created_at limit 1;
  dn := coalesce(dn, split_part(coalesce(em, 'Üye'), '@', 1));
  update public.invites set used_at = now(), used_by = auth.uid() where code = v_code;
  insert into public.members (group_id, user_id, display_name, role, status)
    values (inv.group_id, auth.uid(), left(dn, 40), 'member', 'pending')
  on conflict (group_id, user_id) do update set status = 'pending', role = 'member', approved_at = null;
  perform public.queue_notify(public.group_admins(inv.group_id),
    'Yeni üye onay bekliyor', left(dn, 40) || ' gruba katılmak istiyor.', './#yonetim');
  return (select name from public.groups where id = inv.group_id);
end $$;

-- 8) Diğer gruplardaki okunmamış genel sohbet mesajı sayısı (grup listesindeki işaret için)
create or replace function public.group_badges() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(m.group_id, (
    select count(*) from public.messages x
     where x.group_id = m.group_id and x.game_id is null and x.tournament_id is null
       and x.kind <> 'system' and x.sender <> auth.uid()
       and x.created_at > coalesce((select r.last_read_at from public.chat_reads r
                                     where r.group_id = m.group_id and r.user_id = auth.uid()), m.created_at))), '{}'::jsonb)
    from public.members m where m.user_id = auth.uid() and m.status = 'active';
$$;

-- 9) Bildirimler: hangi grupla ilgili olduğu bulunur; birden fazla grupta olan kişiye grup adıyla gider
-- Bildirim hazırlayan kodun en son hangi grubun üyelerini sorduğu not edilir (ipucu)
create or replace function public.group_admins(gid uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('tayfa.gid', coalesce(gid::text, ''), true);
  return (select coalesce(array_agg(user_id), '{}') from public.members
           where group_id = gid and status = 'active' and role = 'admin');
end $$;

create or replace function public.group_users(gid uuid, except_uid uuid default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('tayfa.gid', coalesce(gid::text, ''), true);
  return (select coalesce(array_agg(user_id), '{}') from public.members
           where group_id = gid and status = 'active' and user_id is distinct from except_uid);
end $$;

create or replace function public.notify_queue_group() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gid uuid; gname text; multi uuid[]; rest uuid[]; nurl text; ids uuid[]; n int;
begin
  if new.user_ids is null or cardinality(new.user_ids) = 0 then return new; end if;
  if coalesce(new.url, '') ~ '[?&]g=' then return new; end if;
  select coalesce(array_agg(u), '{}') into multi from unnest(new.user_ids) u
   where (select count(*) from public.members x where x.user_id = u and x.status = 'active') > 1;
  if cardinality(multi) = 0 then return new; end if;

  -- a) bağlantıdaki kayıttan
  gid := coalesce(
    (select g.group_id from public.games g where g.id = public.try_uuid(substring(new.url from '#oyun/([0-9a-fA-F-]{36})'))),
    (select t.group_id from public.tournaments t where t.id = public.try_uuid(substring(new.url from '#turnuva/([0-9a-fA-F-]{36})'))),
    (select e.group_id from public.events e where e.id = public.try_uuid(substring(new.url from '#plan/([0-9a-fA-F-]{36})'))),
    (select a.group_id from public.albums a where a.id = public.try_uuid(substring(new.url from '#(?:album|yeni)/([0-9a-fA-F-]{36})'))));
  -- b) etiketten
  if gid is null and new.tag is not null then
    gid := coalesce(
      (select g.id from public.groups g where g.id = public.try_uuid(substring(new.tag from '^sohbet-([0-9a-fA-F-]{36})$'))),
      (select m.group_id from public.messages m where m.id = public.try_uuid(substring(new.tag from '^bahis-([0-9a-fA-F-]{36})$'))),
      (select e.group_id from public.events e where e.id = public.try_uuid(substring(new.tag from '^(?:plan|onay)-([0-9a-fA-F-]{36})'))));
  end if;
  -- c) bildirimi hazırlayan kodun bıraktığı ipucu (alıcıların hepsi o grubun üyesiyse)
  if gid is null then
    gid := public.try_uuid(nullif(current_setting('tayfa.gid', true), ''));
    if gid is not null and exists (select 1 from unnest(new.user_ids) u
         where not exists (select 1 from public.members x where x.group_id = gid and x.user_id = u and x.status = 'active')) then
      gid := null;
    end if;
  end if;
  -- d) alıcıların (ve işlemi yapanın) hepsinin üye olduğu tek grup
  if gid is null then
    ids := new.user_ids;
    if auth.uid() is not null then ids := ids || auth.uid(); end if;
    select count(*), (array_agg(q.group_id))[1] into n, gid from (
      select x.group_id from public.members x
       where x.status = 'active' and x.user_id = any(ids)
       group by x.group_id
      having count(distinct x.user_id) = (select count(distinct u) from unnest(ids) u)) q;
    if n <> 1 then gid := null; end if;
  end if;
  if gid is null then return new; end if;

  select name into gname from public.groups where id = gid;
  nurl := regexp_replace(coalesce(new.url, './'), '^\./', './?g=' || gid);
  if gname is null or nurl !~ '[?&]g=' then return new; end if;
  -- grup adı ve grup bağlantısı sadece o grubun üyesi olan çok gruplu alıcılara
  multi := array(select u from unnest(multi) u
                  where exists (select 1 from public.members x where x.group_id = gid and x.user_id = u and x.status = 'active'));
  if cardinality(multi) = 0 then return new; end if;
  rest := array(select u from unnest(new.user_ids) u where u <> all(multi));
  if cardinality(rest) = 0 then
    new.title := gname || ' · ' || new.title; new.url := nurl;
    return new;
  end if;
  insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
    values (multi, gname || ' · ' || new.title, new.body, nurl, new.tag, new.inbox);
  new.user_ids := rest;
  return new;
end $$;

drop trigger if exists notify_queue_group on public.notify_queue;
create trigger notify_queue_group before insert on public.notify_queue
  for each row execute function public.notify_queue_group();

-- 10) Günün sorusu: cevaplar etkin gruba yazılır
CREATE OR REPLACE FUNCTION public.quiz_answer(p_choice smallint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g uuid; d date := public.quiz_day(); a public.quiz_answers; q public.quiz_questions; ok boolean;
begin
  g := public.my_group();
  if g is null then raise exception 'TAYFA: Yetki yok'; end if;
  select * into a from public.quiz_answers where group_id = g and day = d and user_id = auth.uid() for update;
  if not found then raise exception 'TAYFA: Önce soruyu aç'; end if;
  select * into q from public.quiz_questions where id = a.q_id;
  if a.answered_at is null then
    if now() > a.opened_at + interval '33 seconds' then p_choice := null; end if; -- ağ gecikmesi payı
    ok := p_choice is not null and p_choice = q.ans;
    update public.quiz_answers set answered_at = now(), choice = p_choice, correct = ok
     where group_id = g and day = d and user_id = auth.uid();
  else
    p_choice := a.choice; ok := a.correct;
  end if;
  return jsonb_build_object('choice', p_choice, 'correct', ok, 'ans', q.ans, 'info', q.info);
end $function$
;

CREATE OR REPLACE FUNCTION public.quiz_open()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g uuid; d date := public.quiz_day(); t timestamptz;
begin
  g := public.my_group();
  if g is null then raise exception 'TAYFA: Yetki yok'; end if;
  insert into public.quiz_answers (group_id, day, user_id, q_id) values (g, d, auth.uid(), public.quiz_qid(d))
  on conflict do nothing;
  select opened_at into t from public.quiz_answers where group_id = g and day = d and user_id = auth.uid();
  return t;
end $function$
;

CREATE OR REPLACE FUNCTION public.quiz_results()
 RETURNS TABLE(user_id uuid, answered boolean, correct boolean, choice smallint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select m.user_id, (x.answered_at is not null), coalesce(x.correct, false), x.choice
      from public.members m
      left join public.quiz_answers x on x.group_id = g and x.day = d and x.user_id = m.user_id
     where m.group_id = g and m.status = 'active';
end $function$
;

CREATE OR REPLACE FUNCTION public.quiz_today()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    'ans', case when a.answered_at is not null then q.ans end,
    'info', case when a.answered_at is not null then q.info end,
    'now', now());
end $function$
;


-- Soru bildirimi grup grup gider; birden fazla gruptaki kişide ikisi de görünsün diye etiket gruba göre ayrı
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
    perform set_config('tayfa.gid', g.group_id::text, true);
    insert into public.notify_queue (user_ids, title, body, url, tag, inbox)
      values (g.uids, 'Günün sorusu 🧠', qq.cat || ' sorusu hazır · 30 saniyen var', './#soru',
              'soru-' || d || '-' || left(g.group_id::text, 8), false);
  end loop;
end $$;
revoke execute on function public.quiz_notify() from public, anon, authenticated;

-- 11) Yetkiler: iç fonksiyonlar dışarıya kapalı, uygulamanın çağırdıkları giriş yapmış üyelere açık
revoke execute on function public.notify_queue_group(), public.group_admins(uuid), public.group_users(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.notify_queue_group(), public.group_admins(uuid), public.group_users(uuid, uuid) to service_role;
revoke execute on function public.my_group(), public.set_active_group(uuid), public.is_owner(), public.my_context(),
  public.create_group(text, text, double precision, double precision), public.join_with_code(text), public.group_badges()
  from public, anon;
grant execute on function public.my_group(), public.set_active_group(uuid), public.is_owner(), public.my_context(),
  public.create_group(text, text, double precision, double precision), public.join_with_code(text), public.group_badges()
  to authenticated, service_role;
