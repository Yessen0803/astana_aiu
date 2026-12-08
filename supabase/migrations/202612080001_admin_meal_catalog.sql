-- Only signed-in administrators may create or edit the shared meal catalog.
grant insert, update on public.meal_catalog to authenticated;

drop policy if exists "Admins insert meal catalog" on public.meal_catalog;
create policy "Admins insert meal catalog"
  on public.meal_catalog for insert to authenticated
  with check ((select public.is_healthflow_admin()));

drop policy if exists "Admins update meal catalog" on public.meal_catalog;
create policy "Admins update meal catalog"
  on public.meal_catalog for update to authenticated
  using ((select public.is_healthflow_admin()))
  with check ((select public.is_healthflow_admin()));
