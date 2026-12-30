-- Run once after church-connect-devotions.sql for cross-device inbox sync.
begin;
create table if not exists church_connect_private.alert_preferences (
  member uuid primary key references auth.users(id) on delete cascade,
  choices jsonb not null
);
create table if not exists church_connect_private.alert_reads (
  member uuid references auth.users(id) on delete cascade,
  alert_key text not null,
  read_at timestamptz not null default now(),
  primary key (member,alert_key)
);
alter table church_connect_private.alert_preferences enable row level security;
alter table church_connect_private.alert_reads enable row level security;
revoke all on church_connect_private.alert_preferences,church_connect_private.alert_reads from public,anon,authenticated;

-- No post text is copied into the inbox. Content visibility stays with church_connect_feed.
create or replace function public.church_connect_inbox(account uuid, marks jsonb default '[]'::jsonb,
  preferences jsonb default null, initial_sync boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or uid is distinct from account or not exists (
    select from church_connect_private.members where id=uid and status='approved'
  ) then raise insufficient_privilege; end if;
  if preferences is not null then
    if jsonb_typeof(preferences)<>'object' or exists (
      select from jsonb_each(preferences) p where case
        when p.key='hours' then p.value not in ('0','1','24','48')
        when p.key in ('News','Activities','Devotions','Sermons','Notifications')
          then jsonb_typeof(p.value)<>'boolean'
        else true end
    ) then raise exception 'Invalid notification settings'; end if;
    insert into church_connect_private.alert_preferences(member,choices) values(uid,preferences)
    on conflict(member) do update set choices=excluded.choices where not initial_sync;
  end if;
  if marks is null or jsonb_typeof(marks)<>'array' or jsonb_array_length(marks)>1000
    or exists(select from jsonb_array_elements_text(marks) as m(k)
      where k is null or k !~ '^[0-9a-f-]{36}(:[0-9]{10,15})?$') then
    raise exception 'Invalid notifications';
  end if;
  if jsonb_array_length(marks)>0 then
    delete from church_connect_private.alert_reads where member=uid and read_at<now()-interval '32 days';
    insert into church_connect_private.alert_reads(member,alert_key)
      select uid,k from jsonb_array_elements_text(marks) as m(k)
      on conflict do nothing;
  end if;
  return jsonb_build_object(
    'choices',(select choices from church_connect_private.alert_preferences where member=uid),
    'read',coalesce((select jsonb_agg(alert_key) from church_connect_private.alert_reads
       where member=uid and read_at>=now()-interval '32 days'),'[]'::jsonb));
end $$;
revoke all on function public.church_connect_inbox(uuid,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.church_connect_inbox(uuid,jsonb,jsonb,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
