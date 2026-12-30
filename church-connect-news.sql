-- Run after administration.sql in the Church Connect Supabase SQL Editor.
begin;
-- The editor stores a London wall-clock minute. PostgreSQL handles GMT/BST.
create or replace function church_connect_private.news_due(details jsonb)
returns boolean language sql stable set search_path='' as $$
 select coalesce((nullif(details->>'publishAt','')::timestamp at time zone 'Europe/London') <= now(),true)
$$;

create or replace function church_connect_private.check_news() returns trigger
language plpgsql set search_path='' as $$
declare t text := nullif(new.details->>'publishAt','');
begin
 if new.kind='News' and new.stage='published' then
   if length(trim(coalesce(new.details->>'body','')))=0 then
     raise exception 'Enter the announcement text.';
   end if;
   if t is not null and (t !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
     or ((t::timestamp at time zone 'Europe/London') at time zone 'Europe/London') <> t::timestamp) then
     raise exception 'Choose a valid London time outside the spring clock change.';
   end if;
 end if;
 return new;
end $$;
create or replace trigger check_news before insert or update on church_connect_private.content
for each row execute function church_connect_private.check_news();

create or replace function public.church_connect_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',coalesce(m.role,'member'),'status',coalesce(m.status,'pending'),
 'items',coalesce((select jsonb_agg(c order by c.changed desc) from church_connect_private.content c
   where c.stage='published' and m.status='approved'
     and (c.kind<>'News' or church_connect_private.news_due(c.details))),'[]'::jsonb))
 from (select auth.uid() as uid) u left join church_connect_private.members m on m.id=u.uid
 where u.uid is not null
$$;

-- Only the named display fields of explicitly public news are accessible to guests.
create or replace function public.church_connect_public_news() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'kind',kind,'changed',changed,'details',jsonb_build_object(
   'title',details->>'title','body',details->>'body','image',details->>'image',
   'category',details->>'category','featured',details->>'featured',
   'publishAt',details->>'publishAt','audience','public'))
   order by changed desc),'[]'::jsonb)
 from church_connect_private.content where kind='News' and stage='published'
 and details->>'audience'='public' and church_connect_private.news_due(details)
$$;
revoke all on function public.church_connect_public_news() from public;
grant execute on function public.church_connect_public_news() to anon,authenticated;
notify pgrst, 'reload schema';
commit;
