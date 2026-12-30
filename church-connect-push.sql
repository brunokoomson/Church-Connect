-- Run in the Church Connect project after deploying church-connect-push with its own scheduler authentication.
begin;
create table if not exists church_connect_private.push_config(
 singleton boolean primary key default true check(singleton),
 token text not null default (gen_random_uuid()::text||gen_random_uuid()::text),
 keys jsonb, heartbeat timestamptz
);
insert into church_connect_private.push_config default values on conflict do nothing;
create table if not exists church_connect_private.devices(
 id uuid primary key default gen_random_uuid(),
 member uuid not null references auth.users on delete cascade,
 endpoint text unique not null, subscription jsonb not null,
 enabled timestamptz default now() not null, test_at timestamptz
);
create table if not exists church_connect_private.deliveries(
 device_id uuid references church_connect_private.devices on delete cascade,
 alert text, attempts int default 1, tried timestamptz default now(), sent boolean default false,
 primary key(device_id,alert)
);
alter table church_connect_private.push_config enable row level security;
alter table church_connect_private.devices enable row level security;
alter table church_connect_private.deliveries enable row level security;
revoke all on church_connect_private.push_config,church_connect_private.devices,church_connect_private.deliveries from public,anon,authenticated;

create or replace function public.church_connect_device(action text,device jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); ep text:=device->>'endpoint'; pub text;
begin
 if uid is null or not exists(select from church_connect_private.members where id=uid and status='approved') then raise insufficient_privilege; end if;
 select keys->>'publicKey' into pub from church_connect_private.push_config where heartbeat>now()-interval '10 minutes';
 if action='enable' then
  if pub is null or length(device::text)>4096 or length(ep)>1500 or
   coalesce(ep,'') !~ '^https://(fcm[.]googleapis[.]com|([a-z0-9-]+[.])?push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[A-Za-z0-9_:/?=&.%~-]+$'
   or coalesce(device#>>'{keys,p256dh}','') !~ '^[a-zA-Z0-9_-]{87}$'
   or coalesce(device#>>'{keys,auth}','') !~ '^[a-zA-Z0-9_-]{22}$' then raise exception 'Invalid subscription'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  if (select count(*) from church_connect_private.devices where member=uid and endpoint<>ep)>=12 then raise exception 'Device limit'; end if;
  insert into church_connect_private.devices(member,endpoint,subscription) values(uid,ep,device)
    on conflict(endpoint) do update set subscription=excluded.subscription where devices.member=uid;
  if not found then raise insufficient_privilege; end if;
 elsif action='remove' then
  delete from church_connect_private.devices where member=uid and endpoint=ep;
 elsif action='test' then
  update church_connect_private.devices set test_at=now() where member=uid and endpoint=ep and pub is not null and (test_at is null or test_at<now()-interval '1 minute');
  if not found then raise exception 'Test unavailable'; end if;
 elsif action is distinct from 'status' then raise exception 'Invalid operation';
 end if;
 return jsonb_build_object('key',pub,'enabled',exists(select from church_connect_private.devices where member=uid and endpoint=ep));
end $$;
revoke all on function public.church_connect_device(text,jsonb) from public,anon;
grant execute on function public.church_connect_device(text,jsonb) to authenticated;

create or replace function public.church_connect_dispatch(proof text, seed jsonb default null, results jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pair jsonb; batch jsonb;
begin
 if not exists(select from church_connect_private.push_config where token=proof) then raise insufficient_privilege; end if;
 if results is not null then
  delete from church_connect_private.devices d using jsonb_to_recordset(results) as r(id uuid,code int)
    where d.id=r.id and r.code in (404,410);
  update church_connect_private.deliveries x set sent=true from jsonb_to_recordset(results) as r(id uuid,alert text,code int)
    where x.device_id=r.id and x.alert=r.alert and (r.code between 200 and 299 or r.code in (400,413));
  return '{}'::jsonb;
 end if;
 update church_connect_private.push_config set keys=coalesce(keys,seed), heartbeat=now() where singleton returning keys into pair;
 if pair is null then return '{"init":true}'::jsonb; end if;
 delete from church_connect_private.deliveries where tried<now()-interval '32 days';
 with targets as (
  select d.*,p.choices from church_connect_private.devices d join church_connect_private.members m on m.id=d.member and m.status='approved'
   left join church_connect_private.alert_preferences p on p.member=d.member
 ), posts as (
   select c.id::text alert,c.kind,coalesce(case when c.kind in ('News','Devotions') then
     nullif(c.details->>'publishAt','')::timestamp at time zone 'Europe/London' end,c.changed) due
   from church_connect_private.content c where c.stage='published' and c.kind in ('Devotions','News','Sermons','Notifications','Activities')
     and (c.kind<>'Activities' or (c.details->>'date')::timestamptz>now())
 ), events as (
   select c.id::text alert,c.changed,(((c.details->>'date')::timestamptz at time zone 'Europe/London')+n*interval '7 days') at time zone 'Europe/London' starts
   from church_connect_private.content c cross join lateral generate_series(0,least(51,coalesce(nullif(c.details->>'weeks','')::int,1)-1)) n
   where c.stage='published' and c.kind='Activities'
 ), candidates as (
   select d.id,d.member,d.enabled,p.alert,p.kind,p.due from targets d join posts p on coalesce((d.choices->>p.kind)::boolean,true)
    where p.kind<>'Activities' or not exists(select from events e where e.alert=p.alert and e.starts>now() and e.starts<=now()+coalesce((d.choices->>'hours')::int,24)*interval '1 hour')
   union all
   select d.id,d.member,d.enabled,e.alert||':'||floor(extract(epoch from starts)*1000)::bigint,'Reminder',
     greatest(e.changed,starts-coalesce((d.choices->>'hours')::int,24)*interval '1 hour')
    from targets d cross join events e where starts>now() and coalesce((d.choices->>'hours')::int,24)>0
   union all
   select id,member,enabled,'test:'||extract(epoch from test_at),'Test',test_at from targets where test_at is not null
 ), due as (
   select c.* from candidates c left join church_connect_private.deliveries x on x.device_id=c.id and x.alert=c.alert
   where c.due between greatest(c.enabled,now()-interval '30 minutes') and now()
     and (x.device_id is null or (not x.sent and x.attempts<4 and x.tried<now()-interval '90 seconds'))
     and not exists(select from church_connect_private.alert_reads r where r.member=c.member and r.alert_key=c.alert)
   order by c.due limit 40
 ), claimed as (
   insert into church_connect_private.deliveries as old(device_id,alert) select id,alert from due
   on conflict(device_id,alert) do update set attempts=old.attempts+1,tried=now()
   where not old.sent and old.attempts<4 and old.tried<now()-interval '90 seconds'
   returning device_id,alert
 )
 select jsonb_agg(jsonb_build_object('id',d.id,'subscription',d.subscription,'alert',c.alert,'kind',c.kind))
 into batch from claimed x join due c on x.device_id=c.id and x.alert=c.alert join targets d on d.id=c.id;
 return jsonb_build_object('keys',pair,'jobs',coalesce(batch,'[]'::jsonb));
end $$;
revoke all on function public.church_connect_dispatch(text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.church_connect_dispatch(text,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
-- Scheduler (Supabase only)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('church-connect-push','* * * * *',$job$
 select net.http_post(url:='https://owrcibqansipjdbuarid.supabase.co/functions/v1/church-connect-push',
 headers:=jsonb_build_object('Content-Type','application/json','x-church-connect-job',token),
 body:='{}'::jsonb,timeout_milliseconds:=45000)
 from church_connect_private.push_config;
$job$);
commit;
