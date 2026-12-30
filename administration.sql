-- Run once in the Church Connect Supabase SQL Editor after member-profiles.sql.
begin;
create schema church_connect_private;
revoke all on schema church_connect_private from public, anon, authenticated;
create table church_connect_private.members (
  id uuid primary key references auth.users(id) on delete cascade,
  status text not null check(status in ('pending','approved','suspended')),
  role text not null default 'member' check(role in ('member','admin')),
  check(role='member' or status='approved')
);
create table church_connect_private.content (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('News','Activities','Sermons','Devotions','Notifications','Settings')),
  stage text not null check(stage in ('draft','published','archived')),
  details jsonb not null check(jsonb_typeof(details)='object' and length(details::text)<50000
    and coalesce(length(trim(details->>'title')),0) between 1 and 150),
  changed timestamptz not null default now()
);
create unique index one_settings on church_connect_private.content(kind) where kind='Settings';
create table church_connect_private.audit (
  id bigint generated always as identity primary key,
  actor uuid, action text not null, target uuid, label text, happened timestamptz default now()
);
alter table church_connect_private.members enable row level security;
alter table church_connect_private.content enable row level security;
alter table church_connect_private.audit enable row level security;
revoke all on all tables in schema church_connect_private from public, anon, authenticated;

-- Auth users without a membership row are pending members, including new signups.
create function church_connect_private.is_admin() returns boolean language sql stable
set search_path='' as $$
 select exists(select 1 from church_connect_private.members where id=auth.uid() and role='admin' and status='approved')
$$;

create function public.church_connect_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',coalesce(m.role,'member'),'status',coalesce(m.status,'pending'),
 'items',coalesce((select jsonb_agg(c order by c.changed desc) from church_connect_private.content c
   where c.stage='published' and m.status='approved'),'[]'::jsonb))
 from (select auth.uid() as uid) u left join church_connect_private.members m on m.id=u.uid
 where u.uid is not null
$$;

create function public.church_connect_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not church_connect_private.is_admin() then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'members',coalesce((select jsonb_agg(jsonb_build_object(
 'id',u.id,'email',u.email,'name',coalesce(p.full_name,u.raw_user_meta_data->>'full_name',''),
 'joined',u.created_at,'verified',u.email_confirmed_at is not null,
 'role',coalesce(m.role,'member'),'status',coalesce(m.status,'pending')) order by u.created_at desc)
 from auth.users u left join public.church_connect_profiles p on p.user_id=u.id
 left join church_connect_private.members m on m.id=u.id where u.deleted_at is null and u.email is not null),'[]'::jsonb),
 'items',coalesce((select jsonb_agg(c order by changed desc) from church_connect_private.content c),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(a order by a.id desc) from (select * from church_connect_private.audit order by id desc limit 150) a),'[]'::jsonb));
end $$;

create function public.church_connect_manage(person uuid, operation text) returns void language plpgsql security definer set search_path='' as $$
declare s text; r text;
begin
 perform pg_catalog.pg_advisory_xact_lock(83102622);
 if not church_connect_private.is_admin() or person=auth.uid() then raise insufficient_privilege; end if;
 if not exists(select from auth.users where id=person and email_confirmed_at is not null and deleted_at is null)
 then raise exception 'A verified account is required.'; end if;
 insert into church_connect_private.members(id,status) values(person,'pending') on conflict do nothing;
 select status,role into s,r from church_connect_private.members where id=person;
 case
 when operation='Approve' and s<>'approved' then s:='approved';
 when operation='Suspend' and r='member' and s='approved' then s:='suspended';
 when operation='Promote' and s='approved' and r='member' then r:='admin';
 when operation='Demote' and r='admin' then r:='member';
 else raise exception 'Account changed. Refresh the dashboard.';
 end case;
 update church_connect_private.members set status=s,role=r where id=person;
 insert into church_connect_private.audit(actor,action,target) values(auth.uid(),operation,person);
end $$;

create function public.church_connect_write(item_id uuid, category text, publication text, payload jsonb, previous timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(83102622);
 if not church_connect_private.is_admin() then raise insufficient_privilege; end if;
 if category='Settings' and publication<>'published' then raise exception 'Settings must be published.'; end if;
 if category='Activities' and (nullif(payload->>'date','')::timestamptz is null or coalesce(trim(payload->>'venue'),'')='')
 then raise exception 'Provide an event date and venue.'; end if;
 if item_id is null then
   insert into church_connect_private.content(kind,stage,details) values(category,publication,payload) returning id into result;
 else
   update church_connect_private.content set stage=publication,details=payload,changed=clock_timestamp()
   where id=item_id and kind=category and changed=previous returning id into result;
   if not found then raise exception 'This item changed. Refresh before editing.'; end if;
 end if;
 insert into church_connect_private.audit(actor,action,target,label) values(auth.uid(),category||' · '||publication,result,payload->>'title');
 return result;
end $$;

revoke all on function public.church_connect_overview(),public.church_connect_feed(),public.church_connect_manage(uuid,text),public.church_connect_write(uuid,text,text,jsonb,timestamptz) from public, anon, authenticated;
grant execute on function public.church_connect_overview(),public.church_connect_feed(),public.church_connect_manage(uuid,text),public.church_connect_write(uuid,text,text,jsonb,timestamptz) to authenticated;
commit;
