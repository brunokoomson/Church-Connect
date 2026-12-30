-- Existing installations only. Keep legacy entry points during the client rollout.
begin;
select pg_advisory_xact_lock(83102622);
alter schema mcci_private rename to church_connect_private;
alter table public.mcci_profiles rename to church_connect_profiles;
do $migration$
declare r record; newname text; source text; args text; signature text; oldname text;
begin
 for r in select conname from pg_constraint where conrelid='public.church_connect_profiles'::regclass and conname like 'mcci%' loop
   execute format('alter table public.church_connect_profiles rename constraint %I to %I',r.conname,replace(r.conname,'mcci_','church_connect_'));
 end loop;
 for r in select p.oid,p.proname,n.nspname,p.pronargs,pg_get_function_arguments(p.oid) params,
   pg_get_function_result(p.oid) result,oidvectortypes(p.proargtypes) types
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where (n.nspname='church_connect_private' and p.proname in ('is_admin','news_due','check_news','validate_devotion','attach_images'))
    or (n.nspname='public' and p.proname in ('mcci_feed','mcci_overview','mcci_manage','mcci_write','msci_public_news','msci_public_events','msci_inbox','msci_device','msci_dispatch','msci_image','msci_header'))
 loop
   oldname:=r.proname;
   newname:=regexp_replace(oldname,'^(msci|mcci)_','church_connect_');
   if r.nspname='public' then
     execute format('alter function public.%I(%s) rename to %I',oldname,r.types,newname);
   end if;
   source:=replace(replace(replace(pg_get_functiondef(r.oid),'mcci_private.','church_connect_private.'),'public.mcci_profiles','public.church_connect_profiles'),'msci:','church-connect:');
   execute source;
   if r.nspname='public' then
     select coalesce(string_agg('$'||i,',' order by i),'') into args from generate_series(1,r.pronargs) i;
     execute format('create function public.%I(%s) returns %s language sql security invoker set search_path='''' as %L',oldname,r.params,r.result,format('select public.%I(%s)',newname,args));
     signature:=format('public.%I(%s)',oldname,r.types);
     execute 'revoke all on function '||signature||' from public, anon, authenticated, service_role';
     if oldname='msci_dispatch' then
       execute 'grant execute on function '||signature||' to service_role';
     else
       execute 'grant execute on function '||signature||' to authenticated';
       if oldname in ('msci_public_news','msci_public_events','msci_header','msci_image') then
         execute 'grant execute on function '||signature||' to anon';
       end if;
     end if;
   end if;
 end loop;
end $migration$;
create view public.mcci_profiles with (security_invoker=true) as select * from public.church_connect_profiles;
revoke all on public.mcci_profiles from public,anon,authenticated;
grant select,insert,update on public.mcci_profiles to authenticated;

-- Change editorial text and internal references only. Preserve dates, URLs, account data and audit records.
alter table church_connect_private.content disable trigger attach_images;
with revised as (
 select c.id,jsonb_object_agg(k,case
   when k in ('image','background') and v#>>'{}' like 'msci:%' then to_jsonb(replace(v#>>'{}','msci:','church-connect:'))
   when k in ('title','body','notes','prayer','venue','series','category','branch') and jsonb_typeof(v)='string' then
    to_jsonb(regexp_replace(v#>>'{}','\m(Mustard Seed Chapel International|MSCI|MCCI)\M','Church Connect','gi'))
   else v end) as payload
 from church_connect_private.content c cross join lateral jsonb_each(c.details) kv(k,v)
 group by c.id
)
update church_connect_private.content c set details=r.payload from revised r where r.id=c.id and c.details is distinct from r.payload;
alter table church_connect_private.content enable trigger attach_images;
-- Deploy church-connect-push with the private scheduler credential before migrating.
do $jobs$
declare cmd text;
begin
 if to_regclass('cron.job') is not null then
   select command into cmd from cron.job where jobname='msci-push';
   if cmd is not null then
     perform cron.unschedule('msci-push');
     perform cron.schedule('church-connect-push','* * * * *',replace(replace(replace(cmd,'mcci_private.','church_connect_private.'),'/msci-push','/church-connect-push'),'x-msci-job','x-church-connect-job'));
   end if;
 end if;
end $jobs$;
notify pgrst,'reload schema';
commit;
