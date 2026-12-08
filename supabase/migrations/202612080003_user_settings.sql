create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select on public.user_settings to authenticated;
drop policy if exists "Users read own settings" on public.user_settings;
create policy "Users read own settings" on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.save_healthflow_user_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  saved_settings jsonb;
  allowed_keys text[] := array['habits','wellness','calorieGoal','mapCity','mapVisited','mapFavorites','checkedGroceries','locale','theme','assistantMessages'];
begin
  if current_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception 'Settings update is invalid.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_patch) as keys(setting_key) where not (setting_key = any(allowed_keys))) then
    raise exception 'Settings include an unsupported field.' using errcode = '22023';
  end if;
  if p_patch ? 'habits' and (jsonb_typeof(p_patch->'habits') <> 'array' or jsonb_array_length(p_patch->'habits') > 30) then
    raise exception 'Habit list is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'wellness' and (jsonb_typeof(p_patch->'wellness') <> 'object' or length(p_patch->'wellness'::text) > 4000) then
    raise exception 'Wellness settings are invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'calorieGoal' and (jsonb_typeof(p_patch->'calorieGoal') <> 'number' or (p_patch->>'calorieGoal')::integer not between 500 and 6000) then
    raise exception 'Calorie target is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'locale' and (jsonb_typeof(p_patch->'locale') <> 'string' or p_patch->>'locale' not in ('kk','ru','en')) then
    raise exception 'Language setting is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'theme' and (jsonb_typeof(p_patch->'theme') <> 'string' or p_patch->>'theme' not in ('light','dark')) then
    raise exception 'Theme setting is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'assistantMessages' and (jsonb_typeof(p_patch->'assistantMessages') <> 'array' or jsonb_array_length(p_patch->'assistantMessages') > 30 or length(p_patch->'assistantMessages'::text) > 32000) then
    raise exception 'Assistant conversation is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'mapCity' and (jsonb_typeof(p_patch->'mapCity') <> 'string' or p_patch->>'mapCity' not in ('astana','almaty','shymkent','karaganda')) then
    raise exception 'Map city is invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'mapVisited' and (jsonb_typeof(p_patch->'mapVisited') <> 'array' or jsonb_array_length(p_patch->'mapVisited') > 100) then
    raise exception 'Visited places are invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'mapFavorites' and (jsonb_typeof(p_patch->'mapFavorites') <> 'array' or jsonb_array_length(p_patch->'mapFavorites') > 100) then
    raise exception 'Favorite places are invalid.' using errcode = '22023';
  end if;
  if p_patch ? 'checkedGroceries' and (jsonb_typeof(p_patch->'checkedGroceries') <> 'object' or length(p_patch->'checkedGroceries'::text) > 10000) then
    raise exception 'Grocery checklist is invalid.' using errcode = '22023';
  end if;

  insert into public.user_settings (user_id, settings)
  values (current_user_id, p_patch)
  on conflict (user_id) do update
    set settings = public.user_settings.settings || excluded.settings,
        updated_at = now()
  returning settings into saved_settings;
  return saved_settings;
end;
$$;

revoke all on function public.save_healthflow_user_settings(jsonb) from public, anon;
grant execute on function public.save_healthflow_user_settings(jsonb) to authenticated;
