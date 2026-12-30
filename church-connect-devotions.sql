-- Run as a new query after church-connect-news.sql. No scheduled job is required.
begin;
create or replace function church_connect_private.validate_devotion() returns trigger
language plpgsql set search_path='' as $$
declare
  d jsonb := new.details;
  wall timestamp;
  instant timestamptz;
begin
  if new.kind <> 'Devotions' or new.stage <> 'published' then return new; end if;
  if exists (select 1 from unnest(array['reference','verse','body','prayer']) as f(k)
             where coalesce(d->>k,'') !~ '[^[:space:]]') then
    raise exception 'Complete the Scripture, reference, reflection and prayer.';
  end if;
  if coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Choose a devotional date.';
  end if;
  if coalesce(d->>'publishAt','')='' then
    d := d || jsonb_build_object('publishAt',(d->>'date')||'T00:00');
  end if;
  if (d->>'publishAt') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
     or left(d->>'publishAt',10) <> (d->>'date') then
    raise exception 'The release must be on the devotional date.';
  end if;
  wall := (d->>'publishAt')::timestamp;
  instant := wall at time zone 'Europe/London';
  if (instant at time zone 'Europe/London') <> wall
     or ((instant - interval '1 hour') at time zone 'Europe/London') = wall then
    raise exception 'Choose a time outside the London clock change.';
  end if;
  if exists(select from church_connect_private.content c where c.kind='Devotions'
    and c.stage='published' and c.id<>new.id and c.details->>'date'=d->>'date') then
    raise exception 'A devotion is already published or scheduled for that date. Edit it or choose another day.';
  end if;
  new.details := d;
  return new;
end $$;
create or replace trigger check_devotion before insert or update on church_connect_private.content
for each row execute function church_connect_private.validate_devotion();

-- Keep the news embargo and existing membership checks. Older date-only readings
-- become available at London midnight on their specified date.
create or replace function public.church_connect_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',coalesce(m.role,'member'),'status',coalesce(m.status,'pending'),
 'devotionDay',to_char(now() at time zone 'Europe/London','YYYY-MM-DD'),
 'items',coalesce((select jsonb_agg(c order by c.changed desc) from church_connect_private.content c
   where c.stage='published' and m.status='approved'
     and case c.kind
       when 'News' then church_connect_private.news_due(c.details)
       when 'Devotions' then
         (coalesce(nullif(c.details->>'publishAt',''),(c.details->>'date')||'T00:00')::timestamp
           at time zone 'Europe/London') <= now()
       else true end),'[]'::jsonb))
 from (select auth.uid() as uid) u left join church_connect_private.members m on m.id=u.uid
 where u.uid is not null
$$;
revoke all on function public.church_connect_feed() from public,anon;
grant execute on function public.church_connect_feed() to authenticated;
notify pgrst, 'reload schema';
commit;
