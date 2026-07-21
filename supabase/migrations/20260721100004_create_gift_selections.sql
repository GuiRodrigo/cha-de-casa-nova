create table public.gift_selections (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  created_at timestamptz not null default now(),
  unique (gift_id, guest_id)
);

create index gift_selections_guest_id_idx on public.gift_selections (guest_id);
