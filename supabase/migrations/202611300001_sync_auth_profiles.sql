-- Ensure every Supabase Auth account has a matching HealthFlow profile.
-- Safe to run more than once in Supabase SQL Editor.

create or replace function public.is_healthflow_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_healthflow_admin() from public, anon;
grant execute on function public.is_healthflow_admin() to authenticated;

create or replace function public.handle_new_healthflow_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, city)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name', 60), ''), 'HealthFlow user'),
    coalesce(left(new.raw_user_meta_data ->> 'city', 60), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_healthflow on auth.users;
create trigger on_auth_user_created_healthflow
  after insert on auth.users
  for each row execute procedure public.handle_new_healthflow_user();

-- Backfill profiles for Auth users created before the signup trigger was installed.
insert into public.profiles (id, display_name, city)
select
  users.id,
  coalesce(nullif(left(users.raw_user_meta_data ->> 'display_name', 60), ''), 'HealthFlow user'),
  coalesce(left(users.raw_user_meta_data ->> 'city', 60), '')
from auth.users as users
on conflict (id) do nothing;

-- Admins can see all profile rows in the authenticated admin list; regular users
-- continue to see only public profiles and their own profile.
drop policy if exists "Profiles are public or owned" on public.profiles;
create policy "Profiles are public or owned" on public.profiles for select to authenticated
  using (is_public or id = (select auth.uid()) or (select public.is_healthflow_admin()));
