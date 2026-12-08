-- Return aggregate dashboard counts only. Personal health records are never
-- exposed to administrators by this function.
alter table public.daily_logs add column if not exists sleep_logged boolean not null default false;
update public.daily_logs set sleep_logged = true
where sleep_start <> '22:30' or sleep_end <> '07:00';

-- Broadcast notifications without granting admins direct access to update
-- another user's private notification row. The deterministic ID makes retries safe.
create or replace function public.admin_broadcast_notification(
  p_client_id text,
  p_title text,
  p_body text,
  p_icon text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
begin
  if not public.is_healthflow_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_client_id is null or char_length(p_client_id) not between 1 and 120
    or p_title is null or char_length(p_title) not between 1 and 120
    or p_body is null or char_length(p_body) > 1000
    or p_icon is null or p_icon !~ '^[A-Za-z-]{1,40}$' then
    raise exception 'Notification details are invalid.' using errcode = '22023';
  end if;

  insert into public.notifications (id, user_id, title, body, icon)
  select (
    substr(md5(profile.id::text || ':' || p_client_id), 1, 8) || '-' ||
    substr(md5(profile.id::text || ':' || p_client_id), 9, 4) || '-' ||
    substr(md5(profile.id::text || ':' || p_client_id), 13, 4) || '-' ||
    substr(md5(profile.id::text || ':' || p_client_id), 17, 4) || '-' ||
    substr(md5(profile.id::text || ':' || p_client_id), 21, 12)
  )::uuid, profile.id, p_title, p_body, p_icon
  from public.profiles profile
  on conflict (id) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.admin_broadcast_notification(text, text, text, text) from public, anon;
grant execute on function public.admin_broadcast_notification(text, text, text, text) to authenticated;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_healthflow_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', (select count(*)::integer from public.profiles),
    'activeToday', (select count(distinct user_id)::integer from public.daily_logs where log_date = current_date),
    'activities', (select count(*)::integer from public.activity_logs),
    'activityMinutes', (select coalesce(sum(duration_minutes), 0)::integer from public.activity_logs),
    'plannedMealsThisMonth', (select count(*)::integer from public.meal_plans where plan_date >= date_trunc('month', current_date)::date and plan_date < (date_trunc('month', current_date) + interval '1 month')::date),
    'loggedMealsThisMonth', (select count(*)::integer from public.meal_entries where meal_date >= date_trunc('month', current_date)::date and meal_date < (date_trunc('month', current_date) + interval '1 month')::date),
    'bookings', (select count(*)::integer from public.reservations),
    'pendingBookings', (select count(*)::integer from public.reservations where status = 'pending'),
    'communityPosts', (select count(*)::integer from public.community_posts where not is_hidden),
    'openReports', (select count(*)::integer from public.post_reports where status = 'open'),
    'supportConversations', (select count(distinct user_id)::integer from public.support_messages),
    'supportNeedsReply', (
      select count(*)::integer from (
        select distinct on (user_id) user_id, sender_role
        from public.support_messages
        order by user_id, created_at desc, id desc
      ) latest where sender_role = 'user'
    ),
    'unreadNotifications', (select count(*)::integer from public.notifications where read_at is null),
    'mealCatalogItems', (select count(*)::integer from public.meal_catalog where is_active),
    'activityCatalogItems', (select count(*)::integer from public.activity_catalog where is_active)
  );
end;
$$;

revoke all on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;
