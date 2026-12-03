-- Let users save reminders for their own account and clear their own notifications.
-- Admins may continue sending announcements to registered users.
drop policy if exists "Users create own notifications" on public.notifications;
create policy "Users create own notifications" on public.notifications for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete their notifications" on public.notifications;
create policy "Users delete their notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
