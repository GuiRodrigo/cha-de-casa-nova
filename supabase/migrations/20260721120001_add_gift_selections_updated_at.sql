alter table public.gift_selections add column updated_at timestamptz not null default now();

create trigger gift_selections_set_updated_at
  before update on public.gift_selections
  for each row execute function public.set_updated_at();
