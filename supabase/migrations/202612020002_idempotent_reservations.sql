-- Local bookings can be retried during sign-in sync without creating duplicates.
alter table public.reservations add column if not exists client_id text;
create unique index if not exists reservations_user_client_id_uidx
  on public.reservations (user_id, client_id)
  where client_id is not null;
