-- Image attachments are committed atomically with the existing administrator write.
begin;
create table if not exists mcci_private.images(
 id uuid primary key default gen_random_uuid(),
 source text not null check(length(source)<=1400000)
);
alter table mcci_private.images enable row level security;
revoke all on mcci_private.images from public,anon,authenticated;

create or replace function mcci_private.attach_images()
returns trigger language plpgsql security definer set search_path='' as $$
declare field text; src text; ref uuid;
begin
 foreach field in array array['image','background'] loop
   src:=new.details->>field;
   if src is null or src='' then continue; end if;
   if field='background' and new.kind<>'Settings' then raise exception 'Header is for settings only.'; end if;
   if left(src,5)='data:' then
     if not mcci_private.is_admin() then raise insufficient_privilege; end if;
     if length(src)>1400000 or src !~ '^data:image/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$' then raise exception 'Choose a smaller JPEG, PNG or WebP image.'; end if;
     insert into mcci_private.images(source) values(src) returning id into ref;
     new.details:=jsonb_set(new.details,array[field],to_jsonb('msci:'||ref::text));
   elsif left(src,5)='msci:' then
     if tg_op='INSERT' or src is distinct from old.details->>field then raise exception 'Select the image again.'; end if;
   end if;
 end loop;
 if tg_op='UPDATE' then
   delete from mcci_private.images i where ('msci:'||i.id::text) in (old.details->>'image',old.details->>'background')
     and ('msci:'||i.id::text)<>coalesce(new.details->>'image','')
     and ('msci:'||i.id::text)<>coalesce(new.details->>'background','');
 end if;
 return new;
end $$;
revoke all on function mcci_private.attach_images() from public,anon,authenticated;
create or replace trigger attach_images before insert or update on mcci_private.content
 for each row execute function mcci_private.attach_images();

create or replace function public.msci_header() returns text
 language sql stable security definer set search_path='' as $$
 select details->>'background' from mcci_private.content where kind='Settings' and stage='published'
$$;
create or replace function public.msci_image(ref uuid) returns text
 language sql stable security definer set search_path='' as $$
 select i.source from mcci_private.images i where i.id=ref and exists (
  select from mcci_private.content c
  where ('msci:'||i.id::text) in (c.details->>'image',c.details->>'background')
  and (mcci_private.is_admin() or (c.stage='published'
    and case when c.kind='News' then mcci_private.news_due(c.details) else true end
    and ((c.kind='Settings' and c.details->>'background'='msci:'||i.id::text)
      or (c.kind in ('News','Activities') and c.details->>'audience'='public')
      or exists(select from mcci_private.members where id=auth.uid() and status='approved'))))
 )
$$;
revoke all on function public.msci_header(),public.msci_image(uuid) from public;
grant execute on function public.msci_header(),public.msci_image(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
