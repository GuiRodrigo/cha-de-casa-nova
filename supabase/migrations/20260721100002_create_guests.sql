create table public.guest_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.guest_groups (id) on delete set null,
  name text not null,
  phone text not null check (phone ~ '^[0-9]+$'),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index guests_phone_idx on public.guests (phone);
create index guests_group_id_idx on public.guests (group_id);

create trigger guests_set_updated_at
  before update on public.guests
  for each row execute function public.set_updated_at();
