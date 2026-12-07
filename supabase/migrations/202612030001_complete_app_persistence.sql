-- Complete the app's Supabase persistence and keep administrative data protected.

-- Store the already-compressed profile photo in the private profile row.
alter table public.profiles add column if not exists avatar_data text;
grant update (avatar_data) on public.profiles to authenticated;

-- Meal entries are separate from planned meals and use a client ID for safe retries.
alter table public.meal_entries add column if not exists client_id text;
update public.meal_entries set client_id = 'legacy-' || id::text where client_id is null;
alter table public.meal_entries alter column client_id set default gen_random_uuid()::text;
alter table public.meal_entries alter column client_id set not null;
create unique index if not exists meal_entries_user_client_id_uidx
  on public.meal_entries (user_id, client_id);

-- A user must never grant themselves an elevated role through the public profile API.
revoke update (role) on public.profiles from authenticated;
create or replace function public.admin_set_profile_role(p_target_user_id uuid, p_target_role text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_healthflow_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_target_role not in ('user', 'moderator', 'admin') then
    raise exception 'Role is invalid.' using errcode = '22023';
  end if;
  update public.profiles set role = p_target_role where id = p_target_user_id;
  return found;
end;
$$;
revoke all on function public.admin_set_profile_role(uuid, text) from public, anon;
grant execute on function public.admin_set_profile_role(uuid, text) to authenticated;

create table if not exists public.admin_settings (
  setting_key text primary key check (setting_key = 'global'),
  settings jsonb not null default '{}'::jsonb,
  updated_by uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  actor_name text not null default '',
  action text not null check (char_length(action) between 1 and 160),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc);
revoke all on public.admin_settings, public.admin_audit_logs from anon, authenticated;
grant select, insert, update on public.admin_settings to authenticated;
grant select, insert on public.admin_audit_logs to authenticated;
alter table public.admin_settings enable row level security;
alter table public.admin_audit_logs enable row level security;
drop policy if exists "Admins manage app settings" on public.admin_settings;
create policy "Admins manage app settings" on public.admin_settings for all to authenticated
  using ((select public.is_healthflow_admin()))
  with check ((select public.is_healthflow_admin()));
drop policy if exists "Admins read audit history" on public.admin_audit_logs;
create policy "Admins read audit history" on public.admin_audit_logs for select to authenticated
  using ((select public.is_healthflow_admin()));
drop policy if exists "Admins write audit history" on public.admin_audit_logs;
create policy "Admins write audit history" on public.admin_audit_logs for insert to authenticated
  with check (admin_id = (select auth.uid()) and (select public.is_healthflow_admin()));
