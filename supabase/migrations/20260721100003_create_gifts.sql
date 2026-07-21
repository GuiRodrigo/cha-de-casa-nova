create table public.gift_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.gift_categories (id) on delete set null,
  name text not null,
  description text,
  image_url text,
  price_cents integer check (price_cents >= 0),
  store_url text,
  total_limit integer not null default 1 check (total_limit >= 1),
  max_per_guest integer not null default 1 check (max_per_guest >= 1),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gifts_category_id_idx on public.gifts (category_id);

create trigger gifts_set_updated_at
  before update on public.gifts
  for each row execute function public.set_updated_at();
