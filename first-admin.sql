-- Replace the placeholder with the existing verified account's User UID from Authentication > Users.
do $$
declare owner_id uuid := 'PASTE-YOUR-USER-UID-HERE';
begin
 perform pg_advisory_xact_lock(83102622);
 if exists (select from church_connect_private.members where role='admin') then
   raise exception 'An administrator already exists.';
 end if;
 if not exists (select from auth.users where id=owner_id and email_confirmed_at is not null and deleted_at is null)
 then raise exception 'Choose a verified account.'; end if;
 insert into church_connect_private.members(id,status,role) values(owner_id,'approved','admin')
 on conflict(id) do update set role='admin',status='approved';
 insert into church_connect_private.audit(action,target) values('First administrator',owner_id);
end $$;
