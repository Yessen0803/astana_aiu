create table if not exists public.restaurant_catalog (
  id text primary key check (char_length(id) between 1 and 100),
  name text not null check (char_length(name) between 1 and 160),
  type text not null default '',
  area text not null default '',
  price text not null default '',
  icon text not null default 'bowl',
  tint text not null default 'mint',
  hours text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.restaurant_catalog enable row level security;
revoke all on public.restaurant_catalog from anon, authenticated;
grant select on public.restaurant_catalog to anon, authenticated;
drop policy if exists "Active restaurants are readable" on public.restaurant_catalog;
create policy "Active restaurants are readable" on public.restaurant_catalog
  for select to anon, authenticated using (is_active);
create index if not exists restaurant_catalog_active_order_idx
  on public.restaurant_catalog (sort_order, id) where is_active;

insert into public.restaurant_catalog (id,name,type,area,price,icon,tint,hours,sort_order,is_active) values
 ('green-bowl','Green Bowl','Теңгерімді боулдар','Есіл ауданы','2 900 ₸ бастап','bowl','mint','09:00–22:00',0,true),
 ('slow-food','Slow Food Kitchen','Үй тағамы · пайдалы мәзір','Алматы ауданы','3 200 ₸ бастап','bowl','peach','10:00–21:00',1,true),
 ('fresh-corner','Fresh Corner','Смузи және жеңіл ас','Байқоңыр ауданы','1 800 ₸ бастап','bowl','lavender','08:00–20:00',2,true),
 ('grain-table','Grain Table','Дәнді дақылдар · салат','Сарыарқа ауданы','2 500 ₸ бастап','bowl','blue','11:00–22:00',3,true)
on conflict (id) do update set name=excluded.name,type=excluded.type,area=excluded.area,price=excluded.price,icon=excluded.icon,tint=excluded.tint,hours=excluded.hours,sort_order=excluded.sort_order,is_active=excluded.is_active,updated_at=now();

create table if not exists public.user_restrictions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 500),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.user_restrictions enable row level security;
revoke all on public.user_restrictions from anon, authenticated;
grant select, insert, update on public.user_restrictions to authenticated;
drop policy if exists "Admins manage user restrictions" on public.user_restrictions;
create policy "Admins manage user restrictions" on public.user_restrictions
  for all to authenticated using (public.is_healthflow_admin()) with check (public.is_healthflow_admin());
