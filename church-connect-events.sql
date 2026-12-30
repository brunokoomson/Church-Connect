-- Add public event listings after the Church Connect administration setup.
begin;
create or replace function public.church_connect_public_events() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'kind',kind,'changed',changed,'details',jsonb_build_object(
   'title',details->>'title','body',details->>'body','image',details->>'image',
   'eventType',details->>'eventType','date',details->>'date','end',details->>'end',
   'venue',details->>'venue','address',details->>'address','weeks',details->>'weeks',
   'audience','public')) order by changed desc),'[]'::jsonb)
 from church_connect_private.content
 where kind='Activities' and stage='published' and details->>'audience'='public'
$$;
revoke all on function public.church_connect_public_events() from public;
grant execute on function public.church_connect_public_events() to anon,authenticated;
notify pgrst, 'reload schema';
commit;
