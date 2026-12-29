begin;
create table public.mcci_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name varchar(80) not null check (length(trim(full_name)) > 0),
  phone varchar(32),
  birth_date date check (birth_date <= current_date),
  branch varchar(100),
  ministry varchar(100),
  membership_date date check (membership_date <= current_date and membership_date >= birth_date),
  photo text check (length(photo) <= 180000 and photo like 'data:image/jpeg;base64,%')
);
alter table public.mcci_profiles enable row level security;
revoke all on public.mcci_profiles from public, anon, authenticated;
grant select, insert, update on public.mcci_profiles to authenticated;
create policy own_profile on public.mcci_profiles for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;
